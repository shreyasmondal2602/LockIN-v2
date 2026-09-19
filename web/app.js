'use strict';

const $ = s => document.querySelector(s);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICONS = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3m6 2 2-2"/>',
  shield:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  book:'<path d="M4 3h13a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V5a2 2 0 0 1 1-2Zm-1 15a3 3 0 0 1 3-3h13M8 7h7m-7 4h5"/>',
  chart:'<path d="M4 3v17h17M8 16v-5m5 5V6m5 10v-8"/>',
  trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v6m-4 1h8"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
  logout:'<path d="M9 4H4v16h5m0-8h12m-4-4 4 4-4 4"/>',
  play:'<path d="m8 4 12 8-12 8Z"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>',
};
const icon = n => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.grid}</svg>`;
const brand = `<span class="brand"><img src="${window.LOCKIN_ASSETS?.logo || '/favicon.svg'}" alt=""><span>LockIN</span></span>`;
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
Object.assign(ICONS, {
  plus:'<path d="M12 5v14M5 12h14"/>', check:'<path d="m5 12 4 4L19 6"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>', moon:'<path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>',
  wave:'<path d="M2 12h3l3-7 4 14 4-12 3 5h3"/>',
});
const ROUTES = [['dashboard','grid','Studio'],['focus','timer','Focus'],['journey','wave','Journey'],['calendar','calendar','Calendar'],['summary','book','Summary']];
const EXTRAS = [['credits','bolt','Credits & milestones'],['sites','shield','Website lists'],['diary','book','Check-in & insights'],['schedule','calendar','Reminders'],['leaderboard','trophy','Community']];
const DEMO = window.LOCKIN_DEMO === true;
const RAIN = window.LOCKIN_ASSETS?.rain || '/assets/rain.jpg';
const storage = {get(k){try{return localStorage.getItem(k);}catch{return null;}},set(k,v){try{localStorage.setItem(k,v);}catch{}},remove(k){try{localStorage.removeItem(k);}catch{}}};
const DAYS_FULL = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
let S=null, E=null, signup=false, refreshing=false, submitting=false, clockOffset=0;
let route=location.hash.slice(1)||'dashboard', selectedMinutes=25, selectedMode='flexible', draftTitle='', linkedGoal='';
let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1), chartRange='week';
let dayOpen='', editingGoal='', summaryId='', summaryRange='week', mentorMood='ready';
let pendingTransition=null, endRequested=false, seenDay=dayKey();
const pending=new Map();
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches || storage.get('lockin-still')==='yes';
const now=()=>Date.now()+clockOffset;
document.body.classList.toggle('still',reducedMotion());

window.addEventListener('message',event=>{
  if(event.source!==window || event.origin!==location.origin || event.data?.source!=='lockin-extension')return;
  const task=pending.get(event.data.id);if(!task)return;
  clearTimeout(task.timer);pending.delete(event.data.id);
  if(event.data.error)task.reject(new Error(event.data.error));else task.resolve(event.data.result);
});
function bridge(type,payload={},timeout=3000){
  if(DEMO)return demoBridge(type,payload);
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID();
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Connect the LockIN extension and reload the portal to start blocking websites.'));},timeout);
    pending.set(id,{resolve,reject,timer});
    window.postMessage({source:'lockin-portal',id,type,payload},location.origin);
  });
}
async function api(path,data){
  if(DEMO)return demoAPI(path,data);
  const options={credentials:'same-origin'};
  if(data!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':S?.csrf||''},body:JSON.stringify(data)});
  let response;
  try{response=await fetch('/api/'+path,options);}catch{throw new Error('Keep the Python terminal open, then try again.');}
  const result=await response.json();
  if(!response.ok){const error=new Error(result.error||'Please try again.');error.status=response.status;throw error;}
  return result;
}
function toast(message,error=false){
  const item=document.createElement('div');item.className='toast'+(error?' error':'');item.textContent=message;
  $('#toasts').append(item);setTimeout(()=>item.remove(),6500);
}
function dateLabel(at,options={}){return new Date(Number(at)).toLocaleDateString(undefined,{month:'short',day:'numeric',...options});}
function timeLabel(at){return new Date(Number(at)).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});}
function dayKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function fromDay(s){return new Date(s+'T12:00:00');}
function dayTitle(s){return fromDay(s).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});}
function initials(name){return name.split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();}
function empty(message,action='',type='spark'){return `<div class="empty">${icon(type)}<p>${message}</p>${action}</div>`;}
function activeBlocking(){return !!(S?.active && E?.active?.id===S.active.id);}
function doneSessions(){return S.sessions.filter(s=>s.status==='completed');}
function sessionsOn(date){return S.sessions.filter(s=>dayKey(new Date(s.finishedAt||s.endAt))===date && !['active','pending'].includes(s.status));}
function minutesOn(date){return sessionsOn(date).filter(s=>s.status==='completed').reduce((n,s)=>n+s.minutes,0);}
function goalsOn(date){return (S.goals||[]).filter(g=>g.date===date);}
function goalMinutes(g){return doneSessions().filter(s=>s.goalId===g.id).reduce((n,s)=>n+s.minutes,0);}
function hoursLabel(m){return m>=60?`${Math.floor(m/60)}h${m%60?' '+m%60+'m':''}`:`${m}m`;}
function nextGoal(){return goalsOn(dayKey()).find(g=>g.completed!=='yes');}
function greeting(){const h=new Date().getHours();return h<12?'Good morning':h<18?'Good afternoon':'Good evening';}
function dailyQuote(){
  const starts=['Start with one clear intention.','Small steps still move you forward.','Your attention deserves some space.','A fresh start can be quiet.','Let this session be enough.','Progress has room for pauses.','Begin with what is within reach.','Give the next step your attention.','Make a little room for curiosity.','You can choose your pace.','Consistency begins with returning.','One thoughtful attempt matters.','Keep your next step simple.','Learning takes practice and rest.','Today is a page you can work on.','Your effort can be gentle.','Leave room to learn as you go.','A small beginning is a beginning.','You can adjust the plan.','Keep what matters in view.','Let curiosity lead for a while.','The next useful step is enough.','Build a rhythm that fits your day.','A clear goal makes a good start.','There is value in showing up.','Take the time to understand.','Steady attention adds up.','Make the task a little smaller.','You are allowed to take breaks.','Return at a pace you can sustain.','Give one thing a little space.'];
  const ends=['One task, one moment at a time.','Choose a doable goal for this session.','A short session is a good place to begin.','Rest belongs in the plan, too.','Notice what you understand a little better.','Focus on the step in front of you.','Finishing one small thing is worthwhile.'];
  const d=new Date();const day=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);
  return starts[day%starts.length]+' '+ends[Math.floor(day/starts.length)%ends.length];
}
function orb(size=''){return `<span class="orb ${size}" aria-hidden="true"><span class="orb-core"></span><span class="orb-orbit"></span><span class="orb-orbit second"></span></span>`;}
function connectionMarkup(){
  if(DEMO)return '<span class="connection demo-label"><span class="dot"></span>Preview mode</span>';
  let label=E?'Extension ready':'Connect extension';
  if(activeBlocking())label='Blocking active';else if(E?.active)label='Browser session active';
  return `<button data-action="${E?'check-connection':'setup'}" class="connection ${E?'online':''}"><span class="dot"></span>${label}</button>`;
}
function header(title,subtitle,action=''){
  return `<div class="page-heading"><div><div class="eyebrow">YOUR SPACE / ${esc(route.toUpperCase())}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}
