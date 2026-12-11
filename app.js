/* REAL PLAYERS · app.js v2 · auth + database + wallet layer on top of the existing UI. Uses ONLY the public anon key. */
var RP_OK=!!(window.RP_CONFIG&&RP_CONFIG.url&&RP_CONFIG.key&&!/YOUR_/.test(RP_CONFIG.url+RP_CONFIG.key));
var CONFIGURED=RP_OK&&typeof supabase!=='undefined';
var sb=null,me=null,prof=null,ROOMS={},curP='Daily',DAYS={Daily:1,Weekly:7,Monthly:30,"All-time":null};
var REF=(new URLSearchParams(location.search).get('ref')||'').replace(/[^A-Za-z0-9]/g,'').slice(0,12);
var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function msg(m,e){toast((e?'⚠ ':'✔ ')+m)}
function busy(b,on){b.disabled=on;b.classList.toggle('ld',on)}
function setT(id,t){var e=$(id);if(e)e.textContent=t}
function fd(d){return d?new Date(d).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'—'}
function nice(e){var m=(e&&e.message)||'Something went wrong';
 if(/Could not find the function|schema cache|relation .* does not exist/i.test(m))return'This feature needs the latest database migration (see README, migrations/002)';
 if(/game_uid/.test(m)&&/duplicate|unique/i.test(m))return'This Game UID is already used by another account';
 if(/username/.test(m)&&/duplicate|unique/i.test(m))return'This username is already taken';
 if(/profiles_username_check/.test(m))return'Username must be 3–20 letters, numbers or _';
 if(/profiles_game_uid_check/.test(m))return'Game UID must be 5–25 letters or numbers';
 if(/Invalid login credentials/i.test(m))return'Wrong email or password';
 if(/Email not confirmed/i.test(m))return'Please confirm your email first (check your inbox)';
 if(/already registered/i.test(m))return'This email is already registered. Please login';
 if(/rate limit|too many/i.test(m))return'Too many attempts. Please wait a minute';
 if(/Failed to fetch|NetworkError/i.test(m))return'No internet connection';
 return m}

