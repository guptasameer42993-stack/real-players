'use strict';
/* REAL PLAYERS admin. Uses ONLY the public anon key; every write goes through Row Level Security or admin_* database functions that re-check is_admin(). */
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=d=>d?new Date(d).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'—';
const q=async p=>{const r=await p;if(r.error)throw r.error;return r.data};
const GAMES=['Free Fire','Free Fire MAX','BGMI','COD Mobile'],MODES=['Solo','Duo','Squad','1v1','League'];
let sb=null,me=null,cur='dash',idle=null,entering=false,cache={};
function say(m,bad){const t=$('toast');t.textContent=(bad?'⚠ ':'✔ ')+m;t.className='toast show'+(bad?' bad':'');clearTimeout(say.t);say.t=setTimeout(()=>{t.className='toast'},3200)}
const fail=e=>say(e&&e.message?e.message:'Something went wrong',true);
const gate=m=>{$('lgMsg').textContent=m||''};
const tag=(t,c)=>`<span class="tag ${c||''}">${esc(t)}</span>`;
const btn=(a,id,l,c)=>`<button class="sm ${c||''}" data-a="${a}" data-id="${esc(id)}">${l}</button>`;
const opt=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const who=p=>p?`${esc(p.username)} <small>${esc(p.player_id)}</small>`:'—';
const stCls=s=>({open:'ok',live:'ok',verified:'ok',paid:'ok',resolved:'ok',full:'warn',pending:'warn',cancelled:'bad',rejected:'bad'}[s]||'');
function tbl(cols,rows,empty){if(!rows.length)return `<p class="note">${empty||'Nothing here yet.'}</p>`;
 return `<div class="tw"><table><tr>${cols.map(c=>`<th>${c[0]}</th>`).join('')}</tr>${rows.map(r=>`<tr>${cols.map(c=>`<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</table></div>`}
function ask(m,min){const v=prompt(m);if(v===null)return null;if(v.trim().length<(min||3))throw new Error('Please enter at least '+(min||3)+' characters');return v.trim()}
async function byPid(pid){const d=await q(sb.from('profiles').select('id,username,player_id').eq('player_id',String(pid).trim().toUpperCase()).maybeSingle());if(!d)throw new Error('Player not found');return d}
const V={},A={},H={};

/* ---------- Dashboard ---------- */
V.dash=async()=>{const r=await q(sb.rpc('admin_reports')),s=await q(sb.from('app_settings').select('*')),ur=await sb.from('profiles').select('id',{count:'exact',head:true}).not('uid_verify_requested_at','is',null),kc=await sb.from('kill_claims').select('id',{count:'exact',head:true}).eq('status','pending');
 const real=(s.find(x=>x.key==='real_money_enabled')||{}).value===true,c=(k,v)=>`<div><b>${esc(v)}</b><small>${k}</small></div>`;
 return `<p>Real-money mode: ${real?tag('ON — STOP, legal approval needed','bad'):tag('OFF','ok')} <small>Virtual coins and sponsor-funded prizes only. This switch can only be changed in the Supabase SQL Editor.</small></p>
 <div class="stats">${c('Players',r.players)}${c('Banned',r.banned)}${c('Tournaments',r.tournaments)}${c('Registrations',r.registrations)}${c('Pending results',r.results_pending)}${c('Verified results',r.results_verified)}${c('Open disputes',r.disputes_open)}${c('UID requests',ur.count||0)}${c('Pending kill proofs',kc.count||0)}${c('Sponsor prizes ₹',r.prize_funded)}${c('Awarded ₹',r.prize_awarded)}${c('Marked paid ₹',r.prize_paid)}</div>
 <h3>Tournaments by status</h3>`+tbl([['Status',x=>tag(x[0],stCls(x[0]))],['Count',x=>x[1]]],Object.entries(r.by_status||{}))};

/* ---------- Tournaments ---------- */
const actionsT=t=>[btn('editT',t.id,'Edit'),btn('tplayers',t.id,'Players'),...(t.team_size>1?[btn('tteams',t.id,'Teams')]:[]),
 ...(['open','full'].includes(t.status)?[btn('tst',t.id+'|live','Go live')]:[]),
 ...(t.status==='live'?[btn('tst',t.id+'|finished','Finish')]:[]),
 ...(t.status==='cancelled'?[btn('tst',t.id+'|open','Re-publish','ok')]:[]),
 ...(['open','full','live'].includes(t.status)?[btn('tst',t.id+'|cancelled','Cancel','bad')]:[]),
 btn('delT',t.id,'Delete','bad')].join(' ');
V.tours=async()=>{const d=await q(sb.from('tournaments').select('*,registrations(count)').order('starts_at',{ascending:false}));cache.tours=d;
 return `<div class="card"><b id="tfT">Create tournament</b> <small>Saving with status “open” publishes it to players. Entry is always free.</small><input type="hidden" id="tfId">
 <div class="g"><label>Game<select id="tfGame">${opt(GAMES)}</select></label><label>Mode<select id="tfMode">${opt(MODES)}</select></label>
 <label>Map<input id="tfMap" value="Bermuda"></label><label>Date &amp; time<input id="tfDate" type="datetime-local"></label>
 <label>Player slots<input id="tfCap" type="number" min="2" max="100" value="48"></label><label>Sponsor prize text<input id="tfPrize" value="₹5,000"></label>
 <label>Status<select id="tfSt">${opt(['open','full','live','finished','cancelled'])}</select></label><label>Room ID<input id="tfRoom"></label><label>Room password<input id="tfPw"></label><label style="display:flex;align-items:center;gap:8px;margin-top:22px"><input type="checkbox" id="tfPub" style="width:auto"> Publish room to players</label></div><p class="note">Players still see the Room ID and password only if they are registered, and only 5 minutes before the start.</p>
 <button class="btn" data-a="saveT" data-id="">SAVE TOURNAMENT</button> <button class="sm" data-a="tab" data-id="tours">Clear form</button></div>`+
 tbl([['#',t=>t.id],['Game',t=>esc(t.game)+' '+tag(t.mode)],['Map',t=>esc(t.map)],['Start',t=>fmt(t.starts_at)],
 ['Slots',t=>`${(t.registrations[0]||{count:0}).count}/${t.capacity}`+(t.team_size>1?` <small>(${Math.floor(t.capacity/t.team_size)} teams)</small>`:'')],
 ['Prize',t=>esc(t.prize_pool)],['Status',t=>tag(t.status,stCls(t.status))],['Actions',actionsT]],d)+'<div id="tpl"></div>'};
A.saveT=async()=>{const id=$('tfId').value,d=$('tfDate').value,cap=+$('tfCap').value;
 if(!d)throw new Error('Choose a date and time');if($('tfPub').checked&&(!$('tfRoom').value.trim()||!$('tfPw').value.trim()))throw new Error('Enter the Room ID and password before publishing');if(!Number.isInteger(cap)||cap<2||cap>100)throw new Error('Slots must be a whole number from 2 to 100');
 const row={game:$('tfGame').value,mode:$('tfMode').value,map:$('tfMap').value.trim()||'TBD',starts_at:new Date(d).toISOString(),capacity:cap,prize_pool:$('tfPrize').value.trim()||'Sponsor prize',status:$('tfSt').value};
 let tid=id;if(id)await q(sb.from('tournaments').update(row).eq('id',id));else tid=(await q(sb.from('tournaments').insert(row).select('id').single())).id;
 const rid=$('tfRoom').value.trim(),pw=$('tfPw').value.trim();
 if(rid||pw||$('tfPub').checked)await q(sb.from('tournament_rooms').upsert({tournament_id:+tid,room_id:rid,room_password:pw,published:$('tfPub').checked}));
 say(id?'Tournament updated':'Tournament created');show('tours')};
A.editT=async id=>{const t=cache.tours.find(x=>String(x.id)===String(id));if(!t)return;
 const r=await q(sb.from('tournament_rooms').select('*').eq('tournament_id',id).maybeSingle()),z=new Date(t.starts_at);
 $('tfT').textContent='Edit tournament #'+id;$('tfId').value=id;$('tfGame').value=t.game;$('tfMode').value=t.mode;$('tfMap').value=t.map;
 $('tfDate').value=new Date(z-z.getTimezoneOffset()*6e4).toISOString().slice(0,16);$('tfCap').value=t.capacity;$('tfPrize').value=t.prize_pool;$('tfSt').value=t.status;
 $('tfRoom').value=r?r.room_id||'':'';$('tfPw').value=r?r.room_password||'':'';$('tfPub').checked=!!(r&&r.published);scrollTo(0,0)};
A.tst=async v=>{const [id,st]=v.split('|');if(st==='cancelled'&&!confirm('Cancel this tournament? Players will no longer see it.'))return;
 await q(sb.from('tournaments').update({status:st}).eq('id',id));say('Status: '+st);show('tours')};
A.delT=async id=>{if(!confirm('Delete tournament #'+id+' permanently?'))return;
 const r=await sb.from('tournaments').delete().eq('id',id);
 if(r.error)throw new Error(r.error.code==='23503'?'Cannot delete: it has results or prizes. Cancel it instead.':r.error.message);say('Deleted');show('tours')};
A.tplayers=async id=>{const d=await q(sb.from('registrations').select('created_at,profiles(player_id,username,game_uid,game_uid_verified,banned)').eq('tournament_id',id).order('created_at'));
 $('tpl').innerHTML=`<h3>Registered players · tournament #${esc(id)} (${d.length})</h3>`+tbl([['Player',r=>who(r.profiles)],['Game UID',r=>esc(r.profiles.game_uid||'—')+(r.profiles.game_uid_verified?' '+tag('verified','ok'):'')],
 ['Joined',r=>fmt(r.created_at)],['',r=>r.profiles.banned?tag('banned','bad'):'']],d,'No players yet.')};

/* ---------- Players ---------- */
V.players=async(term,need)=>{let c=sb.from('profiles').select('*').order('created_at',{ascending:false}).limit(100);
 const s=(term||'').replace(/[^\w\- ]/g,'').trim();if(s)c=c.or(`username.ilike.%${s}%,player_id.ilike.%${s}%,game_uid.ilike.%${s}%`);
 if(need)c=c.not('uid_verify_requested_at','is',null);const d=await q(c);
 return `<div class="card row2"><label style="flex:1">Search<input id="pq" placeholder="Username, player ID or Game UID" value="${esc(s)}"></label><button class="sm" data-a="psearch" data-id="">SEARCH</button><button class="sm" data-a="pneed" data-id="">UID REQUESTS</button></div>`+
 tbl([['Player',p=>who(p)+(p.banned?' '+tag('banned','bad'):'')],['Game UID',p=>esc(p.game_uid||'—')+(p.game_uid?' '+tag(p.game_uid_verified?'verified':(p.uid_verify_requested_at?'requested':'unverified'),p.game_uid_verified?'ok':'warn'):'')],
 ['Points / XP',p=>`${p.points} / ${p.xp}`],['Coins',p=>p.coins],['Role',p=>tag(p.role,p.role==='admin'?'warn':'')],
 ['Actions',p=>[p.game_uid?btn('pverify',p.id+'|'+(p.game_uid_verified?0:1),p.game_uid_verified?'Unverify UID':'Verify UID',p.game_uid_verified?'':'ok'):'',
  btn('padj',p.id,'Points'),btn('pban',p.id+'|'+(p.banned?0:1),p.banned?'Unban':'Ban',p.banned?'ok':'bad'),
  btn('prole',p.id+'|'+(p.role==='admin'?'player':'admin'),p.role==='admin'?'Remove admin':'Make admin')].join(' ')]],d,'No players found.')};
A.psearch=async()=>{$('main').innerHTML=await V.players($('pq').value)};
A.pneed=async()=>{$('main').innerHTML=await V.players('',true)};
A.pverify=async v=>{const [id,on]=v.split('|');await q(sb.rpc('admin_verify_uid',{p_user:id,p_verified:on==='1'}));say(on==='1'?'Game UID verified':'Game UID unverified');show('players')};
A.pban=async v=>{const [id,on]=v.split('|');let r='unban';if(on==='1'){r=ask('Reason for ban (shown to admins only):');if(r===null)return}
 await q(sb.rpc('admin_set_banned',{p_user:id,p_banned:on==='1',p_reason:r}));say(on==='1'?'Player banned':'Player unbanned');show('players')};
A.prole=async v=>{const [id,role]=v.split('|');if(!confirm('Change role to '+role+'?'))return;await q(sb.rpc('admin_set_role',{p_user:id,p_role:role}));say('Role updated');show('players')};
A.padj=async id=>{const d=ask('Points change (e.g. 5 or -5):',1);if(d===null)return;const n=parseInt(d,10);if(!n||Math.abs(n)>1000)throw new Error('Enter a whole number from -1000 to 1000 (not 0)');const r=ask('Reason:');if(r===null)return;
 await q(sb.rpc('admin_adjust_points',{p_user:id,p_delta:n,p_reason:r}));say('Points adjusted');show('players')};

/* ---------- Results ---------- */
V.results=async()=>{const t=await q(sb.from('tournaments').select('id,game,mode,starts_at').order('starts_at',{ascending:false}).limit(100));
 return `<div class="card"><label>Tournament<select id="resSel"><option value="">Choose…</option>${t.map(x=>`<option value="${x.id}">#${x.id} · ${esc(x.game)} ${esc(x.mode)} · ${fmt(x.starts_at)}</option>`).join('')}</select></label>
 <p class="note">Enter kills and placement for each registered player, attach the screenshot, save, then approve or reject. Points: 1 per kill + placement bonus. Verified results are locked.</p></div><div id="resBox"></div>`};
async function loadRes(tid){const box=$('resBox');if(!tid){box.innerHTML='';return}box.innerHTML='<p class="note">Loading…</p>';
 const regs=await q(sb.from('registrations').select('user_id,profiles(player_id,username,game_uid,game_uid_verified)').eq('tournament_id',tid)),res=await q(sb.from('match_results').select('*').eq('tournament_id',tid)),m={};res.forEach(r=>{m[r.user_id]=r});
 const lk=r=>m[r.user_id]&&m[r.user_id].status==='verified'?'disabled':'';
 box.innerHTML=tbl([['Player',r=>who(r.profiles)],['Game UID',r=>esc(r.profiles.game_uid||'—')+(r.profiles.game_uid_verified?' '+tag('verified','ok'):'')],
 ['Kills',r=>`<input class="n" type="number" min="0" id="k_${r.user_id}" value="${m[r.user_id]?m[r.user_id].kills:''}" ${lk(r)}>`],
 ['Place',r=>`<input class="n" type="number" min="1" id="p_${r.user_id}" value="${m[r.user_id]?m[r.user_id].placement:''}" ${lk(r)}>`],
 ['Screenshot',r=>`<input type="file" id="f_${r.user_id}" accept="image/png,image/jpeg,image/webp" ${lk(r)}>`+(m[r.user_id]&&m[r.user_id].screenshot_path?' '+btn('shot',m[r.user_id].screenshot_path,'View'):'')],
 ['Status',r=>m[r.user_id]?tag(m[r.user_id].status,stCls(m[r.user_id].status)):tag('no result')],
 ['Actions',r=>{const x=m[r.user_id];return (lk(r)?'':btn('saveRes',r.user_id,'Save'))+(x&&x.status==='pending'?' '+btn('vres',x.id+'|1','Approve','ok')+btn('vres',x.id+'|0','Reject','bad'):'')}]],regs,'No players registered in this tournament.')}
A.saveRes=async uid=>{const tid=+$('resSel').value,k=$('k_'+uid).value,p=$('p_'+uid).value,f=$('f_'+uid).files[0];let path=null;
 if(k===''||p==='')throw new Error('Enter kills and placement');
 if(f){if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>5e6)throw new Error('Screenshot must be PNG, JPG or WEBP under 5 MB');
  path=`${tid}/${uid}-${Date.now()}.${f.type.split('/')[1].replace('jpeg','jpg')}`;const u=await sb.storage.from('result-screenshots').upload(path,f,{contentType:f.type});if(u.error)throw u.error}
 await q(sb.rpc('admin_save_result',{p_tournament:tid,p_user:uid,p_kills:parseInt(k,10),p_placement:parseInt(p,10),p_path:path}));say('Result saved as pending');loadRes(tid)};
A.vres=async v=>{const [id,ok]=v.split('|');if(ok==='0'&&!confirm('Reject this result?'))return;
 await q(sb.rpc('verify_result',{p_result:+id,p_approve:ok==='1'}));say(ok==='1'?'Result approved. Points and XP added.':'Result rejected');loadRes($('resSel').value)};
A.shot=async path=>{const w=window.open('','_blank');try{const d=await q(sb.storage.from('result-screenshots').createSignedUrl(path,120));if(w){w.opener=null;w.location=d.signedUrl}}catch(e){if(w)w.close();throw e}};

/* ---------- Leaderboard ---------- */
V.board=async()=>`<div class="card row2"><label style="flex:1">Period<select id="bp"><option value="1">Daily</option><option value="7">Weekly</option><option value="30">Monthly</option><option value="">All-time</option></select></label><button class="sm" data-a="bload" data-id="">SHOW</button></div>
 <p class="note">Shows the Top 100 exactly as players see it. Banned players are excluded.</p><div id="bbox"></div>
 <div class="card"><b>Adjust points</b> <small>Every change needs a reason and is written to the audit log.</small><div class="g"><label>Player ID<input id="ajP" placeholder="RP-100001"></label><label>Change (-1000 to 1000)<input id="ajD" type="number"></label><label>Reason<input id="ajR"></label></div><button class="btn" data-a="adj" data-id="">APPLY</button></div>`;
H.board=()=>A.bload();
A.bload=async()=>{const v=$('bp').value,d=await q(sb.rpc('leaderboard_period',{p_days:v===''?null:parseInt(v,10)}));
 $('bbox').innerHTML=tbl([['Rank',r=>r.rank],['Player',r=>esc(r.username)+' <small>'+esc(r.player_id)+'</small>'],['Points',r=>r.points]],d.map((r,i)=>({...r,rank:i+1})),'No verified results in this period yet.')};
A.adj=async()=>{const p=await byPid($('ajP').value),d=parseInt($('ajD').value,10);if(!d)throw new Error('Enter a points change');
 await q(sb.rpc('admin_adjust_points',{p_user:p.id,p_delta:d,p_reason:$('ajR').value}));say('Points adjusted for '+p.username);$('ajD').value='';$('ajR').value='';A.bload()};

/* ---------- Disputes ---------- */
V.disputes=async()=>{const d=await q(sb.from('disputes').select('*,profiles!disputes_user_id_fkey(player_id,username),tournaments(game)').order('created_at',{ascending:false}).limit(200));
 return tbl([['#',x=>x.id],['Player',x=>who(x.profiles)],['Type',x=>tag(x.kind)],['Tournament',x=>x.tournaments?esc(x.tournaments.game)+' #'+x.tournament_id:'—'],['Complaint',x=>esc(x.message)],
 ['Status',x=>tag(x.status,x.status==='open'?'warn':stCls(x.status))+(x.admin_note?'<br><small>'+esc(x.admin_note)+'</small>':'')],['Date',x=>fmt(x.created_at)],
 ['Actions',x=>x.status==='open'?btn('dres',x.id+'|resolved','Resolve','ok')+btn('dres',x.id+'|rejected','Reject','bad'):'']],d,'No disputes or complaints.')};
A.dres=async v=>{const [id,st]=v.split('|'),n=ask('Note for this decision:');if(n===null)return;
 await q(sb.rpc('admin_resolve_dispute',{p_id:+id,p_status:st,p_note:n}));say('Dispute '+st);show('disputes')};

/* ---------- Sponsor prizes ---------- */
V.prizes=async()=>{const [sp,tr,pz,aw]=await Promise.all([q(sb.from('sponsors').select('*').order('name')),q(sb.from('tournaments').select('id,game,starts_at').order('starts_at',{ascending:false}).limit(100)),
 q(sb.from('prizes').select('*,sponsors(name),tournaments(game)').order('id',{ascending:false})),
 q(sb.from('prize_awards').select('*,prizes(label),profiles!prize_awards_user_id_fkey(player_id,username)').order('id',{ascending:false}).limit(200))]);
 const used={};aw.filter(a=>a.status!=='cancelled').forEach(a=>{used[a.prize_id]=(used[a.prize_id]||0)+Number(a.amount)});
 return `<p class="note">Prizes are funded and paid by the sponsor outside this app. Here you only record who earned what and whether the sponsor has paid. No money moves through REAL PLAYERS.</p>
 <div class="card"><b>Add sponsor</b><div class="g"><label>Name<input id="spN"></label><label>Contact<input id="spC"></label></div><button class="btn" data-a="addSp" data-id="">ADD SPONSOR</button></div>
 <div class="card"><b>Add sponsor-funded prize</b><div class="g"><label>Tournament<select id="pzT">${tr.map(t=>`<option value="${t.id}">#${t.id} ${esc(t.game)} · ${fmt(t.starts_at)}</option>`).join('')}</select></label>
 <label>Sponsor<select id="pzS">${sp.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label><label>Label<input id="pzL" placeholder="1st place prize"></label><label>Amount ₹<input id="pzA" type="number" min="0" step="0.01"></label></div><button class="btn" data-a="addPz" data-id="">ADD PRIZE</button></div>`+
 '<h3>Prizes</h3>'+tbl([['#',p=>p.id],['Tournament',p=>esc(p.tournaments.game)+' #'+p.tournament_id],['Sponsor',p=>esc(p.sponsors.name)],['Label',p=>esc(p.label)],['Funded',p=>'₹'+Number(p.amount).toFixed(2)],
 ['Awarded',p=>'₹'+(used[p.id]||0).toFixed(2)],['Actions',p=>btn('award',p.id,'Award to player')]],pz,'No prizes yet.')+
 '<h3>Prize awards</h3>'+tbl([['#',a=>a.id],['Player',a=>who(a.profiles)],['Prize',a=>esc(a.prizes.label)],['Amount',a=>'₹'+Number(a.amount).toFixed(2)],
 ['Status',a=>tag(a.status,stCls(a.status))+(a.reference?'<br><small>'+esc(a.reference)+'</small>':'')],['Actions',a=>a.status==='pending'?btn('mark',a.id+'|paid','Mark paid by sponsor','ok')+btn('mark',a.id+'|cancelled','Cancel','bad'):fmt(a.paid_at)]],aw,'No awards yet.')};
A.addSp=async()=>{const n=$('spN').value.trim();if(n.length<2)throw new Error('Enter sponsor name');await q(sb.from('sponsors').insert({name:n,contact:$('spC').value.trim()||null}));say('Sponsor added');show('prizes')};
A.addPz=async()=>{const a=parseFloat($('pzA').value),l=$('pzL').value.trim();if(!$('pzS').value||!$('pzT').value)throw new Error('Add a sponsor and tournament first');if(!(a>=0)||l.length<2)throw new Error('Enter a label and amount');
 await q(sb.from('prizes').insert({tournament_id:+$('pzT').value,sponsor_id:+$('pzS').value,label:l,amount:a}));say('Prize added');show('prizes')};
A.award=async id=>{const p=ask('Player ID (RP-…) of the winner:',4);if(p===null)return;const a=ask('Amount ₹:',1);if(a===null)return;
 await q(sb.rpc('admin_award_prize',{p_prize:+id,p_player_id:p,p_amount:parseFloat(a)}));say('Prize awarded (pending sponsor payment)');show('prizes')};
A.mark=async v=>{const [id,st]=v.split('|');let r='';if(st==='paid'){r=ask('Sponsor payment reference (e.g. UPI ref):',2);if(r===null)return}
 await q(sb.rpc('admin_mark_award',{p_award:+id,p_status:st,p_ref:r}));say('Award '+st);show('prizes')};

/* ---------- Coin ledger ---------- */
V.coins=async term=>{let c=sb.from('coin_ledger').select('*,profiles(player_id,username)').order('id',{ascending:false}).limit(200);const s=(term||'').trim();if(s)c=c.eq('user_id',(await byPid(s)).id);const d=await q(c);
 return `<div class="card row2"><label style="flex:1">Filter by player ID<input id="cq" placeholder="RP-100001" value="${esc(s)}"></label><button class="sm" data-a="csearch" data-id="">SHOW</button></div><p class="note">Virtual coins only. This ledger is append-only and has no cash value.</p>`+
 tbl([['#',x=>x.id],['Player',x=>who(x.profiles)],['Coins',x=>(x.amount>0?'+':'')+x.amount],['Reason',x=>esc(x.reason)],['Reference',x=>'<code>'+esc(x.ref||'')+'</code>'],['Date',x=>fmt(x.created_at)]],d,'No coin transactions.')};
A.csearch=async()=>{$('main').innerHTML=await V.coins($('cq').value)};

/* ---------- Audit logs ---------- */
V.logs=async()=>{const d=await q(sb.from('audit_logs').select('*,profiles(player_id,username)').order('id',{ascending:false}).limit(300));
 return tbl([['When',x=>fmt(x.created_at)],['Admin',x=>who(x.profiles)],['Action',x=>tag(x.action)],['Item',x=>esc(x.entity)+' #'+esc(x.entity_id)],['Details',x=>'<code>'+esc(JSON.stringify(x.details||{}).slice(0,140))+'</code>']],d,'No admin activity yet.')};

/* ---------- Teams + kill proofs (needs migrations/002_teams_and_proofs.sql) ---------- */
A.tteams=async id=>{const tm=await q(sb.from('teams').select('*,profiles!teams_captain_id_fkey(player_id,username)').eq('tournament_id',id)),
 mem=await q(sb.from('team_members').select('team_id,status,profiles(player_id,username,game_uid,game_uid_verified)').eq('tournament_id',id));
 $('tpl').innerHTML=`<h3>Teams · tournament #${esc(id)} (${tm.length})</h3>`+tbl([['Team',t=>esc(t.name)],['Captain',t=>who(t.profiles)],
 ['Members',t=>mem.filter(m=>m.team_id===t.id).map(m=>who(m.profiles)+' '+tag(m.status,m.status==='accepted'?'ok':'warn')+' <small>UID '+esc((m.profiles||{}).game_uid||'—')+'</small>').join('<br>')]],tm,'No teams yet.')};
V.proofs=async all=>{const d=await q(sb.from('kill_claims').select('*,profiles!kill_claims_user_id_fkey(player_id,username,game_uid),tournaments(game,mode)').order('id',{ascending:false}).limit(200)),list=all?d:d.filter(x=>x.status==='pending');
 return `<div class="card row2"><span class="note" style="flex:1">Players send their kills and a screenshot after a match. Check the screenshot, correct the numbers if needed, then approve. Points reach the leaderboard only after you approve.</span><button class="sm" data-a="pshow" data-id="${all?'':'all'}">${all?'SHOW PENDING':'SHOW ALL'}</button></div>`+
 tbl([['#',x=>x.id],['Player',x=>who(x.profiles)+(x.profiles&&x.profiles.game_uid?'<br><small>UID '+esc(x.profiles.game_uid)+'</small>':'')],
 ['Match',x=>(x.tournaments?esc(x.tournaments.game)+' '+tag(x.tournaments.mode)+' ':'')+'#'+x.tournament_id],
 ['Kills',x=>x.status==='pending'?`<input class="n" type="number" min="0" max="100" id="ck_${x.id}" value="${x.claimed_kills}">`:x.claimed_kills],
 ['Place',x=>x.status==='pending'?`<input class="n" type="number" min="1" max="100" id="cp_${x.id}" value="${x.claimed_placement}">`:x.claimed_placement],
 ['Proof',x=>btn('proof',x.screenshot_path,'View')],['Status',x=>tag(x.status,x.status==='approved'?'ok':x.status==='rejected'?'bad':'warn')+(x.admin_note?'<br><small>'+esc(x.admin_note)+'</small>':'')],
 ['Actions',x=>x.status==='pending'?btn('capp',x.id,'Approve','ok')+btn('crej',x.id,'Reject','bad'):fmt(x.reviewed_at)]],list,'No submissions to review.')};
A.pshow=async v=>{$('main').innerHTML=await V.proofs(v==='all')};
A.proof=async path=>{const w=window.open('','_blank');try{const d=await q(sb.storage.from('result-proofs').createSignedUrl(path,120));if(w){w.opener=null;w.location=d.signedUrl}}catch(e){if(w)w.close();throw e}};
A.capp=async id=>{const k=parseInt($('ck_'+id).value,10),p=parseInt($('cp_'+id).value,10);if(!(k>=0&&k<=100)||!(p>=1&&p<=100))throw new Error('Kills must be 0-100 and placement 1-100');
 await q(sb.rpc('admin_review_claim',{p_claim:+id,p_approve:true,p_kills:k,p_placement:p,p_note:null}));say('Approved. Points and XP added to the leaderboard.');show('proofs')};
A.crej=async id=>{const n=ask('Reason for rejecting (the player will see this):');if(n===null)return;
 await q(sb.rpc('admin_review_claim',{p_claim:+id,p_approve:false,p_kills:null,p_placement:null,p_note:n}));say('Submission rejected');show('proofs')};

/* ---------- Shell: auth, tabs, security ---------- */
async function show(t){cur=t;document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.id===t));$('main').innerHTML='<p class="note">Loading…</p>';
 try{$('main').innerHTML=await V[t]();if(H[t])await H[t]()}catch(e){$('main').innerHTML='<p class="bad">Could not load: '+esc(e.message)+'</p>'}}
