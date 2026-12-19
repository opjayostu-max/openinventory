/* Header sign-in state for pages that have no sign-in dialog of their own.
   Needs assets/js/supabase.js loaded first. Sign in sends people to the home
   page dialog; Sign out ends the session here. */
(function(){
  'use strict';
  var URL_='https://lyytexyeumzibgzywzhh.supabase.co';
  var KEY='sb_publishable_vvzXOp06OrY4bQ3fsZ7cSw_8SjswBWO';
  var signin=document.getElementById('nav-signin');
  var pill=document.getElementById('nav-user');
  var email=document.getElementById('nav-user-email');
  var signout=document.getElementById('nav-signout');
  if(!signin||!pill) return;

  function render(user){
    if(user){
      signin.style.display='none';
      if(email){ email.textContent=user.email||''; email.title=user.email||''; }
      pill.classList.add('show');
    }else{
      signin.style.display='';
      if(email){ email.textContent=''; email.removeAttribute('title'); }
      pill.classList.remove('show');
    }
  }
  render(null);

  if(signin.tagName!=='A'){
    signin.addEventListener('click',function(){ location.href='index.html?signin=1'; });
  }

  var sb=null;
  try{
    if(window.supabase&&window.supabase.createClient){
      sb=window.supabase.createClient(URL_,KEY,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:false}});
    }
  }catch(e){ sb=null; }
  if(!sb) return;

  sb.auth.getSession().then(function(r){
    render(r&&r.data&&r.data.session?r.data.session.user:null);
  }).catch(function(){});
  sb.auth.onAuthStateChange(function(_e,session){ render(session?session.user:null); });
  if(signout){
    signout.addEventListener('click',function(){
      sb.auth.signOut().then(function(){ render(null); }).catch(function(){ render(null); });
    });
  }
})();