/* ---------- premium login / register screen (black, electric blue, gold) ---------- */
document.head.insertAdjacentHTML('beforeend',`<style>
.inp{width:100%;background:#080e1d;border:1px solid #1d2d52;color:var(--t);border-radius:12px;padding:12px;margin:5px 0;font-size:16px;font-family:inherit}
#auth{position:fixed;inset:0;z-index:50;display:none;overflow-y:auto;background:#04060c;align-items:flex-start;justify-content:center;padding:0;min-height:100dvh}#auth.on{display:flex}
.aglow{position:fixed;inset:0;pointer-events:none;background:radial-gradient(520px 360px at 50% -40px,#2f7bff44,transparent),radial-gradient(420px 320px at 100% 100%,#ffc83d1f,transparent),radial-gradient(420px 320px at 0% 70%,#2f7bff22,transparent);animation:drift 12s ease-in-out infinite alternate}
@keyframes drift{to{transform:translate3d(0,-12px,0) scale(1.05)}}
.abox{position:relative;width:min(430px,100%);margin:0 auto;padding:22px 20px 28px;animation:up .5s ease both}@keyframes up{from{opacity:0;transform:translateY(16px)}}
.alogo{display:block;width:112px;height:112px;margin:6px auto 4px;border-radius:26px;object-fit:cover;border:2px solid #ffc83d66;box-shadow:0 0 34px #2f7bff77,0 0 0 6px #2f7bff14;animation:pulse 3.4s ease-in-out infinite}@keyframes pulse{50%{box-shadow:0 0 44px #ffc83daa,0 0 0 6px #ffc83d14}}
.aTitle{font:700 38px/1.05 Rajdhani,"Arial Narrow",system-ui,sans-serif;text-align:center;margin:12px 0 4px;letter-spacing:.5px}.aTitle span{color:#ffc83d}.aSub{text-align:center;color:#8d9ac0;font-size:14px;margin:0 0 16px}
.atabs{display:flex;background:#080e1d;border:1px solid #12203f;border-radius:16px;padding:5px;margin-bottom:14px}
.atabs button{flex:1;background:none;border:0;color:#8d9ac0;padding:12px;font:700 16px Rajdhani,system-ui,sans-serif;letter-spacing:1px;cursor:pointer;border-radius:12px;transition:.25s}
.atabs button.on{background:linear-gradient(180deg,#3d8bff,#1f66e0);color:#fff;box-shadow:0 0 18px #2f7bff77}
.f{position:relative;margin:12px 0}.f input{width:100%;background:#080e1d;border:1px solid #1d2d52;border-radius:16px;padding:22px 46px 8px 16px;color:#eef2ff;font-size:16px;outline:0;transition:.2s;font-family:inherit}
.f input:focus{border-color:#2f7bff;box-shadow:0 0 0 3px #2f7bff33,0 0 18px #2f7bff33}
.f label{position:absolute;left:16px;top:17px;margin:0;display:block;color:#8d9ac0;font-size:15px;pointer-events:none;transition:.2s}
.f input:focus+label,.f input:not(:placeholder-shown)+label{top:7px;font-size:11px;color:#29a3ff}
.eye{position:absolute;right:10px;top:12px;background:none;border:0;font-size:18px;cursor:pointer;color:#8d9ac0}
.meter{height:4px;background:#16213f;border-radius:3px;overflow:hidden}.meter i{display:block;height:100%;width:0;background:#ff5470;transition:.3s}
.chk{display:flex;justify-content:flex-start;gap:10px;align-items:flex-start;font-size:13px;color:#8d9ac0;margin:12px 0;line-height:1.4}.chk input{width:18px;height:18px;accent-color:#2f7bff;flex:none}
.goldbtn{display:block;width:100%;border:0;border-radius:18px;padding:15px;font:700 19px Rajdhani,system-ui,sans-serif;letter-spacing:1.5px;color:#1a1200;cursor:pointer;background:linear-gradient(180deg,#ffd45e,#e5a200);box-shadow:0 8px 24px #ffc83d44;position:relative}
.goldbtn::before{content:"";position:absolute;inset:0;border-radius:18px;background:linear-gradient(110deg,transparent 35%,#ffffff55 50%,transparent 65%);background-size:220% 100%;animation:shine 3.2s linear infinite;pointer-events:none}@keyframes shine{from{background-position:120% 0}to{background-position:-120% 0}}
.gbtn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;border:1px solid #243a6b;border-radius:16px;padding:13px;font-weight:600;color:#fff;background:#0b1428;cursor:pointer;font-size:15px;font-family:inherit}
.or{display:flex;align-items:center;gap:10px;color:#6f7ca3;font-size:13px;margin:16px 0}.or::before,.or::after{content:"";flex:1;height:1px;background:#1d2d52}
.lk{color:#29a3ff;font-size:14px;text-align:center;margin-top:14px;cursor:pointer}
.amsg{min-height:20px;font-size:13px;margin-top:10px;text-align:center}.amsg.err{color:#ff7a90}.amsg.ok{color:#5dff9a}
.ax{position:absolute;right:14px;top:14px;background:#0b1428;border:1px solid #1d2d52;border-radius:12px;width:38px;height:38px;color:#8d9ac0;font-size:18px;cursor:pointer;z-index:2}
.ld{position:relative;color:transparent!important;pointer-events:none}.ld::after{content:"";position:absolute;inset:0;margin:auto;width:18px;height:18px;border:2px solid #0004;border-top-color:#000;border-radius:50%;animation:spin .7s linear infinite}
.btn.ld::after{border-top-color:#1a1200}@keyframes spin{to{transform:rotate(360deg)}}
@media (max-height:760px){.alogo{width:84px;height:84px}.aTitle{font-size:32px}}@media (prefers-reduced-motion:reduce){#auth *,#auth *::before{animation:none!important;transition:none!important}}
</style>`);
document.body.insertAdjacentHTML('beforeend',`<div id="auth"><div class="aglow"></div><div class="abox"><button class="ax" id="aX" aria-label="Close">✕</button>
<img class="alogo" src="assets/logo.webp" alt="REAL PLAYERS">
<h1 class="aTitle" id="aTitle">Welcome <span>Back</span></h1><p class="aSub" id="aSub">Log in to join tournaments and win rewards</p>
<div class="atabs" id="aTabs"><button id="tL" class="on">LOGIN</button><button id="tR">REGISTER</button></div>
<div id="pEmail">
<div class="f" id="fU" hidden><input id="aUser" placeholder=" " maxlength="20" autocomplete="username"><label for="aUser">Username</label></div>
<div class="f" id="fM"><input id="aMail" type="email" placeholder=" " autocomplete="email"><label for="aMail">Email</label></div>
<div class="f"><input id="aPass" type="password" placeholder=" " autocomplete="current-password"><label for="aPass" id="aPL">Password</label><button class="eye" id="aEye" type="button" aria-label="Show password">👁</button></div>
<div class="meter" id="aMeter" hidden><i></i></div>
<div class="f" id="fR" hidden><input id="aRef" placeholder=" " maxlength="12" autocomplete="off"><label for="aRef">Referral code (optional)</label></div>
<label class="chk" id="fT" hidden><input type="checkbox" id="aAge"><span>I am 18 or older and I accept the Terms &amp; Rules.</span></label>
<button class="goldbtn" id="aGo" style="margin-top:14px">LOGIN</button><div class="lk" id="aForgot">Forgot password?</div></div>
<div id="pPhone" hidden><div class="f"><input id="aTel" type="tel" placeholder=" " autocomplete="tel"><label for="aTel">Mobile (+919876543210)</label></div>
<div class="f" hidden><input id="aOtp" inputmode="numeric" maxlength="6" placeholder=" " autocomplete="one-time-code"><label for="aOtp">6-digit OTP</label></div><button class="goldbtn" id="aSend">SEND OTP</button></div>
<div id="aAlt"><div class="or">Or continue with</div><button class="gbtn" id="aG"><svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>Google</button><div class="lk" id="aMode">Use mobile OTP instead</div></div>
<div class="amsg" id="aMsg" role="status"></div></div></div>`);
var mode='login',phone=false,otpSent=false;
function aMsg(t,ok){var e=$('aMsg');e.textContent=t||'';e.className='amsg'+(t?(ok?' ok':' err'):'')}
function paint(){var rec=mode==='recover',reg=mode==='register';
 $('tL').classList.toggle('on',mode==='login');$('tR').classList.toggle('on',reg);$('aTabs').hidden=rec;
 $('fU').hidden=$('fR').hidden=$('fT').hidden=$('aMeter').hidden=!reg;$('fM').hidden=rec;$('aForgot').hidden=mode!=='login';$('aAlt').hidden=rec;
 $('pEmail').hidden=phone&&!rec;$('pPhone').hidden=!(phone&&!rec);$('aMode').textContent=phone?'Use email instead':'Use mobile OTP instead';
 $('aGo').textContent=rec?'SAVE NEW PASSWORD':reg?'CREATE ACCOUNT':'LOGIN';$('aPL').textContent=rec?'New password (min 8)':'Password';
 $('aPass').autocomplete=mode==='login'?'current-password':'new-password';$('aX').hidden=rec;$('aTitle').innerHTML=rec?'New <span>Password</span>':reg?'Join <span>REAL PLAYERS</span>':'Welcome <span>Back</span>';$('aSub').textContent=rec?'Choose a strong new password':reg?'Create your player account':'Log in to join tournaments and win rewards';aMsg('')}