function authScreen(){
  $('#app').innerHTML=`<div class="auth-shell"><section class="auth-art"><img class="auth-photo" src="${RAIN}" alt="" aria-hidden="true"><a class="auth-brand" href="#dashboard">${brand}</a><div class="auth-pitch"><span class="eyebrow">A LITTLE MORE PRESENT.</span><h1>Less noise.<br><em>Full focus.</em></h1><p>A place for your goals, your focus,<br>and everything you're becoming.</p><div class="auth-seal">${icon('spark')} Find your own rhythm.</div></div><p class="auth-foot">LockIN / Personal focus studio</p></section><main id="main" class="auth-form"><div class="eyebrow">YOUR NEXT CHAPTER</div><h2>${signup?'Make it yours.':'Welcome back.'}</h2><p class="intro">${signup?'Create your space. Start with something small.':'Your goals are right where you left them.'}</p><div id="auth-error" class="error-message hidden" role="alert"></div><form id="auth-form">${signup?'<div class="field"><label for="auth-name">Your name</label><input id="auth-name" name="name" autocomplete="nickname" maxlength="40" placeholder="What should we call you?" required></div>':''}<div class="field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" autocomplete="email" maxlength="120" placeholder="you@example.com" required></div><div class="field"><label for="auth-password">Password</label><input id="auth-password" name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" minlength="8" maxlength="128" placeholder="At least 8 characters" required></div><button class="button primary wide" type="submit">${signup?'Create my space':'Enter my studio'} ${icon('arrow')}</button></form><p class="auth-toggle">${signup?'Already have an account?':'First time here?'} <button class="text-button" data-action="toggle-auth">${signup?'Sign in':'Create your account'}</button></p><p class="fine">Your local workspace. Records stay on this laptop.</p></main></div>`;
}
function goalRow(g,compact=false){
  const m=goalMinutes(g),target=Number(g.target_minutes);
  return `<div class="goal-row ${g.completed==='yes'?'is-done':''}"><button class="goal-check ${g.completed==='yes'?'checked':''}" data-action="toggle-goal" data-id="${g.id}" aria-label="${g.completed==='yes'?'Reopen':'Complete'} ${esc(g.title)}" aria-pressed="${g.completed==='yes'}">${g.completed==='yes'?icon('check'):''}</button><div class="row-main"><strong>${esc(g.title)}</strong><small>${m} / ${target} min focused${g.completed==='yes'?' · Task done':''}</small><progress max="${target}" value="${Math.min(m,target)}" aria-label="Focus minutes for ${esc(g.title)}"></progress></div>${compact?`<button class="icon-button" data-action="focus-goal" data-id="${g.id}" aria-label="Focus on ${esc(g.title)}">${icon('arrow')}</button>`:`<div class="row-actions"><button class="icon-button" data-action="focus-goal" data-id="${g.id}" aria-label="Focus on ${esc(g.title)}">${icon('play')}</button><button class="icon-button" data-action="edit-goal" data-id="${g.id}" aria-label="Edit ${esc(g.title)}">${icon('edit')}</button><button class="icon-button" data-action="delete-goal" data-id="${g.id}" aria-label="Delete ${esc(g.title)}">${icon('close')}</button></div>`}</div>`;
}
function statsStrip(){
  const goals=goalsOn(dayKey()),week=rangeDays('week');
  const activeDays=week.filter(d=>minutesOn(d)>0).length;
  return `<div class="stats-strip"><div><span>Focus today</span><strong>${minutesOn(dayKey())}<small> min</small></strong></div><div><span>Today's goals</span><strong>${goals.filter(g=>g.completed==='yes').length}<small> / ${goals.length}</small></strong></div><div><span>Active days this week</span><strong>${activeDays}<small> / 7</small></strong></div><div><span>Focus credits</span><strong>${S.points}<small> CR</small></strong></div></div>`;
}
function dashboard(){
  const g=nextGoal();
  return `${cyberControls()}<section class="studio-hero"><div class="hero-copy"><div class="eyebrow"><span class="live-dot"></span>${greeting()}, ${esc(S.user.name.split(' ')[0])}</div><h1>Less noise.<br><em>Full focus.</em></h1><p class="hero-description">A little space to think.<br>A little closer to what matters.</p><div class="hero-actions"><button class="button primary" data-action="${g?'focus-goal':'go-focus'}" ${g?`data-id="${g.id}"`:''}>${icon('play')}${S.active?'Return to focus':'Enter focus'} ${icon('arrow')}</button><button class="text-button" data-action="open-day" data-date="${dayKey()}">Plan your day ${icon('plus')}</button></div><div class="intention"><span class="mini-label">${S.active?'IN PROGRESS':"TODAY'S INTENTION"}</span><span>${esc(S.active?.title||g?.title||'Choose one thing worth your attention.')}</span></div></div><div class="hero-art"><img src="${RAIN}" alt="Cyan and magenta light reflected through rain on glass"><div class="art-shade"></div><span class="art-caption">FIND YOUR FREQUENCY.</span><div class="art-orbit"><span></span><span></span><span></span><b>in<br><i>focus.</i></b></div><div class="art-bottom"><span>${icon('wave')} YOUR OWN PACE</span><span>01 / STUDIO</span></div></div></section>${statsStrip()}${creditWidget()}<div class="studio-grid"><section class="card journey-card"><div class="card-head"><div><div class="eyebrow">THE BIGGER PICTURE</div><h2>Your momentum</h2></div><a class="text-button" href="#journey">Explore ${icon('arrow')}</a></div>${journeyChart(true)}</section><section class="card mentor-card"><div class="mentor-top"><div class="eyebrow">A MOMENT OF CLARITY</div><span class="tag">Mentor</span></div>${orb('large')}<h2>Find your next step.</h2><p>${esc(mentorAdvice('ready').short)}</p><button class="button secondary wide" data-action="mentor">Check in with your mentor ${icon('arrow')}</button><span class="fine">Guidance based on your activity.</span></section></div>${dailyActions()}<section class="week-section"><div class="card-head"><div><div class="eyebrow">MAKE SPACE FOR IT</div><h2>A week of possibilities.</h2></div><a class="text-button" href="#calendar">Open calendar ${icon('arrow')}</a></div><div class="week-strip">${rangeDays('week').map(d=>{const gs=goalsOn(d);return `<button class="week-day ${d===dayKey()?'today':''} ${gs.some(g=>g.completed==='yes')?'has-done':''}" data-action="open-day" data-date="${d}"><span>${DAYS[fromDay(d).getDay()]}</span><strong>${fromDay(d).getDate()}</strong><span class="week-indicator">${gs.length?gs.filter(g=>g.completed==='yes').length+'/'+gs.length+' goals':'Make a plan'}</span></button>`;}).join('')}</div></section><div class="daily-note"><span class="eyebrow">TODAY'S NOTE</span><p>“${esc(dailyQuote())}”</p><small>LockIN · A new note each day</small></div>`;
}
function rangeDays(range=chartRange){
  const d=new Date(),start=new Date(d.getFullYear(),d.getMonth(),d.getDate());
  let count=7;
  if(range==='week')start.setDate(start.getDate()-((start.getDay()+6)%7));
  else{start.setDate(1);count=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();}
  return Array.from({length:count},(_,i)=>{const x=new Date(start);x.setDate(start.getDate()+i);return dayKey(x);});
}
function chartData(range=chartRange){
  let actual=0,planned=0;
  return rangeDays(range).map(date=>{const minutes=minutesOn(date),target=goalsOn(date).reduce((a,g)=>a+Number(g.target_minutes),0);actual+=minutes;planned+=target;return {date,minutes,target,actual,planned};});
}
function curve(points){
  if(!points.length)return '';
  return `M${points[0][0]},${points[0][1]}`+points.slice(1).map((p,i)=>{const prev=points[i],mid=(prev[0]+p[0])/2;return ` C${mid},${prev[1]} ${mid},${p[1]} ${p[0]},${p[1]}`;}).join('');
}
function journeyChart(compact=false){
  const rows=chartData(compact?'week':chartRange),today=dayKey(),actualRows=rows.filter(r=>r.date<=today);
  const total=actualRows.at(-1)?.actual||0,planned=rows.at(-1)?.planned||0,byToday=actualRows.at(-1)?.planned||0;
  const max=Math.max(60,Math.ceil(Math.max(total,planned)/60)*60);
  const W=800,H=compact?250:310,L=48,R=24,T=38,B=38,plotW=W-L-R,plotH=H-T-B;
  const x=i=>+(L+i*plotW/(rows.length-1)).toFixed(2),y=v=>+(T+plotH*(1-v/max)).toFixed(2);
  const actualPoints=actualRows.map((r,i)=>[x(i),y(r.actual)]),targetPoints=rows.map((r,i)=>[x(i),y(r.planned)]);
  const path=curve(actualPoints),last=actualPoints.at(-1),first=actualPoints[0];
  const area=last?`${path} L${last[0]},${H-B} L${first[0]},${H-B}Z`:'';
  return `<div class="chart-overview"><div><strong>${hoursLabel(total)}</strong><span> ${planned?'of '+hoursLabel(planned)+' planned': 'focused this '+(compact?'week':chartRange)}</span></div><span class="chart-gap">${planned?Math.max(0,planned-total)+' min to goal':'Your journey starts here'}</span></div><div class="chart-legend"><span><i class="cyan"></i>Completed focus</span><span><i class="purple"></i>Your plan</span>${!compact?`<span class="muted">${byToday?Math.max(0,byToday-total)+' min remaining against plans through today':'Add daily goals to set a target'}</span>`:''}</div><div class="chart-wrap"><svg class="journey-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Cumulative focus minutes and planned minutes. Select a day for its details."><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#62ebde" stop-opacity=".2"/><stop offset="100%" stop-color="#62ebde" stop-opacity="0"/></linearGradient></defs>${[0,0.5,1].map(n=>`<line class="chart-grid" x1="${L}" x2="${W-R}" y1="${y(max*n)}" y2="${y(max*n)}"/><text class="axis-label" x="${L-12}" y="${y(max*n)+4}" text-anchor="end">${Math.round(max*n)}</text>`).join('')}<text class="axis-label" x="${L}" y="18">MINUTES</text><path d="${area}" fill="url(#chart-fill)"/><path class="plan-path" d="${curve(targetPoints)}"/><path class="actual-glow" d="${path}"/><path class="actual-path" d="${path}" pathLength="1000"/>${rows.map((r,i)=>`${i%(rows.length>7?5:1)===0||i===rows.length-1?`<text class="axis-label" x="${x(i)}" y="${H-10}" text-anchor="middle">${compact||chartRange==='week'?DAYS[fromDay(r.date).getDay()]:fromDay(r.date).getDate()}</text>`:''}<g class="chart-point" tabindex="0" role="button" data-action="chart-day" data-date="${r.date}" data-chart-date="${r.date}" aria-label="${dayTitle(r.date)}: ${r.minutes} focused, ${r.target} planned minutes. Open day."><rect class="chart-hit" x="${x(i)-plotW/(rows.length-1)/2}" y="${T}" width="${plotW/(rows.length-1)}" height="${plotH}"/>${r.date<=today?`<circle class="point-halo" cx="${x(i)}" cy="${y(r.actual)}" r="11"/><circle class="point-dot" cx="${x(i)}" cy="${y(r.actual)}" r="3.5"/>`:''}</g>`).join('')}${last?`<circle class="today-halo" cx="${last[0]}" cy="${last[1]}" r="9"/><circle class="today-dot" cx="${last[0]}" cy="${last[1]}" r="4"/><text class="you-label" x="${Math.min(W-85,last[0])}" y="${Math.max(27,last[1]-19)}">YOU ARE HERE</text>`:''}</svg></div><div class="chart-readout" id="chart-readout"><span>${dateLabel(fromDay(rows[0].date).getTime())} – ${dateLabel(fromDay(rows.at(-1).date).getTime())}</span><span>Hover to explore · Select a day to open</span></div>`;
}
function journeyView(){
  return header('See how far you’ve come.','Your actual focus and your plans, one day at a time.',`<div class="segmented" aria-label="Graph period"><button data-action="chart-range" data-range="week" class="${chartRange==='week'?'active':''}" aria-pressed="${chartRange==='week'}">This week</button><button data-action="chart-range" data-range="month" class="${chartRange==='month'?'active':''}" aria-pressed="${chartRange==='month'}">This month</button></div>`)+`<section class="card full-chart">${journeyChart()}</section><div class="two-cols section-gap"><section class="card"><div class="eyebrow">ONE SMALL STEP</div><h2>Your next intention</h2>${nextGoal()?goalRow(nextGoal(),true):empty('Give your day a little direction.',`<button class="button secondary" data-action="open-day" data-date="${dayKey()}">Add a goal ${icon('plus')}</button>`)}<p class="fine">The line tracks minutes in completed sessions. Goal checkmarks record tasks you mark done.</p></section><section class="card insight-card"><div class="eyebrow">A USEFUL PERSPECTIVE</div><h2>Progress has a rhythm.</h2><p>${esc(mentorAdvice('ready').body)}</p><button class="text-button" data-action="mentor">Find your next step ${icon('arrow')}</button></section></div>`;
}
function timerMarkup(active){
  return `<div class="timer"><svg viewBox="0 0 320 320" aria-hidden="true"><defs><linearGradient id="timer-gradient" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#69f2d5"/><stop offset=".6" stop-color="#6fa7ef"/><stop offset="1" stop-color="#e78ebc"/></linearGradient></defs><circle class="timer-outside" cx="160" cy="160" r="154"/><circle class="track" cx="160" cy="160" r="139"/><circle class="ring" id="timer-ring" cx="160" cy="160" r="139" stroke-dasharray="873.36" stroke-dashoffset="0"/></svg><div class="timer-value"><span class="eyebrow">${active?'STAY WITH THIS MOMENT':'MAKE A LITTLE SPACE'}</span><div class="clock" id="clock">25:00</div><span class="clock-label">${active?'remaining':'minutes, just for this'}</span></div></div>`;
}
function focusView(){
  const active=S.active;
  if(active)return `<section class="focus-live"><div class="eyebrow"><span class="live-dot"></span>${DEMO?'PREVIEW SESSION':activeBlocking()?'YOUR FOCUS IS PROTECTED':'CHECK YOUR EXTENSION CONNECTION'}</div><h1>${esc(active.title)}</h1><div class="focus-mode"><span>${icon('shield')}${active.mode==='strict'?'Strict focus':'Flexible focus'}</span><span>${active.minutes} minutes</span></div>${timerMarkup(active)}<p class="focus-message">One thing at a time. The rest can wait.</p><div class="live-controls"><button class="button secondary" data-action="mentor">${icon('spark')} A little encouragement</button><button class="text-button muted" data-action="end-session">End session early</button>${DEMO?'<button class="button demo-finish" data-action="finish-demo">Finish preview session</button>':''}</div><div class="focus-footer"><a href="#sites">${icon('shield')} ${active.blocked.length} websites on hold</a><button class="text-button" data-action="go-diary">${icon('book')} Log a distraction</button></div></section>`;
  const validGoal=S.goals.find(g=>g.id===linkedGoal);if(!validGoal)linkedGoal='';
  return header('One thing. Your full attention.','Choose a small intention. Give it a little space.')+`<div class="focus-setup"><section class="focus-form-panel"><form id="session-form"><div class="field"><label for="session-goal">Start from a goal <span class="muted">(optional)</span></label><select id="session-goal" name="goal_id"><option value="">A fresh intention</option>${S.goals.filter(g=>g.completed!=='yes'||g.id===linkedGoal).sort((a,b)=>a.date.localeCompare(b.date)).map(g=>`<option value="${g.id}" ${g.id===linkedGoal?'selected':''}>${esc(g.title)} · ${esc(g.date)}</option>`).join('')}</select></div><div class="field"><label for="session-title">What deserves your attention?</label><input id="session-title" name="title" value="${esc(draftTitle)}" placeholder="e.g. Understand one C programming concept" maxlength="90" required></div><div class="field"><label for="session-minutes">Make time for it <span class="muted">(minutes)</span></label><div class="duration-row">${[15,25,45].map(n=>`<button type="button" class="duration ${n===selectedMinutes?'selected':''}" data-action="duration" data-minutes="${n}" aria-pressed="${n===selectedMinutes}">${n}<small> min</small></button>`).join('')}<input id="session-minutes" name="minutes" type="number" min="1" max="120" step="1" value="${selectedMinutes}" aria-label="Custom session minutes" required></div></div><fieldset class="mode-options"><legend>Your boundaries</legend><label class="mode-option"><input type="radio" name="mode" value="flexible" ${selectedMode==='flexible'?'checked':''}><span>Flexible<small>A 2-minute unlock if needed</small></span></label><label class="mode-option"><input type="radio" name="mode" value="strict" ${selectedMode==='strict'?'checked':''}><span>Strict<small>Keep website choices fixed</small></span></label></fieldset><button class="button primary wide" type="submit">${icon('play')} Enter focus ${icon('arrow')}</button><p class="fine">You can end either mode early. Plan a break after your session.</p></form></section><section class="focus-preview">${timerMarkup(null)}<div class="boundary-info"><span>${icon('shield')}</span><h3>A quieter corner of the internet.</h3><p>${S.sites.filter(s=>s.category==='distracting').length} distracting websites selected. Your essential tools stay available.</p><a href="#sites" class="text-button">Manage websites ${icon('arrow')}</a>${!E&&!DEMO?'<button class="button secondary" data-action="setup">Connect your extension</button>':''}</div></section></div>`;
}
function calendarView(){
  const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth(),days=new Date(year,month+1,0).getDate(),offset=(calendarMonth.getDay()+6)%7;
  const prefix=dayKey(calendarMonth).slice(0,7),goals=S.goals.filter(g=>g.date.startsWith(prefix));
  return header('Give your goals a place.','Plan something doable. Make room for a break.',`<button class="button primary" data-action="open-day" data-date="${dayKey()}">${icon('plus')} Add a goal</button>`)+`<div class="calendar-layout"><section class="card calendar-card"><div class="calendar-toolbar"><h2>${calendarMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2><div class="calendar-controls"><button class="text-button" data-action="calendar-today">Today</button><button class="icon-button prev" data-action="calendar-prev" aria-label="Previous month">${icon('chevron')}</button><button class="icon-button" data-action="calendar-next" aria-label="Next month">${icon('chevron')}</button></div></div><div class="calendar-weekdays">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span>${d}</span>`).join('')}</div><div class="calendar-grid">${Array.from({length:offset},()=>'<span class="calendar-blank"></span>').join('')}${Array.from({length:days},(_,i)=>{const date=dayKey(new Date(year,month,i+1)),gs=goalsOn(date),done=gs.filter(g=>g.completed==='yes').length;return `<button class="calendar-day ${date===dayKey()?'today':''} ${done&&done===gs.length?'complete':gs.length?'planned':''}" data-action="open-day" data-date="${date}" aria-label="${dayTitle(date)}. ${gs.length} goals, ${done} done, ${minutesOn(date)} focus minutes." ${date===dayKey()?'aria-current="date"':''}><span class="date-num">${i+1}</span>${gs.length?`<span class="calendar-dots">${gs.slice(0,3).map(g=>`<i class="${g.completed==='yes'?'done':''}"></i>`).join('')}</span><small>${done}/${gs.length} done</small>`:'<span class="day-plus">+</span>'}</button>`;}).join('')}</div><div class="calendar-key"><span><i class="key-today"></i>Today</span><span><i class="key-planned"></i>Planned</span><span><i class="key-done"></i>All goals done</span></div></section><aside><section class="card month-stats"><div class="eyebrow">THIS CHAPTER</div><strong>${goals.filter(g=>g.completed==='yes').length}<small> / ${goals.length}</small></strong><p>goals marked complete</p><div class="month-line"></div><span>${hoursLabel(goals.reduce((n,g)=>n+Number(g.target_minutes),0))} planned for the month</span></section><section class="card"><div class="eyebrow">TODAY, WITH INTENTION</div><h2>Start where you are.</h2>${goalsOn(dayKey()).length?goalsOn(dayKey()).slice(0,3).map(g=>goalRow(g,true)).join(''):empty('One small goal can give today direction.')}<button class="text-button" data-action="open-day" data-date="${dayKey()}">Shape today ${icon('arrow')}</button></section><a href="#schedule" class="reminder-link">${icon('calendar')} Make it a regular rhythm ${icon('arrow')}</a></aside></div>`;
}
function openDay(date,edit=''){
  dayOpen=date;editingGoal=edit;
  const dialog=$('#detail-dialog'),goals=goalsOn(date),g=goals.find(g=>g.id===edit),sessions=sessionsOn(date);
  dialog.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">YOUR DAY, YOUR PACE</div><h2>${dayTitle(date)}</h2></div><button class="icon-button" data-action="close-dialog" aria-label="Close day details">${icon('close')}</button></div><div class="day-metrics"><span><strong>${minutesOn(date)}</strong> focus minutes</span><span><strong>${goals.filter(g=>g.completed==='yes').length}/${goals.length}</strong> goals done</span></div><div class="day-goals">${goals.length?goals.map(x=>goalRow(x)).join(''):empty('A blank page. What would you like to make time for?')}</div><form id="goal-form"><div class="card-head"><h3>${g?'Edit your intention':'Add an intention'}</h3>${g?'<button type="button" class="text-button" data-action="cancel-edit">Cancel edit</button>':''}</div><input type="hidden" name="id" value="${g?.id||''}"><div class="field"><label for="goal-title">Goal</label><input id="goal-title" name="title" maxlength="90" value="${esc(g?.title||'')}" placeholder="e.g. Practise five maths questions" required></div><div class="two-fields"><div class="field"><label for="goal-date">Date</label><input id="goal-date" name="date" type="date" value="${date}" min="2000-01-01" max="2100-12-31" required></div><div class="field"><label for="goal-minutes">Planned minutes</label><input id="goal-minutes" name="target_minutes" type="number" min="1" max="480" step="1" value="${g?.target_minutes||25}" required></div></div><button class="button primary wide" type="submit">${g?'Save changes':'Add to my day'} ${icon('plus')}</button></form>${sessions.length?`<div class="section-gap"><div class="eyebrow">THE DAY'S SESSIONS</div>${sessions.map(s=>sessionRow(s)).join('')}</div>`:''}<p class="fine">Tick a goal when the task is done. Focus time comes from completed sessions linked to that goal.</p>`;
  if(!dialog.open)dialog.showModal();
}
function sessionRow(s){
  return `<button class="session-row ${summaryId===s.id?'selected':''}" data-action="select-summary" data-id="${s.id}"><span class="session-symbol">${icon(s.status==='completed'?'check':'timer')}</span><span class="row-main"><strong>${esc(s.title)}</strong><small>${dateLabel(s.startAt)} · ${timeLabel(s.startAt)} · ${s.mode}</small></span><span class="session-result"><b>${s.status==='completed'?s.minutes+'m':s.status==='active'?'Active':'Ended early'}</b><small>${s.status==='completed'?'complete':s.minutes+'m planned'}</small></span>${icon('chevron')}</button>`;
}
function summaryView(){
  const finished=S.sessions.filter(s=>!['active','pending'].includes(s.status));
  const session=finished.find(s=>s.id===summaryId)||finished[0];
  const cutoff=new Date();cutoff.setHours(0,0,0,0);if(summaryRange==='week')cutoff.setDate(cutoff.getDate()-6);
  const visible=summaryRange==='all'?finished:finished.filter(s=>(s.finishedAt||s.endAt)>=cutoff.getTime());
  const total=visible.filter(s=>s.status==='completed').reduce((n,s)=>n+s.minutes,0);
  const goal=session?S.goals.find(g=>g.id===session.goalId):null,events=session?S.events.filter(e=>e.session_id===session.id):[];
  const complete=session?.status==='completed';
  return header('Every session tells a story.','Notice what worked. Choose what comes next.')+`<div class="summary-layout"><section class="card summary-hero ${complete?'celebrate':''}"><span class="summary-mark">${icon(complete?'check':'wave')}</span><div class="eyebrow">${session?dateLabel(session.finishedAt||session.endAt)+' · '+timeLabel(session.finishedAt||session.endAt):'YOUR FIRST CHAPTER'}</div><h2>${session?(complete?'You made space.':'A pause. A fresh start.'):'Your story starts here.'}</h2><p>${session?esc(session.title):'Finish a focus session to see your reflection.'}</p>${session?`<div class="summary-numbers"><div><strong>${complete?session.minutes:0}<small> min</small></strong><span>Completed focus</span></div><div><strong>${events.filter(e=>e.kind==='attempt').length}</strong><span>Blocked page visits</span></div></div><p class="fine">${complete?'Timer completed. Take a break before your next session.':`Ended early · ${session.minutes} minutes planned. This session adds no focus minutes or points.`}</p>${goal?`<div class="summary-goal"><div class="eyebrow">A STEP TOWARDS</div>${goalRow(goal,true)}</div>`:''}<div class="summary-reflection">${icon('spark')}<span>${complete?'You followed through on this session. What felt a little clearer?':'You can change the plan. A smaller next step might fit better.'}</span></div>`:''}<button class="button primary" data-action="go-focus">${session?'Plan another session':'Set your first intention'} ${icon('arrow')}</button></section><section class="card history-card"><div class="card-head"><h2>Your sessions</h2><select id="summary-range" aria-label="Session history period"><option value="today" ${summaryRange==='today'?'selected':''}>Today</option><option value="week" ${summaryRange==='week'?'selected':''}>Last 7 days</option><option value="all" ${summaryRange==='all'?'selected':''}>All time</option></select></div><div class="history-total"><strong>${hoursLabel(total)}</strong><span>completed focus · ${visible.length} sessions</span></div>${visible.length?visible.map(s=>sessionRow(s)).join(''):empty('Your sessions will appear here.','','timer')}<p class="fine">Completed timers record time set aside. They cannot verify attention.</p></section></div>`;
}
const ADVICE={
 'Difficult task':'Break the task into one small first step. Keep one worked example nearby.',
 'Notification':'Silence nonessential notifications, and keep the tools you need within reach.',
 'Boredom':'Try a shorter session with one specific question to answer.',
 'Habit':'Name your next action before opening another tab.',
 'Tiredness':'Take a break or rest. Return when you feel more alert.',
 'Other':'Look back at your notes and choose one small thing to change.'
};
function mentorAdvice(mood){
  const goals=goalsOn(dayKey()),mins=minutesOn(dayKey()),g=nextGoal();
  if(mood==='tired')return {short:'Rest belongs in the plan, too.',body:'A tired mind may need a break more than a longer timer. Step away, get some water, or rest. When you return, choose a small task that feels manageable.',action:'Plan a gentler next step',route:'calendar'};
  if(mood==='scattered')return {short:'Bring the task down to one step.',body:g?`For “${g.title}”, write down the very first action. Close the tabs you do not need, then try a short session. You can reassess afterwards.`:'Write down one question or one small task. Close tabs you do not need, then try a short session and reassess afterwards.',action:'Try a 15-minute session',route:'focus'};
  if(mood==='stuck')return {short:'Make the problem a little smaller.',body:'Find the last step you understood. Try one example from there, or note a question to ask a teacher or classmate. Understanding one step is useful progress.',action:'Write a small goal',route:'calendar'};
  if(S.active)return {short:'You have already made a start.',body:`Keep “${S.active.title}” in view. If another task comes to mind, jot it down for later. There is no need to finish everything in one sitting.`,action:'Return to your session',route:'focus'};
  if(goals.length&&goals.every(x=>x.completed==='yes'))return {short:'You checked off today’s intentions.',body:`You marked all ${goals.length} goals done today. Take a moment to notice what worked, then leave room for a break. Tomorrow can have its own plan.`,action:'See your day',route:'calendar'};
  const diary=S.events.filter(e=>e.kind==='diary');
  if(diary.length>=3){const counts={};diary.forEach(e=>counts[e.trigger]=(counts[e.trigger]||0)+1);const [trigger,count]=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];return {short:'A small pattern, a useful next step.',body:`You reported “${trigger}” in ${count} of ${diary.length} check-ins. ${ADVICE[trigger]||ADVICE.Other}`,action:'Shape your next session',route:'focus'};}
  if(mins)return {short:`You made ${mins} minutes of space today.`,body:g?`Your next intention is “${g.title}”. Choose a manageable part of it, and take a break first if you need one.`:'Take a moment to notice what felt clearer. If you study again today, pick one specific intention and plan a break.',action:'See your progress',route:'journey'};
  return {short:'Start small. Give one thing your attention.',body:g?`You planned “${g.title}”. Start with one manageable part. A short session and a planned break are a useful rhythm.`:'Choose one doable goal. Give it a short session, then take a break. You can build a rhythm a little at a time.',action:g?'Focus on your intention':'Make a small plan',route:g?'focus':'calendar'};
}
function openMentor(mood=mentorMood){
  mentorMood=mood;const a=mentorAdvice(mood),dialog=$('#mentor-dialog');
  dialog.innerHTML=`<div class="dialog-head"><span class="eyebrow">YOUR FOCUS MENTOR</span><button class="icon-button" data-action="close-dialog" aria-label="Close mentor">${icon('close')}</button></div>${orb('large')}<h2>How are you arriving?</h2><p class="muted">A small check-in. A useful next step.</p><div class="mood-options">${[['ready','Ready'],['scattered','Scattered'],['stuck','Stuck'],['tired','Tired']].map(([id,label])=>`<button data-action="mentor-mood" data-mood="${id}" class="${mood===id?'active':''}" aria-pressed="${mood===id}">${label}</button>`).join('')}</div><div class="mentor-response"><h3>${esc(a.short)}</h3><p>${esc(a.body)}</p></div><button class="button primary wide" data-action="mentor-next" data-route="${a.route}">${esc(a.action)} ${icon('arrow')}</button><p class="fine">Personalized from your check-in and saved activity using built-in guidance.</p>`;
  const opening=!dialog.open;if(opening)dialog.showModal();
  syncCyberTheme();if(opening)animateMentorOpening();
}
function dnaMarkup(){
  const logs=S.events.filter(e=>e.kind==='diary'),counts={};logs.forEach(e=>counts[e.trigger]=(counts[e.trigger]||0)+1);
  const entries=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  return `<section class="card section-gap"><div class="card-head"><div><div class="eyebrow">DISTRACTION DNA</div><h2>Notice your patterns.</h2></div><span class="tag">From your check-ins</span></div>${logs.length>=3?`<div class="two-cols"><div>${entries.map(([t,n])=>`<div class="trigger-row"><span>${esc(t)}<strong>${n}</strong></span><progress max="${logs.length}" value="${n}" aria-label="${esc(t)}: ${n} check-ins"></progress></div>`).join('')}</div><div class="insight"><h3>${esc(entries[0][0])}</h3><p>${esc(ADVICE[entries[0][0]]||ADVICE.Other)}</p><p class="fine">Based on ${logs.length} self-reported check-ins. This is a pattern in your records, not continuous activity monitoring.</p></div></div>`:empty(`Add ${3-logs.length} more check-in${3-logs.length===1?'':'s'} to begin seeing patterns.`)}<p class="fine">${S.events.filter(e=>e.kind==='attempt').length} blocked page visits · ${S.events.filter(e=>e.kind==='override').length} temporary unlocks recorded by the extension.</p></section>`;
}
function siteList(category) {
  const rows = S.sites.filter(s => s.category === category);
  return `<section class="card"><div class="category-head">${icon(category === 'essential' ? 'book':'shield')}<h2>${category === 'essential' ? 'Essential websites' : 'Distracting websites'} <span class="site-number">(${rows.length})</span></h2></div><p class="fine">${category === 'essential' ? 'These website exceptions take priority over your distracting list.' : 'These domains and their subdomains are restricted during sessions.'}</p>${rows.length ? rows.map(s=>`<div class="row"><div class="row-main"><strong>${esc(s.domain)}</strong></div><button class="icon-button" data-action="delete-site" data-id="${esc(s.id)}" aria-label="Remove ${esc(s.domain)}">${icon('close')}</button></div>`).join('') : empty(category === 'essential' ? 'Add the websites you need for studying.' : 'Add a website you want to put on hold.','','shield')}</section>`;
}

