/* Datos públicos y caché. Sin tokens, proxies ni credenciales. */
(() => {
  'use strict';
  const config = Object.freeze({
    slug: 'eskrotos',
    kick: 'https://kick.com/api/v2',
    channelURL: 'https://kick.com/eskrotos',
    guildId: '1290842719702351922',
    invite: '9ZsV3hrksk',
    youtubePlaylist: 'UULFkFdjFRxLgMeQk7PMbZht1w',
    youtube: 'Eskrotos_0',
    tiktok: 'eskrotos_',
    x: 'Eskrotos2',
    showFollowers: true,
    hlsURL: 'https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js'
  });
  function https(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
  }
  async function json(url, timeout=9000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const r = await fetch(url, {method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
      if (!r.ok) { const e = Error('HTTP '+r.status); e.status=r.status; throw e; }
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  const endpoint = suffix => config.kick+'/channels/'+config.slug+suffix;
  const object = value => {if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Respuesta inesperada'); return value;};
  const channel = async () => object(await json(endpoint('')));
  const clips = async () => {
    const data=object(await json(endpoint('/clips')));
    if(!Array.isArray(data.clips))throw Error('Listado de clips inválido');
    const seen=new Set();
    return data.clips.filter(c=>{
      if(!c||typeof c.id!=='string'||seen.has(c.id))return false;
      seen.add(c.id);
      if(c.privacy==='private'||c.privacy==='unlisted'||c.is_private===true)return false;
      return !!(https(c.video_url)||https(c.clip_url));
    }).slice(0,20);
  };
  const truthy=v=>[true,1,'true','1'].includes(v);
  const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)?v:null;
  function vodRestricted(v){
    if(!v||typeof v!=='object')return true;
    const states=[v.status,v.video?.status].filter(s=>typeof s==='string'&&s.trim());
    if(states.some(s=>s.toLowerCase()!=='public'))return true;
    return [v,v.video].filter(Boolean).some(x=>x.deleted_at||['is_private','is_pruned','is_subscriber_only','subscriber_only','sub_only','is_live'].some(k=>truthy(x[k])));
  }
  function publicVod(v){
    // The public listing is metadata, not a promise of an available manifest.
    // Require an explicitly public recording before requesting playback.
    return !!(v?.video&&uuid(v.video.uuid)&&String(v.video.status||'').toLowerCase()==='public'&&!vodRestricted(v));
  }
  function filterVods(data,now=Date.now()){
    if(!Array.isArray(data))throw Error('Listado de VODs inválido');
    const cutoff=now-7*86400000,seen=new Set();
    return data.filter(v=>{
      if(!publicVod(v)||!Number.isFinite(Number(v.duration))||Number(v.duration)<=0)return false;
      const date=parseDate(v.start_time)||parseDate(v.created_at)||parseDate(v.video.created_at);
      if(!date||date.getTime()<cutoff||date.getTime()>now||seen.has(v.video.uuid.toLowerCase()))return false;
      seen.add(v.video.uuid.toLowerCase());return true;
    }).sort((a,b)=>(parseDate(b.start_time)||parseDate(b.created_at)||parseDate(b.video.created_at)).getTime()-(parseDate(a.start_time)||parseDate(a.created_at)||parseDate(a.video.created_at)).getTime());
  }
  const vods = async () => filterVods(await json(endpoint('/videos')));
  const rankings = async () => object(await json(endpoint('/leaderboards')));
  function enabled(value){return value!==false&&value!==0&&value!=='0'&&value!=='false';}
  function rank(data,key) {
    if(!data||!Array.isArray(data[key])||!enabled(data[key+'_enabled']))return null;
    return data[key].filter(x=>x&&typeof x.username==='string'&&x.username.trim()&&Number.isFinite(Number(x.quantity))&&Number(x.quantity)>0)
      .slice().sort((a,b)=>Number(b.quantity)-Number(a.quantity)).slice(0,3);
  }
  function parseDate(value){
    if(typeof value!=='string'||!value)return null;
    // Kick devuelve a veces una fecha UTC sin sufijo. Mantener ISO con zona si ya viene indicada.
    let s=value.trim().replace(' ','T');
    if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(s))s+='Z';
    const d=new Date(s);return Number.isFinite(d.getTime())?d:null;
  }
  const cachePrefix='eskro-site-v1:';
  function cacheRead(key) {
    try{const v=JSON.parse(localStorage.getItem(cachePrefix+key));return v&&v.expires>Date.now()?v.value:undefined;}catch{return undefined;}
  }
  function cacheWrite(key,value,ttl) {
    try{localStorage.setItem(cachePrefix+key,JSON.stringify({value,expires:Date.now()+ttl}));}catch{}
  }
  const inflight=new Map();
  async function avatar(name){
    if(typeof name!=='string'||!/^[A-Za-z0-9_-]{1,50}$/.test(name))return null;
    const key='avatar:'+name.toLowerCase(),cached=cacheRead(key);
    if(cached!==undefined)return https(cached);
    if(inflight.has(key))return inflight.get(key);
    const work=(async()=>{
      const candidates=[...new Set([name,name.toLowerCase()])];let lastError;
      for(const candidate of candidates){
        try{
          const data=await json(config.kick+'/channels/'+encodeURIComponent(candidate),7000);
          const url=https(data?.user?.profile_pic);
          cacheWrite(key,url,url?86400000:15*60000);return url;
        }catch(e){lastError=e;if(e.status!==404)break;}
      }
      if(lastError?.status===404)cacheWrite(key,null,15*60000);
      return null;
    })();
    inflight.set(key,work);
    try{return await work;}finally{inflight.delete(key);}
  }
  function inviteURL(value){
    const safe=https(value);if(!safe)return null;
    const u=new URL(safe);
    if((u.hostname==='discord.gg'&&/^\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))||
      (u.hostname==='discord.com'&&/^\/invite\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)))return u.href;
    return null;
  }
  async function discord(){
    const data=object(await json('https://discord.com/api/guilds/'+config.guildId+'/widget.json'));
    if(String(data.id)!==config.guildId)throw Error('Servidor inesperado');
    const invite=inviteURL(data.instant_invite)||'https://discord.gg/'+config.invite;
    return {name:typeof data.name==='string'?data.name:'El paraíso fiscal de Eskrotos',presence:Number.isFinite(data.presence_count)?data.presence_count:null,invite};
  }
  async function discordIcon(invite){
    const key='discord-icon:'+config.guildId,cached=cacheRead(key);
    if(cached!==undefined)return https(cached);
    if(inflight.has(key))return inflight.get(key);
    const work=(async()=>{
      const safe=inviteURL(invite),code=safe?new URL(safe).pathname.split('/').filter(Boolean).pop():null;
      for(const candidate of [...new Set([code,config.invite])].filter(Boolean)){
        try{
          const result=await json('https://discord.com/api/v10/invites/'+encodeURIComponent(candidate)+'?with_counts=true',7000);
          const guild=result?.guild;
          if(guild?.id!==config.guildId||typeof guild.icon!=='string'||!/^(a_)?[a-f0-9]{32}$/i.test(guild.icon))continue;
          const icon='https://cdn.discordapp.com/icons/'+config.guildId+'/'+guild.icon+'.webp?size=128';
          cacheWrite(key,icon,86400000);return icon;
        }catch{}
      }
      return null;
    })();
    inflight.set(key,work);
    try{return await work;}finally{inflight.delete(key);}
  }
  function mediaType(url){
    try{const path=new URL(url).pathname.toLowerCase();return path.endsWith('.m3u8')?'hls':/\.(mp4|webm|ogv|mov|m4v)$/.test(path)?'file':'unknown';}catch{return 'unknown';}
  }
  function clipSources(clip){
    const available=[https(clip.video_url),https(clip.clip_url)].filter(Boolean),result=[],seen=new Set();
    const add=(url,mode)=>{const key=url+'|'+mode;if(!seen.has(key)){seen.add(key);result.push({url,mode});}};
    for(const url of available){const kind=mediaType(url);add(url,kind==='file'?'file':'hlsjs');}
    for(const url of available){const kind=mediaType(url);if(kind!=='file')add(url,kind==='hls'?'native':'file');}
    return result;
  }
  function sourcesForVod(value){
    const url=https(value);if(!url)return [];
    const kind=mediaType(url);
    return kind==='file'?[{url,mode:'file'}]:kind==='hls'?[{url,mode:'native'},{url,mode:'hlsjs'}]:[];
  }
  function vodSources(vod){return publicVod(vod)?sourcesForVod(vod.source):[];}
  function vodThumbnail(vod){
    const thumb=https(vod?.video?.thumb)||https(vod?.thumbnail?.src);
    if(thumb&&!/^\/api\/v1\/channels\/\d+\/thumbnail\.jpeg$/i.test(new URL(thumb).pathname))return {url:thumb,category:false};
    // The new list may return a channel-wide thumbnail rather than a frame
    // of the recording. Clearly label the category-art fallback.
    const art=https(vod?.categories?.[0]?.banner?.url);
    return art?{url:art,category:true}:{url:thumb,category:!!thumb};
  }
  async function playbackJSON(url,options,signal){
    const ctl=new AbortController(),abort=()=>ctl.abort();
    if(signal?.aborted)throw Error('Solicitud cancelada');
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,8500);
    try{
      const r=await fetch(url,{...options,credentials:'omit',mode:'cors',cache:'no-store',redirect:'error',signal:ctl.signal});
      if(!r.ok){const e=Error('HTTP '+r.status);e.status=r.status;throw e;}
      return await r.json();
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  async function resolveVodSources(vod,signal){
    if(!publicVod(vod)||signal?.aborted)return [];
    const direct=vodSources(vod);if(direct.length)return direct;
    const id=encodeURIComponent(vod.video.uuid);
    // Kick's newer player requests playback per video. Guest request only:
    // never use cookies, credentials, inferred CDN paths or restricted assets.
    try{
      const result=await playbackJSON('https://web.kick.com/api/v1/stream/'+id+'/playback',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({video_player:{player:{}},video_session:{},user_session:{non_personalised_ads:true}})
      },signal);
      if(result?.data&&typeof result.data==='object')return [];
      if(result?.video_session?.video_id&&String(result.video_session.video_id).toLowerCase()!==vod.video.uuid.toLowerCase())return [];
      if(result?.video_session?.creator_id&&String(result.video_session.creator_id)!==String(vod.channel_id))return [];
      return sourcesForVod(result?.playback_url?.vod);
    }catch(e){
      // Older public UUIDs may still use the legacy detail endpoint. Do not
      // retry after an explicit auth/rate-limit rejection or any other HTTP error.
      if(signal?.aborted||(e.status&&e.status!==404))return [];
    }
    try{
      const result=await playbackJSON('https://kick.com/api/v1/video/'+id,{method:'GET'},signal);
      if(!result||typeof result!=='object'||vodRestricted(result)||result.livestream&&vodRestricted(result.livestream))return [];
      const actual=result.uuid||result.video?.uuid;
      if(actual&&String(actual).toLowerCase()!==vod.video.uuid.toLowerCase())return [];
      const channel=result.livestream?.channel_id??result.channel_id;
      if(channel!=null&&String(channel)!==String(vod.channel_id))return [];
      return sourcesForVod(result.source);
    }catch{return [];}
  }
  function shuffle(items){const copy=items.slice();for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
  window.EskroData=Object.freeze({config,https,json,channel,clips,vods,rankings,rank,avatar,discord,discordIcon,parseDate,clipSources,vodSources,resolveVodSources,vodThumbnail,shuffle});
})();