function openAuth(m){if(!CONFIGURED)return msg('Demo mode: add your Supabase keys in config.js',1);mode=m||'login';phone=false;paint();
 if(REF&&!$('aRef').value)$('aRef').value=REF;$('auth').classList.add('on');document.body.style.overflow='hidden';setTimeout(function(){$(mode==='register'?'aUser':'aMail').focus()},60)}
function closeAuth(){$('auth').classList.remove('on');document.body.style.overflow=''}
$('aX').onclick=closeAuth;$('tL').onclick=function(){mode='login';paint()};$('tR').onclick=function(){mode='register';paint()};
$('aMode').onclick=function(){phone=!phone;paint()};$('aEye').onclick=function(){var p=$('aPass');p.type=p.type==='password'?'text':'password'};
$('aPass').oninput=function(){var v=this.value,s=0;if(v.length>=8)s++;if(v.length>=12)s++;if(/[a-z]/.test(v)&&/[A-Z]/.test(v))s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v))s++;
 var i=$('aMeter').firstChild;i.style.width=(s*20)+'%';i.style.background=s<3?'#ff5470':s<4?'#ffc83d':'#5dff9a'};
$('aGo').onclick=async function(){var b=this,m=$('aMail').value.trim(),p=$('aPass').value;aMsg('');
 try{if(mode==='recover'){if(p.length<8)throw new Error('Password must be at least 8 characters');busy(b,1);var u=await sb.auth.updateUser({password:p});if(u.error)throw u.error;
   mode='login';closeAuth();msg('Password updated');setTimeout(refreshAll,0);return}
  if(!/^\S+@\S+\.\S+$/.test(m))throw new Error('Enter a valid email address');if(p.length<8)throw new Error('Password must be at least 8 characters');
  if(mode==='register'){var un=$('aUser').value.trim();if(!/^[A-Za-z0-9_]{3,20}$/.test(un))throw new Error('Username: 3–20 letters, numbers or _');
   if(!$('aAge').checked)throw new Error('Please confirm you are 18+ and accept the Terms');busy(b,1);
   var r=await sb.auth.signUp({email:m,password:p,options:{data:{username:un,ref:$('aRef').value.trim(),age_ok:'true',terms_ok:'true'}}});if(r.error)throw r.error;
   if(!r.data.session){mode='login';paint();aMsg('Account created! Check your email to confirm, then login.',1)}else{closeAuth();msg('Welcome to REAL PLAYERS!')}}
  else{busy(b,1);var l=await sb.auth.signInWithPassword({email:m,password:p});if(l.error)throw l.error;closeAuth();msg('Logged in')}
 }catch(e){aMsg(nice(e))}finally{busy(b,0)}};
$('aForgot').onclick=async function(){var m=$('aMail').value.trim();if(!/^\S+@\S+\.\S+$/.test(m))return aMsg('Enter your email above first');
 var r=await sb.auth.resetPasswordForEmail(m,{redirectTo:location.href.split('#')[0].split('?')[0]});aMsg(r.error?nice(r.error):'Password reset link sent. Check your email.',!r.error)};
