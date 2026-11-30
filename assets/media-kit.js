/* Render the manually maintained public JSON, without exposing private analytics. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),el=tag=>document.createElement(tag);
  const numeric=new Intl.NumberFormat('es-UY',{maximumFractionDigits:2});
  const dates=new Intl.DateTimeFormat('es-UY',{dateStyle:'medium',timeZone:'UTC'});
  const definitions={
    kick:{
      followers:['Seguidores'],average_viewers:['Espectadores promedio'],peak_viewers:['Pico de espectadores'],
      unique_viewers:['Espectadores únicos'],live_views:['Visualizaciones de directos'],
      hours_streamed:['Horas emitidas',' h'],hours_watched:['Horas vistas',' h'],active_subscriptions:['Suscripciones activas']
    },
    youtube:{
      subscribers:['Suscriptores'],total_views:['Visualizaciones totales'],period_views:['Visualizaciones del período'],
      average_views_per_video:['Promedio de vistas por video'],unique_viewers:['Espectadores únicos'],
      watch_hours:['Horas de reproducción',' h'],impressions:['Impresiones'],click_through_rate:['Tasa de clics',' %']
    }
  };
  const text=v=>typeof v==='string'?v.trim():'';
  function safeURL(v){
    try{const url=new URL(v);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
  }
  function number(v){
    if(typeof v!=='number'||!Number.isFinite(v)||v<0)return null;
    return v;
  }
  function date(v){
    if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';
    const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)return '';
    return dates.format(d);
  }
  function optional(id,value){const target=$(id);target.textContent=text(value);target.hidden=!target.textContent;return !target.hidden;}
  function message(target,value){const p=el('p');p.className='state-message';p.textContent=value;target.replaceChildren(p);}
  function period(p){
    const from=date(p?.from),to=date(p?.to);
    return from&&to?'Período: '+from+' – '+to:from?'Desde: '+from:to?'Hasta: '+to:'Período todavía no indicado';
  }
  function renderPlatform(key,data){
    const grid=$('kit-'+key+'-metrics');grid.replaceChildren();
    $('kit-'+key+'-period').textContent=period(data?.period);
    const link=safeURL(data?.url);if(link)$('kit-'+key+'-link').href=link;
    optional('kit-'+key+'-source',text(data?.source)?'Fuente: '+text(data.source):'');
    for(const [field,[label,suffix='']] of Object.entries(definitions[key])){
      const v=number(data?.metrics?.[field]);if(v===null||(field==='click_through_rate'&&v>100))continue;
      const item=el('div'),value=el('div'),caption=el('div');item.className='kit-metric';value.className='kit-value';caption.className='kit-metric-label';
      value.textContent=numeric.format(v)+suffix;caption.textContent=label;item.append(value,caption);grid.append(item);
    }
    if(!grid.children.length)message(grid,'Estadísticas pendientes de publicación.');
  }
  function renderAudience(data){
    const hasDescription=optional('kit-audience-description',data?.description);
    const group=$('kit-audience-groups');group.replaceChildren();
    for(const [key,title] of [['countries','Países'],['age_groups','Edades']]){
      const entries=(Array.isArray(data?.[key])?data[key]:[]).filter(item=>text(item?.label)&&number(item?.percentage)!==null&&item.percentage<=100);
      if(!entries.length)continue;
      const block=el('div'),heading=el('h3');block.className='kit-audience-block';heading.textContent=title;block.append(heading);
      for(const item of entries){
        const row=el('div'),label=el('div'),name=el('span'),percent=el('strong'),track=el('div'),fill=el('div');
        row.className='kit-audience-row';label.className='kit-audience-label';name.textContent=text(item.label);percent.textContent=numeric.format(item.percentage)+' %';
        track.className='kit-audience-track';track.setAttribute('aria-hidden','true');fill.className='kit-audience-fill';fill.style.width=item.percentage+'%';
        label.append(name,percent);track.append(fill);row.append(label,track);block.append(row);
      }
      group.append(block);
    }
    $('kit-audience').hidden=!hasDescription&&!group.children.length;
  }
  function renderCollaborations(data){
    const hasDescription=optional('kit-collaboration-description',data?.description),group=$('kit-formats');group.replaceChildren();
    for(const format of (Array.isArray(data?.formats)?data.formats:[]).map(text).filter(Boolean)){
      const item=el('span');item.className='kit-format';item.textContent=format;group.append(item);
    }
    $('kit-collaborations').hidden=!hasDescription&&!group.children.length;
  }
  function renderContact(data){
    const hasDescription=optional('kit-contact-description',data?.description),group=$('kit-contact-links');group.replaceChildren();
    const email=text(data?.email);
    if(/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)){
      const a=el('a');a.className='button';a.href='mailto:'+email;a.textContent=email;group.append(a);
    }
    const url=safeURL(data?.website);
    if(url){const a=el('a');a.className='button';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Contacto / sitio web ↗';group.append(a);}
    $('kit-contact').hidden=!hasDescription&&!group.children.length;
  }
  $('kit-print').addEventListener('click',()=>window.print());
  async function load(){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const r=await fetch('./data/media-kit.json',{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!r.ok)throw Error('HTTP '+r.status);
      const data=await r.json();if(data?.schema_version!==1)throw Error('Formato de Media Kit incompatible');
      if(text(data.creator?.tagline))$('kit-tagline').textContent=text(data.creator.tagline);
      if(text(data.creator?.description))$('kit-description').textContent=text(data.creator.description);
      const updated=date(data.updated_at);optional('kit-updated',updated?'Actualizado: '+updated:'');
      renderPlatform('kick',data.platforms?.kick);renderPlatform('youtube',data.platforms?.youtube);
      renderAudience(data.audience);renderCollaborations(data.collaborations);renderContact(data.contact);
      $('kit-status').textContent='';
    }catch{
      $('kit-status').textContent='No se pudo cargar el archivo de estadísticas.';
      message($('kit-kick-metrics'),'Datos no disponibles.');message($('kit-youtube-metrics'),'Datos no disponibles.');
    }finally{clearTimeout(timer);}
  }
  load();
})();