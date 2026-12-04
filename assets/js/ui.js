/* ===== append to the end of assets/js/ui.js ===== */

/* landing page: say which features are live and which are in development.
   Sound search, the Meme Engine, accounts and the dashboard work today. The copyright check and mod links do not. */
(function(){
  var cards=document.querySelectorAll('#features article.card');
  if(!cards.length) return;
  var status={
    'Video copyright check':['dev','In development'],
    'Meme search':['live','Live'],
    'Audio search':['live','Live'],
    'Game mod links':['dev','In development'],
    'Open source':['live','Live on GitHub']
  };
  [].forEach.call(cards,function(c){
    var h=c.querySelector('h3'),t=c.querySelector('.tag'),s=h&&status[h.textContent.trim()];
    if(!s||!t) return;
    t.dataset.s=s[0];
    t.textContent=s[1];
  });
  var lead=document.querySelector('.hero .lead');
  if(lead) lead.textContent='Sound search and the Meme Engine are live. The video copyright check and game mod links are in development.';
  [].forEach.call(document.querySelectorAll('#faq details'),function(d){
    var s=d.querySelector('summary'),p=d.querySelector('p');
    if(s&&p&&/live yet/i.test(s.textContent)) p.textContent='Partly. Sound search, the Meme Engine, accounts and the dashboard are live. The video copyright check and game mod links are in development, and the features above carry that label.';
  });
})();

/* ripple on press, plus a short buzz on Android when a tab bar link is tapped (iOS has no vibrate API) */
(function(){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointerdown',function(e){
    var b=e.target.closest&&e.target.closest('.btn,.tab,.save-btn,.dl-btn,.tabbar a');
    if(!b||b.disabled) return;
    var r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2,s=document.createElement('span');
    s.className='rip';
    s.style.cssText='width:'+d+'px;height:'+d+'px;left:'+(e.clientX-r.left-d/2)+'px;top:'+(e.clientY-r.top-d/2)+'px';
    b.appendChild(s);
    setTimeout(function(){ s.remove(); },650);
    if(navigator.vibrate && e.pointerType==='touch' && b.closest('.tabbar')) navigator.vibrate(8);
  },{passive:true});
})();