function sitesView() {
  return `<p class="intro">Choose what stays available and what waits until later. Website rules cover the whole domain, including its subdomains.</p>${S.active?.mode === 'strict' ? '<div class="notice warning">Strict mode is active. Website choices stay fixed until this session ends.</div>' : ''}<section class="card form-card"><form id="site-form" class="inline-form"><div class="field"><label for="site-domain">Website address</label><input id="site-domain" name="domain" placeholder="e.g. instagram.com" maxlength="300" required></div><div class="field"><label for="site-category">Category</label><select id="site-category" name="category"><option value="distracting">Distracting</option><option value="essential">Essential</option></select></div><button type="submit" class="button primary">Add website</button></form><p class="fine">For a quick demonstration, add <strong>example.com</strong> as distracting. Adding a domain again updates its category.</p></section><div class="two-cols">${siteList('distracting')}${siteList('essential')}</div>`;
}

function diaryView() {
  const logs = S.events.filter(e => e.kind === 'diary').slice().reverse();
  return `<p class="intro">Notice what pulled you away, without judging yourself. These check-ins give your progress page useful context.</p><div class="two-cols"><section class="card"><h2>What interrupted your focus?</h2><form id="diary-form"><div class="field"><label for="diary-trigger">Main reason</label><select id="diary-trigger" name="trigger">${['Difficult task','Notification','Boredom','Habit','Tiredness','Other'].map(s=>`<option>${s}</option>`).join('')}</select></div><div class="field"><label for="diary-site">App or website <span class="muted">(optional)</span></label><input id="diary-site" name="site" maxlength="100" placeholder="e.g. Instagram"></div><div class="field"><label for="diary-recovery">Minutes until you returned <span class="muted">(optional)</span></label><input id="diary-recovery" name="recovery_minutes" type="number" min="0" max="1440" step="0.5" placeholder="Your estimate"></div><div class="field"><label for="diary-note">A short note <span class="muted">(optional)</span></label><textarea id="diary-note" name="note" maxlength="500" placeholder="What was happening just before you got distracted?"></textarea></div><button type="submit" class="button primary wide">Save check-in</button></form></section><section class="card"><div class="card-head"><h2>Your check-ins</h2><span class="count-badge">${logs.length}</span></div>${logs.length ? logs.slice(0,15).map(e=>`<div class="row"><div class="row-main"><strong>${esc(e.trigger)}${e.site ? ' · '+esc(e.site) : ''}</strong><small>${dateLabel(Number(e.at)*1000)} · ${timeLabel(Number(e.at)*1000)}</small>${e.note ? '<p class="fine">'+esc(e.note)+'</p>' : ''}</div></div>`).join('') : empty('Your first check-in is a good place to start.')}</section></div>`;
}