$('aG').onclick=async function(){var r=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.href.split('#')[0].split('?')[0]}});if(r.error)aMsg(nice(r.error))};
$('aSend').onclick=async function(){var b=this,t=$('aTel').value.trim().replace(/[\s-]/g,'');aMsg('');
 if(!/^\+\d{10,15}$/.test(t))return aMsg('Enter your number with country code, e.g. +919876543210');busy(b,1);
 try{if(!otpSent){var r=await sb.auth.signInWithOtp({phone:t});if(r.error)throw r.error;otpSent=true;$('aOtp').parentNode.hidden=false;b.textContent='VERIFY OTP';aMsg('OTP sent to '+t,1)}
  else{var v=await sb.auth.verifyOtp({phone:t,token:$('aOtp').value.trim(),type:'sms'});if(v.error)throw v.error;closeAuth();msg('Logged in')}}
 catch(e){aMsg(nice(e))}busy(b,0)};

/* ---------- header, profile extras, support form ---------- */
var lg=document.createElement('button');lg.className='chip';lg.textContent='Login';$('bell').parentNode.insertBefore(lg,$('coinChip'));
lg.onclick=async function(){if(me){await sb.auth.signOut();msg('Logged out')}else openAuth('login')};
$('coinChip').onclick=function(){document.querySelector('nav [data-s="wallet"]').click()};
$('bell').onclick=function(){if(!CONFIGURED||!me)return openAuth('login');var n=Object.keys(ROOMS).length;msg(n?'Room details are open for '+n+' match(es). See My Matches.':'No new notifications',0)};
$('me').querySelector('.card').insertAdjacentHTML('afterend',`<div class="card"><input class="inp" id="uidIn" placeholder="Enter your Game UID" autocomplete="off"><button class="btn" id="uidBtn">SAVE GAME UID</button>
<button class="btn" id="uidReq" style="background:#1c1c2c;border:1px solid #ffc83d;color:#ffc83d">REQUEST UID VERIFICATION</button><p class="note" id="uidNote">Admins verify your Game UID. Changing it later needs re-verification.</p></div>
<a id="adminLink" href="admin.html" class="btn" style="display:none;text-align:center;text-decoration:none">OPEN ADMIN PANEL</a>`);
$('me').insertAdjacentHTML('beforeend',`<h2>Help &amp; Support</h2><div class="card"><select id="dK" class="inp"><option value="result">Result dispute</option><option value="tournament">Tournament issue</option><option value="other">Other</option></select>
<textarea id="dM" class="inp" rows="3" maxlength="1000" placeholder="Describe the problem (min 5 characters)"></textarea><button class="btn" id="dBtn">SEND COMPLAINT</button></div><div class="card" id="dList"><p class="note">Login to see your complaints.</p></div>`);
$('uidBtn').onclick=async function(){if(!CONFIGURED)return msg('Connect Supabase in config.js first',1);if(!me)return openAuth('login');
 var v=$('uidIn').value.replace(/\s/g,'');if(!/^[A-Za-z0-9]{5,25}$/.test(v))return msg('Game UID must be 5–25 letters or numbers',1);
 busy(this,1);var r=await sb.from('profiles').update({game_uid:v}).eq('id',me.id);busy(this,0);if(r.error)return msg(nice(r.error),1);$('uidIn').value='';msg('Game UID saved');loadProfile()};
$('uidReq').onclick=async function(){if(!CONFIGURED)return msg('Connect Supabase in config.js first',1);if(!me)return openAuth('login');busy(this,1);
 var r=await sb.rpc('request_uid_verification');busy(this,0);if(r.error)return msg(nice(r.error),1);msg('Verification requested. An admin will review it.');loadProfile()};
$('dBtn').onclick=async function(){if(!CONFIGURED)return msg('Connect Supabase in config.js first',1);if(!me)return openAuth('login');var t=$('dM').value.trim();
 if(t.length<5)return msg('Please describe the problem (min 5 characters)',1);busy(this,1);
 var r=await sb.from('disputes').insert({user_id:me.id,kind:$('dK').value,message:t});busy(this,0);if(r.error)return msg(nice(r.error),1);$('dM').value='';msg('Complaint sent. Support will review it.');loadDisputes()};
function adminBits(on){var h=document.querySelectorAll('#me h2');for(var i=0;i<h.length;i++)if(/Branding/.test(h[i].textContent)){h[i].style.display=on?'':'none';h[i].nextElementSibling.style.display=on?'':'none'}
 $('adminLink').style.display=on?'block':'none'}

