/* Measure the sticky header so hash navigation never hides section titles. */
(() => {
  'use strict';
  const header=document.querySelector('.topbar');
  if(!header)return;
  const measure=()=>document.documentElement.style.setProperty('--header-offset',(Math.ceil(header.getBoundingClientRect().height)+12)+'px');
  measure();
  window.addEventListener('resize',measure,{passive:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(header);
})();
