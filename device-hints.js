/* device hints: lighter visuals on phones and weaker devices; early signed-in state to avoid a flash */
(function(){
  var d=document.documentElement,n=navigator,m=window.matchMedia;
  var coarse=!!(m&&m('(pointer:coarse)').matches), small=!!(m&&m('(max-width:760px)').matches);
  var c=n.connection||{};
  var low=(n.deviceMemory&&n.deviceMemory<=2)||(n.hardwareConcurrency&&n.hardwareConcurrency<=2)||c.saveData===true||/(^|-)2g$/.test(c.effectiveType||'');
  var lite=coarse||small||low||(n.deviceMemory&&n.deviceMemory<=4)||(n.hardwareConcurrency&&n.hardwareConcurrency<=4);
  window.__perf={lite:!!lite,low:!!low};
  if(lite) d.classList.add('lite');
  if(low) d.classList.add('low');
  try{ for(var i=0;i<localStorage.length;i++){ if(/^sb-.+-auth-token$/.test(localStorage.key(i))){ d.classList.add('authed'); break; } } }catch(e){}
})();