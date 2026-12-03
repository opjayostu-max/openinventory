/* pointer spotlight on cards */
(function(){
  if(!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
  document.addEventListener('pointermove',function(e){
    var c=e.target.closest&&e.target.closest('.card,.feat-card,.step');
    if(!c||c.closest('.legal-grid')) return;
    var r=c.getBoundingClientRect();
    c.classList.add('spot');
    c.style.setProperty('--mx',(e.clientX-r.left)+'px');
    c.style.setProperty('--my',(e.clientY-r.top)+'px');
  },{passive:true});
})();
