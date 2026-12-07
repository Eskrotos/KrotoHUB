/* Interfaz y reproducción. Las peticiones se concentran en api.js. */
(() => {
  'use strict';
  const D=window.EskroData;if(!D)return;
  const C=D.config,$=id=>document.getElementById(id),create=tag=>document.createElement(tag);
  const num=new Intl.NumberFormat('es-UY');
  const dates=new Intl.DateTimeFormat('es-UY',{dateStyle:'medium'});
  // No explicit timeZone: Intl uses the visitor's browser/device time zone.
  const emissionDates=new Intl.DateTimeFormat('es-UY',{day:'2-digit',month:'2-digit',year:'numeric'});
  const emissionTimes=new Intl.DateTimeFormat('es-UY',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const periods=['gifts','gifts_month','gifts_week'];
  const socials={youtube:C.youtube,tiktok:C.tiktok,x:C.x};
  let channelData=null,liveState='unknown',stageKey='',modalActive=false;
  let rankingData=null,selectedPeriod='gifts',rankSignature='',clipSignature='',vodSignature='',discordGeneration=0;
  let clipOrder=[];
  function status(id,message='',error=false){
    const el=$(id);if(!el)return;
    el.textContent=message;el.dataset.error=String(error);
  }
  function message(container,text){
    const p=create('p');p.className='state-message';p.textContent=text;container.replaceChildren(p);
  }
  function image(url,alt='',lazy=true){
    const safe=D.https(url);if(!safe)return null;
    const img=create('img');img.alt=alt;if(lazy)img.loading='lazy';
    img.addEventListener('error',()=>img.remove(),{once:true});img.src=safe;return img;
  }
  function setAvatar(el,url,fallback){
    const safe=D.https(url);
    if(el.dataset.avatarUrl===String(safe||'')&&el.childNodes.length)return;
    el.dataset.avatarUrl=safe||'';el.textContent=fallback;
    const img=image(safe,'',false);if(!img)return;
    img.addEventListener('error',()=>{if(el.dataset.avatarUrl===safe){el.textContent=fallback;delete el.dataset.avatarUrl;}},{once:true});
    el.replaceChildren(img);
  }
  function count(value){
    if(value===null||value===undefined||value===''||typeof value==='boolean')return null;
    const n=Number(value);return Number.isFinite(n)&&n>=0?num.format(Math.trunc(n)):null;
  }
  function duration(value){
    const n=Number(value);if(value===null||value===undefined||!Number.isFinite(n)||n<0)return '';
    const s=Math.floor(n),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=String(s%60).padStart(2,'0');
    return h?h+':'+String(m).padStart(2,'0')+':'+r:m+':'+r;
  }
  function date(value){const d=D.parseDate(value);return d?dates.format(d):'';}
  function clipCredit(creator){
    const name=typeof creator==='string'?creator.trim():'';
    return name?'Clip hecho por '+name:'Clip de la comunidad';
  }
  function vodCredit(vod){
    const candidates=[vod.start_time,vod.created_at];
    for(const value of candidates){
      if(typeof value!=='string'||!/[T ]\d{2}:\d{2}/.test(value))continue;
      const d=D.parseDate(value);
      if(d)return 'Directo emitido el '+emissionDates.format(d)+' a las '+emissionTimes.format(d)+' (hora local)';
    }
    for(const value of candidates){
      if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
        const d=D.parseDate(value);
        if(d)return 'Directo emitido el '+value.split('-').reverse().join('/')+' (hora no disponible)';
      }
    }
    return 'Directo de Eskrotos · Fecha no disponible';
  }
  function category(item){const cats=Array.isArray(item?.categories)?item.categories:[];return cats.map(c=>typeof c?.name==='string'?c.name:'').filter(Boolean).slice(0,2).join(' · ');}
  function handle(value,fallback){
    if(typeof value!=='string')return fallback;
    const clean=value.trim().replace(/^@/,'');
    return /^[A-Za-z0-9_.-]{1,50}$/.test(clean)?clean:fallback;
  }
  function socialURL(network,username){
    if(network==='youtube')return 'https://www.youtube.com/@'+encodeURIComponent(username);
    if(network==='tiktok')return 'https://www.tiktok.com/@'+encodeURIComponent(username);
    return 'https://x.com/'+encodeURIComponent(username);
  }
  function syncSocials(user){
    if(!user)return;
    const next={youtube:handle(user.youtube,C.youtube),tiktok:handle(user.tiktok,C.tiktok),x:handle(user.twitter,C.x)};
    for(const key of Object.keys(next)){
      socials[key]=next[key];$('social-'+key).href=socialURL(key,next[key]);
    }
    $('youtube-card').querySelector('a').href=socialURL('youtube',socials.youtube)+'/videos';
    $('tiktok-card').querySelector('a').href=socialURL('tiktok',socials.tiktok);
    $('x-card').querySelector('.x-card p').textContent='@'+socials.x;
    $('x-card').querySelector('a.button').href=socialURL('x',socials.x);
  }
  function placeholder(title,detail){
    const el=create('div'),strong=create('strong'),span=create('span');el.className='stage-placeholder';strong.textContent=title;span.textContent=detail;el.append(strong,span);return el;
  }
  function renderLiveStage(){
    const stage=$('live-stage');
    const banner=D.https(channelData?.offline_banner_image?.src)||D.https(channelData?.banner_image?.url);
    const key=modalActive?'suspended':liveState==='live'?'live':liveState==='offline'?'offline:'+String(banner):'unknown';
    if(stageKey===key)return;stageKey=key;stage.replaceChildren();
    if(modalActive&&liveState==='live'){
      stage.append(placeholder('Directo pausado en esta página','Volverá al cerrar el reproductor de clips o VODs.'));return;
    }
    if(liveState==='live'){
      const iframe=create('iframe');
      iframe.title='Directo de Eskrotos en Kick';iframe.src='https://player.kick.com/'+encodeURIComponent(C.slug)+'?autoplay=true&muted=true';
      iframe.allow='autoplay; fullscreen; picture-in-picture';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';
      stage.append(iframe);return;
    }
    if(liveState==='offline'){
      const img=image(banner,'Banner de Eskrotos cuando no está en directo',false);
      if(img){stage.append(img);img.addEventListener('error',()=>{if(stageKey===key)stage.append(placeholder('Eskro está offline','Disfrutá de sus clips y emisiones anteriores.'));},{once:true});}
      else stage.append(placeholder('Eskro está offline','Disfrutá de sus clips y emisiones anteriores.'));
      return;
    }
    stage.append(placeholder('Estado del directo no disponible','Podés abrir el canal desde el enlace de Kick.'));
  }
  function renderChannel(data){
    channelData=data;const user=data.user||{},stream=data.livestream;
    const name=typeof user.username==='string'&&user.username.trim()?user.username:'Eskrotos';
    $('profile-name').textContent=name;
    $('profile-bio').textContent=typeof user.bio==='string'&&user.bio.trim()?user.bio:'Directos, videos y comunidad.';
    setAvatar($('profile-avatar'),user.profile_pic,name.slice(0,1).toUpperCase());syncSocials(user);
    const raw=stream?.is_live;
    liveState=raw===true||raw===1||raw==='true'?'live':stream===null||raw===false||raw===0||raw==='false'?'offline':'unknown';
    $('live-badge').dataset.state=liveState;
    $('live-label').textContent=liveState==='live'?'EN VIVO':liveState==='offline'?'OFFLINE':'Estado no disponible';
    const viewers=liveState==='live'?count(stream?.viewer_count):null;
    $('viewers-stat').hidden=viewers===null;$('viewers-count').textContent=viewers||'';
    const followers=count(data.followers_count);
    $('followers-stat').hidden=!C.showFollowers||followers===null;$('followers-count').textContent=followers||'';
    $('stream-title').textContent=liveState==='live'?(typeof stream.session_title==='string'&&stream.session_title?stream.session_title:'Directo de Eskrotos'):liveState==='offline'?'Nos vemos en el próximo directo':'Directo de Eskrotos';
    const cat=category(stream);
    $('stream-detail').textContent=liveState==='live'?[cat,viewers!==null?viewers+' espectadores':''].filter(Boolean).join(' · ')||'Emitiendo en Kick':liveState==='offline'?'Mientras tanto, explorá los clips y VODs.':'No se pudo determinar el estado.';
    renderLiveStage();
  }
  function channelError(hasData){
    if(hasData){$('live-label').textContent=liveState==='live'?'Último estado: EN VIVO':liveState==='offline'?'Último estado: OFFLINE':'Estado no disponible';return;}
    liveState='unknown';$('live-badge').dataset.state='unknown';$('live-label').textContent='Estado no disponible';renderLiveStage();
  }
  function mediaCard({title,thumbnail,thumbnailFallback,meta,time,onClick}){
    const b=create('button');b.type='button';b.className='media-card';b.setAttribute('aria-label','Reproducir '+title);
    const thumb=create('div');thumb.className='thumb';
    const img=image(thumbnail);
    if(img){
      if(thumbnailFallback&&thumbnailFallback!==thumbnail)img.addEventListener('error',()=>{
        const fallback=image(thumbnailFallback);if(fallback)thumb.prepend(fallback);
      },{once:true});
      thumb.append(img);
    }else if(thumbnailFallback){const fallback=image(thumbnailFallback);if(fallback)thumb.append(fallback);}
    const play=create('span');play.className='play-mark';play.setAttribute('aria-hidden','true');play.textContent='▶';thumb.append(play);
    if(time){const d=create('span');d.className='duration';d.textContent=time;thumb.append(d);}
    const body=create('div'),name=create('div'),detail=create('div');body.className='card-body';name.className='card-title';name.textContent=title;detail.className='card-meta';detail.textContent=meta||'';
    body.append(name,detail);b.append(thumb,body);b.addEventListener('click',onClick);return b;
  }
  function renderClips(items){
    const byId=new Map(items.map(x=>[x.id,x]));
    const signature=JSON.stringify(items.map(x=>[x.id,x.title,x.thumbnail_url,x.video_url,x.clip_url,x.views,x.duration,x.creator?.username]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
    if(signature===clipSignature)return;clipSignature=signature;
    const list=$('clips-list'),scroll=list.scrollLeft;list.replaceChildren();
    if(!items.length){clipOrder=[];message(list,'No hay clips disponibles por el momento.');updateCarousel();return;}
    const remaining=clipOrder.filter(id=>byId.has(id)),known=new Set(remaining);
    clipOrder=[...remaining,...D.shuffle(items.filter(x=>!known.has(x.id))).map(x=>x.id)];
    for(const id of clipOrder){const clip=byId.get(id);
      const title=typeof clip.title==='string'&&clip.title?clip.title:'Clip de Eskrotos',views=count(clip.views),creator=typeof clip.creator?.username==='string'?clip.creator.username:null;
      const link=C.channelURL+'?clip='+encodeURIComponent(clip.id);
      list.append(mediaCard({title,thumbnail:clip.thumbnail_url,meta:[creator?'Por '+creator:null,views!==null?views+' vistas':null].filter(Boolean).join(' · '),time:duration(clip.duration),onClick:()=>openMedia(title,D.clipSources(clip),link,clipCredit(creator))}));
    }
    list.scrollLeft=scroll;updateCarousel();
  }
  function updateCarousel(){
    const list=$('clips-list'),max=Math.max(0,list.scrollWidth-list.clientWidth);
    $('clips-prev').disabled=list.scrollLeft<=2;$('clips-next').disabled=list.scrollLeft>=max-2;
  }
  function scrollClips(direction){
    const list=$('clips-list'),card=list.querySelector('.media-card'),step=card?card.getBoundingClientRect().width+12:list.clientWidth*.8;
    list.scrollBy({left:direction*step,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  $('clips-prev').addEventListener('click',()=>scrollClips(-1));$('clips-next').addEventListener('click',()=>scrollClips(1));
  $('clips-list').addEventListener('scroll',updateCarousel,{passive:true});window.addEventListener('resize',updateCarousel,{passive:true});updateCarousel();
  function renderVods(items){
    const signature=JSON.stringify(items.map(v=>[
      v.id,v.title,v.viewer_count,v.start_time,v.duration,v.category?.name,D.vodThumbnail(v),D.vodThumbnailFallback(v)
    ]));
    if(signature===vodSignature)return;vodSignature=signature;
    const list=$('vods-list');list.replaceChildren();
    if(!items.length){message(list,'No hay emisiones anteriores disponibles.');return;}
    for(const vod of items){
      const link=D.vodURL(vod);if(!link)continue;
      const title=typeof vod.title==='string'&&vod.title.trim()?vod.title:'Emisión anterior';
      const cat=typeof vod.category?.name==='string'?vod.category.name:'';
      const views=count(vod.viewer_count),credit=vodCredit(vod);
      const meta=[credit,cat,views!==null?views+' espectadores':null].filter(Boolean).join(' · ');
      list.append(mediaCard({title,thumbnail:D.vodThumbnail(vod),thumbnailFallback:D.vodThumbnailFallback(vod),meta,
        time:duration(vod.duration),onClick:()=>openMedia(title,signal=>D.vodSources(vod,signal),link,credit)}));
    }
    if(!list.children.length)message(list,'No hay emisiones anteriores disponibles.');
  }
  function renderRank(){
    if(!rankingData)return;
    const buttons=Array.from($('rank-tabs').querySelectorAll('[data-period]'));
    const available=periods.filter(key=>D.rank(rankingData,key)!==null);
    for(const button of buttons){button.hidden=!available.includes(button.dataset.period);button.setAttribute('aria-pressed',String(button.dataset.period===selectedPeriod));}
    if(!available.includes(selectedPeriod))selectedPeriod=available[0]||'gifts';
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.period===selectedPeriod));
    const rows=D.rank(rankingData,selectedPeriod);
    const signature=JSON.stringify([selectedPeriod,rows,available]);
    if(signature===rankSignature)return;rankSignature=signature;
    const list=$('ranking-list');list.replaceChildren();
    if(!rows){message(list,'El ranking no está disponible en este momento.');return;}
    if(!rows.length){message(list,'Todavía no hay subs regaladas en este período.');return;}
    rows.forEach((item,index)=>{
      const row=create('div'),number=create('span'),avatar=create('div'),name=create('span'),qty=create('span'),label=create('small');
      row.className='rank-row';number.className='rank-no';number.textContent=(index+1)+'°';
      avatar.className='avatar rank-avatar';avatar.setAttribute('aria-hidden','true');avatar.textContent=item.username.slice(0,1).toUpperCase();
      name.className='rank-name';name.textContent=item.username;
      qty.className='rank-number';qty.textContent=count(item.quantity)||'0';label.textContent=Number(item.quantity)===1?'sub regalada':'subs regaladas';qty.append(label);
      row.append(number,avatar,name,qty);list.append(row);
      D.avatar(item.username).then(url=>{if(row.isConnected)setAvatar(avatar,url,item.username.slice(0,1).toUpperCase());}).catch(()=>{});
    });
  }
  function renderRankings(data){rankingData=data;renderRank();}
  $('rank-tabs').addEventListener('click',event=>{
    const button=event.target.closest('[data-period]');if(!button||button.hidden||!rankingData)return;
    selectedPeriod=button.dataset.period;renderRank();
  });
  function renderDiscord(data){
    const gen=++discordGeneration;
    $('discord-name').textContent=data.name;
    const presence=count(data.presence);
    $('discord-presence').hidden=presence===null;$('discord-presence').textContent=presence===null?'':'● '+presence+' miembros en línea';
    $('discord-join').href=data.invite;$('social-discord').href=data.invite;
    D.discordIcon(data.invite).then(url=>{if(gen===discordGeneration)setAvatar($('discord-avatar'),url,'DC');}).catch(()=>{});
  }

  /* Cargas de terceros: sólo cuando son visibles. */
  const scripts=new Map();
  function script(src){
    if(scripts.has(src))return scripts.get(src);
    const promise=new Promise((resolve,reject)=>{
      const el=create('script');let timer=setTimeout(()=>{el.remove();reject(Error('Tiempo de carga agotado'));},15000);
      el.src=src;el.async=true;el.charset='utf-8';
      el.onload=()=>{clearTimeout(timer);resolve();};el.onerror=()=>{clearTimeout(timer);el.remove();reject(Error('No se pudo cargar el script'));};
      document.head.append(el);
    });
    scripts.set(src,promise);promise.catch(()=>scripts.delete(src));return promise;
  }
  function loadYouTube(){
    const mount=$('youtube-mount');if(mount.querySelector('iframe'))return;
    const f=create('iframe');f.title='Videos de Eskrotos en YouTube';f.className='embed-frame';
    const url=new URL('https://www.youtube.com/embed/videoseries');url.searchParams.set('list',C.youtubePlaylist);url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',location.origin);
    f.src=url.href;f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';f.loading='lazy';mount.replaceChildren(f);
  }
  function retryEmbed(mount,label,load){
    const p=create('p'),button=create('button');p.className='muted small';p.textContent='El embed no está disponible. Podés usar el enlace al perfil.';button.className='button';button.textContent=label;button.addEventListener('click',load,{once:true});mount.replaceChildren(p,button);
  }
  async function loadTikTok(){
    const mount=$('tiktok-mount'),profile=socialURL('tiktok',socials.tiktok);
    const quote=create('blockquote'),section=create('section'),link=create('a');quote.className='tiktok-embed';quote.cite=profile;quote.dataset.uniqueId=socials.tiktok;quote.dataset.embedType='creator';link.href=profile;link.target='_blank';link.rel='noopener noreferrer';link.textContent='@'+socials.tiktok;section.append(link);quote.append(section);mount.replaceChildren(quote);
    try{await script('https://www.tiktok.com/embed.js');}
    catch{retryEmbed(mount,'Reintentar TikTok',loadTikTok);}
  }
  async function loadX(){
    const mount=$('x-mount'),a=create('a');a.href=socialURL('x',socials.x)+'?ref_src=twsrc%5Etfw';a.className='twitter-follow-button';a.dataset.showCount='false';a.target='_blank';a.rel='noopener noreferrer';a.textContent='Follow @'+socials.x;mount.replaceChildren(a);
    try{
      await script('https://platform.x.com/widgets.js');
      if(window.twttr?.widgets?.load)window.twttr.widgets.load(mount);
      else if(window.twttr?.ready)window.twttr.ready(api=>api.widgets?.load?.(mount));
    }catch{/* El enlace alternativo ya es funcional. */}
  }
  function lazyEmbeds(){
    const pairs=[[$('youtube-card'),loadYouTube],[$('tiktok-card'),loadTikTok],[$('x-card'),loadX]];
    if(!('IntersectionObserver' in window)){for(const [,load] of pairs)load();return;}
    const callbacks=new Map(pairs);
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);callbacks.get(entry.target)?.();}
    },{rootMargin:'200px 0px'});
    for(const [el] of pairs)observer.observe(el);
  }

  /* Reproductor integrado de clips y VODs públicos. */
  const dialog=$('player-dialog'),mount=$('video-mount');
  let engine=null,video=null,mediaGeneration=0,mediaTimer=null,focused=null,fitFrame=0,mediaRatio=16/9,sourceLookup=null;
  const frameMargin=()=>Math.min(window.innerWidth,window.innerHeight)<500?8:12;
  function clearMedia(){
    clearTimeout(mediaTimer);mediaTimer=null;
    if(video){const old=video;video=null;old.remove();old.pause();old.removeAttribute('src');old.load();}
    if(engine){const old=engine;engine=null;old.destroy();}
    mount.replaceChildren();
  }
  function fitPlayer(){
    if(!modalActive||!dialog.open)return;
    const viewport=window.visualViewport;
    const vw=Math.floor(viewport?.width||document.documentElement.clientWidth);
    const vh=Math.floor(viewport?.height||document.documentElement.clientHeight);
    const margin=frameMargin(),maxW=Math.max(1,Math.min(1120,vw-margin*2)),maxH=Math.max(1,vh-margin*2);
    const head=dialog.querySelector('.dialog-head'),foot=dialog.querySelector('.dialog-bottom');
    const ratio=Math.max(.15,Math.min(6,mediaRatio||16/9));
    const cs=getComputedStyle(dialog),px=value=>parseFloat(value)||0;
    const chromeX=px(cs.paddingLeft)+px(cs.paddingRight)+px(cs.borderLeftWidth)+px(cs.borderRightWidth);
    const chromeY=px(cs.paddingTop)+px(cs.paddingBottom)+px(cs.borderTopWidth)+px(cs.borderBottomWidth)+px(cs.rowGap)*2;
    const minW=Math.min(maxW,320);
    const measure=()=>Math.max(1,maxH-chromeY-head.getBoundingClientRect().height-foot.getBoundingClientRect().height);
    dialog.style.width=maxW+'px';
    dialog.style.maxHeight=maxH+'px';
    for(let pass=0;pass<3;pass++){
      const target=Math.max(minW,Math.min(maxW,measure()*ratio+chromeX));
      const current=dialog.getBoundingClientRect().width;
      if(Math.abs(target-current)<1)break;
      dialog.style.width=Math.floor(target)+'px';
    }
    const inner=Math.max(1,dialog.getBoundingClientRect().width-chromeX);
    const height=Math.max(1,Math.min(measure(),inner/ratio));
    mount.style.width=Math.floor(Math.min(inner,height*ratio))+'px';
    mount.style.height=Math.floor(height)+'px';
  }
  function queueFit(){
    if(!modalActive||fitFrame)return;
    fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitPlayer();});
  }
  function playerStatus(text){$('player-status').textContent=text;queueFit();}
  window.addEventListener('resize',queueFit,{passive:true});
  window.visualViewport?.addEventListener('resize',queueFit,{passive:true});
  function pauseOtherEmbeds(){
    const yt=$('youtube-mount').querySelector('iframe');
    if(yt?.contentWindow){try{yt.contentWindow.postMessage(JSON.stringify({event:'command',func:'pauseVideo',args:[]}), 'https://www.youtube.com');}catch{}}
  }
  function openMedia(title,sourcesOrResolver,link,credit='Video de Eskrotos'){
    sourceLookup?.abort();sourceLookup=null;
    let sources=Array.isArray(sourcesOrResolver)?sourcesOrResolver:[];
    focused=document.activeElement;modalActive=true;mediaRatio=16/9;renderLiveStage();pauseOtherEmbeds();
    $('player-title').textContent=title;$('player-link').href=D.https(link)||C.channelURL;
    if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
    document.body.style.overflow='hidden';
    const session=++mediaGeneration;clearMedia();playerStatus('Cargando video…');
    function attempt(index){
      if(session!==mediaGeneration||!modalActive)return;
      clearMedia();
      if(index>=sources.length){mount.append(placeholder('Video no disponible','Probá abrirlo en Kick.'));playerStatus('No se pudo reproducir este video.');return;}
      const source=sources[index],v=create('video');video=v;v.controls=true;v.playsInline=true;v.preload='auto';mount.append(v);queueFit();
      let failed=false,playAttempted=false;
      const active=()=>session===mediaGeneration&&video===v&&modalActive&&!failed;
      const fail=()=>{if(!active())return;failed=true;playerStatus('Probando una fuente alternativa…');attempt(index+1);};
      async function play(){
        if(!active()||playAttempted)return;playAttempted=true;
        try{await v.play();}catch(err){
          if(!active())return;
          if(err.name==='NotAllowedError'){
            v.muted=true;
            try{await v.play();}catch{if(active())playerStatus('Pulsá reproducir para comenzar.');}
          }else if(err.name==='NotSupportedError')fail();
          else if(active())playerStatus('Pulsá reproducir para comenzar.');
        }
      }
      const updateAspect=()=>{if(!active()||!v.videoWidth||!v.videoHeight)return;mediaRatio=v.videoWidth/v.videoHeight;queueFit();};
      v.addEventListener('loadedmetadata',updateAspect);v.addEventListener('resize',updateAspect);
      v.addEventListener('canplay',()=>{if(!active())return;clearTimeout(mediaTimer);play();});
      v.addEventListener('playing',()=>{if(!active())return;clearTimeout(mediaTimer);playerStatus(credit+(v.muted?' · Sin sonido':''));});
      v.addEventListener('volumechange',()=>{if(active()&&!v.paused)playerStatus(credit+(v.muted?' · Sin sonido':''));});
      v.addEventListener('error',fail);
      v.addEventListener('ended',()=>{if(active())playerStatus(credit+' · Finalizado');});
      mediaTimer=setTimeout(fail,22000);
      if(source.mode==='file'||source.mode==='native'){
        if(source.mode==='native'&&!v.canPlayType('application/vnd.apple.mpegurl')){fail();return;}
        v.src=source.url;play();return;
      }
      script(C.hlsURL).then(()=>{
        if(!active())return;
        if(!window.Hls?.isSupported()){fail();return;}
        const hls=new window.Hls();engine=hls;
        hls.on(window.Hls.Events.ERROR,(_,data)=>{if(data.fatal&&active())fail();});
        hls.on(window.Hls.Events.MEDIA_ATTACHED,()=>{if(active())hls.loadSource(source.url);});
        hls.on(window.Hls.Events.MANIFEST_PARSED,()=>{if(active())play();});
        hls.attachMedia(v);
      }).catch(fail);
    }
    if(typeof sourcesOrResolver!=='function'){attempt(0);return;}
    // The same generation guard used by the player also protects late
    // detail requests when the viewer closes or changes the selection.
    const ctl=new AbortController();sourceLookup=ctl;
    mount.append(placeholder('Cargando emisión…','Consultando la grabación pública en Kick.'));queueFit();
    Promise.resolve().then(()=>sourcesOrResolver(ctl.signal)).then(result=>{
      if(ctl.signal.aborted||session!==mediaGeneration||!modalActive)return;
      sources=Array.isArray(result)?result:[];attempt(0);
    }).catch(()=>{
      if(!ctl.signal.aborted&&session===mediaGeneration&&modalActive){sources=[];attempt(0);}
    }).finally(()=>{if(sourceLookup===ctl)sourceLookup=null;});
  }
  function finishMedia(){
    if(!modalActive)return;modalActive=false;++mediaGeneration;sourceLookup?.abort();sourceLookup=null;cancelAnimationFrame(fitFrame);fitFrame=0;clearMedia();mount.style.removeProperty('width');mount.style.removeProperty('height');dialog.style.removeProperty('width');dialog.style.removeProperty('max-height');document.body.style.overflow='';renderLiveStage();focused?.focus?.();
  }
  function closeMedia(){if(typeof dialog.close==='function')dialog.close();else{dialog.removeAttribute('open');finishMedia();}}
  $('player-close').addEventListener('click',closeMedia);
  dialog.addEventListener('close',finishMedia);
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeMedia();});

  /* Actualizaciones independientes, con pausa cuando la pestaña queda oculta. */
  const tasks=[];
  function task({load,render,interval,statusId,onError,emptyId,errorText}){
    const t={load,render,interval,statusId,onError,emptyId,errorText,hasData:false,busy:false,failures:0,next:0,timer:null,promise:null};
    function schedule(){
      clearTimeout(t.timer);if(document.hidden)return;
      t.timer=setTimeout(refresh,Math.max(0,t.next-Date.now()));
    }
    function refresh(){
      if(t.busy)return t.promise;
      if(document.hidden){clearTimeout(t.timer);return Promise.resolve();}
      clearTimeout(t.timer);t.busy=true;
      t.promise=Promise.resolve().then(t.load).then(data=>{
        t.render(data);t.hasData=true;t.failures=0;status(t.statusId,t.statusId==='channel-status'?'Última consulta: '+new Date().toLocaleTimeString('es-UY',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'');
      }).catch(()=>{
        t.failures++;
        if(t.onError)t.onError(t.hasData);
        if(!t.hasData&&t.emptyId)message($(t.emptyId),t.errorText||'Contenido no disponible por el momento.');
        status(t.statusId,t.hasData?'No se pudo actualizar; se conserva el último resultado.':'No se pudo consultar la información.',true);
      }).finally(()=>{
        t.busy=false;t.next=Date.now()+Math.min(t.interval*Math.pow(2,Math.min(t.failures,3)),Math.max(t.interval,15*60000));schedule();
      });
      return t.promise;
    }
    t.refresh=refresh;t.schedule=schedule;tasks.push(t);return t;
  }
  const channelTask=task({load:D.channel,render:renderChannel,interval:10000,statusId:'channel-status',onError:channelError});
  task({load:D.clips,render:renderClips,interval:15*60000,statusId:'clips-status',emptyId:'clips-list',errorText:'No se pudieron cargar los clips.'});
  task({load:D.vods,render:renderVods,interval:15*60000,statusId:'vods-status',emptyId:'vods-list',errorText:'No se pudieron cargar los VODs.'});
  task({load:D.rankings,render:renderRankings,interval:15*60000,statusId:'rank-status',emptyId:'ranking-list',errorText:'No se pudo consultar el ranking.'});
  task({load:D.discord,render:renderDiscord,interval:5*60000,statusId:'discord-status'});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){for(const t of tasks)clearTimeout(t.timer);return;}
    for(const t of tasks){if(t===channelTask||t.next<=Date.now())t.refresh();else t.schedule();}
  });
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const started=performance.now();
  const initial=Promise.allSettled(tasks.map(t=>t.refresh()));
  Promise.race([initial,sleep(2450)]).then(async()=>{
    await sleep(Math.max(0,900-(performance.now()-started)));
    document.documentElement.classList.add('revealing');
    await sleep(350);document.documentElement.classList.remove('loading','revealing');
    lazyEmbeds();
  });
})();