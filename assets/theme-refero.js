/* Theme controls only. No dependency on Kick or the media modules. */
(() => {
  'use strict';
  const root=document.documentElement;
  if(!root.classList.contains('theme-refero'))return;
  const input=document.getElementById('font-preview'),label=document.getElementById('font-status');
  let preview=null,generation=0;
  const setStatus=text=>{if(label)label.textContent=text;};
  if(document.fonts){
    document.fonts.load('400 32px "TF2 Build Web"','ESKROTOS ÁÉÍÓÚÑ').then(fonts=>{
      if(!preview)setStatus(fonts.length?'TF2 Build disponible.':'Seleccioná tu TF2 Build para probar los títulos.');
    }).catch(()=>{if(!preview)setStatus('El logotipo ya utiliza TF2 Build. Seleccioná el TTF para aplicar la fuente a los demás títulos.');});
  }
  if(input)input.addEventListener('change',async()=>{
    const file=input.files?.[0];if(!file)return;
    if(!/\.(ttf|otf|woff2?)$/i.test(file.name)||file.size>5*1024*1024){setStatus('Seleccioná una fuente TTF, OTF o WOFF de hasta 5 MB.');return;}
    const current=++generation;
    try{
      const face=new FontFace('TF2 Build Local',await file.arrayBuffer(),{style:'normal',weight:'400'});
      await face.load();if(current!==generation)return;
      if(preview)document.fonts.delete(preview);document.fonts.add(face);preview=face;
      setStatus('TF2 Build aplicada a esta vista. El archivo no se ha enviado a ningún servidor.');
    }catch{if(current===generation)setStatus('No se pudo cargar la fuente seleccionada.');}
  });
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  root.classList.add('motion-ready');
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('reveal-in');observer.unobserve(entry.target);}}
  },{threshold:.15});
  document.querySelectorAll('.section-head').forEach(el=>observer.observe(el));
})();