A.tab=id=>show(id);A.logout=()=>sb.auth.signOut();
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!A[b.dataset.a])return;b.disabled=true;try{await A[b.dataset.a](b.dataset.id,b)}catch(x){fail(x)}b.disabled=false});
document.addEventListener('change',e=>{if(e.target.id==='resSel')loadRes(e.target.value).catch(fail)});
function bump(){clearTimeout(idle);idle=setTimeout(()=>{if(sb)sb.auth.signOut();gate('Signed out after 30 minutes of inactivity.')},30*60*1000)}
['click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{if(me)bump()}));
async function enter(s){if(entering)return;entering=true;
 try{if(!s){me=null;clearTimeout(idle);$('app').hidden=true;$('gate').hidden=false;return}
  if(me===s.user.id)return;
  const r=await sb.rpc('is_admin');
  if(r.error||r.data!==true){await sb.auth.signOut();gate('Access denied. This account is not an administrator.');return}
  me=s.user.id;$('who').textContent=s.user.email||s.user.phone||'admin';$('gate').hidden=true;$('app').hidden=false;gate('');bump();show(cur)
 }finally{entering=false}}
(function boot(){
 if(!(window.RP_CONFIG&&RP_CONFIG.url&&!/YOUR_/.test(RP_CONFIG.url))){gate('Not connected yet: open config.js and replace the two YOUR_... values with your Supabase URL and key.');return}
 if(typeof supabase==='undefined'){gate('The Supabase library could not load. Check your internet connection and reload.');return}
 sb=supabase.createClient(RP_CONFIG.url,RP_CONFIG.key);
 $('lgBtn').onclick=async()=>{const b=$('lgBtn');b.disabled=true;gate('');
  try{const r=await sb.auth.signInWithPassword({email:$('lgMail').value.trim(),password:$('lgPass').value});if(r.error)throw r.error}catch(e){gate(e.message)}b.disabled=false};
 $('lgG').onclick=async()=>{const r=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.href.split('#')[0]}});if(r.error)gate(r.error.message)};
 sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_OUT')enter(null);else if(ev==='SIGNED_IN')setTimeout(()=>enter(s),0)});
 sb.auth.getSession().then(r=>enter(r.data.session))})();