/* ---------- data loading ---------- */
async function loadProfile(){var s=document.querySelectorAll('#me .stats b'),B=$('pBadge');
 if(!me){prof=null;lg.textContent='Login';setT('pName','Guest');setT('pId','—');setT('pUid','—');setT('pXp','Level 1');setT('pXpN','0 / 250 XP');$('pXpF').style.width='0%';setT('pRef','—');setT('coinChip','🪙 —');
  B.className='tag full';B.textContent='Not logged in';for(var i=0;i<s.length;i++)s[i].textContent=(i===3?'0%':'0');adminBits(false);return}
 lg.textContent='Logout';var r=await sb.from('profiles').select('*').eq('id',me.id).single();if(r.error)return msg(nice(r.error),1);prof=r.data;
 setT('pName',prof.username);setT('pId',prof.player_id);setT('pUid',prof.game_uid||'Not set');setT('pRef',prof.referral_code);setT('coinChip','🪙 '+prof.coins);
 var lv=1+Math.floor(prof.xp/250),into=prof.xp%250;setT('pXp','Level '+lv);setT('pXpN',into+' / 250 XP');$('pXpF').style.width=(into/250*100)+'%';
 if(prof.game_uid_verified){B.className='tag open';B.textContent='✔ Verified'}else if(prof.uid_verify_requested_at){B.className='tag';B.textContent='Verification pending'}else{B.className='tag full';B.textContent=prof.game_uid?'Not verified':'Add Game UID'}
 $('uidReq').style.display=prof.game_uid&&!prof.game_uid_verified&&!prof.uid_verify_requested_at?'':'none';adminBits(prof.role==='admin');
 var m=await sb.from('match_results').select('kills,placement').eq('user_id',me.id).eq('status','verified'),d=m.data||[];
 var wn=d.filter(function(x){return x.placement===1}).length;s[0].textContent=d.length;s[1].textContent=d.reduce(function(a,x){return a+x.kills},0);s[2].textContent=wn;s[3].textContent=d.length?Math.round(wn/d.length*100)+'%':'0%'}
async function loadRooms(){if(!me){ROOMS={};return}var r=await sb.from('tournament_rooms').select('*');ROOMS={};(r.data||[]).forEach(function(x){ROOMS[x.tournament_id]=x});render()}
async function loadTours(){var r=await sb.from('tournaments_view').select('*').order('starts_at');if(r.error)return msg('Could not load tournaments: '+nice(r.error),1);
 var mine={};if(me){var g=await sb.from('registrations').select('tournament_id').eq('user_id',me.id);(g.data||[]).forEach(function(x){mine[x.tournament_id]=1})}
 T=r.data.map(function(t){return{id:t.id,g:esc(t.game),m:esc(t.mode),mp:esc(t.map),f:(t.entry_fee_minor>0?'₹'+(t.entry_fee_minor/100):'Free'),iso:t.starts_at,p:esc(t.prize_pool),s:t.filled,team:t.team_size,st:t.status,
  w:new Date(t.starts_at).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})}});
 joined=mine;CAP=r.data[0]?r.data[0].capacity:48;render();loadRooms()}
async function loadWinners(){var r=await sb.rpc('recent_winners');if(r.error){$('winners').innerHTML='<p class="note">Could not load winners.</p>';return}
 $('winners').innerHTML=r.data.length?r.data.map(function(w){return'<div class="lb"><div class="rk">🏆</div><div class="sp">'+esc(w.username)+' <small class="note">'+esc(w.game)+' · '+esc(w.mode)+'</small></div><span class="note">'+w.kills+' kills</span></div>'}).join(''):'<div class="empty">No winners yet.<br>Verified match winners appear here.</div>'}
async function loadWallet(){if(!me){setT('wBal','—');setT('wIn','—');setT('wOut','—');setT('wBon','—');setT('wRef','—');$('wHist').innerHTML='<div class="empty">Login to see your history.</div>';$('wPrize').innerHTML='<div class="empty">Login to see your sponsor prizes.</div>';return}
 var res=await Promise.all([sb.from('profiles').select('coins').eq('id',me.id).single(),sb.from('coin_ledger').select('amount,reason,created_at').order('id',{ascending:false}).limit(100),
  sb.from('prize_awards').select('amount,status,created_at,paid_at,reference').order('id',{ascending:false}).limit(50)]),pr=res[0],l=res[1],p=res[2];
 if(pr.data)setT('wBal','🪙 '+pr.data.coins);var L=l.data||[],inn=0,out=0;L.forEach(function(x){if(x.amount>0)inn+=x.amount;else out-=x.amount});setT('wIn','+'+inn);setT('wOut','-'+out);var bon=0,rf=0;L.forEach(function(x){if(x.reason==='signup_bonus')bon+=x.amount;if(x.reason==='referral_bonus')rf+=x.amount});setT('wBon','+'+bon);setT('wRef','+'+rf);
 var N={signup_bonus:'Welcome bonus',referral_bonus:'Referral bonus'};
 $('wHist').innerHTML=L.length?L.map(function(x){return'<div class="lb"><div class="sp">'+esc(N[x.reason]||x.reason)+'<br><small class="note">'+fd(x.created_at)+'</small></div><b class="'+(x.amount>0?'plus':'minus')+'">'+(x.amount>0?'+':'')+x.amount+'</b></div>'}).join(''):'<p class="note">No transactions yet.</p>';
 var P=p.data||[];$('wPrize').innerHTML=P.length?P.map(function(x){return'<div class="lb"><div class="sp">₹'+Number(x.amount).toFixed(2)+'<br><small class="note">'+fd(x.created_at)+'</small></div><span class="tag '+(x.status==='paid'?'open':'full')+'">'+(x.status==='paid'?'Paid by sponsor':x.status==='pending'?'Awaiting sponsor':'Cancelled')+'</span></div>'}).join(''):'<p class="note">No sponsor prizes yet.</p>'}
