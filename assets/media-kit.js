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
    optional('kit-contact-description',data?.description);
    $('kit-contact').hidden=false;
    configureContact(data?.form);
  }
  // Read the manifest generated from actual published files by the Pages/Jekyll build.
  // No filename or document metadata needs to be entered in media-kit.json.
  function isPDFName(name){
    return typeof name==='string'&&name.length>4&&name.length<=255&&
      !/[\/\\\u0000-\u001f\u007f]/.test(name)&&/\.pdf$/i.test(name);
  }
  function classifyPDFs(names){
    const unique=[...new Set(names.filter(isPDFName))];
    const collator=new Intl.Collator('es',{numeric:true,sensitivity:'base'});
    unique.sort((a,b)=>collator.compare(b,a));
    return {
      kick:unique.filter(name=>name.toLowerCase().includes('kick')),
      youtube:unique.filter(name=>name.toLowerCase().includes('youtube'))
    };
  }
  async function downloadIndex(url){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!r.ok)throw Error('HTTP '+r.status);
      return await r.json();
    }finally{clearTimeout(timer);}
  }
  function githubDirectory(){
    const match=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    if(!match)return null;
    const first=location.pathname.split('/').filter(Boolean)[0]||'';
    let project;
    try{project=decodeURIComponent(first);}catch{return null;}
    if(!project||/\.html?$/i.test(project))project=match[1]+'.github.io';
    if(!/^[A-Za-z0-9_.-]+$/.test(project))return null;
    return 'https://api.github.com/repos/'+encodeURIComponent(match[1])+'/'+encodeURIComponent(project)+'/contents/downloads';
  }
  async function discoverPDFs(){
    try{
      const list=await downloadIndex('./downloads/index.json');
      if(!Array.isArray(list)||!list.every(v=>typeof v==='string'))throw Error('Invalid document index');
      return classifyPDFs(list);
    }catch(error){
      // Secondary path for plain static deployments that do not run Jekyll.
      // The current repository is public; no GitHub token is sent.
      const url=githubDirectory();if(!url)throw error;
      const files=await downloadIndex(url);
      if(!Array.isArray(files))throw Error('Invalid directory listing');
      return classifyPDFs(files.filter(f=>f?.type==='file').map(f=>f.name));
    }
  }
  function officialKickURL(value){
    try{
      const u=new URL(text(value));
      if(u.origin!=='https://kick.com'||u.username||u.password||
         !/^\/analytics\/media-kits\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\/?$/i.test(u.pathname))return null;
      u.search='';u.hash='';return u.href;
    }catch{return null;}
  }
  async function renderKickOfficial(mount){
    try{
      // Jekyll reads the single editable URL from the Markdown front matter.
      // Failure or a missing/invalid URL does not affect PDF downloads.
      const url=officialKickURL(await downloadIndex('./downloads/kick-media-kit-oficial.json'));
      if(!url)return;
      const button=el('a'),note=el('p');
      button.className='button primary';button.href=url;button.target='_blank';button.rel='noopener noreferrer';
      button.textContent='Ver Media Kit oficial de Kick ↗';
      note.className='muted small';note.textContent='Informe emitido por Kick, consultable directamente en su plataforma mientras el enlace esté vigente.';
      mount.append(button,note);mount.hidden=false;
    }catch{/* Optional link: keep the downloadable copy available. */}
  }
  async function renderDocuments(){
    const list=$('kit-documents-list');
    list.replaceChildren();
    const cards={};
    for(const [key,label,detail] of [
      ['kick','Media Kit de Kick','Consultá el informe oficial o descargá nuestra reproducción en PDF.'],
      ['youtube','Media Kit de YouTube','Informes descargables de YouTube Studio.']
    ]){
      const card=el('article'),title=el('h3'),description=el('p'),files=el('div'),status=el('p');
      card.className='kit-document';title.textContent=label;description.textContent=detail;
      files.className='kit-document-files';status.className='muted small';status.textContent='Buscando documentos publicados…';
      card.append(title,description);
      if(key==='kick'){
        const official=el('div');official.className='kit-official-link';official.hidden=true;
        card.append(official);void renderKickOfficial(official);
      }
      card.append(files,status);list.append(card);cards[key]={files,status};
    }
    try{
      const groups=await discoverPDFs();
      for(const key of ['kick','youtube']){
        const {files,status}=cards[key];
        if(!groups[key].length){status.textContent='Todavía no hay PDF publicados de esta plataforma.';continue;}
        status.hidden=true;
        for(const name of groups[key]){
          const row=el('div'),filename=el('span'),button=el('a');
          row.className='kit-document-file';filename.className='kit-document-filename';filename.textContent=name;
          button.className='button';button.href='./downloads/'+encodeURIComponent(name);button.download=name;
          button.textContent='Descargar PDF ↓';button.setAttribute('aria-label','Descargar '+name);
          row.append(filename,button);files.append(row);
        }
      }
    }catch{
      for(const {status} of Object.values(cards))status.textContent='No se pudo consultar la lista de documentos. Recargá la página para reintentar.';
    }
  }
  function validReply(value){
    const v=text(value);
    return /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(v)||(/^\+?[0-9().\s-]+$/.test(v)&&v.replace(/\D/g,'').length>=6&&v.replace(/\D/g,'').length<=18);
  }
  // Prevent accidental native form submissions even if configuration fails to load.
  $('kit-contact-form').addEventListener('submit',event=>event.preventDefault());
  async function configureContact(config){
    const form=$('kit-contact-form'),button=$('contact-send'),status=$('contact-form-status'),mount=$('contact-turnstile'),reply=$('contact-reply');
    const endpoint=safeURL(config?.endpoint),sitekey=text(config?.turnstile_site_key);
    if(!endpoint||!sitekey){status.textContent='El formulario de contacto todavía no está habilitado.';return;}
    button.disabled=true;
    status.textContent='Comprobando disponibilidad del formulario…';
    const healthController=new AbortController(),healthTimer=setTimeout(()=>healthController.abort(),8000);
    try{
      const r=await fetch(endpoint,{method:'GET',mode:'cors',cache:'no-store',credentials:'omit',signal:healthController.signal});
      const health=await r.json().catch(()=>null);
      if(!r.ok||health?.ok!==true||health?.ready!==true)throw Error('Service unavailable');
    }catch{
      status.textContent='El servicio de contacto no está disponible. Intentá nuevamente más tarde.';
      return;
    }finally{clearTimeout(healthTimer);}
    let token='',widget=null,busy=false;
    const refresh=()=>{button.disabled=busy||!token;};
    const clearToken=()=>{token='';refresh();};
    mount.hidden=false;status.textContent='Completá el formulario y la verificación de seguridad.';
    const script=el('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
    script.onload=()=>{
      try{
        widget=window.turnstile.render(mount,{sitekey,action:'contact',size:'flexible',
          callback:value=>{token=value;refresh();},
          'expired-callback':clearToken,
          'error-callback':()=>{clearToken();status.textContent='No se pudo completar la verificación. Recargá la página para reintentar.';}
        });
      }catch{clearToken();status.textContent='No se pudo cargar la verificación.';}
    };
    script.onerror=()=>{status.textContent='Verificación no disponible. Intentá nuevamente más tarde.';};document.head.append(script);
    reply.addEventListener('input',()=>reply.setCustomValidity(''));
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!token)return;
      reply.setCustomValidity(validReply(reply.value)?'':'Ingresá un correo o teléfono válido.');
      if(!form.reportValidity())return;
      const fields=new FormData(form),payload={name:text(fields.get('name')),reply:text(fields.get('reply')),message:text(fields.get('message')),website:text(fields.get('website')),token};
      if(payload.name.length<2||payload.message.length<10){status.textContent='Completá el nombre y el mensaje antes de enviar.';return;}
      busy=true;refresh();status.textContent='Enviando…';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
      try{
        const r=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
        const result=await r.json().catch(()=>null);
        if(r.ok&&result?.ok===true){form.reset();status.textContent='Mensaje enviado correctamente.';}
        else if(r.status===429)status.textContent='Demasiados intentos. Esperá un momento antes de volver a enviar.';
        else if(r.status===403)status.textContent='La verificación expiró o no fue válida. Completala nuevamente.';
        else if(r.status===400)status.textContent='Revisá los campos obligatorios.';
        else status.textContent='No se pudo confirmar el envío. Revisá los datos antes de volver a intentarlo.';
      }catch{status.textContent='No se pudo confirmar el envío. Intentá nuevamente más tarde.';}
      finally{
        clearTimeout(timer);busy=false;clearToken();
        if(widget!==null){try{window.turnstile?.reset(widget);}catch{}}
      }
    });
  }
  function renumberSections(){
    const sections=document.querySelectorAll('.kit > section:not([hidden])');
    let n=0;
    for(const section of sections){
      const mark=section.querySelector('.edition-mark');
      if(mark)mark.textContent=String(++n).padStart(2,'0');
    }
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
      renderAudience(data);renderCollaborations(data.collaborations);renderContact(data.contact);
      renumberSections();$('kit-print').disabled=false;
      $('kit-status').textContent='';
    }catch{
      $('kit-status').textContent='No se pudo cargar el archivo de estadísticas.';
      message($('kit-kick-metrics'),'Datos no disponibles.');message($('kit-youtube-metrics'),'Datos no disponibles.');
    }finally{clearTimeout(timer);}
  }
  renderDocuments();
  load();
})();