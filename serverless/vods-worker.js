/* Fixed-channel public VOD metadata service. No credentials or media proxy. */
const CHANNEL=30993522,SLUG='eskrotos',TTL=120,MAX_BYTES=1024*1024;
const UPSTREAM='https://web.kick.com/api/v1/channels/'+CHANNEL+'/videos';
const ORIGINS=new Set(['https://thenestorhd.github.io','https://eskrotos.github.io']);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const truthy=v=>[true,1,'true','1'].includes(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function sanitize(v,detail=false,now=Date.now()){
  if(!v||!uuid(v.id)||String(v.channel?.id)!==String(CHANNEL)||
    String(v.channel?.slug||'').toLowerCase()!==SLUG||v.status!=='public'||v.is_live!==false||v.deleted_at||
    ['is_private','is_pruned','is_subscriber_only','subscriber_only','sub_only'].some(k=>truthy(v[k])))return null;
  const start=date(v.start_time),expires=date(v.original_expires_at);
  if(start===null||start>now||start<now-7*86400000||v.original_expires_at!=null&&(expires===null||expires<=now)||
    !numeric(v.duration)||v.duration<=0)return null;
  const item={id:v.id,channel:{id:CHANNEL,slug:SLUG},status:'public',is_live:false,
    start_time:new Date(start).toISOString(),original_expires_at:expires===null?null:new Date(expires).toISOString(),
    duration:v.duration,title:typeof v.title==='string'?v.title.slice(0,512):'Emisión anterior',
    category:{name:typeof v.category?.name==='string'?v.category.name.slice(0,160):''},
    viewer_count:numeric(v.viewer_count)?Math.trunc(v.viewer_count):null,recording_url:'',thumbnail:null};
  try{
    const raw=v.thumbnail?.src;
    if(typeof raw==='string'&&raw.length<=4096){
      const u=new URL(raw),prefix='/api/v1/videos/'+v.id+'/thumbnails/';
      if(u.origin==='https://web.kick.com'&&!u.username&&!u.password&&u.pathname.startsWith(prefix)&&/^\d+\.jpeg$/i.test(u.pathname.slice(prefix.length)))item.thumbnail={src:u.href};
    }
  }catch{}
  if(detail)try{
    const raw=v.recording_url;
    if(typeof raw==='string'&&raw.length<=4096){
      const u=new URL(raw);
      if(u.origin==='https://stream.kick.com'&&!u.username&&!u.password&&/\.m3u8$/i.test(u.pathname))item.recording_url=u.href;
    }
  }catch{}
  return item;
}
function cleanList(data,now=Date.now()){
  if(!Array.isArray(data))throw {code:'VODS_FORMAT',status:502};
  const seen=new Set(),rows=[];
  for(const value of data.slice(0,100)){
    const item=sanitize(value,false,now);
    if(!item||seen.has(item.id.toLowerCase()))continue;
    seen.add(item.id.toLowerCase());rows.push(item);
  }
  return rows.sort((a,b)=>Date.parse(b.start_time)-Date.parse(a.start_time));
}
function response(status,origin,body){
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(ORIGINS.has(origin)){
    headers['Access-Control-Allow-Origin']=origin;
    headers['Access-Control-Allow-Methods']='GET, OPTIONS';
    headers['Access-Control-Allow-Headers']='Content-Type';
    headers['Access-Control-Max-Age']='600';
  }
  if(status===429)headers['Retry-After']='60';
  return new Response(status===204?null:JSON.stringify(body),{status,headers});
}
async function readUpstream(id){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6500);
  try{
    // No visitor headers, cookies, authorization or impersonation.
    // Do not retry access denials or follow redirects.
    const r=await fetch(UPSTREAM+(id?'/'+encodeURIComponent(id):''),{
      method:'GET',headers:{Accept:'application/json'},redirect:'manual',signal:ctl.signal
    });
    if(!r.ok)throw {code:r.status===429?'KICK_RATE_LIMIT':r.status===401||r.status===403?'KICK_ACCESS_DENIED':r.status===404?'VODS_NOT_FOUND':'KICK_HTTP',status:r.status===429?429:r.status===404?404:502};
    if(Number(r.headers.get('Content-Length')||0)>MAX_BYTES)throw {code:'VODS_FORMAT',status:502};
    if(!r.body)throw {code:'VODS_FORMAT',status:502};
    const reader=r.body.getReader(),decoder=new TextDecoder();
    let bytes=0,value='';
    try{
      while(true){
        const {done,value:chunk}=await reader.read();
        if(done)break;
        bytes+=chunk.byteLength;
        if(bytes>MAX_BYTES){await reader.cancel();throw {code:'VODS_FORMAT',status:502};}
        value+=decoder.decode(chunk,{stream:true});
      }
      value+=decoder.decode();
    }finally{reader.releaseLock();}
    try{return JSON.parse(value);}catch{throw {code:'VODS_FORMAT',status:502};}
  }finally{clearTimeout(timer);}
}
export async function handleVods(request,env){
  const origin=request.headers.get('Origin')||'',url=new URL(request.url);
  if(!ORIGINS.has(origin))return response(403,null,{ok:false,code:'VODS_ORIGIN'});
  const match=url.pathname.match(/^\/vods(?:\/([0-9a-f-]{36}))?$/i),id=match?.[1]||null;
  if(!match||id&&!uuid(id)||url.search)return response(400,origin,{ok:false,code:'VODS_PATH'});
  if(request.method==='OPTIONS')return response(204,origin,null);
  if(request.method!=='GET')return response(405,origin,{ok:false,code:'VODS_METHOD'});
  if(String(env.VODS_ENABLED??'true').toLowerCase()==='false')return response(503,origin,{ok:false,code:'VODS_DISABLED'});
  if(typeof env.VODS_LIMITER?.limit!=='function')return response(503,origin,{ok:false,code:'VODS_CONFIG'});
  let cache,key;
  if(!id)try{
    cache=caches.default;key=new Request(new URL('/__vods-cache/v1/'+CHANNEL,url).href);
    const hit=await cache.match(key);
    if(hit){
      const stored=await hit.json(),age=(Date.now()-stored.cached_at)/1000;
      if(age>=0&&age<TTL&&Array.isArray(stored.data))return response(200,origin,{data:cleanList(stored.data)});
    }
  }catch{}
  try{
    const limit=await env.VODS_LIMITER.limit({key:id?'detail':'list'});
    if(!limit.success)return response(429,origin,{ok:false,code:'VODS_RATE_LIMIT'});
  }catch{return response(503,origin,{ok:false,code:'VODS_LIMITER'});}
  try{
    const payload=await readUpstream(id);
    if(id){
      // No caching of playback URLs; verify public status anew on every click.
      const item=sanitize(payload?.data,true);
      if(!item||item.id.toLowerCase()!==id.toLowerCase())return response(404,origin,{ok:false,code:'VODS_NOT_FOUND'});
      return response(200,origin,{data:item});
    }
    const data=cleanList(payload?.data);
    if(cache&&key)try{
      await cache.put(key,new Response(JSON.stringify({cached_at:Date.now(),data}),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age='+TTL}}));
    }catch{}
    return response(200,origin,{data});
  }catch(e){
    const known=['KICK_RATE_LIMIT','KICK_ACCESS_DENIED','KICK_HTTP','VODS_NOT_FOUND','VODS_FORMAT'];
    return response(known.includes(e?.code)?e.status:502,origin,{ok:false,code:known.includes(e?.code)?e.code:'VODS_IO'});
  }
}