async function loadDisputes(){if(!me){$('dList').innerHTML='<p class="note">Login to see your complaints.</p>';return}
 var r=await sb.from('disputes').select('kind,message,status,admin_note,created_at').order('id',{ascending:false}).limit(20),D=r.data||[];
 $('dList').innerHTML=D.length?D.map(function(x){return'<div class="lb"><div class="sp"><b>'+esc(x.kind)+'</b> · '+esc(x.message.slice(0,90))+(x.admin_note?'<br><small class="gold">Support: '+esc(x.admin_note)+'</small>':'')+'</div><span class="tag '+(x.status==='open'?'full':'open')+'">'+esc(x.status)+'</span></div>'}).join(''):'<p class="note">No complaints sent.</p>'}
async function loadTop(){var r=await sb.rpc('leaderboard_period',{p_days:null});TOP=(r.data||[]).slice(0,3).map(function(p){return{username:p.username,points:p.points}});renderTop()}
function refreshAll(){loadTop();loadProfile();loadTours();loadWinners();loadWallet();loadDisputes();lb(curP)}

/* ---------- overrides of the existing UI functions ---------- */
var _card=card,_lb=lb;
card=function(t){var h=_card(t),r=ROOMS[t.id];if(joined[t.id]&&r)h=h.replace('Room ID and password appear here 5 minutes before the match.','<b class="gold">Room ID: '+esc(r.room_id||'—')+' · Password: '+esc(r.room_password||'—')+'</b>');return h};
join=async function(id){if(!CONFIGURED)return msg('Demo mode: add your Supabase keys in config.js',1);if(!me)return openAuth('login');
 var r=await sb.rpc('join_tournament',{p_tournament:id});
 if(r.error&&/Please confirm/.test(r.error.message)&&confirm('I confirm I am 18+ and accept the Terms & Rules.')){var c=await sb.rpc('accept_terms');if(c.error)return msg(nice(c.error),1);r=await sb.rpc('join_tournament',{p_tournament:id})}
 if(r.error)return msg(nice(r.error),1);msg('Registered! Free entry confirmed.');loadTours()};
lb=async function(k){curP=k;if(!CONFIGURED)return _lb(k);
 document.querySelectorAll('#tabs button').forEach(function(b){var on=b.textContent===k;b.className='chip'+(on?' on':'');b.style.borderColor=on?'var(--g)':'#2a2a3d'});
 $('lb').innerHTML='<p class="note">Loading…</p>';var r=await sb.rpc('leaderboard_period',{p_days:DAYS[k]});
 if(r.error){$('lb').innerHTML='<p class="note">Could not load the leaderboard.</p>';return msg(nice(r.error),1)}
 $('lb').innerHTML=lbHtml(r.data)};

/* ---------- Duo/Squad teams + kill proofs (needs migrations/002_teams_and_proofs.sql) ---------- */
var TEAMS=[],CLAIMS={};
document.head.insertAdjacentHTML('beforeend','<style>#tm{position:fixed;inset:0;z-index:55;display:none;background:#000c;align-items:center;justify-content:center;padding:14px;overflow-y:auto}#tm.on{display:flex}.tmb{position:relative;width:min(440px,100%);margin:auto;background:#14141f;border:1px solid #3d2a70;border-radius:18px;padding:20px 16px;max-height:92dvh;overflow-y:auto}.tmb h2{padding-right:30px}.tmb label{display:block;font-size:12px;color:#9a9ab0;margin-top:8px}.tmb .btn{margin-top:10px}</style>');
document.body.insertAdjacentHTML('beforeend','<div id="tm"><div class="tmb"><button class="ax" id="tmX" aria-label="Close">✕</button><div id="tmBody"></div></div></div>');
function openM(h){$('tmBody').innerHTML=h;$('tm').classList.add('on')}
function closeM(){$('tm').classList.remove('on')}
$('tmX').onclick=closeM;$('tm').onclick=function(e){if(e.target===this)closeM()};
$('tours').insertAdjacentHTML('afterbegin','<div id="invBox"></div>');
function myTeam(tid){return TEAMS.find(function(x){return x.tournament_id==tid&&x.my_status==='accepted'})}
async function loadTeams(){if(!me||!CONFIGURED){TEAMS=[];return}var r=await sb.rpc('my_team_overview');TEAMS=(r.error||!Array.isArray(r.data))?[]:r.data}
async function loadClaims(){CLAIMS={};if(!me||!CONFIGURED)return;var r=await sb.from('kill_claims').select('tournament_id,claimed_kills,claimed_placement,status,admin_note').order('id',{ascending:false});(r.data||[]).forEach(function(c){CLAIMS[c.tournament_id]=c})}
function renderInvites(){var el=$('invBox');if(!el)return;var inv=TEAMS.filter(function(x){return x.my_status==='invited'});
 el.innerHTML=inv.length?'<h2>Team invitations</h2>'+inv.map(function(x){return`<div class="card"><b>${esc(x.name)}</b> invited you<br><small class="note">${esc(x.game)} · ${esc(x.mode)} · ${fd(x.starts_at)}</small><div class="wbtn"><button class="btn" onclick="respondInvite(${x.my_member_id},true)">ACCEPT</button><button class="btn" style="background:#3a1520;color:#ff9aab;box-shadow:none" onclick="respondInvite(${x.my_member_id},false)">DECLINE</button></div></div>`}).join(''):''}