function leaderboardView() {
  return `<p class="intro">A little shared momentum. This leaderboard includes participating accounts on this LockIN portal.</p><div class="two-cols"><section class="card"><div class="card-head"><h2>Focus leaderboard</h2>${icon('trophy')}</div>${S.leaderboard.length ? S.leaderboard.map((u,i)=>`<div class="row"><span class="rank ${i===0?'rank-first':''}">${i+1}</span><span class="avatar">${esc(initials(u.name))}</span><div class="row-main"><strong>${esc(u.name)}${u.you?' <span class="tag">You</span>':''}</strong></div><span class="leader-points">${u.points}<small> pt</small></span></div>`).join('') : empty('No one has joined the leaderboard yet. You can opt in here.','','trophy')}</section><section class="card"><h2>Your participation</h2><form id="settings-form"><div class="field"><label for="display-name">Display name</label><input id="display-name" name="name" value="${esc(S.user.name)}" maxlength="40" required></div><label class="check"><input name="leaderboard" type="checkbox" ${S.user.leaderboard==='yes'?'checked':''}>Show my display name and points</label><p class="fine">Your email and distraction diary stay private to your account.</p><button class="button primary wide section-gap" type="submit">Save preference</button></form><hr class="subtle-divider"><h3>How points work</h3><p class="fine">Earn 1 point per planned minute when a session completes, up to 120 points per day. Sessions ended early earn no points. A completed timer records your commitment; it cannot verify that you were studying.</p></section></div>`;
}

