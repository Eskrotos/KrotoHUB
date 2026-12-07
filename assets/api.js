/* Datos públicos y caché. Adaptador limitado para VODs; sin credenciales. */
(() => {
  'use strict';
  const config = Object.freeze({
    slug: 'eskrotos',
    kickChannelId: '30993522',
    kickWeb: 'https://web.kick.com/api/v1',
    vodService: 'https://eskrotos-contact.contacto-eskrotos.workers.dev/vods',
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
  async function json(url, timeout=9000, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if(signal?.aborted)throw Error('Consulta cancelada');
    signal?.addEventListener('abort',abort,{once:true});
    const timer = setTimeout(abort, timeout);
    try {
      const r = await fetch(url, {method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
      if (!r.ok) { const e = Error('HTTP '+r.status); e.status=r.status; throw e; }
      return await r.json();
    } finally { clearTimeout(timer); signal?.removeEventListener('abort',abort); }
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
  const vodEndpoint=()=>config.vodService;
  function publicVod(v,now=Date.now()){
    // The current API explicitly marks the recording public and identifies
    // its channel. Never use the obsolete /api/v2 video.uuid as a link.
    if(!v||!uuid(v.id)||String(v.channel?.id)!==config.kickChannelId||
       String(v.channel?.slug||'').toLowerCase()!==config.slug||
       v.status!=='public'||v.is_live!==false||v.deleted_at||
       ['is_private','is_pruned','is_subscriber_only','subscriber_only','sub_only'].some(k=>truthy(v[k])))return false;
    const start=parseDate(v.start_time);
    if(!start||start.getTime()<now-7*86400000||start.getTime()>now)return false;
    if(v.original_expires_at!=null){
      const expires=parseDate(v.original_expires_at);
      if(!expires||expires.getTime()<=now)return false;
    }
    return true;
  }
  function filterVods(payload,now=Date.now()){
    if(!Array.isArray(payload?.data))throw Error('Listado de VODs inválido');
    const seen=new Set();
    return payload.data.filter(v=>{
      if(!publicVod(v,now)||typeof v.duration!=='number'||!Number.isFinite(v.duration)||v.duration<=0)return false;
      const key=v.id.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;
    }).sort((a,b)=>parseDate(b.start_time).getTime()-parseDate(a.start_time).getTime());
  }
  const vods=async()=>filterVods(await json(vodEndpoint()));
  async function vodSources(vod,signal){
    if(!publicVod(vod)||signal?.aborted)return [];
    // The list has an empty recording_url. Request the current detail
    // only when the user selects a public recording, without session cookies.
    const payload=await json(vodEndpoint()+'/'+encodeURIComponent(vod.id),9000,signal);
    const detail=payload?.data;
    if(signal?.aborted||!publicVod(detail)||detail.id.toLowerCase()!==vod.id.toLowerCase())return [];
    const url=https(detail.recording_url);
    if(!url)return [];
    const u=new URL(url);
    // Use the returned public recording manifest as-is, not inferred CDN paths.
    if(u.origin!=='https://stream.kick.com'||mediaType(url)!=='hls')return [];
    return [{url,mode:'native'},{url,mode:'hlsjs'}];
  }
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
  function vodURL(vod){
    return publicVod(vod)?config.channelURL+'/videos/'+encodeURIComponent(vod.id):null;
  }
  function vodThumbnail(vod){
    return publicVod(vod)?config.kickWeb+'/videos/'+encodeURIComponent(vod.id)+'/thumbnail.jpeg':null;
  }
  function vodThumbnailFallback(vod){
    if(!publicVod(vod))return null;
    const url=https(vod.thumbnail?.src);if(!url)return null;
    const u=new URL(url);
    const expected='/api/v1/videos/'+vod.id+'/thumbnails/';
    return u.origin==='https://web.kick.com'&&u.pathname.startsWith(expected)&&/^\d+\.jpeg$/i.test(u.pathname.slice(expected.length))?url:null;
  }
  function shuffle(items){const copy=items.slice();for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
  window.EskroData=Object.freeze({config,https,json,channel,clips,vods,rankings,rank,avatar,discord,discordIcon,parseDate,clipSources,vodURL,vodThumbnail,vodThumbnailFallback,vodSources,shuffle});
})();