var _loadTours=loadTours;
loadTours=async function(){await _loadTours();await loadTeams();await loadClaims();render();renderInvites()};
var _card2=card;
card=function(t){var h=_card2(t);if(!CONFIGURED)return h;function add(x){h=h.replace(/<\/div>$/,x+'</div>')}
 if(t.team>1){if(!joined[t.id]){h=h.replace('onclick="join('+t.id+')"','onclick="teamStart('+t.id+')"').replace('>JOIN TOURNAMENT<','>CREATE TEAM<')}
  else{var m=myTeam(t.id);add('<button class="btn" onclick="teamPanel('+t.id+')">MANAGE TEAM'+(m?' · '+esc(m.name):'')+'</button>')}}
 if(joined[t.id]&&(t.st==='live'||t.st==='finished')){var c=CLAIMS[t.id];
  if(!c)add('<button class="btn" onclick="claimStart('+t.id+')">SUBMIT KILLS &amp; PROOF</button>');
  else if(c.status==='pending')add('<p class="note">⏳ Proof submitted ('+c.claimed_kills+' kills). Waiting for admin review.</p>');
  else if(c.status==='approved')add('<p class="note" style="color:#5dff9a">✔ Kills approved. Points added to the leaderboard.</p>');
  else add('<p class="note" style="color:#ff7a90">✖ Rejected: '+esc(c.admin_note||'contact support')+'</p><button class="btn" onclick="claimStart('+t.id+')">RESUBMIT PROOF</button>')}
 return h};
function teamStart(tid){if(!me)return openAuth('login');var t=T.find(function(x){return x.id===tid})||{};
 openM('<h2 style="margin-top:0">Create team</h2><p class="note">'+(t.m||'')+' · '+(t.team||2)+' players per team. You become the captain and invite teammates by Player ID.</p><input class="inp" id="tnName" maxlength="24" placeholder="Team name (2–24 letters or numbers)" autocomplete="off"><button class="btn" id="tnGo" onclick="teamCreate('+tid+')">CREATE TEAM</button>')}
async function teamCreate(tid){var n=$('tnName').value.trim();if(!/^[A-Za-z0-9 _-]{2,24}$/.test(n))return msg('Team name: 2–24 letters, numbers, spaces, _ or -',1);
 var b=$('tnGo');busy(b,1);var r=await sb.rpc('create_team',{p_tournament:tid,p_name:n});busy(b,0);if(r.error)return msg(nice(r.error),1);
 closeM();msg('Team created. Invite your teammates!');await loadTours();teamPanel(tid)}
async function teamPanel(tid){var m=myTeam(tid);if(!m)return msg('Team not found',1);var cap=m.captain_id===me.id,sz=m.team_size,started=new Date(m.starts_at)<=new Date()||!/^(open|full)$/.test(m.tstatus);
 var acc=m.members.filter(function(x){return x.status==='accepted'}).length;
 var rows=m.members.map(function(x){var isC=x.user_id===m.captain_id;return`<div class="lb"><div class="sp">${esc(x.username)} <small class="note">${esc(x.player_id)}</small> ${isC?'<span class="tag open">Captain</span>':''}</div><span class="tag ${x.status==='accepted'?'open':'full'}">${x.status==='accepted'?'Joined':'Invited'}</span>${(cap&&!isC&&!started)?`<button class="chip" onclick="teamKick(${m.team_id},'${esc(x.user_id)}')">✕</button>`:''}</div>`}).join('');
 var sc=await sb.rpc('tournament_team_scores',{p_tournament:tid}),mine=(sc.data||[]).find(function(s){return s.team_name===m.name});
 openM(`<h2 style="margin-top:0">${esc(m.name)}</h2><p class="note">${esc(m.game)} · ${esc(m.mode)} · ${acc}/${sz} players joined</p>${rows}`+
  (mine&&Number(mine.points)>0?`<p class="gold">Team total: ${mine.kills} kills · ${mine.points} points (each player's own approved result)</p>`:'')+
  (cap&&!started&&m.members.length<sz?`<input class="inp" id="tnInv" placeholder="Teammate Player ID (RP-100123)" autocomplete="off"><button class="btn" id="tnInvB" onclick="teamInvite(${m.team_id})">INVITE PLAYER</button>`:'')+
  (started?'<p class="note">Team changes are closed once the match starts.</p>':cap?`<button class="btn" style="background:#3a1520;color:#ff9aab;box-shadow:none" onclick="teamDisband(${m.team_id})">DISBAND TEAM</button>`:`<button class="btn" style="background:#3a1520;color:#ff9aab;box-shadow:none" onclick="teamKick(${m.team_id},'${esc(me.id)}')">LEAVE TEAM</button>`))}
