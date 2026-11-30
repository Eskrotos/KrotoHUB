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
      hours_streamed:['Horas emitidas',' h'],hours_watched:['Horas vistas',' h'],active_subscriptions:['Suscripciones activas'],followers_gained:['Seguidores ganados'],subscriber_growth:['Nuevas suscripciones'],chat_rate:['Mensajes por minuto'],streams_per_week:['Directos por semana'],primary_age_bracket:['Edad principal','','text']
    },
    youtube:{
      subscribers:['Suscriptores'],published_videos:['Videos publicados'],total_views:['Visualizaciones totales'],period_views:['Visualizaciones del período'],
      average_views_per_video:['Promedio de vistas por video'],unique_viewers:['Espectadores únicos'],
      watch_hours:['Horas de reproducción',' h'],average_view_duration:['Duración promedio','','text'],average_percent_viewed:['Porcentaje promedio reproducido',' %'],returning_viewers_percent:['Usuarios recurrentes',' %'],impressions:['Impresiones'],click_through_rate:['Tasa de clics',' %']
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
    if(text(p?.label))return text(p.label);
    const from=date(p?.from),to=date(p?.to);
    return from&&to?'Período: '+from+' – '+to:from?'Desde: '+from:to?'Hasta: '+to:'Período todavía no indicado';
  }
  function renderKickComparison(grid,data){
    const periods=['30','60','90'];
    const fields=[
      ['followers','Número de seguidores'],
      ['followers_gained','Seguidores ganados'],
      ['average_viewers','Promedio de espectadores concurrentes'],
      ['peak_viewers','CCV máximo'],
      ['unique_viewers','Espectadores únicos'],
      ['hours_watched','Horas vistas'],
      ['chat_rate','Tasa de chat (mensajes/min.)'],
      ['active_subscriptions','Número de suscriptores'],
      ['subscriber_growth','Suscriptores ganados'],
      ['streams_per_week','Frecuencia de transmisiones (por semana)'],
      ['primary_age_bracket','Edad predominante (global)']
    ];
    const wrap=el('div'),table=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');
    wrap.className='kit-comparison-wrap';table.className='kit-comparison';table.setAttribute('aria-label','Estadísticas de Kick por período');
    for(const label of ['Métrica',...periods.map(p=>p+' días')]){
      const th=el('th');th.scope='col';th.textContent=label;hr.append(th);
    }
    head.append(hr);table.append(head);
    for(const [key,label] of fields){
      const row=el('tr'),title=el('th');title.scope='row';title.textContent=label;row.append(title);
      for(const period of periods){
        const td=el('td'),raw=data.periods?.[period]?.[key];
        const value=key==='primary_age_bracket'?text(raw):number(raw);
        td.textContent=value===null||value===''?'—':typeof value==='number'?numeric.format(value):value+'*';
        row.append(td);
      }
      body.append(row);
    }
    table.append(body);wrap.append(table);grid.append(wrap);
    const note=el('p');note.className='kit-comparison-note';
    note.textContent='* Edad predominante: sólo usuarios conectados; valor histórico. Las cifras se reproducen tal como aparecen en Kick.';
    grid.append(note);
    const url=safeURL(data.glossary_url);
    if(url){const a=el('a');a.className='kit-glossary';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Consultar el glosario oficial de Kick ↗';grid.append(a);}
  }
  function renderPlatform(key,data){
    const grid=$('kit-'+key+'-metrics');grid.replaceChildren();
    $('kit-'+key+'-period').textContent=period(data?.period);
    const link=safeURL(data?.url);if(link)$('kit-'+key+'-link').href=link;
    optional('kit-'+key+'-source',text(data?.source)?'Fuente: '+text(data.source):'');
    if(key==='kick'&&data?.periods){renderKickComparison(grid,data);return;}
    for(const [field,[label,suffix='',kind='number']] of Object.entries(definitions[key])){
      const raw=data?.metrics?.[field],v=kind==='text'?text(raw):number(raw);if(v===null||v===''||(kind==='number'&&suffix===' %'&&v>100))continue;
      const item=el('div'),value=el('div'),caption=el('div');item.className='kit-metric';value.className='kit-value';caption.className='kit-metric-label';
      value.textContent=text(data?.metric_display?.[field])||(kind==='text'?v:numeric.format(v)+suffix);caption.textContent=label;item.append(value,caption);
      const note=text(data?.metric_notes?.[field]);if(note){const meta=el('div');meta.className='kit-metric-note';meta.textContent=note;item.append(meta);}grid.append(item);
    }
    if(!grid.children.length)message(grid,'Estadísticas pendientes de publicación.');
  }
  function renderAudience(data){
    const hasDescription=optional('kit-audience-description',data?.audience?.description);
    const group=$('kit-audience-groups');group.replaceChildren();
    for(const [platform,title] of [['kick','Kick'],['youtube','YouTube'],['general','Audiencia general']]){
      const audience=platform==='general'?data.audience:data.platforms?.[platform]?.audience;
      if(!audience||typeof audience!=='object')continue;
      const section=el('div'),heading=el('h3'),columns=el('div');
      section.className='kit-audience-platform';heading.className='kit-audience-heading';heading.textContent=title;columns.className='kit-audience-columns';section.append(heading);
      if(text(audience.description)){const p=el('p');p.className='muted small';p.textContent=text(audience.description);section.append(p);}
      for(const [key,label] of [['countries','Países'],['age_groups','Edades'],['gender','Género']]){
        const entries=(Array.isArray(audience[key])?audience[key]:[]).filter(item=>text(item?.label)&&number(item?.percentage)!==null&&item.percentage<=100);
        if(!entries.length)continue;
        const block=el('div'),h=el('h4');block.className='kit-audience-block';h.textContent=label;block.append(h);
        for(const item of entries){
          const row=el('div'),label=el('div'),name=el('span'),percent=el('strong'),track=el('div'),fill=el('div');
          row.className='kit-audience-row';label.className='kit-audience-label';name.textContent=text(item.label);percent.textContent=numeric.format(item.percentage)+' %';
          track.className='kit-audience-track';track.setAttribute('aria-hidden','true');fill.className='kit-audience-fill';fill.style.width=item.percentage+'%';
          label.append(name,percent);track.append(fill);row.append(label,track);block.append(row);
        }
        columns.append(block);
      }
      for(const [key,label] of [['affinity_interests','Intereses afines'],['market_interests','Intereses en el mercado']]){
        const items=(Array.isArray(audience[key])?audience[key]:[]).map(text).filter(Boolean);
        if(!items.length)continue;
        const block=el('div'),h=el('h4'),list=el('ul');block.className='kit-audience-block';h.textContent=label;list.className='kit-interests';
        for(const item of items){const li=el('li');li.textContent=item;list.append(li);}block.append(h,list);columns.append(block);
      }
      if(columns.children.length){section.append(columns);group.append(section);}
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
    $('kit-contact').hidden=false;
    configureContact(data?.form);
  }
  async function renderDocuments(documents){
    const list=$('kit-documents-list');list.replaceChildren();
    for(const key of ['kick','youtube']){
      const data=documents?.[key]||{},card=el('article'),title=el('h3'),description=el('p'),stamp=el('p'),button=el('a'),status=el('p');
      card.className='kit-document';title.textContent=text(data.label)||(key==='kick'?'Media Kit de Kick':'Media Kit oficial de YouTube');
      description.textContent=text(data.description);stamp.className='muted small';stamp.textContent=date(data.as_of)?'Datos al '+date(data.as_of):'Fecha pendiente de verificar';
      status.className='muted small';status.textContent='Comprobando disponibilidad del PDF…';button.className='button';button.hidden=true;
      card.append(title,description,stamp,button,status);list.append(card);
      const path=text(data.path);
      if(!/^downloads\/[A-Za-z0-9_-]+\.pdf$/.test(path)){status.textContent='PDF pendiente de publicación.';continue;}
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
      fetch('./'+path,{method:'HEAD',cache:'no-cache',signal:controller.signal}).then(response=>{
        if(!response.ok||!(response.headers.get('content-type')||'').toLowerCase().includes('application/pdf'))throw Error('PDF unavailable');
        button.href='./'+path;button.download=path.split('/').pop();button.textContent='Descargar PDF ↓';button.hidden=false;status.hidden=true;
      }).catch(()=>{status.textContent='PDF pendiente de publicación.';}).finally(()=>clearTimeout(timer));
    }
  }
  function validReply(value){
    const v=text(value);
    return /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(v)||(/^\+?[0-9().\s-]+$/.test(v)&&v.replace(/\D/g,'').length>=6&&v.replace(/\D/g,'').length<=18);
  }
  function configureContact(config){
    const form=$('kit-contact-form'),button=$('contact-send'),status=$('contact-form-status'),mount=$('contact-turnstile'),reply=$('contact-reply');
    form.addEventListener('submit',event=>event.preventDefault());
    const endpoint=safeURL(config?.endpoint),sitekey=text(config?.turnstile_site_key);
    if(!endpoint||!sitekey){status.textContent='El envío directo todavía no está habilitado. Podés escribirnos por correo.';return;}
    let token='',widget=null,busy=false;
    const refresh=()=>{button.disabled=busy||!token;};
    const clearToken=()=>{token='';refresh();};
    mount.hidden=false;status.textContent='Completá el formulario y la verificación de seguridad.';
    const script=el('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
    script.onload=()=>{
      try{widget=window.turnstile.render(mount,{sitekey,action:'contact',callback:value=>{token=value;refresh();},'expired-callback':clearToken,'error-callback':()=>{clearToken();status.textContent='No se pudo completar la verificación. Usá el correo si persiste.';}});}
      catch{clearToken();status.textContent='No se pudo cargar la verificación.';}
    };
    script.onerror=()=>{status.textContent='Verificación no disponible. Podés escribirnos por correo.';};document.head.append(script);
    reply.addEventListener('input',()=>reply.setCustomValidity(''));
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!token)return;
      reply.setCustomValidity(validReply(reply.value)?'':'Ingresá un correo o teléfono válido.');
      if(!form.reportValidity())return;
      const fields=new FormData(form),payload={name:text(fields.get('name')),reply:text(fields.get('reply')),message:text(fields.get('message')),website:text(fields.get('website')),token};
      busy=true;refresh();status.textContent='Enviando…';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
      try{
        const r=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
        const result=await r.json().catch(()=>null);
        if(r.ok&&result?.ok===true){form.reset();status.textContent='Mensaje enviado correctamente.';}
        else if(r.status===429)status.textContent='Demasiados intentos. Esperá un momento antes de volver a enviar.';
        else status.textContent='No se pudo confirmar el envío. Revisá los datos o utilizá el correo.';
      }catch{status.textContent='No se pudo confirmar el envío. Podés escribirnos por correo.';}
      finally{clearTimeout(timer);busy=false;clearToken();if(widget!==null)window.turnstile?.reset(widget);}
    });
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
      renderAudience(data);renderCollaborations(data.collaborations);renderContact(data.contact);renderDocuments(data.documents);
      $('kit-status').textContent='';
    }catch{
      $('kit-status').textContent='No se pudo cargar el archivo de estadísticas.';
      message($('kit-kick-metrics'),'Datos no disponibles.');message($('kit-youtube-metrics'),'Datos no disponibles.');
    }finally{clearTimeout(timer);}
  }
  load();
})();