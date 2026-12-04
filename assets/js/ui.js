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

/* phone tab bar */
(function(){
  if(document.querySelector('.tabbar')) return;
  var here=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
  var nav=document.createElement('nav');nav.className='tabbar';nav.setAttribute('aria-label','Tabs');
  [['index','Home'],['dashboard','Dashboard'],['sounds','Sounds'],['memes','Memes']].forEach(function(p){
    var a=document.createElement('a');a.href=p[0]+'.html';a.textContent=p[1];
    if(p[0]===here) a.setAttribute('aria-current','page');
    nav.appendChild(a);
  });
  document.body.appendChild(nav);
})();

/* sliding segmented control */
document.querySelectorAll('.seg').forEach(function(seg){
  var buttons=seg.querySelectorAll('button');
  buttons.forEach(function(b,i){
    b.addEventListener('click',function(){
      seg.dataset.on=i;
      buttons.forEach(function(o){o.setAttribute('aria-pressed',o===b);});
      document.querySelector('.cols').dataset.view=b.dataset.view;
    });
  });
});

/* hold to sign out (pointer, Space or Enter) */
(function(){
  var b=document.getElementById('nav-signout');
  if(!b||!document.querySelector('.cols')) return;
  var timer=null,ready=false;
  b.classList.add('hold');b.textContent='Hold to sign out';
  function start(){if(timer||ready)return;b.classList.add('holding');timer=setTimeout(function(){ready=true;b.click();ready=false;stop();},900);}
  function stop(){clearTimeout(timer);timer=null;b.classList.remove('holding');}
  /* registered on document capture so it runs before the page's sign-out handler */
  document.addEventListener('click',function(e){if(e.target===b&&!ready){e.preventDefault();e.stopPropagation();}},true);
  b.addEventListener('pointerdown',start);
  ['pointerup','pointerleave','pointercancel','blur','keyup'].forEach(function(n){b.addEventListener(n,stop);});
  b.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)start();}});
})();

/* spring pop on save and play */
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.save-btn,.ico-btn,.act-btn');
  if(!b)return;
  b.classList.remove('tapped');void b.offsetWidth;b.classList.add('tapped');
});
