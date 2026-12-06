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
  let channelNames=Object.create(null);
  function channelMention(key){
    const entry=channelNames[key],label='#'+(str(entry?.name)||'canal');
    const safe=safeURL(entry?.url,true);
    if(safe){
      const u=new URL(safe);
      if(u.hostname==='discord.com'&&!u.port&&!u.search&&!u.hash&&new RegExp('^/channels/\\d{17,20}/'+key+'$').test(u.pathname))return link(label,safe,'news-channel');
    }
    return txt(label);
  }
  function splitAnnouncement(item){
    const lines=str(item.body).replace(/\r\n?/g,'\n').split('\n');
    while(lines.length&&!lines[0].trim())lines.shift();
    const first=(lines.shift()||'').trim();
    const headline=first.replace(/^#{1,6}\s+/,'');
    const fallback=str(arr(item.embeds).find(e=>str(e?.title))?.title)||'Anuncio de la comunidad';
    // A message consisting of one long paragraph is not a giant headline.
    // Preserve the entire original paragraph in the full article.
    if(Array.from(headline).length>180)return {title:fallback,body:[first,...lines].join('\n').trim()};
    return {title:headline||fallback,body:lines.join('\n').trim()};
  }
  function inline(parent,value,depth=0){
    const source=str(value);
    if(depth>=4){parent.append(txt(source));return;}
    const pattern=/\\[\\*_~|\x60\[\]<>]|\x60[^\x60\n]{1,500}\x60|\|\|[^|\n]{1,500}\|\||\[[^\]\n]{1,300}\]\(https?:\/\/(?:[^\s()]|\([^()\s]*\))+\)|<https?:\/\/[^>\s]+>|https?:\/\/[^\s<>()]+|<#\d{17,20}>|<t:-?\d{1,12}(?::[tTdDfFsSR])?>|\*\*[^*\n]{1,1000}\*\*|__[^_\n]{1,1000}__|~~[^~\n]{1,1000}~~|\*[^*\n]{1,1000}\*|_[^_\n]{1,1000}_/g;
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
      else if(token.startsWith('<#')){node=channelMention(token.slice(2,-1));}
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
  function dateMeta(item,pinned=false){
    const meta=el('div');meta.className='news-date';
    const stamp=el('time');stamp.dateTime=item.published;stamp.textContent=formatters.f.format(new Date(item.published));meta.append(stamp);
    if(pinned){const pin=el('span');pin.className='news-pin';pin.textContent='Destacada';meta.append(pin);}
    if(validDate(item.edited)){const edited=el('span');edited.textContent='Editada';edited.title=formatters.f.format(new Date(item.edited));meta.append(edited);}
    return meta;
  }
  function appendContent(container,item,bodyText,sourceLabel='Ver anuncio original en Discord ↗'){
    if(bodyText){const body=el('div');body.className='news-body';markdown(body,bodyText);container.append(body);}
    for(const e of arr(item.embeds)){const box=renderEmbed(e);if(box)container.append(box);}
    const media=el('div');media.className='news-media';
    for(const a of arr(item.attachments)){
      const url=mediaURL(a?.url);if(!url)continue;
      const filename=str(a.filename)||'Archivo adjunto',spoiler=/^SPOILER_/i.test(filename);
      const file=link((spoiler?'Abrir adjunto con spoiler: ':'Abrir adjunto: ')+filename,url,'news-file');
      if(!spoiler&&a.image===true&&/\.(?:png|jpe?g|gif|webp|avif)$/i.test(filename)){
        const figure=el('figure'),imageLink=link('',url,'news-picture'),img=el('img');
        img.alt=str(a.description)||filename;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
        img.addEventListener('error',()=>figure.remove(),{once:true});img.src=url;imageLink.append(img);figure.append(imageLink);
        if(str(a.description)){const caption=el('figcaption');inline(caption,a.description);figure.append(caption);}
        media.append(figure);
      }else if(!spoiler&&a.video===true&&/\.(?:mp4|webm)$/i.test(filename)){
        const figure=el('figure'),video=el('video');
        video.controls=true;video.preload='none';video.playsInline=true;video.hidden=true;
        const load=el('button');load.className='button';load.type='button';load.textContent='Cargar video';
        load.addEventListener('click',()=>{video.src=url;video.hidden=false;load.remove();},{once:true});
        figure.append(load,video);if(str(a.description)){const caption=el('figcaption');inline(caption,a.description);figure.append(caption);}
        media.append(figure);
      }
      media.append(file);
    }
    if(media.childNodes.length)container.append(media);
    for(const forwarded of arr(item.forwarded)){
      const block=el('section');block.className='news-forwarded';
      const label=el('p');label.className='news-part-label';label.textContent='↪ Mensaje reenviado';block.append(label);
      if(validDate(forwarded.published)){
        const time=el('p');time.className='news-context-note';time.textContent='Mensaje original del '+formatters.f.format(new Date(forwarded.published));block.append(time);
      }
      appendContent(block,{body:str(forwarded.body),attachments:arr(forwarded.attachments),embeds:arr(forwarded.embeds)},str(forwarded.body));
      container.append(block);
    }
    const url=originalURL(item.url);
    if(url)container.append(link(sourceLabel,url,'news-original'));
  }
  const TEASER_LIMIT=400;
  const lengthOf=v=>Array.from(str(v)).length;
  function messageText(item,body=str(item.body)){
    return [body,...arr(item.embeds).flatMap(e=>[str(e?.title),str(e?.description),...arr(e?.fields).flatMap(f=>[str(f?.name),str(f?.value)])]),
      ...arr(item.attachments).map(a=>str(a?.description)),...arr(item.forwarded).map(f=>messageText({body:f.body,attachments:f.attachments,embeds:f.embeds}))].filter(Boolean).join('\n\n');
  }
  function plain(value,block=false){
    // Do not reveal spoiler text in the plain-text teaser, including when
    // truncating near a spoiler marker. Full articles keep the old renderer.
    const safe=str(value).replace(/\|\|[\s\S]*?(?:\|\||$)/g,'[spoiler]');
    const node=el('div');if(block)markdown(node,safe);else inline(node,safe);
    return (block?Array.from(node.childNodes).map(n=>n.textContent).join('\n\n'):node.textContent).trim();
  }
  function excerpt(value,max){
    const chars=Array.from(str(value));if(max<=0)return '';
    if(chars.length<=max)return value;
    // Reserve one visible character for the ellipsis; avoid split surrogates.
    const cut=chars.slice(0,Math.max(0,max-1)).join('').trimEnd();
    return cut+'…';
  }
  // Preserve channel links inside the same spoiler-safe teaser budget.
  function appendPreview(target,value,max,block=false){
    const safe=str(value).replace(/\|\|[\s\S]*?(?:\|\||$)/g,'[spoiler]');
    const holder=el('div');if(block)markdown(holder,safe);else inline(holder,safe);
    const segments=[];
    const visit=node=>{
      if(node.className==='news-channel'){segments.push({text:node.textContent,url:node.href});return;}
      if(node.nodeType===3){segments.push({text:node.textContent});return;}
      for(const child of node.childNodes)visit(child);
    };
    Array.from(holder.childNodes).forEach((node,i)=>{if(block&&i)segments.push({text:'\n\n'});visit(node);});
    while(segments.length){segments[0].text=segments[0].text.trimStart();if(segments[0].text)break;segments.shift();}
    while(segments.length){const last=segments.at(-1);last.text=last.text.trimEnd();if(last.text)break;segments.pop();}
    const total=segments.reduce((n,s)=>n+lengthOf(s.text),0),truncated=total>max;
    let remaining=Math.max(0,max-(truncated?1:0));
    for(const segment of segments){
      if(remaining<=0)break;
      const chars=Array.from(segment.text),value=chars.slice(0,remaining).join('');
      if(segment.url&&chars.length<=remaining)target.append(link(value,segment.url,'news-channel'));
      else if(segment.url)break;
      else target.append(txt(value));
      remaining-=lengthOf(value);
    }
    if(truncated&&max>0)target.append(txt('…'));
  }
  function groupNeedsPanel(group){
    return group.parts.length>0||lengthOf(messageText(group.root))>TEASER_LIMIT;
  }
  function articleHeadline(group,parts,preview=false){
    const h=el('h3');h.className='news-headline';
    if(preview)appendPreview(h,parts.title,Math.min(180,TEASER_LIMIT));
    else inline(h,parts.title);
    return h;
  }
  function addOrphanNote(container,group){
    if(group.orphan){const p=el('p');p.className='news-context-note';p.textContent='Respuesta a un anuncio original que ya no está disponible en esta edición.';container.append(p);}
  }
  function renderArticle(group){
    const item=group.root,article=el('article');article.className='news-article';article.dataset.articleId=group.id;
    const meta=dateMeta(item,group.pinned);article.append(meta);
    const parts=splitAnnouncement(item),needsPanel=groupNeedsPanel(group);
    const headline=articleHeadline(group,parts,needsPanel);article.append(headline);addOrphanNote(article,group);
    if(!needsPanel){appendContent(article,item,parts.body);return article;}
    const mainParts=group.parts.filter(p=>p.kind==='continuation');
    const source=[messageText(item,parts.body),...mainParts.map(p=>messageText(p.item))].filter(Boolean).join('\n\n');
    const available=Math.max(0,TEASER_LIMIT-lengthOf(headline.textContent));
    const p=el('p');p.className='news-teaser';appendPreview(p,source,available,true);
    if(p.textContent)article.append(p);
    const updates=group.parts.length-mainParts.length;
    if(mainParts.length||updates){
      const count=el('p');count.className='news-context-note';
      count.textContent=[mainParts.length?mainParts.length+(mainParts.length===1?' continuación':' continuaciones'):'',updates?updates+(updates===1?' ampliación':' ampliaciones'):''].filter(Boolean).join(' · ');
      article.append(count);
      const last=el('p');last.className='news-context-note';last.textContent='Última actualización: '+formatters.f.format(new Date(group.updated));article.append(last);
    }
    const button=el('button');button.className='button news-read-more';button.type='button';
    button.textContent='Ver noticia completa';button.dataset.openNews=group.id;button.setAttribute('aria-haspopup','dialog');
    button.addEventListener('click',()=>openArticle(group.id));article.append(button);
    return article;
  }
  function sectionHeading(label){
    const h=el('h4');h.className='news-section-title';h.textContent=label;return h;
  }
  function renderFull(group){
    const item=group.root,article=el('article');article.className='news-full-article';
    article.append(dateMeta(item,group.pinned));
    const parts=splitAnnouncement(item),headline=articleHeadline(group,parts);headline.id='news-dialog-title';article.append(headline);
    addOrphanNote(article,group);appendContent(article,item,parts.body);
    const continuations=group.parts.filter(p=>p.kind==='continuation');
    for(const part of continuations){
      const section=el('section');section.className='news-continuation';
      const label=el('span');label.className='news-part-label';label.textContent='Continuación';
      const meta=dateMeta(part.item);meta.prepend(label);section.append(meta);
      // Continuations retain the whole message, including its first line.
      appendContent(section,part.item,str(part.item.body),'Ver continuación en Discord ↗');article.append(section);
    }
    const updates=group.parts.filter(p=>p.kind==='reply');
    if(updates.length){
      const section=el('section');section.className='news-expansions';section.append(sectionHeading('Ampliaciones y actualizaciones'));
      for(const part of updates){
        const update=el('section');update.className='news-expansion';update.style.setProperty('--news-depth',String(Math.min(3,Math.max(0,part.depth-1))));
        const label=el('span');label.className='news-part-label';label.textContent='Ampliación';
        const meta=dateMeta(part.item);meta.prepend(label);update.append(meta);
        if(part.parent_kind!=='root'){
          const reply=el('p');reply.className='news-context-note';
          reply.textContent=(part.parent_kind==='continuation'?'En respuesta a la continuación del ':'En respuesta a la ampliación del ')+formatters.f.format(new Date(part.parent_published));
          update.append(reply);
        }
        appendContent(update,part.item,str(part.item.body),'Ver ampliación en Discord ↗');section.append(update);
      }
      article.append(section);
    }
    return article;
  }
  let endpoint=null,rows=[],articles=[],signature='',shown=12,busy=false,timer=null,configured=false;
  const interval=60000,dialog=$('news-dialog'),dialogBody=$('news-dialog-body');
  let openId=null,openSignature='';
  function disposeDialogMedia(){
    for(const video of dialogBody.querySelectorAll('video')){video.pause();video.removeAttribute('src');video.load();}
  }
  function renderOpenArticle(group,reset=false){
    const key=JSON.stringify([group,channelNames]);if(!reset&&key===openSignature)return;
    const scroll=reset?0:dialogBody.scrollTop;disposeDialogMedia();
    dialogBody.replaceChildren(renderFull(group));openSignature=key;dialogBody.scrollTop=scroll;
  }
  function openArticle(id){
    const group=articles.find(a=>a.id===id);if(!group)return;
    openId=id;renderOpenArticle(group,true);
    if(!dialog.open){dialog.showModal();document.body.classList.add('news-dialog-open');}
    $('news-dialog-close').focus();
  }
  function closeArticle(){if(dialog.open)dialog.close();}
  dialog.addEventListener('close',()=>{
    const last=openId;openId=null;openSignature='';disposeDialogMedia();dialogBody.replaceChildren();document.body.classList.remove('news-dialog-open');
    const button=Array.from(document.querySelectorAll('[data-open-news]')).find(b=>b.dataset.openNews===last);
    (button||$('news-refresh')).focus();
  });
  $('news-dialog-close').addEventListener('click',closeArticle);
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeArticle();
  });
  function showRows(){
    const pinned=articles.filter(m=>m.pinned),recent=articles.filter(m=>!m.pinned);
    $('news-featured').replaceChildren(...pinned.map(renderArticle));
    $('news-recent').replaceChildren(...recent.slice(0,shown).map(renderArticle));
    $('news-featured-section').hidden=!pinned.length;
    $('news-recent-section').hidden=!recent.length;
    $('news-more').hidden=shown>=recent.length;
    $('news-count').textContent='Mostrando '+Math.min(shown,recent.length)+' de '+recent.length+' noticias recientes.';
    if(openId){
      const current=articles.find(a=>a.id===openId);
      if(current)renderOpenArticle(current);else closeArticle();
    }
  }
  function updateRelative(){if(!document.hidden)for(const node of document.querySelectorAll('.news-page time[data-relative]'))node.textContent=relativeTime(Number(node.dataset.relative));}
  function state(message){$('news-status').hidden=!message;$('news-status').textContent=message;}
  function clear(message){rows=[];articles=[];channelNames=Object.create(null);signature='';showRows();$('news-updated').hidden=true;state(message);}
  function schedule(){clearTimeout(timer);if(configured&&!document.hidden)timer=setTimeout(refresh,interval);}
  async function refresh(){
    if(busy||!configured||document.hidden)return;
    busy=true;$('news-refresh').disabled=true;clearTimeout(timer);
    const ctl=new AbortController(),deadline=setTimeout(()=>ctl.abort(),30000);
    try{
      const r=await fetch(endpoint,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:ctl.signal});
      const data=await r.json().catch(()=>null);
      if(data?.code==='NEWS_DISABLED'||r.status===404){clear('La sección de noticias estará disponible próximamente.');return;}
      if(!r.ok||data?.ok!==true||!Array.isArray(data.messages)||!validDate(data.updated_at))throw Error('Feed unavailable');
      const next=data.messages.filter(m=>m&&typeof m.id==='string'&&validDate(m.published)&&originalURL(m.url)).sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
      // Old Worker responses still support individual article previews, but
      // cannot distinguish explicit replies from unrelated nearby messages.
      const grouped=data.schema_version===2;
      const names=data.channel_mentions&&typeof data.channel_mentions==='object'&&!Array.isArray(data.channel_mentions)?data.channel_mentions:{};
      const key=JSON.stringify([grouped,next,names]);
      if(key!==signature){channelNames=Object.assign(Object.create(null),names);rows=next;articles=window.NewsGroups.groupNews(next,{joinNearby:grouped});signature=key;showRows();}
      $('news-updated').textContent='Última actualización: '+formatters.t.format(new Date(data.updated_at))+' (hora local)';
      $('news-updated').hidden=false;updateRelative();
      state(articles.length?'':'Todavía no hay anuncios publicados.');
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