function scheduleView() {
  return `<p class="intro">Choose a regular time to begin. Reminders use this laptop's local time and require the portal to stay open.</p><div class="two-cols"><section class="card"><h2>Plan a study reminder</h2><form id="schedule-form"><div class="field"><label for="schedule-title">Study goal</label><input id="schedule-title" name="title" maxlength="90" placeholder="e.g. Evening maths practice" required></div><div class="field"><label for="schedule-time">Time</label><input id="schedule-time" name="time" type="time" value="19:00" required></div><div class="field"><span class="label">Repeat on</span><div class="checks">${[1,2,3,4,5,6,0].map(i=>`<label class="check day"><input type="checkbox" name="days" value="${i}" ${i>0&&i<6?'checked':''}>${DAYS[i]}</label>`).join('')}</div></div><button class="button primary wide" type="submit">Save reminder</button></form></section><div><section class="card"><h2>Your schedule</h2>${S.schedules.length ? S.schedules.slice().sort((a,b)=>a.time.localeCompare(b.time)).map(s=>`<div class="row"><div class="row-main"><strong>${esc(s.title)}</strong><small>${esc(s.time)} · ${s.days.split(',').map(i=>DAYS[Number(i)]).join(', ')}</small></div><button class="icon-button" data-action="delete-schedule" data-id="${esc(s.id)}" aria-label="Delete reminder">${icon('close')}</button></div>`).join('') : empty('Set a reminder for your next study session.','','calendar')}</section><section class="card"><h2>Desktop alerts</h2><p class="small muted">Allow notifications to see reminders when this portal is open in a background tab. Browser or operating-system settings may delay alerts.</p><button class="button secondary" data-action="notifications">Enable desktop alerts</button></section></div></div>`;
}

