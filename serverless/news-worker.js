/* Public announcements feed. Never forward raw Discord objects or arbitrary channels. */
const TTL = 60;
const id = v => typeof v === 'string' && /^\d{17,20}$/.test(v);
const str = (v,n) => typeof v === 'string' ? v.slice(0,n) : '';
const arr = v => Array.isArray(v) ? v : [];
const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;

function https(v){
  if(typeof v!=='string'||v.length>4096)return null;
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}
}
function discordMedia(v){
  const safe=https(v);if(!safe)return null;
  const u=new URL(safe);
  return ['cdn.discordapp.com','media.discordapp.net','cdn.discordapp.net'].includes(u.hostname)&&
    /^\/(?:attachments|ephemeral-attachments)\/\d+\/\d+\//.test(u.pathname)&&!u.pathname.startsWith('/ephemeral-attachments/')?safe:null;
}
function publicText(v,n){
  // Remove user/role pings, retaining channel references.
  // Literal mass pings and the local Plebe role are removed too, without
  // accidentally stripping email addresses or profile URLs containing @.
  return str(v,n).split(/\r?\n/).map(line=>{
    const cleaned=line.replace(/<@(?:!|&)?\d+>/g,'')
      .replace(/(^|[^\p{L}\p{N}_.@/%+-])@(?:everyone|here|plebe)(?![\p{L}\p{N}_-])/giu,'$1')
      .replace(/<a?:([A-Za-z0-9_]{1,64}):\d+>/g,':$1:');
    if(cleaned!==line&&!cleaned.replace(/[\s*_\x60~|#()[\]{}:;,.!?<>-]/g,''))return '';
    return cleaned;
  }).join('\n').trim();
}
function attachment(a){
  const url=discordMedia(a?.url);
  if(!url)return null;
  const filename=str(a.filename,200)||'Archivo adjunto';
  // Never inline active documents, SVG, or arbitrary remote HTML.
  const image=/^image\/(?:png|jpeg|gif|webp|avif)$/i.test(a.content_type||'')&&
    /\.(?:png|jpe?g|gif|webp|avif)$/i.test(filename);
  const video=/^video\/(?:mp4|webm)$/i.test(a.content_type||'')&&/\.(?:mp4|webm)$/i.test(filename);
  return {filename,url,image,video,description:publicText(a.description,200)};
}
function embed(e){
  if(!e||typeof e!=='object')return null;
  const item={title:publicText(e.title,256),description:publicText(e.description,4096),url:https(e.url),
    fields:arr(e.fields).slice(0,25).filter(f=>f&&typeof f==='object').map(f=>({name:publicText(f.name,256),value:publicText(f.value,1024)}))};
  // Embed previews can point to arbitrary sites. Only show text and safe links;
  // inline pictures are limited to actual Discord attachments.
  return item.title||item.description||item.url||item.fields.length?item:null;
}
function messageContent(m){
  return {body:publicText(m?.content,16000),attachments:arr(m?.attachments).slice(0,10).map(attachment).filter(Boolean),
    embeds:arr(m?.embeds).slice(0,10).map(embed).filter(Boolean)};
}
function hasContent(m){return !!(m.body||m.attachments.length||m.embeds.length);}
function forwardedContent(m){
  // Only copies explicitly published in announcements, not their origin.
  if(m?.message_reference?.type!==1)return [];
  return arr(m.message_snapshots).slice(0,4).map(s=>{
    if(!s?.message||![0,19].includes(s.message.type))return null;
    const safe=messageContent(s.message);
    return hasContent(safe)?{...safe,published:date(s.message.timestamp)}:null;
  }).filter(Boolean);
}
function sanitize(m,guild,channel){
  if(!m||m.channel_id!==channel||(m.guild_id!=null&&m.guild_id!==guild)||!id(m.id)||![0,19].includes(m.type))return null;
  const published=date(m.timestamp);if(!published)return null;
  const content=messageContent(m),forwarded=forwardedContent(m);
  if(!hasContent(content)&&!forwarded.length)return null;
  // A type-19 Discord reply is different from a forwarded/crossposted message.
  // Only keep an ID referring to the single configured announcements channel.
  const ref=m.message_reference;
  const is_reply=m.type===19;
  const reply_to=is_reply&&ref&&(ref.type==null||ref.type===0)&&ref.channel_id===channel&&
    (ref.guild_id==null||ref.guild_id===guild)&&id(ref.message_id)&&ref.message_id!==m.id?ref.message_id:null;
  return {id:m.id,published,edited:date(m.edited_timestamp),pinned:m.pinned===true,
    is_reply,reply_to,url:'https://discord.com/channels/'+guild+'/'+channel+'/'+m.id,...content,forwarded};
}
function json(status,origin,data,ttl=0){
  return new Response(JSON.stringify(data),{status,headers:{
    'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':'no-store',
    'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Methods':'GET, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type',
    'Vary':'Origin'
  }});
}
function problem(status,origin,code){
  if(status>=500&&code!=='NEWS_DISABLED')console.warn('news failure:',code);
  return json(status,origin,{ok:false,code});
}
async function discord(path,token,timeout=8000){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeout);
  try{
    const r=await fetch('https://discord.com/api/v10'+path,{
      method:'GET',redirect:'manual',signal:ctl.signal,
      headers:{Authorization:'Bot '+token,Accept:'application/json','User-Agent':'DiscordBot (https://eskrotos.github.io/KrotoHUB/, 1.0)'}
    });
    if(!r.ok)throw {code:r.status===429?'NEWS_DISCORD_LIMIT':r.status===401||r.status===403||r.status===404?'NEWS_DISCORD_ACCESS':'NEWS_DISCORD_HTTP'};
    return await r.json();
  }finally{clearTimeout(timer);}
}
function collectChannelIds(content,ids){
  const fields=[content.body,...arr(content.attachments).map(a=>a.description),
    ...arr(content.embeds).flatMap(e=>[e.title,e.description,...arr(e.fields).flatMap(f=>[f.name,f.value])])];
  for(const value of fields){
    if(typeof value!=='string')continue;
    for(const match of value.matchAll(/<#(\d{17,20})>/g))ids.add(match[1]);
  }
}
function channelName(value){
  return typeof value==='string'?Array.from(value.replace(/[\u0000-\u001f\u007f]/g,'').trim()).slice(0,100).join(''):'';
}
async function channelMentions(env,guild,channel,token,meta,rows,raw){
  const ids=new Set(),labels=Object.create(null);
  for(const item of rows.values()){
    collectChannelIds(item,ids);
    const sourceGuild=raw.get(item.id)?.message_reference?.guild_id;
    if(!sourceGuild||sourceGuild===guild)for(const copy of arr(item.forwarded))collectChannelIds(copy,ids);
  }
  const save=(key,name)=>{
    const label=channelName(name);if(ids.has(key)&&label)labels[key]={name:label,url:'https://discord.com/channels/'+guild+'/'+key};
  };
  save(channel,meta.name);
  // Optional explicit public names for channels inaccessible to the bot.
  try{
    const configured=JSON.parse(String(env.NEWS_CHANNEL_LABELS||'{}'));
    if(configured&&typeof configured==='object'&&!Array.isArray(configured)){
      for(const [key,value] of Object.entries(configured))if(id(key))save(key,value);
    }
  }catch{}
  for(const original of raw.values())for(const mention of arr(original.mention_channels)){
    if(mention?.guild_id===guild&&id(mention.id))save(mention.id,mention.name);
  }
  // Query only metadata for mentioned IDs; no enumeration or history.
  const pending=[...ids].filter(key=>!labels[key]).slice(0,12);
  const settled=await Promise.allSettled(pending.map(key=>discord('/channels/'+key,token,2500)));
  settled.forEach((result,i)=>{
    if(result.status==='fulfilled'&&result.value?.id===pending[i]&&result.value?.guild_id===guild)save(pending[i],result.value.name);
  });
  for(const key of ids)if(!labels[key])labels[key]={name:null,url:'https://discord.com/channels/'+guild+'/'+key};
  return labels;
}
async function snapshot(env,guild,channel,token){
  const base='/channels/'+channel;
  const meta=await discord(base,token);
  // Fail closed if accidentally configured to a DM, thread or different guild.
  if(meta?.id!==channel||meta?.guild_id!==guild||![0,5].includes(meta.type))throw {code:'NEWS_CHANNEL'};
  const [recent,pins]=await Promise.all([
    discord(base+'/messages?limit=100',token),
    discord(base+'/messages/pins?limit=50',token)
  ]);
  if(!Array.isArray(recent)||!Array.isArray(pins?.items))throw {code:'NEWS_FORMAT'};
  const rows=new Map(),raw=new Map(),missing=new Set(),unavailable=new Set();
  function add(m,pinned=false){
    const safe=sanitize(m,guild,channel);if(!safe)return false;
    if(rows.has(safe.id)){if(pinned||safe.pinned)rows.get(safe.id).pinned=true;return true;}
    if(pinned)safe.pinned=true;
    rows.set(safe.id,safe);raw.set(safe.id,m);return true;
  }
  for(const m of recent)add(m);
  for(const pin of pins.items)add(pin?.message,true);
  const initial=rows.size,contextLimit=32,lookupLimit=8;
  const visited=new Set();
  // Recover reply ancestors outside the current 100 recent / 50 pinned
  // window from Discord's resolved references first. Never traverse into
  // other channels, guilds, forwarded snapshots, or arbitrary URLs.
  function resolveEmbedded(){
    for(const [key,m] of raw){
      if(visited.has(key))continue;visited.add(key);
      const parent=rows.get(key)?.reply_to;
      if(!parent||rows.has(parent))continue;
      const embedded=m.referenced_message;
      if(embedded===null){unavailable.add(parent);continue;}
      if(embedded!==undefined){
        if(rows.size-initial<contextLimit&&embedded?.id===parent&&add(embedded))continue;
        unavailable.add(parent);continue;
      }
      if(rows.size-initial<contextLimit)missing.add(parent);
    }
  }
  resolveEmbedded();
  // A missing referenced_message is "unknown", not "deleted". Look up
  // only those exact same-channel IDs, with a bounded parallel budget.
  // Optional context failure never prevents the recent feed from loading.
  let lookedUp=0;
  for(let round=0;round<2&&lookedUp<lookupLimit&&rows.size-initial<contextLimit;round++){
    const ids=[...missing].filter(key=>!rows.has(key)&&!unavailable.has(key))
      .slice(0,Math.min(4,lookupLimit-lookedUp,contextLimit-(rows.size-initial)));
    if(!ids.length)break;
    ids.forEach(key=>{missing.delete(key);unavailable.add(key);});
    lookedUp+=ids.length;
    const settled=await Promise.allSettled(ids.map(key=>discord(base+'/messages/'+key,token,3000)));
    settled.forEach((result,i)=>{if(result.status==='fulfilled'&&result.value?.id===ids[i])add(result.value);});
    resolveEmbedded();
    if(settled.some(r=>r.status==='rejected'&&['NEWS_DISCORD_LIMIT','NEWS_DISCORD_ACCESS'].includes(r.reason?.code)))break;
  }
  const messages=[...rows.values()].sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)||b.id.localeCompare(a.id));
  const channel_mentions=await channelMentions(env,guild,channel,token,meta,rows,raw);
  return {ok:true,schema_version:2,updated_at:new Date().toISOString(),messages,channel_mentions,limits:{recent:100,pinned:50,reply_context:contextLimit,reply_lookups:lookupLimit,more_pins:pins.has_more===true}};
}
export async function handleNews(request,env,ctx){
  const origin=request.headers.get('Origin')||'';
  const allowed=new Set(String(env.NEWS_ALLOWED_ORIGINS||env.ALLOWED_ORIGINS||'').split(',').map(v=>v.trim()).filter(Boolean));
  if(!allowed.has(origin))return json(403,'null',{ok:false,code:'NEWS_ORIGIN'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{
    'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin','Cache-Control':'no-store'
  }});
  if(request.method!=='GET')return problem(405,origin,'NEWS_METHOD');
  // The public caller cannot select a channel, guild, cursor, or limit.
  if(new URL(request.url).search)return problem(400,origin,'NEWS_QUERY');
  if(String(env.NEWS_ENABLED||'').toLowerCase()!=='true')return problem(503,origin,'NEWS_DISABLED');
  const guild=env.NEWS_GUILD_ID,channel=env.NEWS_CHANNEL_ID,token=env.NEWS_BOT_TOKEN;
  if(!id(guild)||!id(channel)||typeof token!=='string'||!token.trim()||/\s/.test(token))return problem(503,origin,'NEWS_DISABLED');
  if(typeof env.NEWS_REFRESH_LIMITER?.limit!=='function')return problem(503,origin,'NEWS_CONFIG');
  // Cache a sanitized, origin-independent snapshot, never an authenticated response.
  // Include channel and guild so a config change cannot accidentally return the old channel.
  const key=new Request(new URL('/__news-cache/v4/'+guild+'/'+channel,request.url).href);
  let cache=null;
  try{
    cache=caches.default;
    const hit=await cache.match(key);
    if(hit){
      const data=await hit.json();
      const age=(Date.now()-Date.parse(data.updated_at))/1000;
      if(data.ok===true&&data.schema_version===2&&Array.isArray(data.messages)&&age>=0&&age<TTL)return json(200,origin,data,Math.max(1,Math.floor(TTL-age)));
    }
  }catch{/* Cache may be unavailable in preview. Refresh limiter still protects Discord. */}
  try{
    const limit=await env.NEWS_REFRESH_LIMITER.limit({key:'announcements'});
    if(!limit.success)return problem(429,origin,'NEWS_REFRESH_LIMIT');
  }catch{return problem(503,origin,'NEWS_RATE');}
  try{
    const data=await snapshot(env,guild,channel,token);
    if(cache){
      try{const store=cache.put(key,new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age='+TTL}}));
        // Await the cache write before replying; do not share request promises across isolates.
        await store;
      }catch{/* A cache failure must not reveal credentials. */}
    }
    return json(200,origin,data,TTL);
  }catch(e){
    const code=['NEWS_DISCORD_LIMIT','NEWS_DISCORD_ACCESS','NEWS_DISCORD_HTTP','NEWS_CHANNEL','NEWS_FORMAT'].includes(e?.code)?e.code:'NEWS_IO';
    return problem(code==='NEWS_DISCORD_LIMIT'?429:503,origin,code);
  }
}