async function teamAfter(tid){await loadTours();if(myTeam(tid))teamPanel(tid);else closeM()}
async function teamInvite(team){var v=$('tnInv').value.trim(),m=TEAMS.find(function(x){return x.team_id===team});if(!/^RP-\d{4,}$/i.test(v))return msg('Enter a Player ID like RP-100123',1);
 var b=$('tnInvB');busy(b,1);var r=await sb.rpc('invite_to_team',{p_team:team,p_player_id:v});busy(b,0);if(r.error)return msg(nice(r.error),1);msg('Invite sent');teamAfter(m.tournament_id)}
async function teamKick(team,user){var m=TEAMS.find(function(x){return x.team_id===team});if(!confirm(user===me.id?'Leave this team?':'Remove this player from the team?'))return;
 var r=await sb.rpc('team_remove',{p_team:team,p_user:user});if(r.error)return msg(nice(r.error),1);msg(user===me.id?'You left the team':'Player removed');teamAfter(m.tournament_id)}
async function teamDisband(team){var m=TEAMS.find(function(x){return x.team_id===team});if(!confirm('Disband the team? All members will be removed from the tournament.'))return;
 var r=await sb.rpc('disband_team',{p_team:team});if(r.error)return msg(nice(r.error),1);msg('Team disbanded');await loadTours();closeM()}
async function respondInvite(mid,acc){var r=await sb.rpc('respond_team_invite',{p_member:mid,p_accept:acc});if(r.error)return msg(nice(r.error),1);msg(acc?'You joined the team!':'Invite declined');loadTours()}
function claimStart(tid){if(!me)return openAuth('login');
 openM(`<h2 style="margin-top:0">Submit your result</h2><p class="note">Enter YOUR kills and your final placement, and attach a clear screenshot of the result screen. An admin checks it before any points are added. You can submit once (again only if rejected).</p><label>Your kills<input class="inp" id="clK" type="number" min="0" max="100" inputmode="numeric"></label><label>Final placement (1 = winner)<input class="inp" id="clP" type="number" min="1" max="100" inputmode="numeric"></label><label>Screenshot proof (PNG, JPG or WEBP, max 5 MB)<input class="inp" id="clF" type="file" accept="image/png,image/jpeg,image/webp"></label><button class="btn" id="clGo" onclick="claimSend(${tid})">SUBMIT FOR REVIEW</button>`)}
async function claimSend(tid){var k=$('clK').value,p=$('clP').value,f=$('clF').files[0];
 if(!/^\d{1,3}$/.test(k)||+k>100)return msg('Enter your kills (0–100)',1);if(!/^\d{1,3}$/.test(p)||+p<1||+p>100)return msg('Enter your placement (1–100)',1);
 if(!f)return msg('Attach a screenshot as proof',1);if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>5e6)return msg('Screenshot must be PNG, JPG or WEBP under 5 MB',1);
 var b=$('clGo');busy(b,1);var path=me.id+'/'+tid+'-'+Date.now()+'.'+f.type.split('/')[1].replace('jpeg','jpg');
 var u=await sb.storage.from('result-proofs').upload(path,f,{contentType:f.type});if(u.error){busy(b,0);return msg(nice(u.error),1)}
 var r=await sb.rpc('submit_kill_claim',{p_tournament:tid,p_kills:+k,p_placement:+p,p_path:path});
 if(r.error){await sb.storage.from('result-proofs').remove([path]);busy(b,0);return msg(nice(r.error),1)}
 closeM();msg('Submitted! An admin will review your proof.');await loadClaims();render()}

/* ---------- boot ---------- */
if(CONFIGURED){sb=supabase.createClient(RP_CONFIG.url,RP_CONFIG.key);T=[];joined={};render();$('winners').innerHTML='<p class="note">Loading…</p>';
 sb.auth.onAuthStateChange(function(ev,s){var u=s?s.user:null;   /* never call Supabase inside this callback: defer it */
  if(ev==='PASSWORD_RECOVERY'){me=u;setTimeout(function(){openAuth('recover')},0);return}
  if((u?u.id:null)!==(me?me.id:null)){me=u;setTimeout(refreshAll,0)}});
 sb.auth.getSession().then(function(r){me=r.data.session?r.data.session.user:null;refreshAll();if(!me&&REF)openAuth('register')});
 setInterval(function(){if(me)loadRooms()},30000)}
else{var db=document.createElement('div');db.className='demobar';db.textContent=(typeof supabase==='undefined'&&RP_OK)?'Supabase library could not load. Check internet and reload.':'DEMO MODE · open config.js and paste your Supabase URL + key';document.body.insertBefore(db,document.body.firstChild)}