// Cyberpunk 2.1: presentation and progress features built on the existing records.
const CYBER_THEMES = [['flow','Live cycle'],['tokyo','Tokyo pink'],['ion','Ion blue'],['voltage','Voltage lime']];
let cyberTheme=storage.get('lockin-cyber-theme')||'flow',lastMotionScene='';
if(!CYBER_THEMES.some(([id])=>id===cyberTheme))cyberTheme='flow';
function syncCyberTheme(){
  document.body.dataset.theme=cyberTheme;
  document.body.dataset.route=route;
  document.body.classList.toggle('mentor-open',!!$('#mentor-dialog')?.open);
  document.querySelectorAll('[data-action="cyber-theme"]').forEach(b=>{const selected=b.dataset.theme===cyberTheme;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
}
function cyberControls(){
  return `<section class="cyber-controls" aria-label="Appearance controls"><div class="cyber-edition">${icon('bolt')}<span>CYBERPUNK <b>2.1</b><small>MAKE IT YOUR FREQUENCY</small></span></div><div class="theme-switch" aria-label="Colour theme">${CYBER_THEMES.map(([id,label])=>`<button data-action="cyber-theme" data-theme="${id}" class="${cyberTheme===id?'selected':''}" aria-pressed="${cyberTheme===id}"><i class="swatch swatch-${id}"></i>${label}</button>`).join('')}</div><button class="motion-pill" data-action="motion">${icon(reducedMotion()?'moon':'spark')} Motion: ${reducedMotion()?'Reduced':'Vivid'}</button></section>`;
}
function creditDay(at){
  const offset=Number(S.user.timezone_offset??(-new Date().getTimezoneOffset()));
  return new Date(Number(at)+offset*60000).toISOString().slice(0,10);
}
function creditDays(){
  const days={};
  doneSessions().forEach(s=>{const key=creditDay(s.endAt);days[key]=(days[key]||0)+s.minutes;});
  return Object.entries(days).sort((a,b)=>b[0].localeCompare(a[0])).map(([date,minutes])=>({date,minutes,credits:Math.min(120,minutes)}));
}
function creditStage(){
  const stages=[{min:0,name:'First signal'},{min:60,name:'Finding rhythm'},{min:180,name:'Building momentum'},{min:360,name:'In your orbit'},{min:720,name:'Steady presence'}];
  const index=stages.findLastIndex(x=>S.points>=x.min),current=stages[index],next=stages[index+1];
  return {current,next,progress:next?Math.max(0,Math.min(100,(S.points-current.min)/(next.min-current.min)*100)):100};
}
function creditWidget(){
  const stage=creditStage();
  return `<section class="credit-console"><div class="credit-emblem">${icon('bolt')}</div><div class="credit-balance"><span class="eyebrow">YOUR FOCUS CREDITS</span><strong data-count="${S.points}">${S.points}</strong><span class="credit-unit">CR</span></div><div class="credit-level"><span>${esc(stage.current.name)}</span><progress value="${stage.progress}" max="100" aria-label="Progress to next credit milestone"></progress><small>${stage.next?`${stage.next.min-S.points} credits to ${esc(stage.next.name)}`:'Every small session adds to your story.'}</small></div><a href="#credits" class="button secondary">Credits & milestones ${icon('arrow')}</a></section>`;
}
function dailyActions(){
  const goals=goalsOn(dayKey()),complete=sessionsOn(dayKey()).some(s=>s.status==='completed');
  const actions=[{name:'Set an intention',copy:'Give one small goal a place in today.',done:goals.length>0,action:'open-day',symbol:'calendar'}, {name:'Find your focus',copy:'Choose a short session, then take a break.',done:complete,action:'quick-focus',symbol:'timer'},{name:'Close the loop',copy:'Reflect on a session and check off the task.',done:goals.some(g=>g.completed==='yes'),action:'open-day',symbol:'check'}];
  return `<section class="daily-actions"><div class="card-head"><div><div class="eyebrow">SMALL MOVES. REAL PROGRESS.</div><h2>Your next moves.</h2></div><span class="tag">${actions.filter(a=>a.done).length}/3 today</span></div><div class="mission-grid">${actions.map((a,i)=>`<button class="mission ${a.done?'done':''}" data-action="${a.action}" data-date="${dayKey()}" data-minutes="15"><span class="mission-number">0${i+1}</span><span class="mission-icon">${icon(a.done?'check':a.symbol)}</span><strong>${a.name}</strong><p>${a.copy}</p><span class="mission-status">${a.done?'DONE FOR TODAY':'LET’S GO'} ${icon('arrow')}</span></button>`).join('')}</div><div class="quick-start"><span>${icon('timer')} A little time, well spent</span>${[15,25,45].map(n=>`<button data-action="quick-focus" data-minutes="${n}">${n} min ${icon('arrow')}</button>`).join('')}</div></section>`;
}
function creditsView(){
  const days=creditDays(),stage=creditStage(),today=days.find(d=>d.date===creditDay(Date.now()));
  const checks=S.events.filter(e=>e.kind==='diary').length;
  const badges=[{name:'First signal',note:'Complete your first focus session.',got:doneSessions().length>0,symbol:'bolt'}, {name:'Follow through',note:'Mark a planned goal complete.',got:S.goals.some(g=>g.completed==='yes'),symbol:'check'}, {name:'Find your rhythm',note:'Complete sessions on three different days.',got:days.length>=3,symbol:'wave'}, {name:'Know your patterns',note:'Save three distraction check-ins.',got:checks>=3,symbol:'spark'}];
  return header('Your effort. In colour.','Credits recognize the time you set aside. Grow at your own pace.')+`<div class="credits-layout"><section class="card credit-vault"><div class="eyebrow">FOCUS CREDITS / TOTAL BALANCE</div><div class="credit-orbit" aria-hidden="true"><i></i><i></i><i></i>${icon('bolt')}</div><div class="vault-number"><strong data-count="${S.points}">${S.points}</strong><span>CR</span></div><span class="credit-tier">${esc(stage.current.name)}</span><progress value="${stage.progress}" max="100" aria-label="Credit milestone progress"></progress><p>${stage.next?`${stage.next.min-S.points} credits until your next milestone.`:'You have reached every credit milestone. Keep a rhythm that works for you.'}</p><a href="#focus" class="button primary">Make space for a session ${icon('arrow')}</a></section><section class="card credit-explainer"><div class="eyebrow">HOW YOUR CREDITS GROW</div><h2>Show up. Take it steady.</h2><div class="credit-rule"><strong>01</strong><div><h3>One minute, one credit.</h3><p>Finish a session to earn one credit per planned focus minute. Sessions ended early earn no credits.</p></div></div><div class="credit-rule"><strong>02</strong><div><h3>A healthy daily limit.</h3><p>Earn up to 120 credits a day. Studying longer does not raise that daily limit. Make room for breaks.</p></div></div><div class="credit-rule"><strong>03</strong><div><h3>Your progress stays yours.</h3><p>Credits use your existing Focus Points balance. Completing calendar checkmarks does not award extra credits.</p></div></div><div class="today-credits"><span>Earned today</span><b>${today?.credits||0}<small> / 120 CR</small></b></div><p class="fine">Credit days follow the time-zone offset saved when you created your account.</p></section></div><section class="milestones"><div class="card-head"><div><div class="eyebrow">LITTLE SIGNS OF PROGRESS</div><h2>Milestones you've made.</h2></div><span class="tag">${badges.filter(b=>b.got).length}/${badges.length} unlocked</span></div><div class="badge-grid">${badges.map(b=>`<div class="badge-card ${b.got?'earned':''}"><span>${icon(b.symbol)}</span><small>${b.got?'UNLOCKED':'AHEAD OF YOU'}</small><h3>${b.name}</h3><p>${b.note}</p></div>`).join('')}</div></section><section class="card credit-history"><div class="card-head"><h2>Your credit history</h2><span class="tag">Completed sessions</span></div>${days.length?`<div class="history-wrap"><table><thead><tr><th>Day</th><th>Focus minutes</th><th>Credits earned</th></tr></thead><tbody>${days.map(d=>`<tr><td>${esc(d.date)}</td><td>${d.minutes} min</td><td><strong>+${d.credits} CR</strong>${d.minutes>120?'<small>Daily cap reached</small>':''}</td></tr>`).join('')}</tbody></table></div>`:empty('Your first completed session starts your credit history.','','bolt')}</section>`;
}
function enterCyberScene(force=false){
  syncCyberTheme();
  const scene=S?`${route}/${route==='focus'&&S.active?'active':route==='summary'?(summaryId||S.sessions[0]?.id||'empty'):'idle'}`:'auth';
  if(!force&&scene===lastMotionScene)return;
  lastMotionScene=scene;
  if(reducedMotion())return;
  const root=$('#main');if(!root)return;
  const targets=Array.from(root.querySelectorAll('.hero-copy,.hero-art,.cyber-controls,.stats-strip,.credit-console,.studio-grid>.card,.page-heading,.focus-form-panel,.focus-preview,.focus-live,.summary-hero,.history-card,.calendar-card,.full-chart,.credit-vault,.credit-explainer'));
  targets.forEach((el,i)=>el.animate([{opacity:0,transform:`translateY(${el.classList.contains('hero-art')?45:28}px) scale(.975)`},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:650,delay:Math.min(i*70,300),easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'}));
  root.querySelectorAll('[data-count]').forEach(el=>{
    const value=Number(el.dataset.count),start=performance.now();
    const count=t=>{if(!el.isConnected)return;const progress=Math.min(1,(t-start)/800);el.textContent=String(Math.round(value*(1-Math.pow(1-progress,3))));if(progress<1&&!reducedMotion())requestAnimationFrame(count);else el.textContent=String(value);};
    requestAnimationFrame(count);
  });
  const path=root.querySelector('.actual-path');if(path){path.setAttribute('pathLength','1000');path.animate([{strokeDasharray:'1000',strokeDashoffset:'1000'},{strokeDasharray:'1000',strokeDashoffset:'0'}],{duration:1300,easing:'ease-out'});}
}
function animateMentorOpening(){
  const dialog=$('#mentor-dialog');syncCyberTheme();if(reducedMotion()||!dialog.open)return;
  const origin=document.querySelector('.mentor-launcher .orb')?.getBoundingClientRect(),box=dialog.getBoundingClientRect();
  const dx=origin?.width?origin.left+origin.width/2-(box.left+box.width/2):0;
  const dy=origin?.width?origin.top+origin.height/2-(box.top+box.height/2):80;
  dialog.animate([{opacity:.2,transform:`translate(${dx}px,${dy}px) scale(.12)`,borderRadius:'50%'},{opacity:1,transform:'translate(0,0) scale(1)',borderRadius:'24px'}],{duration:600,easing:'cubic-bezier(.16,1,.3,1)'});
}
document.addEventListener('close',syncCyberTheme,true);
document.addEventListener('click',event=>{
  if(reducedMotion())return;
  const button=event.target.closest('.button,.mission,.week-day,.calendar-day,.duration');if(!button)return;
  const box=button.getBoundingClientRect(),ripple=document.createElement('span');ripple.className='cyber-ripple';
  ripple.style.left=(event.clientX-box.left)+'px';ripple.style.top=(event.clientY-box.top)+'px';button.append(ripple);
  ripple.animate([{transform:'translate(-50%,-50%) scale(0)',opacity:.45},{transform:'translate(-50%,-50%) scale(18)',opacity:0}],{duration:750,easing:'ease-out'}).finished.then(()=>ripple.remove(),()=>ripple.remove());
});
let pointerFrame=0;
document.addEventListener('pointermove',event=>{
  if(reducedMotion()||event.pointerType!=='mouse'||document.body.classList.contains('in-session')||pointerFrame)return;
  pointerFrame=requestAnimationFrame(()=>{pointerFrame=0;const ambient=$('#cyber-ambient');if(ambient){ambient.style.setProperty('--pointer-x',`${(event.clientX/innerWidth-.5)*40}px`);ambient.style.setProperty('--pointer-y',`${(event.clientY/innerHeight-.5)*30}px`);}});
});

function render(animate=false){
  if(!S){document.body.classList.remove('in-session');syncCyberTheme();return authScreen();}
  S.goals ||= [];
  if(route==='insights')route='journey';
  if(![...ROUTES,...EXTRAS].some(r=>r[0]===route))route='dashboard';
  const view={dashboard,credits:creditsView,focus:focusView,journey:journeyView,calendar:calendarView,summary:summaryView,sites:()=>header('Make space for focus.','Choose what waits, and what stays within reach.')+sitesView(),diary:()=>header('A little self-awareness.','Notice what pulls you away, without judging yourself.')+diaryView()+dnaMarkup(),schedule:()=>header('Find a rhythm that fits.','Give studying a regular place in your day.')+scheduleView(),leaderboard:()=>header('A little shared momentum.','Celebrate consistency, at your own pace.')+leaderboardView()}[route]();
  document.body.classList.toggle('in-session',route==='focus'&&!!S.active);
  $('#app').innerHTML=`${DEMO?'<div class="demo-banner"><span><b>CYBERPUNK 2.1 PREVIEW</b> Sample data · No website blocking · Changes stay in this preview</span><button data-action="reset-demo">Reset preview</button></div>':''}<div class="shell"><header class="app-header"><a href="#dashboard" aria-label="LockIN studio">${brand}<span class="brand-sub">CYBERPUNK / 2.1</span></a><nav class="nav" aria-label="Main navigation">${ROUTES.map(([id,symbol,title])=>`<a href="#${id}" class="${route===id?'active':''}" ${route===id?'aria-current="page"':''}>${icon(symbol)}<span>${title}</span></a>`).join('')}</nav><div class="header-right"><a href="#credits" class="credit-chip" aria-label="${S.points} focus credits">${icon('bolt')} ${S.points} <small>CR</small></a><button class="icon-button motion-toggle" data-action="motion" aria-label="${reducedMotion()?'Enable':'Reduce'} animations" title="${reducedMotion()?'Enable':'Reduce'} animations">${icon(reducedMotion()?'moon':'spark')}</button><details class="more-menu"><summary aria-label="Open more pages and account menu"><span class="avatar">${esc(initials(S.user.name))}</span></summary><div class="more-panel"><div class="menu-user"><strong>${esc(S.user.name)}</strong><span>Your focus studio</span></div>${EXTRAS.map(([id,symbol,title])=>`<a href="#${id}" ${route===id?'aria-current="page"':''}>${icon(symbol)}${title}</a>`).join('')}<button data-action="setup">${icon('shield')} Extension setup</button>${!DEMO?`<button data-action="logout">${icon('logout')} Sign out</button>`:''}</div></details></div></header><div class="status-bar"><span>${icon('moon')} YOUR SPACE TO BEGIN AGAIN</span><span id="connection-slot">${connectionMarkup()}</span></div><main id="main" tabindex="-1" class="workspace ${animate?'scene-enter':''}">${S.active&&!activeBlocking()&&!DEMO?'<div class="notice warning">Your extension connection is unconfirmed. Check it before relying on website blocking.</div>':''}${view}</main><footer class="app-footer"><span>LockIN <i>/</i> A little more present.</span><div><button class="text-button" data-action="setup">Extension setup</button><span class="muted">${DEMO?'INTERACTIVE PREVIEW':'PERSONAL FOCUS STUDIO'}</span></div></footer><button class="mentor-launcher" data-action="mentor" aria-label="Open focus mentor">${orb()}<span>Need a moment?</span></button>${S.active&&route!=='focus'?'<a href="#focus" class="active-session-pill"><span class="live-dot"></span>Focus session <b id="mini-clock"></b>'+icon('arrow')+'</a>':''}</div>`;
  tick();
  enterCyberScene(animate);
}
function paintRoute(){
  const paint=()=>{render(true);window.scrollTo({top:0,behavior:'instant'});};
  if(document.startViewTransition&&!reducedMotion()){
    pendingTransition?.skipTransition();
    pendingTransition=document.startViewTransition(paint);
    pendingTransition.finished.catch(()=>{});
  }else paint();
}
function navigate(next){
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  dayOpen='';editingGoal='';
  if(route===next){render(true);return;}
  location.hash=next;
}
window.addEventListener('hashchange',()=>{route=location.hash.slice(1)||'dashboard';paintRoute();});
async function refresh(paint=true){
  if(refreshing||submitting)return;
  refreshing=true;
  const previous=S,previousActive=S?.active,wasConnected=!!E;
  try{
    S=await api('state');S.goals ||= [];clockOffset=S.now-Date.now();
    E=await bridge('STATUS',{},1200).catch(()=>null);
    if(E){
      const own=(E.events||[]).filter(e=>e.userId===S.user.id).slice(0,200);
      if(own.length){const result=await api('extension/events',{events:own});await bridge('ACK',{ids:result.ack});S=await api('state');}
      if(S.active?.status==='pending'&&E.active?.id===S.active.id){await api('sessions/activate',{id:S.active.id});S=await api('state');}
      if(S.active?.status==='active'&&!E.active){await api('sessions/end',{id:S.active.id});S=await api('state');toast('The extension session ended. Your record has been updated.');}
      if(S.active?.mode==='flexible'&&E.active?.id===S.active.id&&JSON.stringify([S.active.blocked,S.active.essential])!==JSON.stringify([E.active.blocked,E.active.essential]))E=await bridge('UPDATE',{session:S.active});
    }
    if(previousActive&&!S.active){
      summaryId=previousActive.id;endRequested=false;
      if(route==='focus'&&!document.querySelector('dialog[open]')){navigate('summary');paint=false;}
      else if(!paint)toast('Your session reflection is ready in Summary.');
    }
    const typing=['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName),dialogOpen=!!document.querySelector('dialog[open]');
    const fingerprint=s=>JSON.stringify(s&&[s.sessions,s.goals,s.events,s.sites,s.schedules]);
    if(paint||(!typing&&!dialogOpen&&(previousActive?.id!==S.active?.id||wasConnected!==!!E||fingerprint(previous)!==fingerprint(S))))render();
    else {if($('#connection-slot'))$('#connection-slot').innerHTML=connectionMarkup();tick();}
  }catch(error){
    if(error.status===401){S=null;render();}
    else if(paint)toast(error.message,true);
  }finally{refreshing=false;}
}
function tick(){
  if(!S)return;
  const active=S.active;
  const seconds=active?Math.max(0,Math.ceil((active.endAt-now())/1000)):Math.max(60,Math.min(7200,(Number($('#session-minutes')?.value)||selectedMinutes)*60));
  const label=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  if($('#clock'))$('#clock').textContent=label;
  if($('#mini-clock'))$('#mini-clock').textContent=label;
  $('#timer-ring')?.setAttribute('stroke-dashoffset',active?String(873.36*(1-seconds/(active.minutes*60))):'0');
  if(active&&seconds===0&&!endRequested){endRequested=true;refresh(false).finally(()=>{endRequested=false;});}
  const date=new Date(),hhmm=date.toTimeString().slice(0,5);
  if(dayKey()!==seenDay){seenDay=dayKey();if(!document.querySelector('dialog[open]')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))render();}
  for(const reminder of S.schedules){
    if(reminder.time!==hhmm||!reminder.days.split(',').includes(String(date.getDay())))continue;
    const key=`lockin-reminder-${DEMO?'demo':S.user.id}-${reminder.id}-${dayKey()}`;
    if(storage.get(key))continue;storage.set(key,'shown');toast(`A little space for: ${reminder.title}`);
    if(!DEMO&&'Notification' in window&&Notification.permission==='granted')new Notification('LockIN study reminder',{body:reminder.title,icon:'/favicon.svg'});
  }
}
function confirmAction(title,message,label='Continue'){
  const dialog=$('#confirm-dialog');
  dialog.innerHTML=`<form method="dialog"><div class="eyebrow">A MOMENT TO CHECK</div><h2>${esc(title)}</h2><p>${esc(message)}</p><div class="confirm-actions"><button class="button secondary" value="cancel">Go back</button><button class="button primary" value="yes">${esc(label)}</button></div></form>`;
  return new Promise(resolve=>{dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true});dialog.returnValue='';dialog.showModal();});
}
function syncDraft(){
  draftTitle=$('#session-title')?.value??draftTitle;
  selectedMinutes=Number($('#session-minutes')?.value)||selectedMinutes;
  selectedMode=document.querySelector('[name="mode"]:checked')?.value||selectedMode;
}
document.addEventListener('input',e=>{
  if(['session-title','session-minutes'].includes(e.target.id)){syncDraft();tick();if(e.target.id==='session-minutes')document.querySelectorAll('.duration').forEach(b=>{b.classList.toggle('selected',Number(b.dataset.minutes)===selectedMinutes);b.setAttribute('aria-pressed',Number(b.dataset.minutes)===selectedMinutes);});}
});
document.addEventListener('change',e=>{
  if(e.target.name==='mode')syncDraft();
  if(e.target.id==='session-goal'){
    linkedGoal=e.target.value;const g=S.goals.find(x=>x.id===linkedGoal);
    if(g){draftTitle=g.title;selectedMinutes=Math.min(120,Math.max(1,Number(g.target_minutes)-goalMinutes(g)));}
    render();
  }
  if(e.target.id==='summary-range'){summaryRange=e.target.value;render();}
});
document.addEventListener('submit',async event=>{
  const form=event.target;if(!(form instanceof HTMLFormElement)||form.method==='dialog')return;
  const formId=form.getAttribute('id');
  event.preventDefault();if(submitting)return;
  submitting=true;const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
  const data=Object.fromEntries(new FormData(form));
  let next='',reopenDay='';
  try{
    if(formId==='auth-form'){
      data.timezone_offset=-new Date().getTimezoneOffset();S=await api(signup?'auth/signup':'auth/login',data);next='dashboard';
    }else if(formId==='session-form'){
      syncDraft();
      let status;try{status=await bridge('STATUS');}catch(error){$('#setup-dialog').showModal();throw error;}
      if(status.active)throw new Error('This browser already has a session. End it from the extension popup first.');
      const created=await api('sessions/start',data);
      try{E=await bridge('START',{session:created.session},6000);await api('sessions/activate',{id:created.session.id});}
      catch(error){await bridge('END',{id:created.session.id}).catch(()=>{});await api('sessions/end',{id:created.session.id}).catch(()=>{});throw error;}
      toast(DEMO?'Preview session started. Website blocking is simulated here.':'Focus started. Your selected websites are on hold.');next='focus';
    }else if(formId==='goal-form'){
      await api('goals/save',data);reopenDay=data.date;editingGoal='';toast('Your intention has a place.');
    }else if(formId==='site-form'){await api('sites/add',data);toast('Your website list is saved.');}
    else if(formId==='diary-form'){await api('diary/add',data);toast('Check-in saved. One small moment of awareness.');}
    else if(formId==='schedule-form'){data.days=new FormData(form).getAll('days').map(Number);await api('schedules/add',data);toast('Your reminder is set.');}
    else if(formId==='settings-form'){data.leaderboard=form.elements.leaderboard.checked;await api('settings',data);toast('Your preferences are saved.');}
    submitting=false;await refresh(true);
    if(next)navigate(next);
    if(reopenDay)openDay(reopenDay);
  }catch(error){
    if(formId==='auth-form'){$('#auth-error').textContent=error.message;$('#auth-error').classList.remove('hidden');}else toast(error.message,true);
  }finally{submitting=false;if(button?.isConnected)button.disabled=false;}
});
document.addEventListener('click',async event=>{
  if(event.target instanceof HTMLDialogElement){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();}
  const el=event.target.closest('[data-action]');if(!el)return;
  const action=el.dataset.action;let actionOwnsSubmit=false;
  try{
    if(action==='close-dialog'){el.closest('dialog').close();dayOpen='';return;}
    if(action==='toggle-auth'){signup=!signup;authScreen();return;}
    if(action==='setup'){$('#setup-dialog').showModal();return;}
    if(action==='close-setup'){$('#setup-dialog').close();return;}
    if(action==='reload'){location.reload();return;}
    if(action==='check-connection'){await refresh(true);toast(E?'Your extension is connected.':'Connect the extension, then reload this page.',!E);return;}
    if(action==='cyber-theme'){if(CYBER_THEMES.some(([id])=>id===el.dataset.theme)){cyberTheme=el.dataset.theme;storage.set('lockin-cyber-theme',cyberTheme);syncCyberTheme();}return;}
    if(action==='quick-focus'){if(!S.active){linkedGoal='';draftTitle='';selectedMinutes=Number(el.dataset.minutes)||15;}navigate('focus');return;}
    if(action==='motion'){storage.set('lockin-still',reducedMotion()?'no':'yes');document.body.classList.toggle('still',reducedMotion());render();toast(reducedMotion()?'Motion reduced.':'Vivid motion enabled.');return;}
    if(action==='mentor'){openMentor();return;}
    if(action==='mentor-mood'){openMentor(el.dataset.mood);return;}
    if(action==='mentor-next'){if(mentorMood==='scattered')selectedMinutes=15;navigate(el.dataset.route);if(el.dataset.route==='calendar')openDay(dayKey());return;}
    if(action==='go-focus'){navigate('focus');return;}
    if(action==='go-diary'){navigate('diary');return;}
    if(action==='focus-goal'){
      const g=S.goals.find(x=>x.id===el.dataset.id);if(!g)return;
      if(!S.active){linkedGoal=g.id;draftTitle=g.title;selectedMinutes=Math.min(120,Math.max(1,Number(g.target_minutes)-goalMinutes(g)));}navigate('focus');return;
    }
    if(action==='duration'){syncDraft();selectedMinutes=Number(el.dataset.minutes);render();$('#session-minutes')?.focus();return;}
    if(action==='open-day'||action==='chart-day'){openDay(el.dataset.date);return;}
    if(action==='calendar-prev'||action==='calendar-next'){
      const next=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+(action==='calendar-prev'?-1:1),1);
      if(next.getFullYear()>=2000&&next.getFullYear()<=2100)calendarMonth=next;render(true);return;
    }
    if(action==='calendar-today'){calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);render(true);return;}
    if(action==='chart-range'){chartRange=el.dataset.range;render(true);return;}
    if(action==='select-summary'){summaryId=el.dataset.id;navigate('summary');return;}
    if(action==='edit-goal'){const g=S.goals.find(x=>x.id===el.dataset.id);if(g){openDay(g.date,g.id);$('#goal-title')?.focus();}return;}
    if(action==='cancel-edit'){openDay(dayOpen);return;}
    if(action==='reset-demo'){
      if(!await confirmAction('Reset the preview?','This resets only the sample data and your changes inside this design preview.','Reset preview'))return;
      storage.remove('lockin-preview-v2');demoState=demoSeed();demoSave();dayOpen='';summaryId='';linkedGoal='';draftTitle='';document.querySelectorAll('dialog[open]').forEach(d=>d.close());await refresh();navigate('dashboard');return;
    }
    if(action==='finish-demo'&&DEMO){const s=demoState.sessions.find(s=>s.id===S.active?.id);if(s){s.endAt=Date.now();demoSave();}await refresh(true);return;}
    if(submitting)return;
    if(action==='logout'){
      if(S.active&&!await confirmAction('Sign out during focus?','Your extension will keep the website restrictions until the timer ends.','Sign out'))return;
      await api('auth/logout',{});S=null;render();return;
    }
    if(action==='end-session'){
      if(!S.active||!await confirmAction('Make room for a pause?','Ending early records an incomplete session, with no focus minutes or points. You can begin again when you are ready.','End session'))return;
      submitting=true;actionOwnsSubmit=true;summaryId=S.active.id;
      if(E?.active?.id===S.active.id)await bridge('END',{id:S.active.id});
      await api('sessions/end',{id:S.active.id});
    }
    if(action==='toggle-goal'){
      const g=S.goals.find(x=>x.id===el.dataset.id);if(!g)return;
      submitting=true;actionOwnsSubmit=true;await api('goals/toggle',{id:g.id,completed:g.completed!=='yes'});toast(g.completed==='yes'?'Goal reopened.':'One intention complete.');
    }
    if(action==='delete-goal'){
      if(!await confirmAction('Remove this goal?','This removes the calendar goal. Your study sessions stay in your history.','Remove goal'))return;
      submitting=true;actionOwnsSubmit=true;await api('goals/delete',{id:el.dataset.id});editingGoal='';
    }
    if(action==='delete-site'){submitting=true;actionOwnsSubmit=true;await api('sites/delete',{id:el.dataset.id});}
    if(action==='delete-schedule'){submitting=true;actionOwnsSubmit=true;await api('schedules/delete',{id:el.dataset.id});}
    if(action==='notifications'){
      if(DEMO){toast('Desktop notifications are available in the full portal.');return;}
      if(!('Notification' in window))throw new Error('This browser does not support desktop alerts. In-page reminders still work.');
      const permission=await Notification.requestPermission();toast(permission==='granted'?'Desktop alerts enabled while the portal is open.':'In-page reminders will still work while the portal is open.');return;
    }
    submitting=false;await refresh(true);
    if($('#detail-dialog').open&&dayOpen)openDay(dayOpen,editingGoal);
  }catch(error){toast(error.message,true);}finally{if(actionOwnsSubmit)submitting=false;}
});
function chartReadout(el){
  if(!el||!S)return;const d=el.dataset.chartDate,target=goalsOn(d).reduce((n,g)=>n+Number(g.target_minutes),0);
  const readout=$('#chart-readout');if(readout)readout.innerHTML=`<span>${esc(dayTitle(d))}</span><span><b>${minutesOn(d)}m focused</b> · ${target}m planned · Select to open</span>`;
}
document.addEventListener('pointerover',e=>chartReadout(e.target.closest('[data-chart-date]')));
document.addEventListener('focusin',e=>chartReadout(e.target.closest('[data-chart-date]')));
document.addEventListener('keydown',e=>{
  const el=e.target.closest('g[data-action]');if(el&&['Enter',' '].includes(e.key)){e.preventDefault();openDay(el.dataset.date);}
});
// The explicitly labelled preview uses its own local sample records. It never calls the Python API or extension.
let demoState=null;
function demoSeed(){
  const user={id:'preview-user',name:'Shrey',email:'preview@example.com',leaderboard:'no'},goals=[],sessions=[];
  const titles=['Review C fundamentals','Work through a maths example','Read and take notes','Practise five questions','Revise a chemistry concept','Build something small','Review this week'];
  for(let i=13;i>=0;i--){
    const d=new Date();d.setDate(d.getDate()-i);d.setHours(17,0,0,0);const date=dayKey(d),index=13-i;
    const g={id:'preview-goal-'+i,user_id:user.id,date,title:titles[index%titles.length],target_minutes:String(i===0?60:45),completed:i%4===0?'no':'yes',created_at:String(d.getTime()/1000)};goals.push(g);
    if(i%4!==1){const minutes=i===0?25:i%3===0?35:45;const end=i===0?Date.now()-3600000:d.getTime();sessions.unshift({id:'preview-session-'+i,userId:user.id,title:g.title,mode:i%2?'flexible':'strict',minutes,startAt:end-minutes*60000,endAt:end,finishedAt:end,status:'completed',blocked:['example.com','instagram.com'],essential:['docs.python.org'],goalId:g.id});}
  }
  for(let i=1;i<=4;i++){const d=new Date();d.setDate(d.getDate()+i);goals.push({id:'preview-future-'+i,user_id:user.id,date:dayKey(d),title:titles[i],target_minutes:'45',completed:'no',created_at:String(Date.now()/1000)});}
  return {user,csrf:'preview',now:Date.now(),points:0,sessions,active:null,goals,sites:[{id:'site1',user_id:user.id,domain:'example.com',category:'distracting'},{id:'site2',user_id:user.id,domain:'instagram.com',category:'distracting'},{id:'site3',user_id:user.id,domain:'docs.python.org',category:'essential'}],events:[],schedules:[],leaderboard:[]};
}
function demoSave(){storage.set('lockin-preview-v2',JSON.stringify(demoState));}
function demoLoad(){
  if(demoState)return;
  try{demoState=JSON.parse(storage.get('lockin-preview-v2'));if(!demoState?.user||!Array.isArray(demoState.goals))demoState=null;}catch{demoState=null;}
  demoState ||= demoSeed();
}
async function demoAPI(path,data={}){
  demoLoad();const id=()=> 'preview-'+Date.now()+'-'+Math.random().toString(16).slice(2,7),uid=demoState.user.id;
  for(const s of demoState.sessions)if(s.status==='active'&&s.endAt<=Date.now()){s.status='completed';s.finishedAt=s.endAt;}
  demoState.active=demoState.sessions.find(s=>['active','pending'].includes(s.status))||null;
  if(path==='state'){
    const counts={};demoState.sessions.filter(s=>s.status==='completed').forEach(s=>{const d=dayKey(new Date(s.endAt));counts[d]=(counts[d]||0)+s.minutes;});
    demoState.points=Object.values(counts).reduce((n,m)=>n+Math.min(120,m),0);demoState.now=Date.now();
    demoState.leaderboard=demoState.user.leaderboard==='yes'?[{name:demoState.user.name,points:demoState.points,you:true}]:[];demoSave();return structuredClone(demoState);
  }
  if(path==='goals/save'){
    const g=demoState.goals.find(x=>x.id===data.id)||{id:id(),user_id:uid,completed:'no',created_at:String(Date.now()/1000)};
    Object.assign(g,{date:data.date,title:String(data.title).trim(),target_minutes:String(data.target_minutes)});
    if(!demoState.goals.includes(g))demoState.goals.push(g);
  }else if(path==='goals/toggle'){const g=demoState.goals.find(x=>x.id===data.id);if(g)g.completed=data.completed?'yes':'no';}
  else if(path==='goals/delete')demoState.goals=demoState.goals.filter(g=>g.id!==data.id);
  else if(path==='sessions/start'){
    if(demoState.active)throw new Error('A preview session is already running.');
    if(!demoState.sites.some(s=>s.category==='distracting'))throw new Error('Add a distracting website first.');
    const minutes=Number(data.minutes),s={id:id(),userId:uid,title:data.title,mode:data.mode,minutes,startAt:Date.now(),endAt:Date.now()+minutes*60000,status:'pending',finishedAt:0,blocked:demoState.sites.filter(s=>s.category==='distracting').map(s=>s.domain),essential:demoState.sites.filter(s=>s.category==='essential').map(s=>s.domain),goalId:data.goal_id||''};demoState.sessions.unshift(s);demoSave();return {session:structuredClone(s)};
  }else if(path==='sessions/activate'){const s=demoState.sessions.find(s=>s.id===data.id);s.status='active';}
  else if(path==='sessions/end'){const s=demoState.sessions.find(s=>s.id===data.id);if(s&&s.status!=='completed'){s.status='cancelled';s.finishedAt=Date.now();}}
  else if(path==='sites/add'){
    if(demoState.active?.mode==='strict')throw new Error('Strict mode keeps your website choices fixed.');
    let domain;try{domain=new URL('https://'+String(data.domain).replace(/^https?:\/\//,'')).hostname;}catch{throw new Error('Enter a domain such as example.com.');}
    if(!domain.includes('.'))throw new Error('Enter a public website domain.');
    demoState.sites=demoState.sites.filter(s=>s.domain!==domain);demoState.sites.push({id:id(),user_id:uid,domain,category:data.category});
  }else if(path==='sites/delete'){if(demoState.active?.mode==='strict')throw new Error('Strict mode keeps your website choices fixed.');demoState.sites=demoState.sites.filter(s=>s.id!==data.id);}
  else if(path==='diary/add')demoState.events.push({id:id(),user_id:uid,session_id:demoState.active?.id||'',kind:'diary',trigger:data.trigger,site:data.site,note:data.note,at:String(Date.now()/1000),recovery_seconds:data.recovery_minutes?String(Number(data.recovery_minutes)*60):''});
  else if(path==='schedules/add'){if(!data.days.length)throw new Error('Choose at least one day.');demoState.schedules.push({id:id(),user_id:uid,title:data.title,time:data.time,days:data.days.join(',')});}
  else if(path==='schedules/delete')demoState.schedules=demoState.schedules.filter(s=>s.id!==data.id);
  else if(path==='settings'){demoState.user.name=data.name;demoState.user.leaderboard=data.leaderboard?'yes':'no';}
  else if(path==='extension/events')return {ack:[]};
  else throw new Error('This action is available in the full portal.');
  demoSave();return {ok:true};
}
async function demoBridge(type,payload){
  demoLoad();
  if(type==='END')await demoAPI('sessions/end',{id:payload.id});
  return {active:demoState.sessions.find(s=>['active','pending'].includes(s.status)&&s.endAt>Date.now())||null,events:[]};
}
setInterval(tick,1000);
setInterval(()=>{if(S)refresh(false);},5000);
refresh(true);
