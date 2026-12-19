/* OpenInv sign-in: Supabase Auth, Google sign-in, show/hide password, client-side safety checks.
   Config (SUPABASE_URL, SUPABASE_ANON_KEY, TERMS_VERSION) is set in index.html.
   Client checks are a convenience. Real enforcement (rate limits, password rules, CAPTCHA) lives in Supabase. */
(function(){
  'use strict';
  var SUPABASE_URL=window.SUPABASE_URL||'';
  var SUPABASE_ANON_KEY=window.SUPABASE_ANON_KEY||'';
  var TERMS_VERSION=window.TERMS_VERSION||'2026-11-29';
  var MIN_LEN=10;
  var TERMS_FLAG='openinv-auth-terms';
  var configured=SUPABASE_URL.indexOf('https://')===0 && SUPABASE_ANON_KEY!=='YOUR_SUPABASE_ANON_KEY' && SUPABASE_ANON_KEY.length>20;

  function $(id){ return document.getElementById(id); }

  /* ---------- Supabase client, loaded only when needed ---------- */
  var sb=null, sbLoading=null;
  function loadSb(){
    if(sb) return Promise.resolve(sb);
    if(sbLoading) return sbLoading;
    sbLoading=new Promise(function(resolve){
      if(!configured){ resolve(null); return; }
      var s=document.createElement('script');
      s.src='assets/js/supabase.js'; s.async=true;
      s.onload=function(){
        try{
          sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{
            auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
          });
          initSession();
        }catch(e){ sb=null; sbLoading=null; }
        resolve(sb);
      };
      s.onerror=function(){ sbLoading=null; resolve(null); };
      document.head.appendChild(s);
    });
    return sbLoading;
  }

  /* ---------- elements ---------- */
  var authDlg=$('auth-dlg'), authTitle=$('auth-dlg-t'), authSub=$('auth-dlg-sub'), authTabs=$('auth-tabs');
  var tabSignin=$('tab-signin'), tabSignup=$('tab-signup');
  var panels={signin:$('panel-signin'),signup:$('panel-signup'),reset:$('panel-reset'),newpw:$('panel-newpw')};
  var authMsg=$('auth-msg'), social=$('ax-social'), googleBtn=$('google-btn');
  var navSignin=$('nav-signin'), navSignup=$('nav-signup'), navUser=$('nav-user');
  var navUserEmail=$('nav-user-email'), navSignout=$('nav-signout'), mobileAuth=$('mobile-auth');
  var mobileMenu=$('links'), menuBtn=$('menu');
  var mode='signin', googleReady=false, googleChecked=false;

  /* ---------- messages and button state ---------- */
  function showMsg(text,type,lock){
    authMsg.textContent=text;
    authMsg.className='ax-msg show '+(type||'info');
    if(lock) authMsg.setAttribute('data-lock','1'); else authMsg.removeAttribute('data-lock');
  }
  function clearMsg(){
    authMsg.textContent='';
    authMsg.className='ax-msg';
    authMsg.removeAttribute('data-lock');
  }
  function busy(btn,on,label){
    if(on){
      if(!btn.hasAttribute('data-label')) btn.setAttribute('data-label',btn.textContent);
      btn.textContent=label; btn.disabled=true;
    }else{
      var l=btn.getAttribute('data-label');
      if(l!==null){ btn.textContent=l; btn.removeAttribute('data-label'); }
      btn.disabled=false;
    }
  }
  function isEmail(v){ return v.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  function redirectUrl(){ return window.location.origin+window.location.pathname; }

  /* Map server errors to fixed, safe messages. Raw server text is never shown. */
  function authError(err,fallback){
    var msg=((err&&err.message)||'').toLowerCase(), code=(err&&err.code)||'';
    if(code==='invalid_credentials'||msg.indexOf('invalid login')!==-1) return 'Email or password is incorrect.';
    if(code==='email_not_confirmed'||msg.indexOf('not confirmed')!==-1) return 'Confirm your email first. Check your inbox for the link.';
    if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit'||msg.indexOf('rate limit')!==-1||msg.indexOf('only request this after')!==-1) return 'Too many requests. Wait a few minutes and try again.';
    if(code==='weak_password'||msg.indexOf('password should')!==-1||msg.indexOf('weak')!==-1) return 'Choose a stronger password. This one is too common or appears in a known breach.';
    if(code==='same_password') return 'Choose a password you have not used before.';
    if(msg.indexOf('failed to fetch')!==-1||msg.indexOf('network')!==-1) return 'Cannot reach the sign-in service. Check your connection.';
    return fallback;
  }

  /* ---------- password rules and strength ---------- */
  var COMMON=['password','password1','password12','password123','passw0rd123','1234567890','12345678910','123456789012','qwertyuiop','qwerty12345','qwerty123456','iloveyou123','letmein1234','welcome1234','admin12345','administrator','openinv1234','openinventory','changeme123','trustno1234'];
  function passwordProblem(v,email){
    if(v.length<MIN_LEN) return 'Use at least '+MIN_LEN+' characters.';
    var low=v.toLowerCase();
    if(COMMON.indexOf(low)!==-1||/^(.)\1+$/.test(v)||'01234567890123456789'.indexOf(v)!==-1||'abcdefghijklmnopqrstuvwxyz'.indexOf(low)!==-1) return 'That password is too easy to guess.';
    var local=(email||'').split('@')[0].toLowerCase();
    if(local.length>=4 && low.indexOf(local)!==-1) return 'Do not include your email name in your password.';
    return '';
  }
  function scorePassword(v,problem){
    if(!v) return 0;
    if(problem) return 1;
    var classes=(/[a-z]/.test(v)?1:0)+(/[A-Z]/.test(v)?1:0)+(/\d/.test(v)?1:0)+(/[^A-Za-z0-9]/.test(v)?1:0);
    if(v.length>=16||(v.length>=12&&classes>=3)) return 4;
    if(v.length>=12||classes>=3) return 3;
    return 2;
  }
  var meters=[];
  function bindStrength(o){
    var pw=$(o.pw), cf=$(o.cf), bars=$(o.bars), lvl=$(o.lvl), match=$(o.match);
    function email(){ return o.email?($(o.email).value||''):''; }
    function updMatch(){
      if(!cf.value){ match.textContent=''; match.className='pw-match'; return; }
      var ok=cf.value===pw.value;
      match.textContent=ok?'Passwords match':'Passwords do not match';
      match.className='pw-match '+(ok?'ok':'err');
    }
    function upd(){
      var v=pw.value, p=v?passwordProblem(v,email()):'', sc=scorePassword(v,p);
      var labels=['Use at least '+MIN_LEN+' characters',p,'Fair','Good','Strong'];
      bars.setAttribute('data-lvl',String(sc));
      lvl.textContent=labels[sc];
      updMatch();
    }
    pw.addEventListener('input',upd);
    cf.addEventListener('input',updMatch);
    if(o.email) $(o.email).addEventListener('input',upd);
    meters.push(upd);
  }
  bindStrength({pw:'signup-password',cf:'signup-confirm',bars:'pw-bars',lvl:'pw-lvl',match:'pw-match',email:'signup-email'});
  bindStrength({pw:'newpw-password',cf:'newpw-confirm',bars:'newpw-bars',lvl:'newpw-lvl',match:'newpw-match'});

  function bindCaps(ids,hintId){
    var hint=$(hintId);
    ids.forEach(function(id){
      var inp=$(id);
      ['keydown','keyup'].forEach(function(ev){
        inp.addEventListener(ev,function(e){
          hint.classList.toggle('show',!!(e.getModifierState && e.getModifierState('CapsLock')));
        });
      });
      inp.addEventListener('blur',function(){ hint.classList.remove('show'); });
    });
  }
  bindCaps(['signin-password'],'signin-caps');
  bindCaps(['signup-password','signup-confirm'],'signup-caps');
  bindCaps(['newpw-password','newpw-confirm'],'newpw-caps');

  /* refuse passwords found in known breaches. Only the first 5 hash characters leave the browser (k-anonymity). Fails open. */
  function isPwned(pw){
    if(!window.crypto||!crypto.subtle||!window.TextEncoder||!window.fetch) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-1',new TextEncoder().encode(pw)).then(function(buf){
      var hex=Array.prototype.map.call(new Uint8Array(buf),function(x){ return ('0'+x.toString(16)).slice(-2); }).join('').toUpperCase();
      var prefix=hex.slice(0,5), suffix=hex.slice(5);
      var ctl=window.AbortController?new AbortController():null;
      var timer=setTimeout(function(){ if(ctl) ctl.abort(); },4000);
      return fetch('https://api.pwnedpasswords.com/range/'+prefix,{headers:{'Add-Padding':'true'},signal:ctl?ctl.signal:undefined})
        .then(function(r){ clearTimeout(timer); return r.ok?r.text():''; })
        .then(function(txt){ return txt.split('\n').some(function(l){ var a=l.trim().split(':'); return a[0]===suffix && parseInt(a[1],10)>0; }); });
    }).catch(function(){ return false; });
  }

  /* ---------- show / hide password ---------- */
  var EYE='<svg class="eye-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>'+
    '<svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
  var eyes=[];
  [].forEach.call(document.querySelectorAll('.ax-row[data-pw]'),function(row){
    var inp=row.querySelector('input');
    var b=document.createElement('button');
    b.type='button'; b.className='pw-eye';
    b.setAttribute('aria-label','Show password');
    b.setAttribute('aria-pressed','false');
    b.setAttribute('aria-controls',inp.id);
    b.innerHTML=EYE;
    b.addEventListener('mousedown',function(e){ e.preventDefault(); });
    b.addEventListener('click',function(){
      var show=inp.type==='password';
      inp.type=show?'text':'password';
      b.setAttribute('aria-pressed',show?'true':'false');
      inp.focus();
      var n=inp.value.length;
      try{ inp.setSelectionRange(n,n); }catch(e){}
    });
    row.appendChild(b);
    eyes.push({inp:inp,btn:b});
  });
  function hidePasswords(){
    eyes.forEach(function(x){ x.inp.type='password'; x.btn.setAttribute('aria-pressed','false'); });
    [].forEach.call(document.querySelectorAll('.pw-caps'),function(el){ el.classList.remove('show'); });
  }
  /* never leave a password visible when the tab is hidden */
  document.addEventListener('visibilitychange',function(){ if(document.hidden) hidePasswords(); });

  /* ---------- sign-in throttle (client side, in memory) ---------- */
  var fails=0, lockUntil=0, lockTimer=0;
  function lockLeft(){ return Math.max(0,Math.ceil((lockUntil-Date.now())/1000)); }
  function tickLock(){
    var left=lockLeft(), btn=$('signin-submit');
    if(left>0){
      btn.disabled=true;
      showMsg('Too many attempts. Try again in '+left+' s.','err',true);
    }else{
      clearInterval(lockTimer); lockTimer=0;
      btn.disabled=false;
      if(authMsg.getAttribute('data-lock')) clearMsg();
    }
  }
  function registerFail(){
    fails++;
    if(fails>=5){
      lockUntil=Date.now()+Math.min(300,30*Math.pow(2,fails-5))*1000;
      if(lockTimer) clearInterval(lockTimer);
      tickLock();
      lockTimer=setInterval(tickLock,1000);
    }
  }

  /* ---------- dialog modes ---------- */
  function updateSocial(){
    social.hidden=!(googleReady && (mode==='signin'||mode==='signup'));
  }
  function setMode(m){
    mode=m;
    clearMsg();
    hidePasswords();
    Object.keys(panels).forEach(function(k){ panels[k].hidden=(k!==m); });
    authTabs.hidden=(m==='reset'||m==='newpw');
    tabSignin.setAttribute('aria-selected',m==='signin'?'true':'false');
    tabSignup.setAttribute('aria-selected',m==='signup'?'true':'false');
    var t={
      signin:['Sign in','Use your OpenInv account.'],
      signup:['Create your account','Free. Takes under a minute.'],
      reset:['Reset password','Enter your email. We will send you a link.'],
      newpw:['Choose a new password','Use at least '+MIN_LEN+' characters.']
    }[m];
    authTitle.textContent=t[0];
    authSub.textContent=t[1];
    updateSocial();
    if(!configured){
      showMsg('Sign-in is not set up yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in index.html.','info');
    }else if(!sb && !sbLoading){
      showMsg('Could not load the sign-in service. Check your connection and try again.','err');
    }
    if(m==='signin' && lockLeft()>0) tickLock();
  }
  function focusFirst(){
    if(!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    setTimeout(function(){
      var el=panels[mode].querySelector('input');
      if(el) el.focus();
    },60);
  }
  function openAuth(m){
    loadSb();
    checkGoogle();
    setMode(m||'signin');
    if(mobileMenu.classList.contains('open')){
      mobileMenu.classList.remove('open');
      menuBtn.setAttribute('aria-expanded','false');
    }
    if(!authDlg.open){
      if(authDlg.showModal) authDlg.showModal(); else authDlg.setAttribute('open','');
    }
    focusFirst();
  }
  function closeAuth(){
    if(authDlg.close) authDlg.close(); else authDlg.removeAttribute('open');
  }
  function clearForms(){
    Object.keys(panels).forEach(function(k){ panels[k].reset(); });
    hidePasswords();
    meters.forEach(function(f){ f(); });
    clearMsg();
  }
  function notReady(){
    showMsg('Loading sign-in…','info');
    loadSb().then(function(c){
      if(c) showMsg('Ready. Press the button again.','ok');
      else showMsg('Cannot reach the sign-in service. Check your connection and try again.','err');
    });
  }

  [].forEach.call(document.querySelectorAll('[data-open-auth]'),function(el){
    el.addEventListener('click',function(){ openAuth(el.getAttribute('data-open-auth')); });
    /* start fetching the sign-in library as soon as someone reaches for the button */
    el.addEventListener('pointerenter',loadSb,{once:true,passive:true});
    el.addEventListener('touchstart',loadSb,{once:true,passive:true});
  });
  $('auth-close').addEventListener('click',closeAuth);
  authDlg.addEventListener('click',function(e){ if(e.target===authDlg) closeAuth(); });
  authDlg.addEventListener('close',clearForms);
  tabSignin.addEventListener('click',function(){ setMode('signin'); focusFirst(); });
  tabSignup.addEventListener('click',function(){ setMode('signup'); focusFirst(); });
  $('to-reset').addEventListener('click',function(){ setMode('reset'); focusFirst(); });
  $('back-to-signin').addEventListener('click',function(){ setMode('signin'); focusFirst(); });
  ['signup-cookie-link','google-cookie-link'].forEach(function(id){
    $(id).addEventListener('click',closeAuth);
  });

  /* ---------- Google ---------- */
  /* Ask Supabase which providers are on. Hide the Google button when Google is off,
     so nobody lands on a raw error page. If the check fails, show the button. */
  function checkGoogle(){
    if(googleChecked || !configured) return;
    googleChecked=true;
    if(!window.fetch){ googleReady=true; updateSocial(); return; }
    fetch(SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:SUPABASE_ANON_KEY}})
      .then(function(r){ return r.ok?r.json():null; })
      .then(function(s){ googleReady=!(s && s.external && s.external.google===false); })
      .catch(function(){ googleReady=true; })
      .then(updateSocial);
  }
  googleBtn.addEventListener('click',function(){
    if(!configured) return;
    googleBtn.disabled=true;
    loadSb().then(function(c){
      if(!c){
        googleBtn.disabled=false;
        showMsg('Cannot reach the sign-in service. Check your connection and try again.','err');
        return;
      }
      try{ sessionStorage.setItem(TERMS_FLAG,new Date().toISOString()); }catch(e){}
      c.auth.signInWithOAuth({
        provider:'google',
        options:{redirectTo:redirectUrl(),queryParams:{prompt:'select_account'}}
      }).then(function(res){
        if(res && res.error){
          googleBtn.disabled=false;
          try{ sessionStorage.removeItem(TERMS_FLAG); }catch(e){}
          showMsg('Google sign-in failed. Try again or use your email.','err');
        }
      }).catch(function(){
        googleBtn.disabled=false;
        showMsg('Google sign-in failed. Try again or use your email.','err');
      });
    });
  });
  /* Record Terms acceptance for Google sign-ups, using the moment the person clicked. */
  function stampTerms(user){
    var at=null;
    try{ at=sessionStorage.getItem(TERMS_FLAG); sessionStorage.removeItem(TERMS_FLAG); }catch(e){}
    if(!at || !sb || !user) return;
    if(user.user_metadata && user.user_metadata.terms_accepted===true) return;
    sb.auth.updateUser({data:{terms_accepted:true,terms_version:TERMS_VERSION,terms_accepted_at:at,terms_accepted_via:'google'}});
  }

  /* ---------- signed-in state ---------- */
  function renderUser(user){
    var signedIn=!!(user && user.email);
    document.documentElement.classList.toggle('authed',signedIn);
    mobileAuth.textContent='';
    if(signedIn){
      navSignin.style.display='none';
      navSignup.style.display='none';
      navUserEmail.textContent=user.email;
      navUserEmail.title=user.email;
      navUser.classList.add('show');
      var who=document.createElement('span');
      who.className='user-email';
      who.style.cssText='font-size:13.5px;color:var(--muted)';
      who.textContent=user.email;
      var out=document.createElement('button');
      out.type='button'; out.className='btn btn-ghost btn-sm'; out.textContent='Sign out';
      out.addEventListener('click',handleSignOut);
      mobileAuth.appendChild(who);
      mobileAuth.appendChild(out);
    }else{
      navSignin.style.display='';
      navSignup.style.display='';
      navUserEmail.textContent='';
      navUser.classList.remove('show');
      [['signin','Sign in','btn btn-ghost btn-sm'],['signup','Create account','btn btn-primary btn-sm']].forEach(function(d){
        var b=document.createElement('button');
        b.type='button'; b.className=d[2]; b.style.flex='1'; b.textContent=d[1];
        b.setAttribute('data-open-auth',d[0]);
        b.addEventListener('click',function(){ openAuth(d[0]); });
        mobileAuth.appendChild(b);
      });
    }
  }
  function handleSignOut(){
    loadSb().then(function(c){
      if(!c) return;
      c.auth.signOut().then(function(){
        renderUser(null);
        if(mobileMenu.classList.contains('open')){
          mobileMenu.classList.remove('open');
          menuBtn.setAttribute('aria-expanded','false');
        }
      });
    });
  }
  navSignout.addEventListener('click',handleSignOut);

  /* ---------- forms ---------- */
  panels.signin.addEventListener('submit',function(e){
    e.preventDefault();
    if(lockLeft()>0) return;
    if(!sb){ notReady(); return; }
    var email=$('signin-email').value.trim(), password=$('signin-password').value;
    if(!isEmail(email)||!password){ showMsg('Enter your email and password.','err'); return; }
    var btn=$('signin-submit');
    busy(btn,true,'Signing in…');
    sb.auth.signInWithPassword({email:email,password:password}).then(function(res){
      busy(btn,false);
      if(res.error){
        registerFail();
        if(lockLeft()===0) showMsg(authError(res.error,'Could not sign in. Try again.'),'err');
        return;
      }
      fails=0;
      renderUser(res.data.user);
      closeAuth();
    }).catch(function(){
      busy(btn,false);
      showMsg('Could not sign in. Try again.','err');
    });
  });

  panels.signup.addEventListener('submit',function(e){
    e.preventDefault();
    if(!sb){ notReady(); return; }
    var email=$('signup-email').value.trim();
    var password=$('signup-password').value, confirm=$('signup-confirm').value;
    if(!isEmail(email)){ showMsg('Enter a valid email address.','err'); return; }
    var problem=passwordProblem(password,email);
    if(problem){ showMsg(problem,'err'); return; }
    if(password!==confirm){ showMsg('Passwords do not match.','err'); return; }
    if(!$('signup-terms').checked){ showMsg('Accept the Terms & Conditions to create an account.','err'); return; }
    var btn=$('signup-submit');
    busy(btn,true,'Creating account…');
    var notice='Check your inbox. If this email can register, we sent a confirmation link. Already have an account? Sign in.';
    isPwned(password).then(function(bad){
      if(bad) return {pwned:true};
      return sb.auth.signUp({
      email:email,
      password:password,
      options:{
        emailRedirectTo:redirectUrl(),
        data:{terms_accepted:true,terms_version:TERMS_VERSION,terms_accepted_at:new Date().toISOString()}
      }
      });
    }).then(function(res){
      busy(btn,false);
      if(res && res.pwned){ showMsg('That password appears in known data breaches. Choose a different one.','err'); return; }
      if(res.error){
        var m=(res.error.message||'').toLowerCase();
        /* same answer for new and existing emails, so the form cannot reveal who has an account */
        if(m.indexOf('already')!==-1||m.indexOf('registered')!==-1||m.indexOf('exists')!==-1){ showMsg(notice,'ok'); return; }
        showMsg(authError(res.error,'Could not create the account. Try again.'),'err');
        return;
      }
      if(res.data && res.data.session && res.data.user){
        renderUser(res.data.user);
        closeAuth();
      }else{
        showMsg(notice,'ok');
      }
    }).catch(function(){
      busy(btn,false);
      showMsg('Could not create the account. Try again.','err');
    });
  });

  var resetTimer=0;
  panels.reset.addEventListener('submit',function(e){
    e.preventDefault();
    if(resetTimer) return;
    if(!sb){ notReady(); return; }
    var email=$('reset-email').value.trim();
    if(!isEmail(email)){ showMsg('Enter a valid email address.','err'); return; }
    var btn=$('reset-submit');
    busy(btn,true,'Sending…');
    sb.auth.resetPasswordForEmail(email,{redirectTo:redirectUrl()}).then(function(res){
      busy(btn,false);
      if(res.error && authError(res.error,'')!==''){ showMsg(authError(res.error,''),'err'); return; }
      showMsg('If an account exists for that email, we sent a reset link.','ok');
      /* 60 second cooldown limits email spam */
      var left=60;
      btn.disabled=true;
      btn.setAttribute('data-label',btn.textContent);
      btn.textContent='Send again in '+left+' s';
      resetTimer=setInterval(function(){
        left--;
        if(left<=0){
          clearInterval(resetTimer); resetTimer=0;
          btn.textContent=btn.getAttribute('data-label'); btn.removeAttribute('data-label'); btn.disabled=false;
        }else{
          btn.textContent='Send again in '+left+' s';
        }
      },1000);
    }).catch(function(){
      busy(btn,false);
      showMsg('Could not send the link. Try again.','err');
    });
  });

  panels.newpw.addEventListener('submit',function(e){
    e.preventDefault();
    if(!sb){ notReady(); return; }
    var password=$('newpw-password').value, confirm=$('newpw-confirm').value;
    var problem=passwordProblem(password,'');
    if(problem){ showMsg(problem,'err'); return; }
    if(password!==confirm){ showMsg('Passwords do not match.','err'); return; }
    var btn=$('newpw-submit');
    busy(btn,true,'Saving…');
    sb.auth.updateUser({password:password}).then(function(res){
      busy(btn,false);
      if(res.error){ showMsg(authError(res.error,'Could not save the password. Try again.'),'err'); return; }
      showMsg('Password updated.','ok');
      setTimeout(closeAuth,1400);
    }).catch(function(){
      busy(btn,false);
      showMsg('Could not save the password. Try again.','err');
    });
  });

  /* ---------- session ---------- */
  function initSession(){
    if(!sb) return;
    sb.auth.getSession().then(function(res){
      renderUser(res.data && res.data.session ? res.data.session.user : null);
    });
    sb.auth.onAuthStateChange(function(event,session){
      /* no Supabase calls inside this callback; defer them */
      renderUser(session ? session.user : null);
      if(event==='PASSWORD_RECOVERY') setTimeout(function(){ openAuth('newpw'); },0);
      if(event==='SIGNED_IN' && session) setTimeout(function(){ stampTerms(session.user); },0);
    });
  }

  /* load the library early only for people who are probably signed in, or returning from an email or Google link */
  function hasSession(){
    try{ return configured && !!localStorage.getItem('sb-'+SUPABASE_URL.split('//')[1].split('.')[0]+'-auth-token'); }catch(e){ return false; }
  }
  var returned=location.hash+location.search;
  var fromLink=/access_token|refresh_token|type=recovery|type=signup|[?&]code=/.test(returned);
  var linkError=/[?&#]error(_code|_description)?=/.test(returned);
  if(!configured) renderUser(null);
  if(configured && (hasSession()||fromLink)){
    if(window.requestIdleCallback) requestIdleCallback(loadSb,{timeout:1500}); else setTimeout(loadSb,300);
  }
  if(/[?&]signin=1(&|$)/.test(location.search)){
    try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
    setTimeout(function(){ openAuth('signin'); },0);
  }
  if(linkError){
    try{ history.replaceState(null,'',location.pathname); }catch(e){}
    openAuth('signin');
    showMsg('That sign-in link did not work or was cancelled. Try again.','err');
  }
})();
