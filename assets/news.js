/* News: Discord Markdown is rendered with safe DOM operations, not HTML. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),el=tag=>document.createElement(tag),txt=v=>document.createTextNode(v);
  const str=v=>typeof v==='string'?v:'',arr=v=>Array.isArray(v)?v:[];
  const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
  const styles={t:{timeStyle:'short'},T:{timeStyle:'medium'},d:{dateStyle:'short'},D:{dateStyle:'long'},f:{dateStyle:'long',timeStyle:'short'},F:{dateStyle:'full',timeStyle:'short'},s:{dateStyle:'short',timeStyle:'short'},S:{dateStyle:'short',timeStyle:'medium'}};
  const formatters=Object.fromEntries(Object.entries(styles).map(([k,v])=>[k,new Intl.DateTimeFormat('es-UY',v)]));
  const relative=new Intl.RelativeTimeFormat('es-UY',{numeric:'always'});
  function relativeTime(seconds,now=Date.now()){
    const delta=seconds-now/1000;
    const units=[[31557600,'year'],[2629800,'month'],[604800,'week'],[86400,'day'],[3600,'hour'],[60,'minute'],[1,'second']];
    const [size,unit]=units.find(([size])=>Math.abs(delta)>=size)||units[units.length-1];
    return relative.format(Math.round(delta/size),unit);
  }
  function timestamp(seconds,style='f'){
    const d=new Date(seconds*1000);
    if(!Number.isFinite(d.getTime()))return txt(String(seconds));
    const node=el('time');node.dateTime=d.toISOString();node.title=formatters.F.format(d);
    if(style==='R'){node.dataset.relative=String(seconds);node.textContent=relativeTime(seconds);}
    else node.textContent=(formatters[style]||formatters.f).format(d);
    return node;
  }
  function safeURL(v,httpsOnly=false){
    if(typeof v!=='string'||v.length>4096)return null;
    try{const u=new URL(v);return (u.protocol==='https:'||(!httpsOnly&&u.protocol==='http:'))&&!u.username&&!u.password?u.href:null;}catch{return null;}
  }
  function mediaURL(v){
    const url=safeURL(v,true);if(!url)return null;
    const u=new URL(url);
    return !u.port&&['cdn.discordapp.com','media.discordapp.net','cdn.discordapp.net'].includes(u.hostname)&&/^\/attachments\/\d+\/\d+\//.test(u.pathname)?url:null;
  }
  function originalURL(v){
    const url=safeURL(v,true);if(!url)return null;
    const u=new URL(url);return !u.port&&u.hostname==='discord.com'&&/^\/channels\/\d+\/\d+\/\d+$/.test(u.pathname)?url:null;
  }
  function link(label,url,cls){
    const a=el('a');a.href=url;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
    if(cls)a.className=cls;return a;
  }
  function splitAnnouncement(item){
    const lines=str(item.body).replace(/\r\n?/g,'\n').split('\n');
    while(lines.length&&!lines[0].trim())lines.shift();
    const headline=(lines.shift()||'').trim().replace(/^#{1,6}\s+/,'');
    return {title:headline||str(arr(item.embeds).find(e=>str(e?.title))?.title)||'Anuncio de la comunidad',body:lines.join('\n').trim()};
  }
  function inline(parent,value,depth=0){
    const source=str(value);
    if(depth>=4){parent.append(txt(source));return;}
    const pattern=/\\[\\*_~|\x60\[\]<>]|\x60[^\x60\n]{1,500}\x60|\|\|[^|\n]{1,500}\|\||\[[^\]\n]{1,300}\]\(https?:\/\/(?:[^\s()]|\([^()\s]*\))+\)|<https?:\/\/[^>\s]+>|https?:\/\/[^\s<>()]+|<t:-?\d{1,12}(?::[tTdDfFsSR])?>|\*\*[^*\n]{1,1000}\*\*|__[^_\n]{1,1000}__|~~[^~\n]{1,1000}~~|\*[^*\n]{1,1000}\*|_[^_\n]{1,1000}_/g;
    let cursor=0;
    for(const match of source.matchAll(pattern)){
      parent.append(txt(source.slice(cursor,match.index)));
      const token=match[0];let node=null,inner='',tag='';
      cursor=match.index+token.length;
      if(token[0]==='\\'){parent.append(txt(token.slice(1)));continue;}
      if(token.charCodeAt(0)===96){node=el('code');node.textContent=token.slice(1,-1);}
      else if(token.startsWith('||')){
        const reveal=el('button');node=reveal;reveal.type='button';reveal.className='news-spoiler';
        reveal.textContent=token.slice(2,-2);reveal.setAttribute('aria-expanded','false');reveal.setAttribute('aria-label','Mostrar spoiler');
        reveal.addEventListener('click',()=>{const open=reveal.getAttribute('aria-expanded')!=='true';reveal.setAttribute('aria-expanded',String(open));reveal.setAttribute('aria-label',open?'Ocultar spoiler':'Mostrar spoiler');});
      }else if(token.startsWith('**')){tag='strong';inner=token.slice(2,-2);}
      else if(token.startsWith('__')){tag='u';inner=token.slice(2,-2);}
      else if(token.startsWith('~~')){tag='s';inner=token.slice(2,-2);}
      else if(token.startsWith('*')||token.startsWith('_')){tag='em';inner=token.slice(1,-1);}
      else if(token.startsWith('<t:')){
        const t=token.match(/^<t:(-?\d+)(?::([tTdDfFsSR]))?>$/);
        node=timestamp(Number(t[1]),t[2]||'f');
      }else{
        let url=token,label=token,suffix='';
        const masked=token.match(/^\[([^\]]+)\]\((https?:\/\/.+)\)$/);
        if(masked){label=masked[1];url=masked[2];}
        else if(token.startsWith('<')){url=label=token.slice(1,-1);}
        else{const tail=url.match(/[.,!?;:]+$/);if(tail){suffix=tail[0];url=label=url.slice(0,-suffix.length);}}
        const safe=safeURL(url);
        if(safe){node=link(label,safe);node.title=new URL(safe).hostname;if(suffix){parent.append(node,txt(suffix));continue;}}
      }
      if(tag){node=el(tag);inline(node,inner,depth+1);}
      parent.append(node||txt(token));
    }
    parent.append(txt(source.slice(cursor)));
  }
  function markdown(container,source){
    const lines=str(source).replace(/\r\n?/g,'\n').split('\n');let paragraph=[],list=null;
    const flush=()=>{if(!paragraph.length)return;const p=el('p');inline(p,paragraph.join('\n'));container.append(p);paragraph=[];};
    for(let i=0;i<lines.length;i++){
      const line=lines[i];
      if(/^ {0,3}\x60\x60\x60/.test(line)){
        flush();list=null;const body=[];
        while(++i<lines.length&&!/^ {0,3}\x60\x60\x60/.test(lines[i]))body.push(lines[i]);
        const pre=el('pre'),code=el('code');code.textContent=body.join('\n');pre.append(code);container.append(pre);continue;
      }
      if(!line.trim()){flush();list=null;continue;}
      const heading=line.match(/^ {0,3}(#{1,3})\s+(.+)$/);
      if(heading){flush();list=null;const h=el('h4');inline(h,heading[2]);container.append(h);continue;}
      const bullet=line.match(/^\s*([-*+]|\d+[.)])\s+(.+)$/);
      if(bullet){
        flush();const tag=/^\d/.test(bullet[1])?'ol':'ul';
        if(!list||list.tagName.toLowerCase()!==tag){list=el(tag);container.append(list);}
        const li=el('li');inline(li,bullet[2]);list.append(li);continue;
      }
      const quote=line.match(/^>{1,3}\s?(.*)$/);
      if(quote){flush();list=null;const q=el('blockquote');inline(q,quote[1]);container.append(q);continue;}
      list=null;paragraph.push(line);
    }
    flush();
  }
  function renderEmbed(item){
    if(!item||typeof item!=='object')return null;
    const box=el('div');box.className='news-embed';
    const url=safeURL(item.url);
    if(str(item.title)){const h=el('h4');if(url)h.append(link(item.title,url));else inline(h,item.title);box.append(h);}
    else if(url)box.append(link(url,url));
    if(str(item.description)){const p=el('p');inline(p,item.description);box.append(p);}
    if(arr(item.fields).length){
      const dl=el('dl');for(const field of arr(item.fields)){const dt=el('dt'),dd=el('dd');inline(dt,str(field?.name));inline(dd,str(field?.value));dl.append(dt,dd);}box.append(dl);
    }
    return box.childNodes.length?box:null;
  }
  function renderArticle(item){
    const article=el('article');article.className='news-article';
    const meta=el('div');meta.className='news-date';
    const stamp=el('time');stamp.dateTime=item.published;stamp.textContent=formatters.f.format(new Date(item.published));meta.append(stamp);
    if(item.pinned){const pin=el('span');pin.className='news-pin';pin.textContent='Destacada';meta.append(pin);}
    if(validDate(item.edited)){const edited=el('span');edited.textContent='Editada';edited.title=formatters.f.format(new Date(item.edited));meta.append(edited);}
    article.append(meta);
    const parts=splitAnnouncement(item),headline=el('h3');headline.className='news-headline';inline(headline,parts.title);article.append(headline);
    if(parts.body){const body=el('div');body.className='news-body';markdown(body,parts.body);article.append(body);}
    for(const e of arr(item.embeds)){const box=renderEmbed(e);if(box)article.append(box);}
    const media=el('div');media.className='news-media';
    for(const a of arr(item.attachments)){
      const url=mediaURL(a?.url);if(!url)continue;
      const filename=str(a.filename)||'Archivo adjunto',spoiler=/^SPOILER_/i.test(filename);
      const file=link((spoiler?'Abrir adjunto con spoiler: ':'Abrir adjunto: ')+filename,url,'news-file');
      if(!spoiler&&a.image===true&&/\.(?:png|jpe?g|gif|webp|avif)$/i.test(filename)){
        const figure=el('figure'),imageLink=link('',url,'news-picture'),img=el('img');
        img.alt=str(a.description)||filename;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
        img.addEventListener('error',()=>figure.remove(),{once:true});img.src=url;imageLink.append(img);figure.append(imageLink);
        if(str(a.description)){const caption=el('figcaption');caption.textContent=a.description;figure.append(caption);}
        media.append(figure);
      }else if(!spoiler&&a.video===true&&/\.(?:mp4|webm)$/i.test(filename)){
        const figure=el('figure'),video=el('video');
        video.controls=true;video.preload='none';video.playsInline=true;video.hidden=true;
        const load=el('button');load.className='button';load.type='button';load.textContent='Cargar video';
        load.addEventListener('click',()=>{video.src=url;video.hidden=false;load.remove();},{once:true});
        figure.append(load,video);if(str(a.description)){const caption=el('figcaption');caption.textContent=a.description;figure.append(caption);}
        media.append(figure);
      }
      media.append(file);
    }
    if(media.childNodes.length)article.append(media);
    const url=originalURL(item.url);
    if(url)article.append(link('Ver anuncio original en Discord ↗',url,'news-original'));
    return article;
  }
  let endpoint=null,rows=[],signature='',shown=12,busy=false,timer=null,configured=false;
  const interval=60000;
  function showRows(){
    const pinned=rows.filter(m=>m.pinned),recent=rows.filter(m=>!m.pinned);
    $('news-featured').replaceChildren(...pinned.map(renderArticle));
    $('news-recent').replaceChildren(...recent.slice(0,shown).map(renderArticle));
    $('news-featured-section').hidden=!pinned.length;
    $('news-recent-section').hidden=!recent.length;
    $('news-more').hidden=shown>=recent.length;
    $('news-count').textContent='Mostrando '+Math.min(shown,recent.length)+' de '+recent.length+' anuncios recientes.';
  }
  function updateRelative(){if(!document.hidden)for(const node of document.querySelectorAll('.news-page time[data-relative]'))node.textContent=relativeTime(Number(node.dataset.relative));}
  function state(message){$('news-status').hidden=!message;$('news-status').textContent=message;}
  function clear(message){rows=[];signature='';showRows();$('news-updated').hidden=true;state(message);}
  function schedule(){clearTimeout(timer);if(configured&&!document.hidden)timer=setTimeout(refresh,interval);}
  async function refresh(){
    if(busy||!configured||document.hidden)return;
    busy=true;$('news-refresh').disabled=true;clearTimeout(timer);
    const ctl=new AbortController(),deadline=setTimeout(()=>ctl.abort(),20000);
    try{
      const r=await fetch(endpoint,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:ctl.signal});
      const data=await r.json().catch(()=>null);
      if(data?.code==='NEWS_DISABLED'||r.status===404){clear('La sección de noticias estará disponible próximamente.');return;}
      if(!r.ok||data?.ok!==true||!Array.isArray(data.messages)||!validDate(data.updated_at))throw Error('Feed unavailable');
      const next=data.messages.filter(m=>m&&typeof m.id==='string'&&validDate(m.published)&&originalURL(m.url)).sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
      const key=JSON.stringify(next);
      if(key!==signature){rows=next;signature=key;showRows();}
      $('news-updated').textContent='Última actualización: '+formatters.t.format(new Date(data.updated_at))+' (hora local)';
      $('news-updated').hidden=false;updateRelative();
      state(rows.length?'':'Todavía no hay anuncios publicados.');
    }catch{
      // Avoid showing possibly removed content after failed refresh.
      clear('No se pudieron consultar las noticias. Intentá nuevamente más tarde.');
    }finally{clearTimeout(deadline);busy=false;$('news-refresh').disabled=false;schedule();}
  }
  $('news-refresh').addEventListener('click',refresh);
  $('news-more').addEventListener('click',()=>{shown+=12;showRows();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else{updateRelative();refresh();}});
  setInterval(updateRelative,15000);
  async function init(){
    $('news-refresh').disabled=true;
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8000);
    try{
      const r=await fetch('./data/news.json',{cache:'no-store',signal:ctl.signal});
      if(!r.ok)throw Error('Config');
      const config=await r.json();endpoint=safeURL(config.endpoint,true);
      if(config.schema_version!==1||!endpoint||new URL(endpoint).pathname!=='/news'||new URL(endpoint).search)throw Error('Config');
      configured=true;$('news-refresh').disabled=false;refresh();
    }catch{clear('La sección de noticias estará disponible próximamente.');}
    finally{clearTimeout(timer);}
  }
  init();
})();