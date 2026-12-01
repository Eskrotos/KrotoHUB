/* KrotoHUB Media Kit Updater — deterministic, local-only import/validation. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), el=tag=>document.createElement(tag);
  const requireValue=(condition,message)=>{if(!condition)throw Error(message);};
  const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
  const fmt=new Intl.NumberFormat('es-UY',{maximumFractionDigits:1});
  const fmtDate=new Intl.DateTimeFormat('es-UY',{dateStyle:'long',timeZone:'UTC'});
  const safeDay=s=>{
    requireValue(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Fecha inválida.');
    const d=new Date(s+'T00:00:00Z');
    requireValue(Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s,'Fecha inválida.');
    requireValue(d.getTime()<=Date.now()+86400000,'El informe tiene fecha futura.');
    return s;
  };
  const dateLabel=s=>fmtDate.format(new Date(s+'T00:00:00Z'));
  const round=n=>Math.round(n*10)/10;
  const finite=(n,label,integer=false)=>{
    requireValue(typeof n==='number'&&Number.isFinite(n)&&n>=0&&(!integer||Number.isSafeInteger(n)),'Valor inválido: '+label);
    return n;
  };
  const kickFields=[
    ['follower_count','followers','Número de seguidores',true],
    ['followers_gained','followers_gained','Seguidores ganados',true],
    ['avg_ccv','average_viewers','Espectadores concurrentes promedio'],
    ['peak_viewers','peak_viewers','Pico de espectadores',true],
    ['unique_viewers','unique_viewers','Espectadores únicos',true],
    ['hours_watched','hours_watched','Horas vistas'],
    ['chat_rate','chat_rate','Mensajes por minuto'],
    ['subscriber_count','active_subscriptions','Número de suscriptores',true],
    ['subscribers_gained','subscriber_growth','Suscriptores ganados',true],
    ['stream_frequency_per_week','streams_per_week','Directos por semana'],
  ];
  function jsonObjectAt(s,start){
    let depth=0,quoted=false,escape=false;
    for(let i=start;i<s.length;i++){
      const c=s[i];
      if(quoted){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')quoted=false;continue;}
      if(c==='"'){quoted=true;continue;}
      if(c==='{')depth++;
      if(c==='}'&&--depth===0)return JSON.parse(s.slice(start,i+1));
    }
    throw Error('Objeto JSON incompleto.');
  }
  function parseKick(html){
    requireValue(typeof html==='string'&&html.length<=12*1024*1024,'HTML de Kick demasiado grande.');
    const chunks=[];
    // Decode only literal JSON arrays from Next.js; never execute page scripts.
    const re=/self\.__next_f\.push\((\[\s*1\s*,\s*"(?:\\.|[^"\\])*"\s*\])\)/g;
    for(const match of html.matchAll(re)){
      try{const a=JSON.parse(match[1]);if(typeof a[1]==='string')chunks.push(a[1]);}catch{}
    }
    const stream=chunks.join('');
    const matches=[...stream.matchAll(/"mediaKit"\s*:\s*(?=\{)/g)];
    requireValue(matches.length>0,'No se encontró el objeto mediaKit. Guardá el código fuente de la página oficial (Ctrl+U), no una captura ni la página de error.');
    const found=matches.map(m=>jsonObjectAt(stream,m.index+m[0].length));
    requireValue(found.every(o=>JSON.stringify(o)===JSON.stringify(found[0])),'Se encontraron informes diferentes en el mismo HTML.');
    const raw=found[0];
    requireValue(normalize(raw.channel?.slug)==='eskrotos','El informe de Kick no corresponde a Eskrotos.');
    const as_of=safeDay(String(raw.generated_at??'').slice(0,10));
    requireValue(Number.isFinite(Date.parse(raw.generated_at))&&Number.isFinite(Date.parse(raw.expires_at))&&Date.parse(raw.expires_at)>Date.parse(raw.generated_at),'Fechas de Kick inválidas.');
    const periods={},exact={};
    for(const day of ['30','60','90']){
      const row={};periods[day]=row;
      for(const [key,out,label,integer] of kickFields){
        const n=finite(raw.metrics?.[key]?.[day+'d'],label+' '+day+' días',!!integer);
        row[out]=integer?n:round(n);
        (exact[key]??={})[day+'d']=n;
      }
      row.primary_age_bracket=null;
    }
    const age=raw.metrics?.primary_age_bracket?.lifetime;
    if(age!=null){
      requireValue(/^(?:\d{2}_\d{2}|\d{2}_plus)$/.test(age),'Tramo de edad de Kick desconocido.');
      periods['90'].primary_age_bracket=age.replace('_plus','+').replace('_','–');
      exact.primary_age_bracket={lifetime:age};
    }
    return {as_of,periods,raw_metrics:exact,generated_at:raw.generated_at,expires_at:raw.expires_at};
  }

  // PDF coordinates are normalized to a page width of 1000. Combine close
  // text runs on the same baseline without collapsing adjacent columns.
  function groupRuns(runs){
    const ordered=runs.filter(r=>String(r.text).trim()).sort((a,b)=>a.page-b.page||a.y-b.y||a.x-b.x);
    const rows=[];
    for(const run of ordered){
      const row=rows.at(-1);
      if(row&&row.page===run.page&&Math.abs(row.y-run.y)<=1.7)row.items.push(run);
      else rows.push({page:run.page,y:run.y,items:[run]});
    }
    const result=[];
    for(const row of rows){
      let current=null;
      for(const item of row.items.sort((a,b)=>a.x-b.x)){
        const end=item.x+item.w;
        if(current&&item.x-current.end<=Math.max(2.8,Math.min(current.h,item.h)*0.45)&&item.x>=current.x-0.5){
          current.text+=(item.x-current.end>0.65?' ':'')+item.text;current.end=Math.max(current.end,end);current.h=Math.max(current.h,item.h);
        }else{
          if(current)result.push({...current,w:current.end-current.x});
          current={page:item.page,y:row.y,x:item.x,end,h:item.h,text:item.text};
        }
      }
      if(current)result.push({...current,w:current.end-current.x});
    }
    return result.map(r=>({...r,text:r.text.replace(/\s+/g,' ').trim()}));
  }
  function parseCount(value,label){
    const s=String(value).trim().replace(/\s+/g,' ');
    const m=s.match(/^(\d+(?:[.,]\d+)?)\s*(k|mil|m|millones)?$/i);
    if(m&&m[2]){
      const n=Number(m[1].replace(',','.')),unit=normalize(m[2]);
      requireValue(Number.isFinite(n)&&n>=0,'Cantidad inválida: '+label);
      const multiplier=['k','mil'].includes(unit)?1000:1000000;
      return {value:Math.round(n*multiplier),display:fmt.format(n)+(multiplier===1000?' mil':' M'),rounded:true};
    }
    const raw=/^\d+$/.test(s)?s:/^\d{1,3}(?:[.,\s]\d{3})+$/.test(s)?s.replace(/[.,\s]/g,''):'';
    requireValue(raw!==''&&Number.isSafeInteger(Number(raw)),'Cantidad no reconocida: '+label+' ('+s+')');
    return {value:Number(raw),display:fmt.format(Number(raw)),rounded:false};
  }
  function parsePct(s){
    const m=String(s).trim().match(/^(\d+(?:[.,]\d+)?)\s*%$/);
    if(!m)return null;
    const n=Number(m[1].replace(',','.'));return n>=0&&n<=100?n:null;
  }
  function youtubeDay(lines){
    const joined=normalize(lines.map(r=>r.text).join(' '));
    const m=joined.match(/(?:este kit de medios es del|this media kit is from|media kit as of)\s+(\d{1,2})(?:\s+de)?\s+([a-z]+)\.?(?:\s+de)?\s+(\d{4})/);
    requireValue(m,'No se encontró la fecha oficial del PDF de YouTube.');
    const months=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
    const month=months.indexOf(m[2].slice(0,3))+1;
    requireValue(month>0,'Mes del informe no reconocido.');
    return safeDay(m[3]+'-'+String(month).padStart(2,'0')+'-'+m[1].padStart(2,'0'));
  }
  const ytFields=[
    ['subscribers',['suscriptores (siempre)'],'Suscriptores','count','Histórico'],
    ['published_videos',['videos publicados (siempre)','videos publicados'],'Videos publicados','count','Histórico'],
    ['unique_viewers',['usuarios unicos','espectadores unicos'],'Usuarios únicos','count',''],
    ['period_views',['vistas','visualizaciones'],'Visualizaciones','count',''],
    ['watch_hours',['horas de reproduccion'],'Horas de reproducción','count',''],
    ['average_view_duration',['duracion promedio de vistas','duracion media de las visualizaciones'],'Duración promedio','duration',''],
    ['average_percent_viewed',['porcentaje promedio reproducido','porcentaje medio visto'],'Porcentaje reproducido','pct',''],
    ['returning_viewers_percent',['usuarios recurrentes','espectadores recurrentes'],'Usuarios recurrentes','pct','']
  ];
  function parseYouTube(lines){
    const as_of=youtubeDay(lines);
    const find=(label,pool=lines)=>pool.find(r=>normalize(r.text)===label||normalize(r.text).startsWith(label+' ultimos '));
    const stats=find('estadisticas clave del canal'),demo=find('datos demograficos');
    requireValue(stats&&demo&&stats.page===demo.page&&demo.y>stats.y,'No se reconoce la disposición de estadísticas del PDF en español.');
    requireValue(lines.some(r=>r.page===stats.page&&r.y<stats.y&&['eskro','eskrotos'].includes(normalize(r.text))),'No se encontró el nombre Eskro en la cabecera del informe.');
    requireValue(lines.some(r=>r.page===stats.page&&Math.abs(r.y-stats.y)<6&&normalize(r.text).includes('ultimos 28 dias')),'El informe no corresponde a la ventana esperada de 28 días.');
    const region=lines.filter(r=>r.page===stats.page&&r.y>stats.y&&r.y<demo.y);
    const metrics={},metric_display={},metric_notes={};
    for(const [key,labels,label,kind,history] of ytFields){
      const candidates=region.filter(r=>labels.includes(normalize(r.text)));
      requireValue(candidates.length===1,'No se identificó de forma única: '+label);
      const a=candidates[0],center=a.x+a.w/2;
      const next=region.filter(r=>r.y>a.y+1&&r.y-a.y<40&&Math.abs(r.x+r.w/2-center)<35&&
        (kind==='pct'?parsePct(r.text)!==null:kind==='duration'?/^\d+:\d{2}(?::\d{2})?$/.test(r.text):/^[\d.,\s]+(?:k|mil|m|millones)?$/i.test(r.text)))
        .sort((p,q)=>(p.y-a.y)+Math.abs(p.x+p.w/2-center)-(q.y-a.y)-Math.abs(q.x+q.w/2-center));
      requireValue(next.length>0,'No se encontró un valor para '+label);
      const raw=next[0].text;
      if(kind==='count'){
        const n=parseCount(raw,label);metrics[key]=n.value;
        if(n.rounded)metric_display[key]=n.display+(key==='watch_hours'?' h':'');
        if(history||n.rounded)metric_notes[key]=[history,n.rounded?'Cifra redondeada':''].filter(Boolean).join(' · ');
      }else if(kind==='duration'){metrics[key]=raw;}
      else metrics[key]=parsePct(raw);
    }
    const affinity=find('intereses afines'),market=find('intereses en el mercado');
    const endDemo=affinity?.page===demo.page?affinity.y:Infinity;
    // PDF.js can give the section heading and its "Últimos 28 días"
    // caption slightly different baselines. Exclude the entire heading band,
    // not just the heading's exact Y coordinate.
    const windowLabel=r=>/^ultimos 28 dias\.?$/.test(normalize(r.text));
    const dem=lines.filter(r=>r.page===demo.page&&r.y>demo.y&&r.y<endDemo-4&&!windowLabel(r));
    const g=find('genero',dem),a=find('edad',dem),c=find('ubicacion geografica',dem);
    requireValue(g&&a&&c&&g.x<a.x&&a.x<c.x,'No se reconocen las tres columnas demográficas.');
    const ageRows=dem.filter(r=>r.y>a.y+2&&r.x>=a.x-5&&r.x<c.x-5);
    const countriesRows=dem.filter(r=>r.y>c.y+2&&r.x>=c.x-5&&r.x<c.x+195);
    const genderRows=dem.filter(r=>r.y>g.y+2&&r.x<a.x-5).sort((p,q)=>p.y-q.y||p.x-q.x);
    function pairs(column,isAge){
      const percentages=column.filter(r=>parsePct(r.text)!==null);
      return percentages.map(p=>{
        const matches=column.filter(r=>r.x<p.x-4&&Math.abs(r.y-p.y)<=3&&parsePct(r.text)===null&&(isAge?/^\d{2}[–-]\d{2}$|^\d{2}\+$/.test(r.text):/^[\p{L}][\p{L}\p{M}\s().,'’\-]+$/u.test(r.text)));
        requireValue(matches.length===1,'No se pudo asociar un porcentaje de '+(isAge?'edad':'país')+'.');
        return {label:isAge?matches[0].text.replace('-','–'):matches[0].text,percentage:parsePct(p.text)};
      }).filter(x=>x.label);
    }
    const age_groups=pairs(ageRows,true),countries=pairs(countriesRows,false),gender=[];
    const knownGenders=['masculino','femenino','especificado por los usuarios','otro','no especificado'];
    for(let i=0;i<genderRows.length;i++){
      const r=genderRows[i],pct=parsePct(r.text);
      if(pct===null)continue;
      const names=[];
      let previous=r;
      while(i+1<genderRows.length&&parsePct(genderRows[i+1].text)===null){
        const next=genderRows[i+1];
        // Labels may wrap into multiple lines, but they cannot extend into a
        // distant section heading or a different horizontal column.
        if(next.y-previous.y>Math.max(14,previous.h*2.2,next.h*2.2)||Math.abs(next.x-r.x)>30)break;
        names.push(next.text);i++;previous=next;
      }
      const label=names.join(' ').trim();
      requireValue(knownGenders.includes(normalize(label)),'Género no reconocido: '+label);
      gender.push({label,percentage:pct});
    }
    function validateRows(rows,label,min,full){
      requireValue(rows.length>=min&&rows.length<=20&&new Set(rows.map(x=>normalize(x.label))).size===rows.length,'Datos incompletos o duplicados: '+label);
      const sum=rows.reduce((v,r)=>v+r.percentage,0);
      requireValue(sum<=101&&(!full||sum>=97),'Porcentajes incompatibles: '+label);
    }
    validateRows(age_groups,'edades',2,true);validateRows(countries,'países',1,false);validateRows(gender,'género',2,true);
    function interests(section,stop){
      requireValue(section,'Falta un apartado de intereses.');
      const end=stop&&stop.page===section.page?stop.y:Infinity;
      const pool=lines.filter(r=>r.page===section.page&&r.y>section.y&&r.y<end-4&&!windowLabel(r));
      const header=find('nivel de interes',pool);
      requireValue(header,'Falta la cabecera del gráfico de intereses.');
      const left=pool.filter(r=>r.y>header.y+2&&r.x>=section.x-3&&r.x<header.x-12&&r.x+r.w<header.x-6).sort((p,q)=>p.y-q.y);
      const labels=[];let previous=null;
      for(const r of left){
        if(previous&&r.y-previous.y<=16)labels[labels.length-1]+=' '+r.text;
        else labels.push(r.text);
        previous=r;
      }
      requireValue(labels.length>=1&&labels.length<=12&&labels.every(v=>v.length<=180),'No se reconoce la lista de intereses.');
      return labels;
    }
    const footer=find('redes sociales');
    const affinity_interests=interests(affinity,market),market_interests=interests(market,footer);
    return {as_of,metrics,metric_display,metric_notes,audience:{description:'Datos demográficos del Media Kit de YouTube Studio · últimos 28 días.',countries,age_groups,gender,affinity_interests,market_interests}};
  }

  function updatedJSON(base,kick,youtube){
    requireValue(base?.schema_version===1&&base.platforms?.kick&&base.platforms?.youtube,'El JSON actual no es compatible.');
    requireValue(kick||youtube,'Importá al menos un informe.');
    const data=JSON.parse(JSON.stringify(base));
    data.documents??={};
    for(const [key,input] of [['kick',kick],['youtube',youtube]]){
      if(!input)continue;
      const existing=data.platforms[key];
      requireValue(!existing.as_of||input.as_of>=existing.as_of,'El informe de '+key+' es anterior al publicado.');
      if(key==='kick'){
        existing.as_of=input.as_of;existing.source='Media Kit de Kick · instantánea del '+dateLabel(input.as_of);
        existing.periods=input.periods;existing.raw_metrics=input.raw_metrics;
        existing.metrics={...input.periods['30'],live_views:null,hours_streamed:null};
        existing.notes=['Las cifras se presentan con el redondeo visible en Kick. Los valores originales se conservan por separado.','Edad predominante: basada únicamente en usuarios conectados; valor histórico.'];
        data.documents.kick={...data.documents.kick,path:'downloads/kick-media-kit.pdf',as_of:input.as_of,description:'PDF preparado a partir del Media Kit oficial de Kick. No fue emitido por Kick.'};
      }else{
        existing.as_of=input.as_of;existing.source='Media Kit oficial de YouTube Studio · '+dateLabel(input.as_of);
        existing.metrics={...input.metrics,total_views:null,average_views_per_video:null,impressions:null,click_through_rate:null};
        existing.metric_display=input.metric_display;existing.metric_notes=input.metric_notes;existing.audience=input.audience;
        data.documents.youtube={...data.documents.youtube,path:'downloads/youtube-media-kit.pdf',as_of:input.as_of};
      }
    }
    data.updated_at=[data.platforms.kick.as_of,data.platforms.youtube.as_of].filter(Boolean).sort().at(-1);
    return data;
  }

  // One-page PDF, standard PDF fonts, ASCII-safe hex strings and byte offsets.
  // No external library or source HTML is required to render this report.
  function kickPDF(data){
    const cp={'–':150,'—':151,'‘':145,'’':146,'“':147,'”':148,'…':133,'€':128};
    const hex=s=>Array.from(String(s),c=>{const code=cp[c]??c.codePointAt(0);return (code<=255?code:63).toString(16).padStart(2,'0');}).join('');
    const cmds=[];
    const rect=(x,y,w,h,color)=>cmds.push(color+' rg '+[x,y,w,h].join(' ')+' re f');
    const rule=(x,y,x2,y2)=>cmds.push('0.48 0.45 0.42 RG 0.45 w '+x+' '+y+' m '+x2+' '+y2+' l S');
    const t=(x,y,sz,s,font='F1',color='0.12 0.12 0.11')=>cmds.push(color+' rg BT /'+font+' '+sz+' Tf 1 0 0 1 '+x+' '+y+' Tm <'+hex(s)+'> Tj ET');
    rect(0,0,595,842,'0.886 0.871 0.859');
    rect(34,736,527,70,'0.12 0.12 0.11');t(49,758,38,'ESKROTOS','F2','0.96 0.95 0.93');
    t(35,704,23,'MEDIA KIT DE KICK','F2');t(35,681,11,'Instantánea del '+dateLabel(data.as_of));
    t(35,658,10,'Reproducción de estadísticas oficiales de Kick · Elaborado por KrotoHUB.');
    rule(35,645,560,645);rect(35,614,525,24,'0.12 0.12 0.11');
    for(const [x,s] of [[44,'Métrica'],[318,'30 días'],[405,'60 días'],[492,'90 días']])t(x,622,10,s,'F3','1 1 1');
    const fields=[...kickFields.map(x=>[x[1],x[2]]),['primary_age_bracket','Edad predominante (global)*']];
    fields.forEach(([key,label],i)=>{
      const y=590-i*32;
      if(i%2===0)rect(35,y-10,525,31,'0.84 0.82 0.79');
      t(44,y,10,label);
      for(const [j,p] of ['30','60','90'].entries()){
        const val=data.periods[p][key];t(318+j*87,y,10,val==null?'—':typeof val==='number'?fmt.format(val):val,'F3');
      }
      rule(35,y-11,560,y-11);
    });
    t(35,236,9,'* Edad: usuarios conectados; valor histórico, no un período de 90 días.');
    t(35,220,9,'Las cifras se muestran con el redondeo utilizado por Kick.');
    rule(35,203,560,203);
    t(35,182,10,'Fuente: Media Kit compartido por Eskrotos en Kick.','F3');
    t(35,166,9,'Este documento no fue emitido ni certificado por Kick.');
    t(35,149,9,'Glosario: help.kick.com/en/articles/15201110-understanding-your-streamer-analytics');
    t(35,52,9,'KrotoHUB · '+data.as_of+' · 1 / 1');
    const stream=cmds.join('\n')+'\n';
    const objects=[
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'
    ];
    let out='%PDF-1.4\n';const offsets=[0];
    objects.forEach((obj,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
    const xref=out.length;
    out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('');
    out+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
    return new TextEncoder().encode(out);
  }
  // Uncompressed ZIP (CRC32) so the package needs no third-party ZIP library.
  function zipFiles(files){
    const encoder=new TextEncoder(),chunks=[],central=[];let offset=0,centralSize=0;
    const table=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
    const crc=bytes=>{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;};
    function record(size,values){const b=new Uint8Array(size),v=new DataView(b.buffer);for(const [p,n,wide] of values)wide?v.setUint32(p,n,true):v.setUint16(p,n,true);return b;}
    for(const [name,bytes] of Object.entries(files)){
      const n=encoder.encode(name),sum=crc(bytes);
      const local=record(30,[[0,0x04034b50,true],[4,20],[6,0x0800],[12,33],[14,sum,true],[18,bytes.length,true],[22,bytes.length,true],[26,n.length]]);
      chunks.push(local,n,bytes);
      const dir=record(46,[[0,0x02014b50,true],[4,20],[6,20],[8,0x0800],[14,33],[16,sum,true],[20,bytes.length,true],[24,bytes.length,true],[28,n.length],[42,offset,true]]);
      central.push(dir,n);centralSize+=dir.length+n.length;offset+=local.length+n.length+bytes.length;
    }
    const count=Object.keys(files).length;
    const end=record(22,[[0,0x06054b50,true],[8,count],[10,count],[12,centralSize,true],[16,offset,true]]);
    return new Blob([...chunks,...central,end],{type:'application/zip'});
  }

  // Browser UI starts below. Parser helpers are kept pure for regression tests.
  const PDF_VERSION='4.10.38',PDF_BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@'+PDF_VERSION;
  async function pdfLines(file){
    requireValue(file&&file.size<=15*1024*1024,'Elegí un PDF de hasta 15 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    requireValue(String.fromCharCode(...bytes.slice(0,5))==='%PDF-','El archivo no es un PDF.');
    const pdfjs=await import(PDF_BASE+'/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc=PDF_BASE+'/build/pdf.worker.mjs';
    const doc=await pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false,disableFontFace:true,stopAtErrors:true}).promise;
    try{
      requireValue(doc.numPages>=1&&doc.numPages<=10,'Cantidad de páginas inesperada.');
      const runs=[];
      for(let i=1;i<=doc.numPages;i++){
        const page=await doc.getPage(i),vp=page.getViewport({scale:1}),scale=1000/vp.width;
        requireValue(page.rotate===0,'El PDF debe estar en su orientación original.');
        const content=await page.getTextContent();
        for(const item of content.items){
          if(typeof item.str!=='string'||!item.transform)continue;
          const x=item.transform[4],y=vp.height-item.transform[5];
          runs.push({page:i,text:item.str,x:x*scale,y:y*scale,w:item.width*scale,h:Math.max(item.height,1)*scale});
        }
      }
      return {lines:groupRuns(runs),bytes};
    }finally{await doc.destroy();}
  }
  function kickURL(value){
    const u=new URL(value.trim());
    requireValue(u.origin==='https://kick.com'&&!u.username&&!u.password&&/^\/analytics\/media-kits\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i.test(u.pathname),'Usá un enlace oficial de Media Kit de kick.com.');
    u.search='';u.hash='';return u.href;
  }
  async function readKick(){
    const file=$('kick-file').files[0];
    if(file){requireValue(file.size<=12*1024*1024,'HTML demasiado grande.');return parseKick(await file.text());}
    const url=kickURL($('kick-url').value);
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
    try{
      const r=await fetch(url,{credentials:'omit',mode:'cors',cache:'no-store',redirect:'error',signal:ctl.signal});
      requireValue(r.ok,'Kick devolvió HTTP '+r.status+'.');
      return parseKick(await r.text());
    }catch(e){throw Error('No se pudo importar por enlace directo. Abrí el Media Kit en Kick, presioná Ctrl+U, guardá el código fuente y cargá el archivo HTML/TXT. '+(e.message||''));}
    finally{clearTimeout(timer);}
  }
  let result=null,base=null;
  function status(message,error=false){$('update-status').textContent=message;$('update-status').dataset.error=String(error);}
  function table(title,rows){
    const section=el('section'),h=el('h3'),wrap=el('div'),t=el('table');
    h.textContent=title;wrap.className='updater-table';section.append(h,wrap);wrap.append(t);
    for(const row of rows){
      const tr=el('tr');row.forEach((value,i)=>{const cell=el(i===0?'th':'td');cell.textContent=String(value??'—');tr.append(cell);});t.append(tr);
    }
    return section;
  }
  function show(kick,youtube,data){
    const preview=$('update-preview');preview.replaceChildren();
    if(kick){
      const rows=[['Métrica','30 días','60 días','90 días'],...kickFields.map(([,key,label])=>[label,...['30','60','90'].map(p=>fmt.format(kick.periods[p][key]))]),['Edad histórica','—','—',kick.periods['90'].primary_age_bracket||'—']];
      preview.append(table('Kick · '+kick.as_of,rows));
    }
    if(youtube){
      const rows=ytFields.map(([key,,label])=>[label,youtube.metric_display[key]??(typeof youtube.metrics[key]==='number'?fmt.format(youtube.metrics[key]):youtube.metrics[key])]);
      preview.append(table('YouTube · '+youtube.as_of,rows));
      for(const [key,label] of [['countries','Países'],['age_groups','Edades'],['gender','Género']])preview.append(table(label,youtube.audience[key].map(r=>[r.label,fmt.format(r.percentage)+' %'])));
      for(const [key,label] of [['affinity_interests','Intereses afines'],['market_interests','Intereses en el mercado']])preview.append(table(label,youtube.audience[key].map(r=>[r])));
    }
    const p=el('p');p.textContent='Fecha más reciente del conjunto: '+data.updated_at+'. La configuración de contacto y la plataforma no importada se conservan.';preview.append(p);
    preview.hidden=false;
  }
  function download(blob,name){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
  function invalidate(){result=null;$('update-preview').hidden=true;$('update-confirm').checked=false;$('update-download').disabled=true;}
  function syncKickInput(){
    const hasFile=$('kick-file').files.length>0;
    $('kick-url').disabled=hasFile;
    $('kick-url-hint').textContent=hasFile
      ?'Se utilizará el archivo seleccionado; el enlace se ignorará.'
      :'El acceso directo puede estar bloqueado por CORS o por la protección de Kick.';
  }
  for(const id of ['kick-url','youtube-file'])$(id).addEventListener('change',invalidate);
  $('kick-url').addEventListener('input',invalidate);
  $('kick-file').addEventListener('change',()=>{invalidate();syncKickInput();});
  syncKickInput();
  $('update-confirm').addEventListener('change',()=>{$('update-download').disabled=!result||!$('update-confirm').checked;});
  $('update-download').addEventListener('click',()=>{
    if(!result||!$('update-confirm').checked)return;
    const files={'data/media-kit.json':new TextEncoder().encode(JSON.stringify(result.data,null,2)+'\n')};
    if(result.kick)files['downloads/kick-media-kit.pdf']=kickPDF(result.kick);
    if(result.youtube)files['downloads/youtube-media-kit.pdf']=result.youtubeBytes;
    download(zipFiles(files),'KrotoHUB-media-kit-'+result.data.updated_at+'.zip');
  });
  $('update-form').addEventListener('submit',async event=>{
    event.preventDefault();invalidate();$('update-run').disabled=true;
    const fields=[$('kick-url'),$('kick-file'),$('youtube-file')];fields.forEach(f=>f.disabled=true);
    try{
      status('Leyendo y validando los informes…');
      const hasKick=$('kick-file').files.length||$('kick-url').value.trim(),pdf=$('youtube-file').files[0];
      requireValue(hasKick||pdf,'Elegí al menos un informe.');
      const r=await fetch('./data/media-kit.json',{cache:'no-store',credentials:'omit'});requireValue(r.ok,'No se pudo leer el JSON actual.');
      base=await r.json();
      const kick=hasKick?await readKick():null;
      const parsed=pdf?await pdfLines(pdf):null;
      const youtube=parsed?parseYouTube(parsed.lines):null;
      const data=updatedJSON(base,kick,youtube);
      result={data,kick,youtube,youtubeBytes:parsed?.bytes};show(kick,youtube,data);
      const same=(kick&&kick.as_of===base.platforms.kick.as_of)||(youtube&&youtube.as_of===base.platforms.youtube.as_of);
      status(same?'Validación completada. Hay informes de la misma fecha que los publicados: esto sirve para probar el importador. Revisá los valores antes de exportar.':'Validación completada. Revisá las cifras antes de exportar.');
    }catch(e){status(e.message||'No se pudo procesar el informe.',true);}
    finally{$('update-run').disabled=false;fields.forEach(f=>f.disabled=false);syncKickInput();}
  });
})();