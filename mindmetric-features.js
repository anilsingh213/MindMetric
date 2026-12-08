(() => {
'use strict';
/* Register Save Check-in before the rest of the dashboard initializes. */
document.addEventListener('click',function(event){
  const node=event.target;
  const target=node && typeof node.closest==='function' ? node : null;
  if(!target)return;
  const moodButton=target.closest('.mood[data-mood]');
  if(moodButton){
    event.preventDefault();
    document.querySelectorAll('.mood[data-mood]').forEach(function(item){
      const chosen=item===moodButton;
      item.classList.toggle('selected',chosen);
      item.setAttribute('aria-pressed',chosen?'true':'false');
    });
    return;
  }
  const button=target.closest('#saveCheckin');
  if(!button)return;
  event.preventDefault();
  event.stopPropagation();
  handleAssessmentSave(button).catch(function(error){
    const el=document.querySelector('#toast');
    if(el){el.textContent=error && error.message ? error.message : 'Could not save your check-in. Please try again.';el.classList.add('show');}
  });
},true);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const api=()=>window.MINDMETRIC_API_ROOT||'https://mindmetric-egrl.onrender.com';
const guest=()=>sessionStorage.getItem('mindmetric_mode')==='guest';
const account=()=>sessionStorage.getItem('mindmetric_mode')==='account';
const KEY='mindmetric_wellness_v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{"checkins":[],"journals":[],"goals":[]}')}catch(_){return{checkins:[],journals:[],goals:[]}}};
const write=x=>localStorage.setItem(KEY,JSON.stringify(x));
let checkins=[],journals=[],goals=[],timer=null,audio=null,oscillators=[],dashboardSummary=null;
const mood={great:'😌 Great',good:'🙂 Good',okay:'😐 Okay',low:'😟 Low',rough:'😣 Rough'};
const stressor={'not-sure':'Not specified','work-study':'Work or studies',relationships:'Relationships or family',money:'Money or responsibilities',health:'Health or sleep',future:'Future uncertainty',other:'Other'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=s=>{const e=$('#toast');if(!e)return;e.textContent=s;e.classList.add('show');clearTimeout(window.mmToast);window.mmToast=setTimeout(()=>e.classList.remove('show'),2800)};
function syncNotice(selector,message){
 const host=$(selector);if(!host)return;
 let notice=host.querySelector('.mm-sync-notice');
 if(!message){notice?.remove();return;}
 if(!notice){
  notice=document.createElement('div');notice.className='mm-sync-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
  const anchor=selector==='#page-home'?host.querySelector('.greeting'):null;
  if(anchor)anchor.insertAdjacentElement('afterend',notice);else host.insertBefore(notice,host.firstChild);
 }
 notice.replaceChildren();
 const copy=document.createElement('div');copy.className='mm-sync-copy';copy.textContent=message;
 const retry=document.createElement('button');retry.type='button';retry.className='mm-sync-retry';retry.textContent='Try again';retry.addEventListener('click',()=>{retry.disabled=true;retry.textContent='Retrying…';refresh().finally(()=>{if(retry.isConnected){retry.disabled=false;retry.textContent='Try again';}});},{once:true});
 notice.append(copy,retry);
}
const close=()=>{$('#featureModal').classList.remove('open');if(timer){clearInterval(timer);timer=null;}if(relaxTimer){clearInterval(relaxTimer);relaxTimer=null;}relaxStopAudio?.();stopSound();};
function open(title,desc,body){$('#featureTitle').textContent=title;$('#featureDescription').textContent=desc;$('#featureBody').innerHTML=body;$('#featureModal').classList.add('open');}
function confirmAction(title,message,actionLabel='Remove'){
 return new Promise(resolve=>{
  const body='<div class="mm-confirm-dialog"><span class="mm-confirm-icon" aria-hidden="true">!</span><h3>'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="mm-confirm-actions"><button type="button" class="secondary-btn" id="mmConfirmCancel">Cancel</button><button type="button" class="mm-confirm-danger" id="mmConfirmAccept">'+esc(actionLabel)+'</button></div></div>';
  open('Please confirm','This action cannot be undone.',body);
  const finish=value=>{close();resolve(value);};
  $('#mmConfirmCancel').addEventListener('click',()=>finish(false),{once:true});
  $('#mmConfirmAccept').addEventListener('click',()=>finish(true),{once:true});
  const modal=$('#featureModal');
  const onBackdrop=e=>{if(e.target===modal){modal.removeEventListener('click',onBackdrop);finish(false);}};
  modal.addEventListener('click',onBackdrop);
 });
}
$('#featureClose')?.addEventListener('click',close);
$('#featureModal')?.addEventListener('click',e=>{if(e.target.id==='featureModal')close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
const dt=x=>new Date(x.createdAt||x.date||Date.now()), score=x=>Number(x.reflectionScore??x.score??0);
const average=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
async function request(path,options={}){return window.MindMetricAPI.request(path,options);}
function localCheckin(x){const s=read();s.checkins.unshift(x);s.checkins=s.checkins.slice(0,300);write(s);}
let behaviorSessionRecorded=false;
function sendBehaviorEvent(eventType,label=''){
 const now=new Date(),localDate=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const payload={eventType,label:String(label).slice(0,80),localDate,localHour:now.getHours()};
 if(account())request('/api/behavior/event',{method:'POST',body:JSON.stringify(payload)}).then(()=>renderBehaviorDashboard()).catch(()=>{});
 else{const s=read();s.behaviorEvents=s.behaviorEvents||[];s.behaviorEvents.unshift(payload);s.behaviorEvents=s.behaviorEvents.slice(0,300);write(s);}
}
function recordBehaviorSession(){if(behaviorSessionRecorded)return;behaviorSessionRecorded=true;sendBehaviorEvent('session_start','MindMetric session');}
function trackActivity(name){const s=read();s.activities=s.activities||[];s.activities.unshift({name,date:new Date().toISOString()});s.activities=s.activities.slice(0,50);write(s);sendBehaviorEvent('activity',name);}
function renderBehaviorDashboard(){
 const group=$('[data-group="track"]');if(!group)return;
 let host=$('#behaviorInsights');if(!host){host=document.createElement('section');host.id='behaviorInsights';host.className='behavior-insights';group.insertBefore(host,group.querySelector('.toolkit-grid'));}
 const local=read().behaviorEvents||[];
 const draw=data=>{
  const activeDays=data?.activeDays??[...new Set(local.map(x=>x.localDate))].length;
  const consistency=data?.consistencyPercent??Math.round(activeDays/30*100);
  const sessions=data?.sessionCount??local.filter(x=>x.eventType==='session_start').length;
  const late=data?.lateNightSessions??local.filter(x=>x.eventType==='session_start'&&x.localHour>=1&&x.localHour<=4).length;
  const latePct=data?.lateNightPercent??(sessions?Math.round(late/sessions*100):null);
  const daily=data?.daily||Array.from({length:30},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(29-i));const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return{date:key,active:local.some(x=>x.localDate===key)};});
  const recent=daily.slice(-14),bars=recent.map(x=>'<span title="'+x.date+'" class="'+(x.active?'active':'')+'"></span>').join('');
  host.innerHTML='<div class="behavior-head"><div><span class="detect-eyebrow">YOUR DAILY RHYTHM</span><h3>Consistency & usage patterns</h3><p>MindMetric app sessions and feature interactions across the last 30 days.</p></div><button type="button" class="detect-refresh" id="behaviorRefresh">↻ Refresh</button></div><div class="behavior-metrics"><article><small>ACTIVE DAYS</small><strong>'+activeDays+'/30</strong><p>Days with recorded app activity</p></article><article><small>CONSISTENCY</small><strong>'+consistency+'%</strong><p>Active days in the last 30 days</p></article><article><small>LATE-NIGHT SESSIONS</small><strong>'+late+'</strong><p>Sessions starting from 1 AM to 4 AM</p></article><article><small>SESSION SHARE</small><strong>'+(latePct==null?'—':latePct+'%')+'</strong><p>Late-night share of recorded sessions</p></article></div><article class="detect-panel"><div class="detect-panel-head"><h4>Last 14 days</h4><span>Filled squares indicate days with activity</span></div><div class="behavior-days">'+bars+'</div><p class="detect-empty">'+(activeDays?'Tracking is based on recorded MindMetric sessions and actions.':'Your consistency view will populate as you use MindMetric.')+'</p></article><p class="detect-disclaimer">Privacy: MindMetric records only in-app session start times and feature interactions. It does not monitor your device, other apps or browsing activity. Late-night activity is a usage pattern, not evidence of a health problem.</p>';
  $('#behaviorRefresh')?.addEventListener('click',()=>renderBehaviorDashboard());
 };
 if(account())request('/api/behavior/summary').then(draw).catch(()=>draw(null));else draw(null);
}
async function refresh(){
 const local=read();
 if(account()){
  for(const item of (local.checkins||[]).filter(x=>x.offline)){
   try{
    await request('/api/checkins',{method:'POST',body:JSON.stringify(item)});
    const current=read();
    current.checkins=(current.checkins||[]).filter(x=>x._localId!==item._localId);
    write(current);
   }catch(_){break;}
  }
  const results=await Promise.allSettled([
   request('/api/dashboard'),
   request('/api/checkins?limit=100'),
   request('/api/journal?limit=100')
  ]);
  dashboardSummary=results[0].status==='fulfilled'?results[0].value:null;
  const failed=results.filter(result=>result.status==='rejected').length;
  if(failed){
   const fallbackCount=(read().checkins||[]).length+(read().journals||[]).length;
   syncNotice('#page-home',fallbackCount?'Some account data could not be refreshed. Showing the records currently available on this device.':'MindMetric could not reach the account service. Your saved account records may not be up to date.');
   syncNotice('[data-group="analyze"]', 'Insights may be incomplete until your account data can be refreshed.');
  }else{
   syncNotice('#page-home','');
   syncNotice('[data-group="analyze"]','');
  }
  if(results[1].status==='fulfilled'){
   const serverChecks=results[1].value.checkIns||results[1].value.assessments||[];
   const remaining=(read().checkins||[]).filter(x=>x.offline);
   checkins=[...serverChecks,...remaining].sort((x,y)=>dt(y)-dt(x));
   const current=read();current.checkins=remaining;write(current);
  }else{
   checkins=read().checkins||local.checkins||[];
   console.warn('MindMetric check-ins could not be refreshed:',results[1].reason?.message||'Request failed');
  }
  if(results[2].status==='fulfilled'){
   journals=results[2].value.entries||[];
   const current=read();current.journals=journals;write(current);
  }else{
   journals=read().journals||local.journals||[];
   console.warn('MindMetric journal could not be refreshed:',results[2].reason?.message||'Request failed');
  }
 }else{
  dashboardSummary=null;
  checkins=local.checkins||[];
  journals=local.journals||[];
 }
 goals=read().goals||[];
 dashboard();
 renderJournal();
 renderRecentHistory();
 relaxToolkit();
 renderBehaviorDashboard();
}
async function saveCheckin(payload){if(account()){try{const d=await request('/api/checkins',{method:'POST',body:JSON.stringify(payload)});const saved=d.assessment||d.checkIn;if(!saved)throw Error('The server did not confirm the saved assessment.');checkins.unshift(saved);trackActivity('Stress check-in completed');return saved;}catch(error){const local={...payload,_localId:'local-'+Date.now(),date:new Date().toISOString(),offline:true};localCheckin(local);checkins.unshift(local);trackActivity('Stress check-in completed');toast('Server connection unavailable. Your check-in is saved on this device for now.');return local;}}const x={...payload,_localId:'local-'+Date.now(),date:new Date().toISOString()};localCheckin(x);checkins.unshift(x);trackActivity('Stress check-in completed');return x;}
function recommendation(x){if(!x)return'Start with a check-in to get a suggestion based on your reflection.';const s=x.mainStressor||x.stressor;if(score(x)>=70)return'Your latest reflection suggests a difficult day. Try a gentle breathing pause, drink some water and reach out to someone you trust.';if(s==='work-study')return'Work or study pressure came up. Choose one manageable task, then take a short movement break.';if(s==='health')return'Sleep or health was on your mind. A calm wind-down routine may help. Seek professional advice if health concerns persist.';if(s==='relationships')return'Relationships were noted. A pause before responding and a calm conversation may help.';return'Try a short mindfulness pause and notice one thing within your control today.';}
function dashboard(){const now=new Date(),fmt=new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});if($('#todayDate'))$('#todayDate').textContent=fmt.format(now).toUpperCase();if($('#overviewDateLabel'))$('#overviewDateLabel').textContent=fmt.format(now).toUpperCase()+' · YOUR WELLNESS SPACE';const list=[...checkins].sort((a,b)=>dt(b)-dt(a)),last=list[0]||dashboardSummary?.latestCheckIn||null,today=list.find(x=>dt(x).toDateString()===now.toDateString())||(last&&dt(last).toDateString()===now.toDateString()?last:null);if($('#dashStress'))$('#dashStress').textContent=last?score(last)+'/100':'—';if($('#dashStressLabel'))$('#dashStressLabel').textContent=last?(score(last)>=70?'Higher reflection range':score(last)>=40?'Moderate reflection range':'Lower reflection range'):'Complete a check-in to begin';if($('#dashMood'))$('#dashMood').textContent=today?(mood[today.mood]||today.mood):last?(mood[last.mood]||last.mood):'—';if($('#dashMoodLabel'))$('#dashMoodLabel').textContent=today?'Recorded today':'No mood recorded today';let p={};try{p=JSON.parse(sessionStorage.getItem('mindmetric_user')||'{}')}catch(_){}const sl=today?.sleepHours??last?.sleepHours??p.averageSleepHours;if($('#dashSleep'))$('#dashSleep').textContent=sl!=null?sl+' h':'—';if($('#dashSleepLabel'))$('#dashSleepLabel').textContent=sl!=null?(sl<7?'Below common adult sleep guidance':'Sleep duration recorded'):'Add sleep details to your profile';const start=new Date(now);start.setDate(now.getDate()-6);start.setHours(0,0,0,0);const week=list.filter(x=>dt(x)>=start);if($('#dashWeekCount'))$('#dashWeekCount').textContent=(week.length||dashboardSummary?.dailyTrend?.reduce((total,day)=>total+(day.checkIns||0),0)||0)+' check-ins';if($('#dashWeekBars')){$('#dashWeekBars').innerHTML='';for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(now.getDate()-i);const xs=list.filter(x=>dt(x).toDateString()===d.toDateString());const v=xs.length?average(xs.map(score)):0;const col=document.createElement('div');col.innerHTML='<i style="height:'+Math.max(4,v)+'%"></i><span>'+d.toLocaleDateString('en',{weekday:'short'})+'</span>';$('#dashWeekBars').append(col);}}const month=list.filter(x=>dt(x).getMonth()===now.getMonth()&&dt(x).getFullYear()===now.getFullYear());if($('#dashMonthCount'))$('#dashMonthCount').textContent=month.length;if($('#recentActivities')){const acts=(read().activities||[]).slice(0,3);const combined=acts.map(x=>({name:x.name,date:x.date})).concat(list.slice(0,3).map(x=>({name:'Stress check-in · score '+score(x),date:x.createdAt||x.date}))).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,4);$('#recentActivities').innerHTML=combined.map(x=>'<div class="activity-item"><b>✓</b><span>'+esc(x.name)+' · '+new Date(x.date).toLocaleDateString()+'</span></div>').join('')||'<div class="activity-item"><b>✳</b>Your completed activities will appear here.</div>';}if($('#dashboardRecommendations'))$('#dashboardRecommendations').textContent=recommendation(last);if($('#checkinCount'))$('#checkinCount').textContent=week.length;if($('#insightCount'))$('#insightCount').textContent=list.length;if(last){$('#scoreValue').textContent=score(last);$('#scoreCaption').textContent='Reflection indicator · not a diagnosis';$('#gaugeProgress').style.strokeDashoffset=339-339*score(last)/100;}
if($('#reportTotal'))$('#reportTotal').textContent=list.length;
const seven=list.filter(x=>now-dt(x)<604800000),monthly=list.filter(x=>dt(x).getMonth()===now.getMonth()&&dt(x).getFullYear()===now.getFullYear());
if($('#reportWeek'))$('#reportWeek').textContent=average(seven.map(score))===null?'—':average(seven.map(score));
if($('#reportMonth'))$('#reportMonth').textContent=average(monthly.map(score))===null?'—':average(monthly.map(score));
if($('#reportBars')){$('#reportBars').innerHTML='';for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(now.getDate()-i);const xs=list.filter(x=>dt(x).toDateString()===d.toDateString());const v=xs.length?average(xs.map(score)):0;const col=document.createElement('div');col.innerHTML='<i style="height:'+Math.max(4,v)+'%"></i><span>'+d.toLocaleDateString('en',{weekday:'short'})+'</span>';$('#reportBars').append(col);}}
if($('#reportReasons'))$('#reportReasons').innerHTML=reasons().slice(0,4).map(x=>'<div class="activity-item"><b>⌁</b><span>'+esc(stressor[x[0]]||x[0])+' · '+x[1]+'</span></div>').join('')||'No stress reasons recorded yet.';
if($('#reportRecent'))$('#reportRecent').innerHTML=list.slice(0,4).map(x=>'<div class="activity-item"><b>♡</b><span>'+esc(mood[x.mood]||x.mood)+' · '+score(x)+'/100</span></div>').join('')||'No check-ins yet.';
renderDetectDashboard();renderAdvancedInsights();}
function payload(m,extra={}){const mf={great:1,good:2,okay:3,low:4,rough:5}[m]||3;const v={sleepQuality:Number(extra.sleepQuality??$('#sleepQuality')?.value??3),workloadLevel:Number(extra.workloadLevel??$('#workloadLevel')?.value??3),energyLevel:Number(extra.energyLevel??$('#energyLevel')?.value??3),tensionLevel:Number(extra.tensionLevel??$('#tensionLevel')?.value??3)};const raw=mf*30+v.sleepQuality*20+v.workloadLevel*20+(6-v.energyLevel)*15+v.tensionLevel*15;const readOptional=(value)=>value===''||value==null?undefined:Number(value);const sleepRaw=extra.sleepHours??$('#assessmentSleepHours')?.value;const foodRaw=extra.foodQuality??$('#assessmentFood')?.value;const triggers=$$('[name="assessmentTriggers"]:checked').map(x=>x.value);return{mood:m,...v,stressIntensity:readOptional(extra.stressIntensity??$('#stressIntensity')?.value),moodTriggers:extra.moodTriggers||triggers,mainStressor:extra.mainStressor??$('#mainStressor')?.value??'not-sure',sleepHours:readOptional(sleepRaw),foodQuality:readOptional(foodRaw),note:extra.note||'',reflectionScore:Math.max(0,Math.min(100,Math.round((raw-100)/4))),pss4Answers:Array.isArray(extra.pss4Answers)?extra.pss4Answers:undefined,...Object.fromEntries(['bedtime','wakeTime','activityMinutes','screenTimeMinutes','hydrationMl','workLifeBalance','dailyRoutine'].filter(k=>extra[k]!==undefined&&extra[k]!==''&&extra[k]!==null).map(k=>[k,typeof extra[k]==='number'?extra[k]:extra[k]]))};}
async function handleAssessmentSave(button){
  if(button.dataset.saving==='true') return;
  const panel=document.querySelector('#checkinPanel');
  const selected=panel?.querySelector('.mood.selected, .mood[aria-pressed="true"]');
  const selectedMood=panel?.dataset.selectedMood || selected?.dataset.mood;
  if(!selectedMood){toast('Please tap one of the five mood choices before saving.');return;}
  button.dataset.saving='true';
  button.disabled=true;
  const original=button.textContent;
  button.textContent='Saving…';
  try{
    const result=await saveCheckin(payload(selectedMood));
    if(!result) throw new Error('Your check-in could not be saved. Please try again.');
    dashboard();
    panel?.classList.remove('open');
    if(panel) delete panel.dataset.selectedMood;
    panel?.querySelectorAll('.mood').forEach(item=>{item.classList.remove('selected');item.setAttribute('aria-pressed','false');});
    const n=Number(result.reflectionScore??result.score??0);
    const level=n<35?'Lower reflection range':n<65?'Moderate reflection range':'Elevated reflection range';
    const reason=stressor[result.mainStressor]||'No main reason selected';
    const factors=[['Mood',mood[result.mood]||result.mood],['Sleep quality',(result.sleepQuality??'—')+'/5'],['Daily pressure',(result.workloadLevel??'—')+'/5'],['Energy',(result.energyLevel??'—')+'/5'],['Body tension',(result.tensionLevel??'—')+'/5'],['Stress intensity',result.stressIntensity==null?'Not recorded':result.stressIntensity+'/10'],['Reported triggers',(result.moodTriggers||[]).join(', ')||'Not specified']];
    const local=result.offline?'<p class="feature-result">Saved on this device. It will sync to your account when the server is available.</p>':'';
    open('Your stress reflection','A personal pattern indicator based on your answers — not a medical diagnosis.','<div class="feature-result"><strong style="font-size:34px">'+n+'/100</strong><br><b>'+level+'</b><p>Main pressure noted: '+esc(reason)+'</p><hr>'+factors.map(item=>'<p><b>'+esc(item[0])+':</b> '+esc(item[1])+'</p>').join('')+'<p>'+esc(recommendation(result))+'</p>'+local+'<small>Use this score to notice changes over time, not to label yourself. If stress is persistent or affecting daily life, consider speaking with a qualified professional.</small></div>');
  }catch(error){
    toast(error?.message||'Could not save your check-in. Please try again.');
    button.disabled=false;
  }finally{
    button.dataset.saving='false';
    button.textContent=original;
    if(button.disabled && document.querySelector('.mood.selected')) button.disabled=false;
  }
}

function runTimer(n,el,done){if(timer)clearInterval(timer);let x=n;const tick=()=>{el.textContent=String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');if(x--<=0){clearInterval(timer);timer=null;done?.();}};tick();timer=setInterval(tick,1000);}
function quick(){open('30-second stress check','A short guided self-reflection. This is not a diagnostic test.','<form class="feature-form" id="quickForm"><label>How are you feeling?<select name="m"><option value="great">Great</option><option value="good">Good</option><option value="okay" selected>Okay</option><option value="low">Low</option><option value="rough">Rough</option></select></label><label>How pressured do you feel?<select name="w"><option value="1">Very little</option><option value="2">A little</option><option value="3" selected>Moderately</option><option value="4">A lot</option><option value="5">Overwhelmed</option></select></label><label>How rested do you feel?<select name="s"><option value="1">Very rested</option><option value="2">Rested</option><option value="3" selected>Okay</option><option value="4">Tired</option><option value="5">Exhausted</option></select></label><label>Main pressure<select name="r"><option value="not-sure">Not sure</option><option value="work-study">Work / studies</option><option value="relationships">Relationships</option><option value="money">Money</option><option value="health">Health / sleep</option><option value="future">Future</option><option value="other">Other</option></select></label><div class="timer-display" id="quickClock">00:30</div><div class="feature-actions"><button class="secondary-btn" type="button" id="quickStart">Start 30-second check</button><button class="primary-btn" id="quickSave" disabled>Save quick check</button></div><p id="quickStatus" class="detect-empty" aria-live="polite">Start the timer, then save your answers when it finishes.</p></form>');$('#quickStart').onclick=()=>{const b=$('#quickStart');b.disabled=true;runTimer(30,$('#quickClock'),()=>{$('#quickSave').disabled=false;$('#quickStatus').textContent='Your 30-second reflection is ready to save.';toast('Quick check complete.');});};$('#quickForm').onsubmit=async e=>{e.preventDefault();if($('#quickSave').disabled)return;const d=new FormData(e.currentTarget);try{const x=await saveCheckin(payload(d.get('m'),{workloadLevel:+d.get('w'),sleepQuality:+d.get('s'),mainStressor:d.get('r'),stressIntensity:+d.get('w')*2}));dashboard();open('Quick check result','A personal reflection indicator, not a clinical score.','<div class="feature-result"><strong>'+score(x)+'/100</strong><br>'+esc(recommendation(x))+'</div>');}catch(err){toast(err.message);}};}
function moodTool(){
 const choices=[['happy','😊','Happy'],['relaxed','😌','Relaxed'],['calm','😇','Calm'],['neutral','😐','Neutral'],['sad','😢','Sad'],['lonely','🥺','Lonely'],['angry','😠','Angry'],['anxious','😰','Anxious'],['stressed','😫','Stressed'],['tired','😴','Tired'],['excited','🤩','Excited'],['confused','😕','Confused']];
 const triggers=['Academic Pressure','Workload','Family Issues','Relationship Problems','Financial Problems','Lack of Sleep','Personal Problems'];
 const lexicon={
  anxious:['anxious','anxiety','worry','worried','panic','nervous','scared','afraid','uneasy','overthinking'],
  sad:['sad','down','unhappy','upset','cry','crying','hopeless','hurt','empty','low'],
  angry:['angry','anger','furious','irritated','annoyed','frustrated','rage'],
  stressed:['stress','stressed','pressure','overwhelmed','burden','deadline','exhausted','too much'],
  lonely:['lonely','alone','isolated','left out','disconnected','nobody'],
  tired:['tired','sleepy','fatigue','drained','no energy','exhausted'],
  happy:['happy','joy','grateful','good','great','proud','content','peaceful'],
  excited:['excited','thrilled','looking forward','motivated','enthusiastic']
 };
 const advice={
  happy:['Capture one thing that went well in a short gratitude note.','Share a positive moment with someone you trust.','Protect time for an activity you enjoy.'],
  relaxed:['Notice what helped you feel settled and repeat it later.','Take a gentle mindful walk or stretch.','Keep a little quiet time in your schedule.'],
  calm:['Take a mindful pause and notice your surroundings.','Keep your routine balanced with short breaks.','Write down one thing you appreciate.'],
  neutral:['Check whether you need rest, movement or connection.','Get some fresh air for five minutes.','Write a few lines about what matters today.'],
  sad:['Give yourself a kind, judgment-free pause.','Write what you are feeling without trying to fix it immediately.','Reach out to someone safe and supportive.'],
  lonely:['Send a simple message to someone you feel comfortable with.','Spend a little time in a shared or welcoming space.','Consider a club, group or community activity.'],
  angry:['Pause and take a few comfortable, slow breaths.','Step away briefly before responding to a difficult situation.','Write what happened and what you need next.'],
  anxious:['Try slow breathing with a comfortable longer exhale.','Use the 5–4–3–2–1 grounding exercise.','Write one worry and one small action within your control.'],
  stressed:['Break one demanding task into a 10-minute first step.','Take a short movement or breathing break.','Write down what can wait until later.'],
  tired:['Take a screen break and drink some water.','Choose a short rest or gentle stretch.','Plan a calm, consistent wind-down for tonight.'],
  excited:['Channel the energy into one meaningful next step.','Share your excitement with someone.','Capture the idea you want to remember.'],
  confused:['Write down what you know and what is still unclear.','Talk the situation through with someone you trust.','Choose one small question to answer first.']
 };
 const legacy={happy:'great',relaxed:'good',calm:'good',neutral:'okay',sad:'low',lonely:'low',angry:'rough',anxious:'rough',stressed:'rough',tired:'low',excited:'great',confused:'okay'};
 const periodForNow=()=>{const h=new Date().getHours();return h<12?'Morning':h<17?'Afternoon':'Evening';};
 let selected='neutral',intensity=5,stress=5,energy='Medium',session='mood-'+Date.now(),done=[],analysis=null;
 const detectText=text=>{
  const clean=String(text||'').toLowerCase().replace(/[’']/g,"'");
  const found=[];
  Object.entries(lexicon).forEach(([label,words])=>{const hits=words.filter(w=>clean.includes(w));if(hits.length)found.push({label,count:hits.length,words:hits.slice(0,3)});});
  const negated=/\b(not|never|no longer|isn't|wasn't|don't|dont|didn't|didnt)\s+(very\s+)?(sad|angry|anxious|stressed|worried|lonely|tired|happy)\b/i.test(clean);
  if(negated&&found.length)found.forEach(x=>{if(['sad','angry','anxious','stressed','lonely','tired','happy'].includes(x.label))x.count=Math.max(0,x.count-1);});
  found.sort((a,b)=>b.count-a.count);
  return {indicators:found.filter(x=>x.count>0),top:found.find(x=>x.count>0)?.label||null,negationDetected:negated};
 };
 const trendContext=()=>{
  const rows=checkins.filter(x=>x.moodIntensity!=null).sort((a,b)=>dt(b)-dt(a));
  const recent=rows.slice(0,12),counts={};
  recent.forEach(x=>{const m=x.moodLabel||x.mood;if(m)counts[m]=(counts[m]||0)+1;});
  const recurring=Object.entries(counts).filter(([,n])=>n>=3).sort((a,b)=>b[1]-a[1])[0];
  const avg=recent.length?Math.round(recent.reduce((n,x)=>n+Number(x.stressIntensity??x.moodIntensity),0)/recent.length):null;
  return {rows,recent,recurring,avg};
 };
 const render=()=>{
  const moodButtons=choices.map(x=>'<button type="button" class="mood-choice '+(selected===x[0]?'active':'')+'" data-mood="'+x[0]+'" aria-pressed="'+(selected===x[0]?'true':'false')+'"><span>'+x[1]+'</span><b>'+x[2]+'</b></button>').join('');
  const triggerHtml=triggers.map(x=>'<label class="mood-trigger"><input type="checkbox" name="moodTrigger" value="'+esc(x)+'"><span>'+esc(x)+'</span></label>').join('');
  open('Detect & Check-in','A thoughtful daily check-in combining your choices, written reflection and recent patterns. Wellness indicators only — not a diagnosis.','<div class="mood-detector">'+
   '<section class="mood-step"><span class="mood-kicker">01 · DAILY CHECK-IN</span><h4>When are you checking in?</h4><div class="mood-periods">'+['Morning','Afternoon','Evening'].map(x=>'<button type="button" data-period="'+x+'" class="'+(x===periodForNow()?'active':'')+'">'+x+'</button>').join('')+'</div><p class="mood-hint">You can record more than one check-in during the day.</p></section>'+
   '<section class="mood-step"><span class="mood-kicker">02 · MOOD DETECTION</span><h4>Choose the feeling closest to yours</h4><div class="mood-choice-grid">'+moodButtons+'</div></section>'+
   '<section class="mood-step"><span class="mood-kicker">03 · INTENSITY</span><div class="mood-range-head"><h4>How strong is this feeling?</h4><strong id="moodIntensityValue">5/10</strong></div><input id="moodIntensity" class="mood-range" type="range" min="1" max="10" value="5"><div class="mood-range-labels"><span>Very mild</span><span>Very strong</span></div><div class="mood-range-head"><h4>How stressed do you feel?</h4><strong id="stressIntensityValue">5/10</strong></div><input id="stressIntensity" class="mood-range" type="range" min="1" max="10" value="5"><div class="mood-range-labels"><span>Very little</span><span>Extremely stressed</span></div></section>'+
   '<section class="mood-step"><span class="mood-kicker">04 · ENERGY</span><h4>What is your current energy level?</h4><div class="mood-energy">'+['Low','Medium','High'].map(x=>'<button type="button" data-energy="'+x+'" class="'+(energy===x?'active':'')+'">'+x+'</button>').join('')+'</div></section>'+
   '<section class="mood-step"><span class="mood-kicker">05 · POSSIBLE TRIGGERS</span><h4>What may be affecting how you feel?</h4><div class="mood-trigger-grid">'+triggerHtml+'</div></section>'+
   '<section class="mood-step"><span class="mood-kicker">06 · BODY & CONTEXT</span><div class="mood-extra-grid"><label>Sleep quality<select id="moodSleepQuality"><option value="5">Very good</option><option value="4">Good</option><option value="3" selected>Okay</option><option value="2">Poor</option><option value="1">Very poor</option></select></label><label>Hours slept (optional)<input id="moodSleepHours" type="number" min="0" max="24" step=".5" placeholder="e.g. 7.5"></label><label>What are you doing now?<select id="moodCurrentActivity"><option value="">Choose activity</option><option>Studying</option><option>Working</option><option>Commuting</option><option>Resting</option><option>Exercising</option><option>Spending time with family/friends</option><option>Using my phone</option><option>Other</option></select></label></div></section>'+
   '<section class="mood-step"><span class="mood-kicker">07 · YOUR THOUGHTS</span><h4>Put what is on your mind into words</h4><textarea id="moodThoughts" class="mood-thoughts" maxlength="1000" placeholder="Write freely. MindMetric will look for emotional language and possible themes. (Up to 1,000 characters)"></textarea><div class="mood-char-count"><span id="thoughtCount">0</span>/1000</div><div id="nlpPreview" class="nlp-preview" aria-live="polite">Text analysis will appear here as you write.</div></section>'+
   '<button type="button" class="primary-btn" id="analyseMood">Analyse & save check-in</button><small class="mood-disclaimer">Your written thoughts are personal wellness data. Avoid entering passwords or highly sensitive identifying information. Text analysis is a lightweight on-device language-pattern check, not clinical NLP.</small></div>');
  let period=periodForNow();
  const host=$('#featureBody');
  host.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{period=b.dataset.period;host.querySelectorAll('[data-period]').forEach(x=>x.classList.toggle('active',x===b));});
  host.querySelectorAll('[data-mood]').forEach(b=>b.onclick=()=>{selected=b.dataset.mood;host.querySelectorAll('[data-mood]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b?'true':'false');});});
  $('#moodIntensity').oninput=e=>{intensity=+e.target.value;$('#moodIntensityValue').textContent=intensity+'/10';};
  $('#stressIntensity').oninput=e=>{stress=+e.target.value;$('#stressIntensityValue').textContent=stress+'/10';};
  host.querySelectorAll('[data-energy]').forEach(b=>b.onclick=()=>{energy=b.dataset.energy;host.querySelectorAll('[data-energy]').forEach(x=>x.classList.toggle('active',x===b));});
  $('#moodThoughts').oninput=e=>{const t=e.target.value;$('#thoughtCount').textContent=t.length;const n=detectText(t);$('#nlpPreview').textContent=n.indicators.length?'Language cues noticed: '+n.indicators.map(x=>x.label).join(', ')+'. These are possible themes, not conclusions.':'No strong emotional keywords detected yet. Your own mood selection remains important.';};
  $('#analyseMood').onclick=()=>saveMood(false,period);
 };
 const saveMood=async(after,period=periodForNow())=>{
  const host=$('#featureBody'),picked=$$('input[name="moodTrigger"]:checked').map(x=>x.value),thoughts=$('#moodThoughts')?.value.trim()||'',activity=$('#moodCurrentActivity')?.value||'',sleepQuality=Number($('#moodSleepQuality')?.value||3),sleepRaw=$('#moodSleepHours')?.value;
  if(!selected||!Number.isInteger(intensity)||intensity<1||intensity>10||!Number.isInteger(stress)||stress<1||stress>10)return toast('Please select a mood and valid 1–10 ratings.');
  if(thoughts.length>1000)return toast('Thoughts must be 1,000 characters or fewer.');
  const nlp=detectText(thoughts),trend=trendContext();
  const nlpMood=nlp.top;
  const blended=(nlpMood&&nlpMood!==selected)?'Your selected mood is '+selected+', while your written reflection contains language often associated with '+nlpMood+'. Both signals are shown so you can decide what feels accurate.':'Your mood choice and written reflection provide a consistent snapshot, or there were not enough text cues to compare.';
  const triggerToLegacy=picked.some(x=>['Academic Pressure','Workload'].includes(x))?'work-study':picked.includes('Financial Problems')?'money':picked.includes('Lack of Sleep')?'health':picked.some(x=>['Family Issues','Relationship Problems','Personal Problems'].includes(x))?'relationships':'not-sure';
  const legacyMood=legacy[selected]||'okay';
  const data=payload(legacyMood,{note:thoughts.slice(0,500),mainStressor:triggerToLegacy,sleepQuality,sleepHours:sleepRaw===''?undefined:Number(sleepRaw),workloadLevel:Math.max(1,Math.min(5,Math.round(stress/2))),energyLevel:energy==='Low'?1:energy==='High'?5:3});
  Object.assign(data,{moodLabel:selected,moodIntensity:intensity,stressIntensity:stress,moodEnergy:energy,moodTriggers:picked,moodSessionId:session,moodPhase:after?'after':'before',completedActivities:done,dailyPeriod:period,currentActivity:activity,thoughtText:thoughts,nlpIndicators:nlp.indicators.map(x=>x.label)});
  const saveButton=$('#analyseMood')||$('#saveMoodRecheck');
  if(saveButton){saveButton.disabled=true;saveButton.textContent='Saving…';}
  let saved;
  try{saved=await saveCheckin(data);}catch(e){if(saveButton){saveButton.disabled=false;saveButton.textContent=after?'Save recheck':'Analyse & save check-in';}throw e;}
  dashboard();
  if(after){
   const before=checkins.find(x=>x.moodSessionId===session&&x.moodPhase==='before'),diff=before?Number(before.moodIntensity)-intensity:null;
   open('Mood recheck saved','A simple before-and-after reflection.','<div class="mood-result"><h4>Before: '+(before?.moodIntensity??'—')+'/10 · After: '+intensity+'/10</h4><p>'+(diff===null?'Your recheck is saved.':diff>0?'Your reported intensity decreased by '+diff+' point(s).':diff<0?'Your reported intensity increased by '+Math.abs(diff)+' point(s).':'Your reported intensity stayed the same.')+'</p><p>Stress rating now: '+stress+'/10. There is no right or wrong result — notice what feels useful.</p><button class="primary-btn" id="moodHistoryOpen">View mood history</button></div>');$('#moodHistoryOpen').onclick=historyMood;return;
  }
  const recs=[...(advice[selected]||advice.neutral)];
  if(picked.some(x=>['Academic Pressure','Workload'].includes(x)))recs[0]='Choose one study/work priority and work on it for just 10 minutes.';
  if(picked.includes('Lack of Sleep'))recs[1]='Plan a realistic wind-down and aim for a consistent bedtime tonight.';
  if(picked.some(x=>['Family Issues','Relationship Problems','Personal Problems'].includes(x)))recs[2]='Consider a calm conversation with someone you trust, when you feel ready.';
  if(stress>=8)recs[3]='Pause for a short grounding or breathing break before taking on another task.';
  const unique=[...new Set(recs)].slice(0,4);
  const items=unique.map((x,i)=>'<article class="mood-recommendation"><b>'+esc(x)+'</b><div class="mood-rec-actions"><button type="button" class="secondary-btn" data-start="'+i+'">Start activity</button><button type="button" class="secondary-btn" data-done="'+i+'">Mark completed</button></div></article>').join('');
  const triggerText=picked.length?picked.join(', '):'No specific trigger selected';
  const recurring=trend.recurring?'In your recent check-ins, '+trend.recurring[0]+' appeared '+trend.recurring[1]+' times.':'More check-ins will help reveal recurring mood patterns.';
  const pattern=trend.avg===null?'This is your starting point for a personal trend.':'Your average recent stress rating is '+trend.avg+'/10 across up to 12 mood check-ins.';
  const meaning=selected==='anxious'?'Worry or tension may be present. Grounding and supportive connection may help.':selected==='stressed'?'You may be experiencing a demanding moment. Focus on one manageable next step.':selected==='sad'||selected==='lonely'?'Consider self-kindness and reaching out to someone safe.':selected==='tired'?'Low energy and sleep quality may be worth watching over the next few days.':'This is a snapshot of how you feel right now. Notice what supports your wellbeing.';
  open('Your mood insights','A blended reflection from your mood choice, text cues and recent check-ins.','<div class="mood-result"><div class="mood-result-score">'+choices.find(x=>x[0]===selected)[1]+'<small>'+esc(selected)+' · mood '+intensity+'/10 · stress '+stress+'/10</small></div><p><b>Emotional indicators:</b> '+esc(nlp.indicators.length?nlp.indicators.map(x=>x.label).join(', '):'No strong language cues detected')+'</p><p>'+esc(blended)+'</p><p><b>Possible triggers:</b> '+esc(triggerText)+'.</p><h4>Pattern awareness</h4><p>'+esc(recurring)+' '+esc(pattern)+'</p><h4>Personalized activities</h4>'+items+'<div class="mood-after-box"><b>After an activity</b><p>Save another check-in to compare your mood and stress ratings.</p><button type="button" class="primary-btn" id="moodRecheck">Recheck my mood</button></div><button type="button" class="text-link" id="moodHistoryOpen">View mood history →</button><small class="mood-disclaimer">MindMetric uses simple language cues and self-reported history. It does not diagnose or replace professional support.</small></div>');
  host.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>{const v=unique[+b.dataset.done];if(!done.includes(v))done.push(v);b.textContent='Completed ✓';b.disabled=true;trackActivity('Mood activity completed');toast('Activity marked completed.');});
  host.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>{const v=unique[+b.dataset.start];open('Start activity',v,'<div class="feature-result"><p>'+esc(v)+'</p><p>Take this at your own pace. Stop whenever you need.</p><button type="button" class="primary-btn" id="finishMoodActivity">Mark as completed</button></div>');$('#finishMoodActivity').onclick=()=>{if(!done.includes(v))done.push(v);trackActivity('Mood activity completed');toast('Activity completed.');close();};});
  $('#moodRecheck').onclick=renderRecheck;$('#moodHistoryOpen').onclick=historyMood;
 };
 const renderRecheck=()=>{
  selected='neutral';intensity=5;stress=5;energy='Medium';
  const btns=choices.map(x=>'<button type="button" class="mood-choice '+(x[0]===selected?'active':'')+'" data-remood="'+x[0]+'"><span>'+x[1]+'</span><b>'+x[2]+'</b></button>').join('');
  open('Before & after mood check','How do you feel after trying the activity?','<div class="mood-step"><div class="mood-choice-grid">'+btns+'</div><div class="mood-range-head"><h4>Mood intensity now</h4><strong id="reIntensity">5/10</strong></div><input id="reMoodRange" class="mood-range" type="range" min="1" max="10" value="5"><div class="mood-range-head"><h4>Stress now</h4><strong id="reStress">5/10</strong></div><input id="reStressRange" class="mood-range" type="range" min="1" max="10" value="5"><div class="mood-energy">'+['Low','Medium','High'].map(x=>'<button type="button" data-reenergy="'+x+'" class="'+(x===energy?'active':'')+'">'+x+'</button>').join('')+'</div><button type="button" class="primary-btn" id="saveMoodRecheck">Save recheck</button></div>');
  $('#featureBody').querySelectorAll('[data-remood]').forEach(b=>b.onclick=()=>{selected=b.dataset.remood;$('#featureBody').querySelectorAll('[data-remood]').forEach(x=>x.classList.toggle('active',x===b));});
  $('#reMoodRange').oninput=e=>{intensity=+e.target.value;$('#reIntensity').textContent=intensity+'/10';};
  $('#reStressRange').oninput=e=>{stress=+e.target.value;$('#reStress').textContent=stress+'/10';};
  $('#featureBody').querySelectorAll('[data-reenergy]').forEach(b=>b.onclick=()=>{energy=b.dataset.reenergy;$('#featureBody').querySelectorAll('[data-reenergy]').forEach(x=>x.classList.toggle('active',x===b));});
  $('#saveMoodRecheck').onclick=()=>saveMood(true,periodForNow());
 };
 function historyMood(){
  const all=checkins.filter(x=>x.moodIntensity!=null).sort((a,b)=>dt(b)-dt(a)),now=new Date();
  const day=all.filter(x=>dt(x).toDateString()===now.toDateString()),week=all.filter(x=>now-dt(x)<=604800000),month=all.filter(x=>dt(x).getMonth()===now.getMonth()&&dt(x).getFullYear()===now.getFullYear());
  const avg=a=>a.length?(a.reduce((s,x)=>s+Number(x.stressIntensity??x.moodIntensity),0)/a.length).toFixed(1):'—';
  const byDay=Array.from({length:7},(_,i)=>{const d=new Date(now);d.setDate(now.getDate()-(6-i));const rows=all.filter(x=>dt(x).toDateString()===d.toDateString());return {label:d.toLocaleDateString('en',{weekday:'short'}),value:rows.length?Math.round(rows.reduce((s,x)=>s+Number(x.stressIntensity??x.moodIntensity),0)/rows.length):0};});
  const bars=byDay.map(x=>'<div class="mood-trend-col"><i style="height:'+Math.max(3,x.value*10)+'%"></i><small>'+x.label+'</small></div>').join('');
  const rows=all.slice(0,30).map(x=>'<div class="mood-history-row"><b>'+esc(x.moodLabel||x.mood)+'</b><strong>Stress '+(x.stressIntensity??'—')+'/10</strong><small>'+dt(x).toLocaleString()+' · '+esc(x.dailyPeriod||'Check-in')+'</small><em>Mood '+(x.moodIntensity??'—')+'/10</em></div>').join('');
  open('Mood history & trends','Your previous check-ins and self-reported patterns.','<div class="mood-history-stats"><div><small>Today</small><b>'+avg(day)+'</b><span>'+day.length+' entries</span></div><div><small>Last 7 days</small><b>'+avg(week)+'</b><span>'+week.length+' entries</span></div><div><small>This month</small><b>'+avg(month)+'</b><span>'+month.length+' entries</span></div></div><h4>Weekly stress trend</h4><div class="mood-trend-chart">'+bars+'</div><h4>Recent check-ins</h4>'+(rows||'<p>No mood history yet. Save your first check-in.</p>')+'<small class="mood-disclaimer">Averages summarize your own ratings; they are not clinical measures.</small>');
 };
 render();
}
function sleepTool(){open('Sleep analyzer','Track sleep duration, quality and your sleep schedule.','<form class="feature-form" id="sleepForm"><label>Hours slept<input name="h" type="number" min="0" max="24" step=".25" value="7" required></label><label>Sleep quality<select name="q"><option value="1">Very good</option><option value="2">Good</option><option value="3" selected>Okay</option><option value="4">Poor</option><option value="5">Very poor</option></select></label><label>Bedtime<input name="bed" type="time"></label><label>Wake-up time<input name="wake" type="time"></label><div class="feature-actions"><button class="primary-btn">Save sleep assessment</button></div></form><div class="feature-result">Your personal trend becomes more meaningful after several entries. Sleep reflections are not a diagnosis.</div>');$('#sleepForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),h=+d.get('h');try{await saveCheckin(payload(checkins[0]?.mood||'okay',{sleepHours:h,sleepQuality:+d.get('q'),bedtime:d.get('bed'),wakeTime:d.get('wake')}));dashboard();renderDetectDashboard();open('Sleep reflection saved','Your sleep details were recorded.','<div class="feature-result">'+h+' hours recorded. '+(h<7?'Consider whether a consistent wind-down could help.':'Keep noticing how rested you feel after sleep.')+'</div>');}catch(err){toast(err.message);}};}
function lifeTool(){open('Lifestyle analyzer','Record daily movement, screen time, hydration and routine balance.','<form class="feature-form" id="lifeForm"><label>Physical activity today (minutes)<input name="a" type="number" min="0" max="1440" value="20" required></label><label>Screen time today (minutes)<input name="screen" type="number" min="0" max="1440" placeholder="e.g. 360"></label><label>Water intake today (ml)<input name="water" type="number" min="0" max="10000" step="100" placeholder="e.g. 2000"></label><label>Meal balance<select name="f"><option value="">Not recorded</option><option value="1">Not balanced</option><option value="2">A little balanced</option><option value="3">Somewhat balanced</option><option value="4">Mostly balanced</option><option value="5">Balanced and regular</option></select></label><label>Work-life / study-life balance<select name="balance"><option value="">Not recorded</option><option value="1">Very difficult</option><option value="2">Difficult</option><option value="3">Somewhat balanced</option><option value="4">Mostly balanced</option><option value="5">Well balanced</option></select></label><label>Daily routine consistency<select name="routine"><option value="">Not recorded</option><option value="1">Very irregular</option><option value="2">Often irregular</option><option value="3">Somewhat regular</option><option value="4">Mostly regular</option><option value="5">Consistent</option></select></label><label>Sleep hours (optional)<input name="s" type="number" min="0" max="24" step=".25" placeholder="e.g. 7"></label><div class="feature-actions"><button class="primary-btn">Save lifestyle assessment</button></div></form>');$('#lifeForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget);const opt=k=>d.get(k)===''?undefined:+d.get(k);try{await saveCheckin(payload(checkins[0]?.mood||'okay',{activityMinutes:+d.get('a'),screenTimeMinutes:opt('screen'),hydrationMl:opt('water'),foodQuality:opt('f'),workLifeBalance:opt('balance'),dailyRoutine:opt('routine'),sleepHours:opt('s')}));dashboard();renderDetectDashboard();close();toast('Lifestyle assessment saved.');}catch(err){toast(err.message);}};}
function reasons(){const c={};checkins.forEach(x=>{const s=x.mainStressor||x.stressor||'not-sure';c[s]=(c[s]||0)+1;});return Object.entries(c).filter(x=>x[0]!=='not-sure').sort((a,b)=>b[1]-a[1]);}
function emotion(text){const t=text.toLowerCase(),groups=[['Anxious / worried',['anxious','worry','worried','nervous','panic','fear']],['Sad / low',['sad','lonely','cry','empty','down','hopeless']],['Frustrated',['angry','frustrated','irritated','annoyed']],['Positive / hopeful',['happy','grateful','excited','proud','hopeful','peaceful','calm']],['Tired / overwhelmed',['tired','exhausted','overwhelmed','pressure','busy','burnout']]];return groups.filter(g=>g[1].some(w=>t.includes(w))).map(g=>g[0]).join(', ')||'No clear keyword pattern';}
function toolScore(){const x=checkins[0];open('Stress score','A 0–100 reflection indicator, not a validated clinical measure.',x?'<div class="feature-result"><strong style="font-size:30px">'+score(x)+'/100</strong><br>'+esc(recommendation(x))+'</div>':'<div class="feature-result">Complete a check-in to create your first score.</div>');}
function toolReasons(){const a=reasons();open('Possible stress reasons','Based on the reasons you selected in your own check-ins.',a.length?'<div class="feature-result">'+a.map(x=>'<p><b>'+esc(stressor[x[0]]||x[0])+'</b> · '+x[1]+' check-in(s)</p>').join('')+'</div>':'<div class="feature-result">No stress reasons recorded yet.</div>');}
function toolEmotion(){const x=journals[0];open('Journal emotion reflection','Simple keyword matching; not clinical emotion recognition.',x?'<div class="feature-result">Possible themes: <b>'+esc(emotion(x.body))+'</b><hr><small>Based on your latest journal entry; keywords can miss context.</small></div>':'<div class="feature-result">Write a journal entry first.</div>');}
function toolPatterns(){const n=new Date(),w=checkins.filter(x=>n-dt(x)<604800000),m=checkins.filter(x=>dt(x).getMonth()===n.getMonth()&&dt(x).getFullYear()===n.getFullYear());open('Pattern detection','Compare your saved reflections.', '<div class="feature-result">Last 7 days: <b>'+(average(w.map(score))??'No data')+'</b> average score ('+w.length+' entries)<br>This month: <b>'+(average(m.map(score))??'No data')+'</b> average score ('+m.length+' entries)<br>Most frequent reason: <b>'+esc(stressor[reasons()[0]?.[0]]||'Not enough data')+'</b></div>');}

const relaxCatalog=[
 {id:'meditation',name:'Guided meditation',category:'Mind & calm',icon:'🧘',minutes:5,level:'Beginner',tags:['stress','focus','reset'],desc:'A guided pause to settle attention.',steps:['Sit or lie comfortably.','Notice the natural rhythm of your breath.','When thoughts arrive, label them gently as “thinking”.','Return attention to one breath at a time.','Notice how you feel before moving on.']},
 {id:'breathing',name:'Breathing practice',category:'Mind & calm',icon:'🌬️',minutes:3,level:'Beginner',tags:['anxious','stress','quick'],desc:'Gentle paced breathing. Never force or hold your breath.',steps:['Relax your jaw and shoulders.','Breathe in comfortably for 4 counts.','Breathe out gently for 6 counts.','Repeat at a pace that feels easy.','Stop if you feel dizzy or uncomfortable.']},
 {id:'sounds',name:'Ambient soundscape',category:'Sound & senses',icon:'🎧',minutes:5,level:'Beginner',tags:['focus','sleep','calm'],desc:'A soft, locally generated ambient tone.',steps:['Set your device volume low.','Choose a comfortable seated or resting position.','Listen to the sound without needing to follow it.','Pause or stop whenever you like.']},
 {id:'mindfulness',name:'5–4–3–2–1 grounding',category:'Mind & calm',icon:'🌿',minutes:3,level:'Beginner',tags:['anxious','quick','stress'],desc:'Reconnect with the present through your senses.',steps:['Name 5 things you can see.','Notice 4 things you can feel.','Listen for 3 sounds.','Notice 2 scents.','Notice 1 taste or one comfortable breath.']},
 {id:'motivation',name:'Daily encouragement',category:'Mind & calm',icon:'☀️',minutes:2,level:'Beginner',tags:['low mood','quick'],desc:'A short reflection and kind intention.',steps:['Read the message slowly.','Choose one kind thing to say to yourself.','Pick one small, realistic action for today.']},
 {id:'tips',name:'Small-step reset',category:'Mind & calm',icon:'🌱',minutes:2,level:'Beginner',tags:['overwhelmed','quick'],desc:'Turn a demanding moment into one manageable next step.',steps:['Write down what is on your mind.','Circle one thing you can influence.','Make the first step small enough to do in two minutes.','Give yourself permission to pause afterwards.']},
 {id:'pmr',name:'Progressive muscle relaxation',category:'Body & movement',icon:'🫧',minutes:8,level:'Intermediate',tags:['tension','stress','sleep'],desc:'Gently tense and release muscle groups. Skip any area that hurts.',steps:['Rest comfortably and unclench your jaw.','Gently tense your hands for 3 seconds, then release for 8 seconds.','Repeat with shoulders, face, stomach, legs and feet.','Keep every movement comfortable; do not tense injured areas.','Notice the contrast between tension and release.']},
 {id:'journal',name:'Emotional release journal',category:'Reflect & create',icon:'📓',minutes:5,level:'Beginner',tags:['thoughts','low mood','stress'],desc:'Write freely without judging or editing yourself.',steps:['Name the feeling you notice right now.','Write what may have contributed to it.','Write what you need or wish someone understood.','Finish with one supportive sentence to yourself.']},
 {id:'stretch',name:'Mindful stretch break',category:'Body & movement',icon:'🧍',minutes:5,level:'Beginner',tags:['tired','tension','quick'],desc:'Gentle seated or standing movements; stay within a pain-free range.',steps:['Roll your shoulders slowly 3 times.','Gently turn your head left and right without forcing.','Reach your arms comfortably overhead, then release.','Stretch your wrists and open/close your hands.','Stand or sit tall and take one comfortable breath.']},
 {id:'sleep',name:'Sleep wind-down',category:'Rest & sleep',icon:'🌙',minutes:10,level:'Beginner',tags:['sleep','tired','night'],desc:'A gentle routine to transition toward rest.',steps:['Dim lights and lower screen brightness.','Put tomorrow’s main task on a note so you can set it aside.','Relax your face, shoulders and hands.','Try a quiet body scan from feet to head.','Let sleep arrive naturally; do not force it.']},
 {id:'quick',name:'Two-minute reset',category:'Quick reset',icon:'⚡',minutes:2,level:'Beginner',tags:['quick','stress','overwhelmed'],desc:'A compact reset for a busy moment.',steps:['Pause what you are doing, if safe.','Drop your shoulders and unclench your hands.','Look away from the screen and notice three distant objects.','Take three easy, unforced breaths.','Choose the next small action.']},
 {id:'color',name:'Creative coloring',category:'Reflect & create',icon:'🎨',minutes:5,level:'Beginner',tags:['creative','focus','calm'],desc:'A simple interactive color canvas. No artistic skill needed.',steps:['Choose a color below.','Draw slow lines, shapes or patterns.','Notice color and movement rather than the result.','Save the session when you are ready.']},
 {id:'draw',name:'Freeform drawing',category:'Reflect & create',icon:'✏️',minutes:5,level:'Advanced',tags:['creative','expression','focus'],desc:'Use lines and shapes to express a feeling without words.',steps:['Choose a color and brush size.','Draw shapes that match your current energy.','Add another color if you wish.','There is no right result — simply explore.']}
];
const relaxStoreKey='mindmetric_relax_v1';
const relaxRead=()=>{try{return JSON.parse(localStorage.getItem(relaxStoreKey)||'{"favorites":[],"sessions":[]}')}catch(_){return{favorites:[],sessions:[]}}};
const relaxWrite=x=>localStorage.setItem(relaxStoreKey,JSON.stringify(x));
let relaxFilter='All',relaxSearch='',relaxLevel='All',relaxTimer=null,relaxAudio=null,relaxOsc=[],relaxSynced=false;
function relaxProfile(){const x=checkins[0]||{},m=String(x.moodLabel||x.mood||'').toLowerCase(),stress=Number(x.stressIntensity ?? x.moodIntensity ?? (score(x)/10 || 5));return{mood:m,stress:Number.isFinite(stress)?stress:5};}
function relaxRecommendation(){
 const p=relaxProfile(),mins=Number(read().relaxAvailableMinutes||5);
 const level=p.stress>=7?'High':p.stress>=4?'Moderate':'Low';
 let ids=level==='High'?['quick','breathing','pmr']:level==='Moderate'?['mindfulness','stretch','meditation']:['sleep','sounds','meditation'];
 if(level!=='High'&&p.mood.includes('tired'))ids=['sleep','stretch','sounds'];
 if(level!=='High'&&(p.mood.includes('sad')||p.mood.includes('lonely')))ids=['journal','color','mindfulness'];
 const selected=ids.map(id=>relaxCatalog.find(x=>x.id===id)).filter(x=>x&&x.minutes<=Math.max(2,mins));
 return selected.length?selected:ids.map(id=>relaxCatalog.find(x=>x.id===id)).filter(Boolean).slice(0,1);
}
function relaxSessionSave(item,seconds){const s=relaxRead();const row={id:'rs-'+Date.now(),activityId:item.id,name:item.name,category:item.category,durationSeconds:Math.max(0,Math.round(seconds)),completedAt:new Date().toISOString()};s.sessions.unshift(row);s.sessions=s.sessions.slice(0,100);relaxWrite(s);trackActivity(item.name+' completed');if(account())request('/api/relaxation/session',{method:'POST',body:JSON.stringify({activityId:item.id,activityName:item.name,category:item.category,durationSeconds:row.durationSeconds})}).then(data=>{if(data.session?._id){const current=relaxRead();const saved=current.sessions.find(x=>x.id===row.id);if(saved){saved.id=String(data.session._id);relaxWrite(current);}}}).catch(()=>toast('Session saved on this device; server sync is unavailable.'));return row;}
function relaxFav(id){const s=relaxRead(),i=s.favorites.indexOf(id);if(i>=0)s.favorites.splice(i,1);else s.favorites.push(id);relaxWrite(s);if(account())request('/api/relaxation/favorites',{method:'PUT',body:JSON.stringify({favorites:s.favorites})}).catch(()=>toast('Favorite saved on this device; server sync is unavailable.'));}
function relaxHistory(){const s=relaxRead();open('Your relaxation progress','Completed activities and saved favorites.','<div class="relax-stats"><div><b>'+s.sessions.length+'</b><small>Sessions</small></div><div><b>'+s.sessions.reduce((a,x)=>a+x.durationSeconds,0)+'s</b><small>Total practice</small></div><div><b>'+s.favorites.length+'</b><small>Favorites</small></div></div><h4>Recent sessions</h4>'+(s.sessions.slice(0,20).map(x=>'<div class="relax-history-row"><div><b>'+esc(x.name)+'</b><small>'+new Date(x.completedAt).toLocaleString()+' · '+Math.ceil(x.durationSeconds/60)+' min</small></div><button type="button" class="record-delete-btn" data-delete-relax="'+esc(x.id||'')+'">Remove</button></div>').join('')||'<p>No completed sessions yet. Start any activity to build your history.</p>')+'<button type="button" class="secondary-btn" id="relaxCloseHistory">Close</button>');$('#relaxCloseHistory').onclick=close;}
function relaxStopAudio(){relaxOsc.forEach(o=>{try{o.stop();o.disconnect()}catch(_){}});relaxOsc=[];if(relaxAudio){relaxAudio.close().catch(()=>{});relaxAudio=null;}}
function relaxOpen(item){
 const fav=relaxRead().favorites.includes(item.id),p=relaxProfile(),available=Math.max(1,Number(read().relaxAvailableMinutes||5));
 const action='<div class="relax-modal-top"><span>'+item.icon+'</span><div><b>'+esc(item.name)+'</b><small>'+item.minutes+' min · '+esc(item.level)+' · '+esc(item.category)+'</small></div><button type="button" class="relax-fav '+(fav?'saved':'')+'" id="relaxFav" aria-label="'+(fav?'Remove from':'Add to')+' favorites" aria-pressed="'+fav+'">'+(fav?'♥':'♡')+'</button></div>';
 let body=action+'<p class="relax-description">'+esc(item.desc)+'</p>';
 if(item.id==='color'||item.id==='draw'){
  body+='<div class="relax-canvas-tools"><label>Color <input type="color" id="relaxColor" value="#6b8fd6"></label><label>Brush <input type="range" id="relaxBrush" min="2" max="24" value="6"></label><button type="button" class="secondary-btn" id="relaxClear">Clear</button></div><canvas id="relaxCanvas" width="700" height="320" aria-label="Drawing area. Use pointer or touch to draw." tabindex="0"></canvas><p class="relax-hint">Touch, mouse or stylus supported. You can save the drawing from your browser using the button below.</p><button type="button" class="secondary-btn" id="relaxDownload">Save drawing</button>';
 }else if(item.id==='journal'){
  body+='<label class="relax-journal-label" for="relaxJournalText">Your private reflection</label><textarea id="relaxJournalText" maxlength="3000" placeholder="Right now I am feeling…"></textarea><button type="button" class="secondary-btn" id="relaxSaveJournal">Save reflection</button><p class="relax-hint">Saved to your existing MindMetric journal when signed in; otherwise saved on this device.</p>';
 }else if(item.id==='sounds'){
  body+='<div class="relax-sound"><label>Sound style<select id="relaxSoundStyle"><option value="rain">Soft rain-like tones</option><option value="drone">Warm ambient drone</option><option value="night">Night ambience</option></select></label><label>Volume <input id="relaxVolume" type="range" min="1" max="20" value="5"></label><button type="button" class="primary-btn" id="relaxPlay">Play sound</button><button type="button" class="secondary-btn" id="relaxStop">Stop sound</button></div><p class="relax-hint">Generated locally in your browser; no recording or external audio is streamed.</p>';
 }else{
  body+='<ol class="relax-steps">'+item.steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>';
 }
 body+='<div class="relax-session-controls"><div class="relax-clock" id="relaxClock">'+String(item.minutes).padStart(2,'0')+':00</div><label>Session length<select id="relaxDuration"><option value="2">2 minutes</option><option value="3">3 minutes</option><option value="5" '+(item.minutes>=5?'selected':'')+'>5 minutes</option><option value="8" '+(item.minutes>=8?'selected':'')+'>8 minutes</option><option value="10" '+(item.minutes>=10?'selected':'')+'>10 minutes</option></select></label><div class="relax-progress"><i id="relaxProgress"></i></div><p id="relaxCue" aria-live="polite">Begin whenever you feel ready.</p><div class="relax-actions"><button type="button" class="primary-btn" id="relaxStart">Start session</button><button type="button" class="secondary-btn" id="relaxPause" disabled>Pause</button><button type="button" class="secondary-btn" id="relaxFinish">Finish & save</button></div></div><small class="relax-disclaimer">General wellness activity only. Move, breathe and rest within your comfort. Stop if anything feels uncomfortable.</small>';
 open(item.name,item.desc,'<div class="relax-detail">'+body+'</div>');
 $('#relaxFav').onclick=()=>{relaxFav(item.id);const b=$('#relaxFav'),yes=relaxRead().favorites.includes(item.id);b.classList.toggle('saved',yes);b.textContent=yes?'♥':'♡';b.setAttribute('aria-pressed',String(yes));toast(yes?'Added to favorites.':'Removed from favorites.');};
 let remaining=Number($('#relaxDuration').value)*60,total=remaining,elapsed=0,started=false,paused=false,finished=false;
 const update=()=>{$('#relaxClock').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');$('#relaxProgress').style.width=(total?elapsed/total*100:0)+'%';};
 $('#relaxDuration').onchange=()=>{if(started)return;remaining=total=Number($('#relaxDuration').value)*60;update();};
 const complete=()=>{if(finished)return;finished=true;if(relaxTimer)clearInterval(relaxTimer);relaxTimer=null;const row=relaxSessionSave(item,elapsed);$('#relaxCue').textContent='Session saved. Well done for making time for yourself.';$('#relaxStart').disabled=true;$('#relaxPause').disabled=true;toast('Relaxation session saved.');};
 $('#relaxStart').onclick=()=>{if(finished)return;started=true;paused=false;$('#relaxStart').textContent='Resume';$('#relaxPause').disabled=false;$('#relaxCue').textContent='Follow the steps at a comfortable pace.';if(relaxTimer)clearInterval(relaxTimer);relaxTimer=setInterval(()=>{if(paused||finished)return;elapsed++;remaining=Math.max(0,total-elapsed);update();if(remaining===0)complete();},1000);};
 $('#relaxPause').onclick=()=>{paused=!paused;$('#relaxPause').textContent=paused?'Continue':'Pause';$('#relaxCue').textContent=paused?'Session paused. Resume whenever ready.':'Continue at a comfortable pace.';};
 $('#relaxFinish').onclick=()=>{if(elapsed<10&&!confirm('This is a short session. Save it as completed anyway?'))return;complete();};
 $('#relaxPlay')?.addEventListener('click',async()=>{relaxStopAudio();const C=window.AudioContext||window.webkitAudioContext;if(!C)return toast('Audio is not supported in this browser.');relaxAudio=new C();await relaxAudio.resume();const master=relaxAudio.createGain();master.gain.value=Number($('#relaxVolume').value)/100;master.connect(relaxAudio.destination);const style=$('#relaxSoundStyle').value;[110,style==='rain'?330:165,style==='night'?440:220].forEach((hz,i)=>{const o=relaxAudio.createOscillator(),g=relaxAudio.createGain();o.type=i===0?'sine':'triangle';o.frequency.value=hz;g.gain.value=.45/(i+1);o.connect(g);g.connect(master);o.start();relaxOsc.push(o);});$('#relaxCue').textContent='Sound is playing. Use Stop sound whenever you wish.';});
 $('#relaxStop')?.addEventListener('click',()=>{relaxStopAudio();$('#relaxCue').textContent='Sound stopped.';});
 $('#relaxSaveJournal')?.addEventListener('click',async()=>{const text=$('#relaxJournalText').value.trim();if(!text)return toast('Write a few words before saving.');try{if(account()){await request('/api/journal',{method:'POST',body:JSON.stringify({body:text,prompt:'Relax & Reset reflection'})});}else{const s=read();s.journals=s.journals||[];s.journals.unshift({body:text,prompt:'Relax & Reset reflection',date:new Date().toISOString()});s.journals=s.journals.slice(0,100);write(s);}trackActivity('Relaxation journal saved');toast('Reflection saved.');}catch(e){toast(e.message);}});
 if(item.id==='color'||item.id==='draw'){
  const c=$('#relaxCanvas'),ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.lineCap='round';ctx.lineJoin='round';let drawing=false;
  const point=e=>{const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};};
  c.addEventListener('pointerdown',e=>{drawing=true;c.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);});
  c.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.strokeStyle=$('#relaxColor').value;ctx.lineWidth=Number($('#relaxBrush').value);ctx.lineTo(p.x,p.y);ctx.stroke();});
  ['pointerup','pointercancel','lostpointercapture'].forEach(n=>c.addEventListener(n,()=>drawing=false));
  $('#relaxClear').onclick=()=>ctx.clearRect(0,0,c.width,c.height);
  $('#relaxDownload').onclick=()=>{const a=document.createElement('a');a.download='mindmetric-relaxation-art.png';a.href=c.toDataURL('image/png');a.click();};
 }
}
function relaxToolkit(){
 if(account()&&!relaxSynced){relaxSynced=true;request('/api/relaxation').then(data=>{const s=relaxRead();s.favorites=[...new Set([...(data.favorites||[]),...(s.favorites||[])])];const remote=(data.sessions||[]).map(x=>({id:String(x._id||x.id),activityId:x.activityId,name:x.activityName,category:x.category,durationSeconds:x.durationSeconds,completedAt:x.completedAt}));s.sessions=[...remote,...s.sessions.filter(x=>!remote.some(y=>y.id===x.id))].slice(0,100);relaxWrite(s);relaxToolkit();}).catch(()=>{});}
 const favs=relaxRead().favorites,rec=relaxRecommendation(),p=relaxProfile();
 const group=document.querySelector('[data-group="relax"]');if(!group)return;
 group.innerHTML='<div class="relax-heading"><div><span class="mood-kicker">YOUR PERSONAL RESET STUDIO</span><h3>Relax & Reset</h3><p>Choose a small practice that fits your moment. There is no perfect way to relax.</p></div><div class="relax-progress-chip">✨ '+relaxRead().sessions.length+' sessions completed</div></div><div class="relax-recommend-panel"><div><b>Suggested for this moment</b><p>Based on your latest check-in'+(checkins.length?' · stress '+p.stress+'/10':' · start with a gentle reset')+'</p></div><div class="relax-recommend-list">'+rec.map(x=>'<button type="button" class="relax-suggestion" data-relax-open="'+x.id+'">'+x.icon+' '+esc(x.name)+' <small>'+x.minutes+' min</small></button>').join('')+'</div></div><div class="relax-controls"><label class="relax-search">⌕ <input id="relaxSearch" type="search" placeholder="Search activities…" value="'+esc(relaxSearch)+'" aria-label="Search relaxation activities"></label><label>Time available<select id="relaxTime"><option value="2">2 minutes</option><option value="5" '+(Number(read().relaxAvailableMinutes||5)===5?'selected':'')+'>5 minutes</option><option value="10" '+(Number(read().relaxAvailableMinutes||5)===10?'selected':'')+'>10 minutes</option><option value="15" '+(Number(read().relaxAvailableMinutes||5)===15?'selected':'')+'>15 minutes</option></select></label><label>Experience<select id="relaxLevel"><option>All</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label><button type="button" class="secondary-btn" id="relaxHistory">My progress</button><button type="button" class="secondary-btn" id="relaxFavorites">♥ Favorites ('+favs.length+')</button></div><div class="relax-category-tabs">'+['All','Mind & calm','Body & movement','Sound & senses','Reflect & create','Rest & sleep','Quick reset'].map(x=>'<button type="button" data-relax-category="'+x+'" class="'+(relaxFilter===x?'active':'')+'">'+x+'</button>').join('')+'</div><div class="relax-catalog-grid" id="relaxCatalog"></div><p class="relax-disclaimer">Relaxation activities are general wellness support, not medical treatment. Choose comfortable options and stop if you feel pain, dizziness or distress.</p>';
 const draw=(onlyFav=false)=>{const q=relaxSearch.toLowerCase(),time=Number(read().relaxAvailableMinutes||5),list=relaxCatalog.filter(x=>(!onlyFav||relaxRead().favorites.includes(x.id))&&(relaxFilter==='All'||x.category===relaxFilter)&&(!relaxLevel||relaxLevel==='All'||x.level===relaxLevel)&&x.minutes<=Math.max(time,2)&&(x.name+' '+x.desc+' '+x.tags.join(' ')).toLowerCase().includes(q));$('#relaxCatalog').innerHTML=list.map(x=>'<article class="relax-card"><div class="relax-card-icon">'+x.icon+'</div><div class="relax-card-meta"><span>'+esc(x.category)+'</span><span>'+x.minutes+' min</span><span>'+esc(x.level)+'</span></div><h4>'+esc(x.name)+'</h4><p>'+esc(x.desc)+'</p><div class="relax-card-actions"><button type="button" class="primary-btn" data-relax-open="'+x.id+'">Start activity</button><button type="button" class="relax-fav '+(relaxRead().favorites.includes(x.id)?'saved':'')+'" data-relax-fav="'+x.id+'" aria-label="Toggle favorite">'+(relaxRead().favorites.includes(x.id)?'♥':'♡')+'</button></div></article>').join('')||'<div class="relax-empty">No activities match these filters. Try another category or time.</div>';};
 draw();
 $('#relaxSearch').oninput=e=>{relaxSearch=e.target.value;draw();};
 $('#relaxTime').onchange=e=>{const s=read();s.relaxAvailableMinutes=Number(e.target.value);write(s);draw();};
 $('#relaxLevel').onchange=e=>{relaxLevel=e.target.value;draw();};
 $('#relaxHistory').onclick=relaxHistory;
 $('#relaxFavorites').onclick=()=>{relaxFilter='All';draw(true);$('#relaxCatalog').scrollIntoView({behavior:'smooth',block:'nearest'});};
 group.querySelectorAll('[data-relax-category]').forEach(b=>b.onclick=()=>{relaxFilter=b.dataset.relaxCategory;group.querySelectorAll('[data-relax-category]').forEach(x=>x.classList.toggle('active',x===b));draw();});
 group.querySelectorAll('[data-relax-open]').forEach(b=>b.onclick=()=>{const item=relaxCatalog.find(x=>x.id===b.dataset.relaxOpen);if(item)relaxOpen(item);});
 group.querySelectorAll('[data-relax-fav]').forEach(b=>b.onclick=()=>{relaxFav(b.dataset.relaxFav);b.classList.toggle('saved',relaxRead().favorites.includes(b.dataset.relaxFav));b.textContent=relaxRead().favorites.includes(b.dataset.relaxFav)?'♥':'♡';toast('Favorite updated.');});
}
function tips(){open('Personalized stress relief tips','Small options based on your latest check-in.','<div class="feature-result">'+esc(recommendation(checkins[0]))+'<ul><li>Take a short walk or stretch.</li><li>Drink water and have regular meals.</li><li>Break a large task into one manageable next step.</li><li>Talk with someone you trust.</li></ul></div>');}
function timerTool(title,desc,seconds,cues){open(title,desc,'<div class="timer-circle" id="wellTimer">Ready</div><p id="wellCue" style="text-align:center">Find a comfortable position.</p><div class="feature-actions"><button class="primary-btn" id="wellStart">Begin</button></div>');$('#wellStart').onclick=()=>{let i=0;runTimer(seconds,$('#wellTimer'),()=>{$('#wellCue').textContent='Your pause is complete. Take your time.';trackActivity('Meditation completed');toast('Session complete.');});const interval=setInterval(()=>{if(!$('#wellCue')){clearInterval(interval);return;}$('#wellCue').textContent=cues[i++%cues.length];},Math.max(5000,seconds*1000/cues.length));};}
function breathing(){
 open('Breathing exercise','Choose a gentle pattern. Never force your breath or hold it if uncomfortable.','<form class="feature-form" id="breathForm"><label>Pattern<select name="p"><option value="478">4–7–8 breathing</option><option value="box" selected>Box breathing</option><option value="calm">Slow breathing 4 in / 6 out</option></select></label><div class="timer-circle" id="breathPhase" style="width:150px;height:150px;margin:20px auto;border-radius:50%;display:grid;place-items:center;background:var(--green2);color:var(--green);font:800 15px Manrope;transform:scale(1);transition:transform 900ms ease,background 900ms ease">Ready</div><div class="timer-display" id="breathClock">01:00</div><button class="primary-btn">Start guided breathing</button></form><p class="feature-result">For box breathing, gently follow 4 seconds in, 4 seconds pause, 4 seconds out and 4 seconds pause. Skip holds if uncomfortable.</p>');
 $('#breathForm').onsubmit=e=>{
  e.preventDefault();const p=new FormData(e.currentTarget).get('p'),ph=p==='478'?[['Breathe in',4,1.12],['Hold gently',7,1.12],['Breathe out slowly',8,.88]]:p==='box'?[['Breathe in',4,1.12],['Hold gently',4,1.12],['Breathe out',4,.88],['Pause',4,.88]]:[['Breathe in',4,1.1],['Breathe out slowly',6,.9]];
  let i=0,left=ph[0][1],t=60;if(timer)clearInterval(timer);
  const paint=()=>{const el=$('#breathPhase');if(!el)return;el.textContent=ph[i][0];el.style.transform='scale('+ph[i][2]+')';el.style.background=ph[i][2]>1?'var(--green2)':'var(--lav)';};
  paint();$('#breathClock').textContent='01:00';
  timer=setInterval(()=>{if(!$('#breathPhase')){clearInterval(timer);timer=null;return;}t--;$('#breathClock').textContent='00:'+String(Math.max(0,t)).padStart(2,'0');if(--left<=0){i=(i+1)%ph.length;left=ph[i][1];paint();}if(t<=0){clearInterval(timer);timer=null;$('#breathPhase').textContent='Complete';$('#breathPhase').style.transform='scale(1)';trackActivity('Box breathing completed');}},1000);
 };
}
function music(){open('Ambient sound','A simple tone synthesized in your browser; no external recording is streamed.','<div class="feature-result">Use at a comfortable volume. Stop at any time.</div><div class="feature-actions"><button class="primary-btn" id="playSound">Play soft tone</button><button class="secondary-btn" id="stopSound">Stop</button></div>');$('#playSound').onclick=()=>{stopSound();trackActivity('Relaxing ambient sound played');const C=window.AudioContext||window.webkitAudioContext;if(!C)return toast('Audio is not supported.');audio=new C();const g=audio.createGain();g.gain.value=.025;g.connect(audio.destination);[110,165,220].forEach((hz,i)=>{const o=audio.createOscillator(),v=audio.createGain();o.frequency.value=hz;v.gain.value=1/(i+1);o.connect(v);v.connect(g);o.start();oscillators.push(o,v);});};$('#stopSound').onclick=stopSound;}
function stopSound(){oscillators.forEach(x=>{try{x.stop?.();x.disconnect?.()}catch(_){}});oscillators=[];if(audio){audio.close();audio=null;}}
function motivation(){const q=['You do not need to solve everything today. One small step is progress.','Rest is part of the work, not a reward you must earn.','You can begin again gently, exactly where you are.','A difficult moment is not the whole story.','Progress can be quiet, slow and meaningful.'];open('Daily motivation','A small reminder for today.','<div class="feature-result" style="font:700 17px/1.6 Manrope;text-align:center;padding:25px">'+q[Math.floor(Date.now()/86400000)%q.length]+'</div>');}
function assistant(){
 open('MindMetric AI Wellness Assistant','A supportive AI reflection companion. Not a clinician, diagnostic tool, or emergency service.','<div class="mm-ai-chat-note">Your message is sent to the AI service configured by MindMetric only when you send it. Saved journal/check-in context is optional and off by default.</div><div class="assistant-thread" id="chatThread"><div class="assistant-bubble">Hi. I’m here to help you reflect on what’s going on, explore practical next steps, and notice patterns gently. What would you like to talk about?</div></div><form class="feature-actions" id="chatForm"><input class="assistant-input" id="chatText" maxlength="1000" placeholder="Ask about your wellbeing…" required><button class="primary-btn" id="chatSend">Send</button></form><div class="mm-ai-consent-chat"><label><input type="checkbox" id="aiConsentChat"><span>I agree to send this message to the configured AI service to generate a response.</span></label><label><input type="checkbox" id="aiContextChat"><span>Also include my recent check-ins and up to 3 recent journal excerpts for context.</span></label></div><p class="mm-ai-disclaimer">If you may be in immediate danger, contact emergency services. In India, call 112 or Tele-MANAS at 14416. MindMetric is not monitored for emergencies.</p>');
 $('#chatForm').onsubmit=async e=>{
  e.preventDefault();const field=$('#chatText'),v=field.value.trim(),thread=$('#chatThread'),button=$('#chatSend');
  if(!v)return;
  const u=document.createElement('div');u.className='assistant-bubble user';u.textContent=v;thread.append(u);
  if(!account()){const b=document.createElement('div');b.className='assistant-bubble';b.textContent='Please sign in to use the private AI assistant. Guest mode keeps reflections on this device and does not send them to the AI service.';thread.append(b);return;}
  if(!$('#aiConsentChat')?.checked){toast('Please review and accept the AI privacy notice first.');return;}
  field.value='';field.disabled=true;button.disabled=true;button.textContent='Thinking…';
  const pending=document.createElement('div');pending.className='assistant-bubble';pending.textContent='Thinking through that…';thread.append(pending);thread.scrollTop=thread.scrollHeight;
  try{
   const result=await request('/api/assistant/chat',{method:'POST',body:JSON.stringify({message:v,aiConsent:true,includeContext:$('#aiContextChat')?.checked===true})});
   pending.textContent=result.reply||'I could not create a response just now.';
   if(result.notice){const note=document.createElement('small');note.className='mm-ai-mode-note';note.textContent=result.notice;thread.append(note);}
  }catch(error){pending.textContent=error.message||'The assistant could not respond. Please try again.';}
  finally{field.disabled=false;button.disabled=false;button.textContent='Send';field.focus();thread.scrollTop=thread.scrollHeight;}
 };
}
function journalPage(){close();document.querySelector('[data-page="journal"]')?.click();}
async function runAiJournalAction(action,button){
 const result=$('#mmAiResult'),consent=$('#mmAiConsent');
 if(!account()){result.textContent='Sign in to use AI summaries and personalized suggestions. Guest mode keeps your reflections on this device.';return;}
 if(!consent?.checked){toast('Please review and accept the AI privacy notice first.');return;}
 const labels={'journal-summary':'Creating your journal summary…','weekly-reflection':'Preparing your weekly reflection…','recommendations':'Finding useful suggestions…'};
 const field={'journal-summary':'summary','weekly-reflection':'reflection','recommendations':'recommendations'}[action];
 button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='Working…';
 result.textContent=labels[action]||'Working…';
 try{
  const data=await request('/api/assistant/'+action,{method:'POST',body:JSON.stringify({aiConsent:true})});
  result.replaceChildren();
  const heading=document.createElement('strong');heading.textContent=action==='journal-summary'?'Your journal summary':action==='weekly-reflection'?'Your weekly reflection':'Suggestions to consider';
  const copy=document.createElement('p');copy.textContent=data[field]||'No reflection is available yet.';
  result.append(heading,copy);
  const meta=document.createElement('small');meta.textContent=(data.mode==='ai'?'AI-generated reflection':data.mode==='safety'?'Safety response':'Guided fallback')+(data.entryCount!=null?' · '+data.entryCount+' journal entries':'')+(data.checkInCount!=null?' · '+data.checkInCount+' check-ins':'');
  result.append(meta);
  if(data.notice){const notice=document.createElement('p');notice.className='mm-ai-mode-note';notice.textContent=data.notice;result.append(notice);}
  if(data.disclaimer){const disclaimer=document.createElement('small');disclaimer.className='mm-ai-disclaimer';disclaimer.textContent=data.disclaimer;result.append(disclaimer);}
 }catch(error){result.textContent=error.message||'Could not generate this reflection. Please try again.';}
 finally{button.disabled=false;button.textContent=button.dataset.originalText||'Try again';}
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-ai-action]');if(!button)return;
 runAiJournalAction(button.dataset.aiAction,button);
});
document.addEventListener('click',async e=>{
 const check=e.target.closest('[data-delete-checkin]');
 if(check){const id=check.dataset.deleteCheckin;if(!await confirmAction('Remove check-in?','This check-in will be permanently removed from your history.'))return;try{if(account()&&id&&!id.startsWith('local-'))await request('/api/checkins/'+encodeURIComponent(id),{method:'DELETE'});checkins=checkins.filter(x=>String(x._id||x._localId||'')!==id);const data=read();data.checkins=(data.checkins||[]).filter(x=>String(x._id||x._localId||'')!==id);write(data);dashboard();renderRecentHistory();toast('Check-in removed.');}catch(err){toast(err.message);}return;}
 const journal=e.target.closest('[data-delete-journal]');
 if(journal){const id=journal.dataset.deleteJournal;if(!await confirmAction('Remove journal entry?','This journal entry will be permanently deleted.'))return;const entry=journals.find(x=>String(x._id||x.id||x.date||'')===id);try{if(account()&&entry?._id)await request('/api/journal/'+encodeURIComponent(entry._id),{method:'DELETE'});journals=journals.filter(x=>String(x._id||x.id||x.date||'')!==id);const data=read();data.journals=(data.journals||[]).filter(x=>String(x._id||x.id||x.date||'')!==id);write(data);renderJournal();toast('Journal entry removed.');}catch(err){toast(err.message);}return;}
 const relax=e.target.closest('[data-delete-relax]');
 if(relax){const id=relax.dataset.deleteRelax;if(!await confirmAction('Remove completed session?','This session will be removed from your relaxation history.'))return;try{if(account()&&/^[a-f0-9]{24}$/i.test(id))await request('/api/relaxation/session/'+encodeURIComponent(id),{method:'DELETE'});const data=relaxRead();data.sessions=data.sessions.filter(x=>String(x.id)!==id);relaxWrite(data);relaxHistory();toast('Session removed.');}catch(err){toast(err.message);}}
},true);
function renderRecentHistory(){
 const host=$('#historyRecords'),overview=$('#historyOverview');if(!host||!overview)return;
 if(!account()){let changed=false;checkins.forEach((x,i)=>{if(!x._id&&!x._localId){x._localId='legacy-'+dt(x).getTime()+'-'+i;changed=true;}});if(changed){const stored=read();stored.checkins=checkins;write(stored);}}
 const rows=[...checkins].filter(x=>Number.isFinite(dt(x).getTime())).sort((a,b)=>dt(b)-dt(a));
 const week=rows.filter(x=>Date.now()-dt(x).getTime()>=0&&Date.now()-dt(x).getTime()<=7*86400000).length;
 const scores=rows.map(score).filter(n=>Number.isFinite(n)&&n>0),avg=scores.length?average(scores):'—';
 const moods=new Set(rows.map(x=>String(x.moodLabel||mood[x.mood]||x.mood||'').trim().toLowerCase()).filter(Boolean)).size;
 const stat=(icon,label,value,note,kind)=>'<article class="history-stat '+kind+'"><span class="history-stat-icon" aria-hidden="true">'+icon+'</span><div class="history-stat-copy"><small>'+label+'</small><strong>'+value+'</strong><span>'+note+'</span></div></article>';
 overview.innerHTML=stat('▤','Total check-ins',rows.length,'Records saved','history-stat-blue')+stat('↗','Last 7 days',week,'Check-ins this week','history-stat-green')+stat('◌','Average indicator',avg==='—'?'—':avg+'/100',scores.length?'Across scored check-ins':'No scored records yet','history-stat-violet')+stat('☺','Moods explored',moods,'Different moods recorded','history-stat-amber');
 const search=$('#historySearch'),period=$('#historyPeriod'),count=$('#historyCount');
 const draw=()=>{
  const term=(search?.value||'').trim().toLowerCase(),range=period?.value||'all',now=Date.now();
  const filtered=rows.filter(x=>{
   const age=now-dt(x).getTime(),label=x.moodLabel||mood[x.mood]||x.mood||'Check-in';
   const triggerText=[...(x.moodTriggers||[]),stressor[x.mainStressor||x.stressor]||x.mainStressor||x.stressor||''].join(' ');
   const note=x.note||x.reflection||x.notes||'';
   return (range==='all'||(age>=0&&age<=Number(range)*86400000))&&[label,triggerText,note,x.moodEnergy||'',x.moodPhase||''].join(' ').toLowerCase().includes(term);
  });
  if(count)count.textContent=filtered.length+' '+(filtered.length===1?'record':'records');
  host.innerHTML=filtered.length?filtered.slice(0,100).map(x=>{
   const label=x.moodLabel||mood[x.mood]||x.mood||'Check-in',key=String(x.moodLabel||x.mood||'').toLowerCase();
   const icon=({'happy':'😊','relaxed':'😌','calm':'😌','neutral':'😐','sad':'😔','lonely':'🫂','angry':'😠','anxious':'😟','stressed':'😣','tired':'😴','excited':'🤩','confused':'😕'})[key]||'🌿';
   const triggers=(x.moodTriggers||[]).filter(Boolean),fallback=stressor[x.mainStressor||x.stressor]||x.mainStressor||x.stressor;
   const indicator=score(x),intensity=Number(x.moodIntensity),energy=x.moodEnergy||'',phase=x.moodPhase||'';
   const chips=triggers.length?triggers.slice(0,4).map(t=>'<span class="history-chip">'+esc(t)+'</span>').join(''):(fallback?'<span class="history-chip">'+esc(fallback)+'</span>':'<span class="history-chip muted">No triggers added</span>');
   const meta=[dt(x).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'}),dt(x).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})].join(' · ');
   const details=[Number.isFinite(intensity)&&intensity>=1&&intensity<=10?'Intensity '+intensity+'/10':'',energy?'Energy '+energy:'',phase?phase+' check-in':''].filter(Boolean);
   const id=x._id||x._localId||'';
   return '<article class="history-record"><div class="history-record-main"><div class="history-mood-icon">'+icon+'</div><div class="history-record-content"><div class="history-record-title"><h3>'+esc(label)+'</h3><span class="history-record-date">'+esc(meta)+'</span></div><div class="history-record-chips">'+chips+'</div>'+(details.length?'<div class="history-record-details">'+details.map(d=>'<span>'+esc(d)+'</span>').join('<i>·</i>')+'</div>':'')+'</div></div><div class="history-score">'+(indicator>0?'<strong>'+indicator+'<small>/100</small></strong><span>Reflection score</span>':'<span class="history-no-score">No score</span>')+'<button type="button" class="record-delete-btn" data-delete-checkin="'+esc(id)+'" '+(!id?'disabled title="This record cannot be individually identified for removal"':'')+'>Remove</button></div></article>';
  }).join(''):'<div class="history-empty"><div class="history-empty-icon">⌕</div><h3>No check-ins found</h3><p>'+(rows.length?'Try a different search term or date range.':'Your saved check-ins will appear here. Start with a quick mood check-in to begin your wellness timeline.')+'</p></div>';
 };
 if(search)search.oninput=draw;if(period)period.onchange=draw;draw();
}
function history(){document.querySelector('[data-page="history"]')?.click();renderRecentHistory();}
function calendar(){const n=new Date(),days=new Date(n.getFullYear(),n.getMonth()+1,0).getDate(),offset=new Date(n.getFullYear(),n.getMonth(),1).getDay(),active=new Set(checkins.map(x=>dt(x).toDateString()));let c='';for(let i=0;i<offset;i++)c+='<div></div>';for(let d=1;d<=days;d++){const z=new Date(n.getFullYear(),n.getMonth(),d);c+='<div class="calendar-cell '+(active.has(z.toDateString())?'has-entry':'')+'">'+d+'</div>';}open('Stress calendar',n.toLocaleDateString('en',{month:'long',year:'numeric'}),'<div class="calendar-grid">'+['S','M','T','W','T','F','S'].map(x=>'<div class="calendar-cell">'+x+'</div>').join('')+c+'</div><div class="feature-result">A dot marks a day when you saved a check-in.</div>');}
const defaults=[['sleep','Sleep routine','Aim for a consistent wind-down'],['move','Movement','Add a little daily movement'],['pause','Mindful pause','Take 5 minutes for yourself']];
function goalTool(){const saved=read().goals||[];open('Goal tracking','Choose realistic wellbeing goals.',''+defaults.map(x=>'<label class="goal-row"><input type="checkbox" data-goal="'+x[0]+'" '+(saved.includes(x[0])?'checked':'')+'> <span><b>'+x[1]+'</b><br><small>'+x[2]+'</small></span></label>').join('')+'<div class="feature-actions"><button class="primary-btn" id="saveGoals">Save goals</button></div>');$('#saveGoals').onclick=()=>{const s=read();s.goals=$$('[data-goal]:checked').map(x=>x.dataset.goal);write(s);close();toast('Goals saved on this device.');};}
function reminders(){open('Smart reminders','Browser notifications work only while this app is open and permission is granted.','<form class="feature-form" id="remForm"><label>Daily reminder time<input name="time" type="time" value="'+esc(localStorage.getItem('mindmetric_reminder_time')||'20:00')+'"></label><label><input type="checkbox" name="enabled" '+(localStorage.getItem('mindmetric_reminder_enabled')==='true'?'checked':'')+'> Enable daily reminder</label><button class="primary-btn">Save reminder</button></form>');$('#remForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),enabled=d.get('enabled')==='on';if(enabled&&'Notification'in window&&Notification.permission==='default'&&await Notification.requestPermission()!=='granted')return toast('Notification permission was not granted.');localStorage.setItem('mindmetric_reminder_time',d.get('time'));localStorage.setItem('mindmetric_reminder_enabled',String(enabled));close();toast('Reminder settings saved.');};}
function report(){
 const now=new Date(),monthStart=new Date(now.getFullYear(),now.getMonth(),1),weekStart=new Date(now);weekStart.setDate(now.getDate()-6);weekStart.setHours(0,0,0,0);
 const valid=[...checkins].filter(x=>Number.isFinite(dt(x).getTime())).sort((a,b)=>dt(b)-dt(a));
 const month=valid.filter(x=>dt(x)>=monthStart),week=valid.filter(x=>dt(x)>=weekStart);
 const avgMonth=average(month.map(score)),avgWeek=average(week.map(score));
 const moodName=x=>x.moodLabel||mood[x.mood]||x.mood||'Not recorded';
 const moodCounts={};valid.forEach(x=>{const k=moodName(x).replace(/^\S+\s/,'');moodCounts[k]=(moodCounts[k]||0)+1;});
 const triggerCounts={};valid.forEach(x=>{const values=[...(Array.isArray(x.moodTriggers)?x.moodTriggers:[]),...(Array.isArray(x.triggers)?x.triggers:[])];values.forEach(t=>{const k=typeof t==='string'?t:(t.label||t.name||'');if(k)triggerCounts[k]=(triggerCounts[k]||0)+1;});});
 const sleepValues=valid.map(x=>Number(x.sleepHours)).filter(x=>Number.isFinite(x)&&x>0&&x<=24),avgSleep=average(sleepValues);
 const pct=(a,b)=>b?Math.round(a/b*100):0,periodStart=valid.length?dt(valid[valid.length-1]):now;
 const metric=(label,value,note)=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>';
 const barRows=Object.entries(moodCounts).sort((a,b)=>b[1]-a[1]).slice(0,7).map(([name,count])=>'<div class="bar-row"><span>'+esc(name)+'</span><div class="bar-track"><i style="width:'+pct(count,valid.length)+'%"></i></div><b>'+count+'</b></div>').join('');
 const triggerRows=Object.entries(triggerCounts).sort((a,b)=>b[1]-a[1]).slice(0,7).map(([name,count])=>'<div class="bar-row"><span>'+esc(name)+'</span><div class="bar-track"><i style="width:'+pct(count,valid.length)+'%"></i></div><b>'+count+'</b></div>').join('');
 const daily=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));d.setHours(0,0,0,0);const entries=valid.filter(x=>dt(x).toDateString()===d.toDateString());return{label:d.toLocaleDateString('en-IN',{weekday:'short'}),value:entries.length?average(entries.map(score)):null};});
 const max=Math.max(100,...daily.map(x=>x.value||0));
 const trendSvg='<svg viewBox="0 0 640 190" role="img" aria-label="Daily reflection score trend"><line x1="35" y1="145" x2="615" y2="145" stroke="#dce7df"/><line x1="35" y1="95" x2="615" y2="95" stroke="#edf2ee"/><line x1="35" y1="45" x2="615" y2="45" stroke="#edf2ee"/>'+daily.map((x,i)=>{const xx=55+i*88,yy=x.value===null?145:145-(x.value/max)*100;return(x.value===null?'':'<line x1="'+xx+'" y1="'+yy+'" x2="'+xx+'" y2="145" stroke="#d7e6da" stroke-width="18" stroke-linecap="round"/><circle cx="'+xx+'" cy="'+yy+'" r="5" fill="#2f7250"/><text x="'+xx+'" y="'+(yy-12)+'" text-anchor="middle" font-size="11" fill="#31543e">'+x.value+'</text>')+'<text x="'+xx+'" y="170" text-anchor="middle" font-size="11" fill="#718078">'+x.label+'</text>';}).join('')+'</svg>';
 const records=valid.slice(0,12).map(x=>'<tr><td>'+esc(dt(x).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}))+'</td><td>'+esc(moodName(x))+'</td><td>'+esc(score(x)+'/100')+'</td><td>'+esc(x.sleepHours?x.sleepHours+' hrs':'—')+'</td><td>'+esc(x.moodEnergy||x.energyLevel||'—')+'</td></tr>').join('');
 const empty='<p class="empty">No saved entries yet. Continue recording check-ins to build a fuller picture.</p>';
 const w=window.open('','_blank');if(!w){toast('Please allow pop-ups to create your report.');return;}
 const styles='@page{size:A4;margin:15mm 16mm 17mm}*{box-sizing:border-box}html{background:#e9eeeb}body{font:11px/1.55 Arial,Helvetica,sans-serif;color:#26362d;margin:0;background:#fff}.toolbar{position:sticky;top:0;z-index:4;background:#183d2d;color:#fff;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px}.toolbar b{font-size:12px;letter-spacing:.4px}.toolbar button{border:0;border-radius:7px;padding:10px 15px;font-weight:700;cursor:pointer;background:#d7edb5;color:#203b2b}.toolbar .clear{background:#fff;color:#355344}.sheet{max-width:850px;margin:24px auto;background:#fff;padding:42px 48px;box-shadow:0 10px 35px #1c39201a}.cover{min-height:245px;background:linear-gradient(125deg,#163c2c,#2d6849);color:white;border-radius:13px;padding:34px 38px;position:relative;overflow:hidden}.cover:after{content:"";position:absolute;width:260px;height:260px;border:1px solid #ffffff28;border-radius:50%;right:-70px;top:-95px;box-shadow:0 0 0 30px #ffffff0b,0 0 0 60px #ffffff08}.brand{font-size:11px;letter-spacing:3px;font-weight:bold;color:#d4e8d9;text-transform:uppercase}.cover h1{font-size:36px;line-height:1.08;letter-spacing:-1px;margin:38px 0 10px;max-width:480px}.cover p{font-size:13px;color:#dce9df;margin:0}.cover-meta{position:relative;z-index:1;border-top:1px solid #ffffff45;margin-top:27px;padding-top:13px;color:#e6f0e8;font-size:10px}.eyebrow{font-size:9px;letter-spacing:1.8px;color:#6c8b76;text-transform:uppercase;font-weight:bold}.section{margin:27px 0;break-inside:avoid}.section h2{font-size:16px;color:#204b35;margin:4px 0 12px;letter-spacing:-.2px}.intro{font-size:11px;color:#69786e;margin:0 0 13px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.metric{border:1px solid #dfe8e1;border-radius:9px;padding:13px 11px;background:#fbfdfb}.metric span,.metric small{display:block;color:#738078;font-size:9px}.metric strong{display:block;font-size:22px;line-height:1.2;margin:7px 0;color:#214e37}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:22px}.panel{border:1px solid #e2eae4;border-radius:10px;padding:15px}.panel h3{font-size:12px;color:#294d38;margin:0 0 13px}.bar-row{display:grid;grid-template-columns:105px 1fr 20px;gap:7px;align-items:center;margin:10px 0;font-size:9px}.bar-track{height:7px;border-radius:8px;background:#edf2ee;overflow:hidden}.bar-track i{display:block;height:100%;border-radius:8px;background:#4e8a63}.bar-row b{text-align:right;color:#42634e}svg{width:100%;height:auto;display:block}.chart-note{font-size:9px;color:#7a877e;margin-top:4px}table{width:100%;border-collapse:collapse;font-size:9px}thead{display:table-header-group}th{background:#eaf2ec;color:#345540;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.4px}td,th{padding:8px 7px;border-bottom:1px solid #e5ece6}tr{break-inside:avoid}.notice{background:#f3f7f3;border-left:3px solid #689477;padding:13px 15px;color:#52655a;border-radius:4px;font-size:10px}.signature-wrap{border:1px solid #dce6df;border-radius:10px;padding:16px;background:#fcfdfc}.signature-wrap label{display:block;font-size:10px;color:#53665a;font-weight:bold;margin-bottom:5px}.signature-wrap input{width:100%;border:1px solid #d6e0d8;border-radius:6px;padding:9px;font:12px Arial;margin-bottom:13px}.signature-canvas{display:block;width:100%;height:125px;border:1px dashed #9aafa0;border-radius:7px;background:repeating-linear-gradient(to bottom,#fff 0,#fff 39px,#edf2ee 40px,#fff 41px);touch-action:none;cursor:crosshair}.signature-hint{font-size:9px;color:#7b897f;margin:6px 0 0}.signature-image{display:none;max-width:280px;max-height:90px;object-fit:contain;object-position:left center}.sign-line{border-top:1px solid #87988b;margin-top:5px;padding-top:5px;font-size:9px;color:#6d7c71}.footer{border-top:1px solid #e0e8e2;margin-top:30px;padding-top:10px;color:#7a887e;font-size:8px;display:flex;justify-content:space-between}.empty{font-size:10px;color:#849087;font-style:italic}.page-break{break-before:page}.toolbar button:focus-visible,.signature-wrap input:focus-visible{outline:2px solid #a4c985;outline-offset:2px}@media(max-width:700px){.sheet{margin:0;padding:20px}.metrics{grid-template-columns:repeat(2,1fr)}.grid2{grid-template-columns:1fr}.cover{padding:25px}.cover h1{font-size:29px}}@media print{html,body{background:#fff}.toolbar{display:none}.sheet{max-width:none;margin:0;padding:0;box-shadow:none}.cover{-webkit-print-color-adjust:exact;print-color-adjust:exact;min-height:190px;padding:25px 30px}.cover h1{font-size:31px;margin:24px 0 8px}.section{margin:17px 0;break-inside:avoid}.metric{padding:9px}.metric strong{font-size:19px}.panel{padding:11px}.bar-row{margin:7px 0}.signature-wrap{padding:12px}.signature-canvas,.signature-hint,.signature-controls{display:none!important}.signature-image{display:block!important}.page-break{break-before:page}.footer{margin-top:16px}}';
 const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MindMetric | Wellness Progress Report</title><style>'+styles+'</style></head><body><div class="toolbar"><b>MindMetric · Report preview</b><div><button onclick="window.print()">Print / Save PDF</button> <button class="clear" onclick="window.close()">Close</button></div></div><main class="sheet"><header class="cover"><div class="brand">MINDMETRIC · PERSONAL WELLNESS</div><h1>Wellness Progress<br>Report</h1><p>A personal summary of your check-ins, mood and wellbeing patterns.</p><div class="cover-meta">REPORT GENERATED '+esc(now.toLocaleString('en-IN'))+' &nbsp; · &nbsp; PERIOD '+esc(periodStart.toLocaleDateString('en-IN'))+' – '+esc(now.toLocaleDateString('en-IN'))+'</div></header><section class="section"><div class="eyebrow">01 / At a glance</div><h2>Executive summary</h2><p class="intro">A snapshot based only on information saved in your MindMetric account or this browser.</p><div class="metrics">'+metric('Total check-ins',valid.length,'All available records')+metric('7-day average',avgWeek===null?'—':avgWeek+'/100',week.length+' records')+metric('This month',avgMonth===null?'—':avgMonth+'/100',month.length+' records')+metric('Average sleep',avgSleep===null?'—':avgSleep+' hrs',sleepValues.length+' sleep entries')+'</div><p class="intro" style="margin-top:13px">Most recent entry: '+(valid.length?esc(dt(valid[0]).toLocaleString('en-IN'))+' · '+esc(moodName(valid[0]))+' · reflection score '+esc(score(valid[0])+'/100'):'No check-ins recorded yet.')+'</p></section><section class="section"><div class="eyebrow">02 / Patterns</div><h2>Weekly reflection trend</h2><p class="intro">Daily average reflection scores for the last seven calendar days. Days without entries are left blank.</p><div class="panel">'+trendSvg+'<div class="chart-note">Reflection score is a self-reported indicator, not a clinical measurement.</div></div></section><section class="section page-break"><div class="grid2"><div class="panel"><div class="eyebrow">03 / Emotional wellbeing</div><h3>Mood distribution</h3>'+(barRows||empty)+'</div><div class="panel"><div class="eyebrow">04 / Self-reported context</div><h3>Reported stress triggers</h3>'+(triggerRows||empty)+'</div></div></section><section class="section"><div class="eyebrow">05 / Activity log</div><h2>Recent check-in history</h2><p class="intro">Up to 12 most recent saved check-ins are included.</p>'+(records?'<table><thead><tr><th>Date</th><th>Mood</th><th>Score</th><th>Sleep</th><th>Energy</th></tr></thead><tbody>'+records+'</tbody></table>':empty)+'</section><section class="section"><div class="eyebrow">06 / Interpretation</div><h2>Important information</h2><div class="notice">This report summarizes self-reported information entered into MindMetric. Reflection scores and pattern summaries are intended for personal awareness only; they are not medical measurements, diagnoses, or treatment recommendations. Missing information is not estimated. If you are concerned about your mental or physical health, speak with a qualified healthcare professional.</div></section><section class="section page-break"><div class="eyebrow">07 / Acknowledgement</div><h2>Personal review & signature</h2><p class="intro">Add your name and draw your signature below. Your signature is placed in the exported PDF when you print or save the report.</p><div class="signature-wrap"><label for="signerName">Name</label><input id="signerName" type="text" maxlength="80" placeholder="Enter your full name"><label>Draw signature</label><canvas id="signatureCanvas" class="signature-canvas" width="1000" height="250" aria-label="Draw your signature here"></canvas><p class="signature-hint">Use your mouse, touch screen or stylus to sign in the box. This signature is included in the PDF only; it is not an identity verification or legally certified e-signature.</p><div class="signature-controls"><button type="button" class="clear" id="clearSignature">Clear signature</button></div><img id="signatureImage" class="signature-image" alt="Drawn signature"><div class="sign-line">Signature</div></div></section><footer class="footer"><span>PRIVATE · PERSONAL WELLNESS RECORD</span><span>MindMetric · Generated '+esc(now.toLocaleDateString('en-IN'))+'</span></footer></main><script>(function(){const c=document.getElementById("signatureCanvas"),ctx=c.getContext("2d"),img=document.getElementById("signatureImage");let drawing=false,hasInk=false;ctx.strokeStyle="#183e2d";ctx.lineWidth=3.5;ctx.lineCap="round";ctx.lineJoin="round";function point(e){const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};}c.addEventListener("pointerdown",e=>{drawing=true;hasInk=true;c.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+0.1,p.y+0.1);ctx.stroke();});c.addEventListener("pointermove",e=>{if(!drawing)return;const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();});["pointerup","pointercancel","lostpointercapture"].forEach(k=>c.addEventListener(k,()=>{drawing=false;}));document.getElementById("clearSignature").addEventListener("click",()=>{ctx.clearRect(0,0,c.width,c.height);hasInk=false;img.removeAttribute("src");});window.addEventListener("beforeprint",()=>{if(hasInk)img.src=c.toDataURL("image/png");else img.removeAttribute("src");const name=document.getElementById("signerName");name.setAttribute("value",name.value);});})();<\/script></body></html>';
 w.document.open();w.document.write(html);w.document.close();w.focus();toast('Professional report opened. Add your signature, then choose Print / Save PDF.');
}
function privacy(){open('Privacy controls','Delete your saved wellness history. This does not delete your account.', '<div class="feature-result">This permanently removes check-ins, journal entries, game history, relaxation sessions and recorded in-app activity from your account or this browser. Your account and relaxation favorites remain.</div><div class="feature-actions"><button class="logout-button" id="deleteHistory">Delete my wellness history</button></div>');$('#deleteHistory').onclick=async()=>{if(!confirm('Delete all check-ins, journal entries, game history, relaxation sessions and recorded app activity? This cannot be undone.'))return;try{if(account())await request('/api/profile/data',{method:'DELETE'});const s=read();s.checkins=[];s.journals=[];s.activities=[];s.behaviorEvents=[];write(s);const relaxData=relaxRead();relaxData.sessions=[];relaxWrite(relaxData);checkins=[];journals=[];dashboard();renderJournal();renderRecentHistory();close();toast('Wellness history deleted.');}catch(e){toast(e.message);}};}
function renderAdvancedInsights(){
 const group=$('[data-group="analyze"]');if(!group)return;
 let host=$('#advancedInsightsDashboard');if(!host){host=document.createElement('section');host.id='advancedInsightsDashboard';host.className='detect-dashboard';group.insertBefore(host,group.querySelector('.toolkit-grid'));}
 if(!host.dataset.phase5Bound){
  host.dataset.phase5Bound='1';
  host.addEventListener('change',event=>{if(event.target.id==='mmAnalyticsRange')renderAdvancedInsights(Number(event.target.value));});
  host.addEventListener('click',event=>{
   const button=event.target.closest('#advancedInsightsRefresh,#mmExportAnalytics');if(!button)return;
   if(button.id==='advancedInsightsRefresh'){renderAdvancedInsights(Number($('#mmAnalyticsRange')?.value||30));return;}
   const rows=window.mmAnalyticsData?.dailyTrend||[];
   const csv=[['Date','Check-ins','Stress reflection index','Mood reflection signal'],...rows.map(x=>[x.date,x.count,x.stress??'',x.mood??''])].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='mindmetric-wellness-report.csv';link.click();URL.revokeObjectURL(url);
  });
 }
 const range=[7,30,90].includes(Number(arguments[0]))?Number(arguments[0]):30;
 const avg=values=>{const valid=values.filter(Number.isFinite);return valid.length?Math.round(valid.reduce((sum,x)=>sum+x,0)/valid.length):null;};
 const moodSignal=x=>({great:15,happy:15,excited:20,relaxed:18,calm:20,good:30,neutral:45,okay:50,confused:58,tired:62,low:72,sad:76,lonely:78,anxious:82,stressed:86,angry:88,rough:92}[String(x.moodLabel||x.mood||'').toLowerCase()]??null);
 const localAnalytics=()=>{
  const now=new Date(),from=new Date(now);from.setHours(0,0,0,0);from.setDate(from.getDate()-(range-1));
  const rows=checkins.filter(x=>dt(x)>=from&&dt(x)<=now);
  const previousFrom=new Date(from);previousFrom.setDate(previousFrom.getDate()-range);
  const previous=checkins.filter(x=>dt(x)>=previousFrom&&dt(x)<from);
  const stress=x=>Number.isFinite(x.weightedStressIndex)?x.weightedStressIndex:score(x);
  const daily=Array.from({length:range},(_,i)=>{const d=new Date(from);d.setDate(from.getDate()+i);const day=rows.filter(x=>dt(x).toDateString()===d.toDateString());return{date:d.toISOString().slice(0,10),count:day.length,stress:avg(day.map(stress)),mood:avg(day.map(moodSignal).filter(Number.isFinite))};});
  const sleepRows=rows.filter(x=>Number.isFinite(x.sleepHours)),short=sleepRows.filter(x=>x.sleepHours<7);
  const pairs=rows.filter(x=>Number.isFinite(x.sleepHours)&&Number.isFinite(stress(x))).map(x=>[x.sleepHours,stress(x)]);
  const pearson=p=>{if(p.length<3)return null;const mx=avg(p.map(x=>x[0])),my=avg(p.map(x=>x[1])),n=p.reduce((s,x)=>s+(x[0]-mx)*(x[1]-my),0),dx=Math.sqrt(p.reduce((s,x)=>s+(x[0]-mx)**2,0)),dy=Math.sqrt(p.reduce((s,x)=>s+(x[1]-my)**2,0));return dx&&dy?Number((n/(dx*dy)).toFixed(2)):null;};
  const triggers={};rows.forEach(x=>{if(x.mainStressor&&x.mainStressor!=='not-sure')triggers[x.mainStressor]=(triggers[x.mainStressor]||0)+1;(x.moodTriggers||[]).forEach(t=>triggers[t]=(triggers[t]||0)+1);});
  const topTriggers=Object.entries(triggers).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([trigger,count])=>({trigger,count}));
  const stressAvg=avg(rows.map(stress)),moodAvg=avg(rows.map(moodSignal).filter(Number.isFinite)),prevStress=avg(previous.map(stress)),prevMood=avg(previous.map(moodSignal).filter(Number.isFinite));
  const plan=[];
  if(short.length>=2)plan.push({title:'Protect a steadier sleep window',action:'Choose a realistic, consistent wind-down time and reduce stimulating screen use before bed.',reason:short.length+' of '+sleepRows.length+' recorded nights were under 7 hours.',priority:'high'});
  if(stressAvg!=null&&stressAvg>=60)plan.push({title:'Add a short daily reset',action:'Try 3–5 minutes of comfortable paced breathing or grounding, then choose one manageable next task.',reason:'Your average stress reflection indicator was '+stressAvg+'/100 across '+rows.length+' check-ins.',priority:'high'});
  if(topTriggers[0]?.count>=2)plan.push({title:'Make space for your recurring pressure point',action:'Break the most repeated pressure point into one small next step and schedule a brief pause around it.',reason:topTriggers[0].trigger+' appeared '+topTriggers[0].count+' times.',priority:'medium'});
  if(!plan.length)plan.push({title:'Build a useful check-in rhythm',action:'Record mood, stress and sleep a few times this week and choose one relaxation activity that feels comfortable.',reason:rows.length<3?'There are not enough recent check-ins to identify a reliable personal pattern.':'Your current records do not show a repeated signal that warrants a targeted plan.',priority:'low'});
  return{rangeDays:range,totals:{checkIns:rows.length,previousCheckIns:previous.length},averages:{stress:stressAvg,previousStress:prevStress,moodSignal:moodAvg,previousMoodSignal:prevMood,sleepHours:sleepRows.length?Number((sleepRows.reduce((s,x)=>s+x.sleepHours,0)/sleepRows.length).toFixed(1)):null,sleepQuality:avg(rows.map(x=>x.sleepQuality))},changes:{stressPoints:stressAvg==null||prevStress==null?null:stressAvg-prevStress,moodSignalPoints:moodAvg==null||prevMood==null?null:moodAvg-prevMood},dailyTrend:daily,moodDistribution:Object.entries(rows.reduce((a,x)=>{const m=x.moodLabel||x.mood||'unknown';a[m]=(a[m]||0)+1;return a;},{})).map(([mood,count])=>({mood,count})),sleep:{sampleSize:sleepRows.length,underSevenHours:short.length,underSevenPercent:sleepRows.length?Math.round(short.length/sleepRows.length*100):null,averageHours:sleepRows.length?Number((sleepRows.reduce((s,x)=>s+x.sleepHours,0)/sleepRows.length).toFixed(1)):null,averageQuality:avg(rows.map(x=>x.sleepQuality)),stressCorrelation:pearson(pairs),pairedRecords:pairs.length},topTriggers,personalizedPlan:plan,disclaimer:'These insights describe patterns in your self-reported records. They are reflection aids, not validated clinical scores. Associations do not establish cause.'};
 };
 const draw=data=>{
  window.mmAnalyticsData=data;
  const a=data.averages||{},sleep=data.sleep||{},change=data.changes||{},trend=data.dailyTrend||[];
  const changeLabel=(value,label)=>value==null?'Not enough comparison data':(value===0?'No change':(value>0?'+':'')+value+' points vs previous period')+' · '+label;
  const moodText=value=>value==null?'—':value<=35?'Mostly positive':value<=60?'Mixed / neutral':'More difficult mood entries';
  const stressBars=trend.map(day=>'<div class="mm-trend-column"><div class="mm-trend-bar stress" style="height:'+Math.max(3,day.stress==null?3:day.stress)+'%" title="'+day.date+': '+(day.stress==null?'No data':day.stress+'/100')+'"></div><small>'+new Date(day.date+'T12:00:00').toLocaleDateString('en',{month:'numeric',day:'numeric'})+'</small></div>').join('');
  const moodBars=trend.map(day=>'<div class="mm-trend-column"><div class="mm-trend-bar mood" style="height:'+Math.max(3,day.mood==null?3:day.mood)+'%" title="'+day.date+': '+(day.mood==null?'No data':day.mood+'/100')+'"></div><small>'+new Date(day.date+'T12:00:00').toLocaleDateString('en',{month:'numeric',day:'numeric'})+'</small></div>').join('');
  const plans=data.personalizedPlan||[];
  const planHtml=plans.map((item,index)=>'<article class="mm-plan-card"><div class="mm-plan-top"><span class="mm-plan-priority">'+esc(item.priority||'suggested')+'</span><span>PLAN '+(index+1)+'</span></div><h4>'+esc(item.title)+'</h4><p>'+esc(item.action)+'</p><div class="mm-plan-reason"><b>Why this is suggested</b><span>'+esc(item.reason)+'</span></div></article>').join('');
  const sleepText=sleep.sampleSize<2?'Add sleep duration to at least two check-ins to see a personal sleep pattern.':(sleep.underSevenPercent>=50?'Many recorded nights in this period were under 7 hours. Consider protecting a consistent wind-down window.':'Your recorded sleep duration is not frequently below 7 hours in this period.');
  host.innerHTML='<div class="detect-dashboard-head"><div><span class="detect-eyebrow">YOUR PERSONAL DATA REVIEW</span><h3>Analytics & wellness report</h3><p>Trends and practical reflections calculated from your saved check-ins.</p></div><div class="mm-analytics-controls"><label for="mmAnalyticsRange">REPORT PERIOD</label><select id="mmAnalyticsRange"><option value="7" '+(range===7?'selected':'')+'>Last 7 days</option><option value="30" '+(range===30?'selected':'')+'>Last 30 days</option><option value="90" '+(range===90?'selected':'')+'>Last 90 days</option></select><button type="button" class="detect-refresh" id="advancedInsightsRefresh">↻ Refresh</button><button type="button" class="detect-refresh" id="mmExportAnalytics">↓ Export CSV</button></div></div><div class="detect-metrics"><article><small>AVERAGE STRESS INDEX</small><strong>'+(a.stress==null?'—':a.stress+'/100')+'</strong><p>'+esc(changeLabel(change.stressPoints,'stress'))+'</p></article><article><small>MOOD REFLECTION</small><strong>'+esc(moodText(a.moodSignal))+'</strong><p>'+esc(changeLabel(change.moodSignalPoints,'mood signal'))+'</p></article><article><small>CHECK-INS</small><strong>'+data.totals.checkIns+'</strong><p>'+data.totals.previousCheckIns+' in the previous period</p></article><article><small>AVERAGE SLEEP</small><strong>'+(a.sleepHours==null?'—':a.sleepHours+' h')+'</strong><p>'+(sleep.underSevenPercent==null?'No sleep duration data':sleep.underSevenPercent+'% of recorded nights under 7 hours')+'</p></article></div><div class="mm-analytics-grid"><article class="detect-panel"><div class="detect-panel-head"><h4>Stress trend</h4><span>Higher bars = higher self-reported stress reflection index</span></div><div class="mm-trend-chart">'+stressBars+'</div></article><article class="detect-panel"><div class="detect-panel-head"><h4>Mood trend</h4><span>Higher bars = more difficult mood signals; based on selected mood labels</span></div><div class="mm-trend-chart">'+moodBars+'</div><p class="detect-empty">Mood is translated to a simple reflection signal for trend viewing; it is not a clinical mood score.</p></article><article class="detect-panel"><div class="detect-panel-head"><h4>Sleep insights</h4><span>Based on '+sleep.sampleSize+' check-ins with sleep duration</span></div><div class="mm-sleep-metrics"><div><small>AVERAGE HOURS</small><b>'+(sleep.averageHours==null?'—':sleep.averageHours+' h')+'</b></div><div><small>UNDER 7 HOURS</small><b>'+(sleep.underSevenPercent==null?'—':sleep.underSevenPercent+'%')+'</b></div><div><small>AVG. SLEEP QUALITY</small><b>'+(sleep.averageQuality==null?'—':sleep.averageQuality+'/5')+'</b></div></div><p class="detect-empty">'+esc(sleepText)+'</p><p class="detect-empty">'+(sleep.stressCorrelation==null?'At least 3 paired sleep/stress check-ins are needed to estimate their association.':'Sleep and stress correlation: '+sleep.stressCorrelation+'. This is an association, not evidence that one causes the other.')+'</p></article><article class="detect-panel"><div class="detect-panel-head"><h4>Mood distribution</h4><span>Recorded mood labels in this period</span></div>'+(data.moodDistribution?.length?data.moodDistribution.slice(0,7).map(item=>'<div class="detect-rank"><span>'+esc(item.mood)+'</span><b>'+item.count+'×</b></div>').join(''):'<p class="detect-empty">No mood records in this period yet.</p>')+'</article><article class="detect-panel"><div class="detect-panel-head"><h4>Recurring pressure points</h4><span>Repeated user-selected triggers</span></div>'+(data.topTriggers?.length?data.topTriggers.map(item=>'<div class="detect-rank"><span>'+esc(item.trigger)+'</span><b>'+item.count+'×</b></div>').join(''):'<p class="detect-empty">No repeated pressure point is visible yet.</p>')+'</article></div><section class="mm-wellness-plan"><div class="detect-dashboard-head"><div><span class="detect-eyebrow">SMALL STEPS, GROUNDED IN YOUR DATA</span><h3>Your personalized wellness plan</h3><p>Each suggestion includes the specific check-in pattern that led to it. You can choose what feels useful.</p></div></div><div class="mm-plan-grid">'+planHtml+'</div></section><p class="detect-disclaimer">'+esc(data.disclaimer||'These summaries are based on self-reported information and are not a diagnosis or substitute for professional care.')+'</p>';
 };
 host.innerHTML='<div class="mm-state" data-state="info">Loading your '+range+'-day wellness report…</div>';
 if(account())request('/api/insights/analytics?range='+range).then(draw).catch(error=>{draw(localAnalytics());syncNotice('[data-group="analyze"]','The latest account analytics could not be loaded. Showing available on-device check-ins instead.');});
 else draw(localAnalytics());
}
function renderDetectDashboard(){
 const group=$('[data-group="detect"]');if(!group)return;
 let host=$('#detectInsightsDashboard');
 if(!host){host=document.createElement('section');host.id='detectInsightsDashboard';host.className='detect-dashboard';group.insertBefore(host,group.firstElementChild);}
 const rows=[...checkins].filter(x=>dt(x).toString()!=='Invalid Date').sort((a,b)=>dt(b)-dt(a));
 const latest=rows[0],count=rows.length,avgScore=average(rows.slice(0,7).map(score)),weightedAverage=average(rows.slice(0,7).map(x=>x.weightedStressIndex).filter(Number.isFinite));
 const enough=count>=3;
 const categories=new Set();
 if(rows.some(x=>x.mood||x.stressIntensity!=null||x.reflectionScore!=null))categories.add('reflection');
 if(rows.some(x=>x.sleepHours!=null||x.sleepQuality!=null))categories.add('sleep');
 if(rows.some(x=>x.activityMinutes!=null||x.screenTimeMinutes!=null||x.hydrationMl!=null||x.workLifeBalance!=null))categories.add('lifestyle');
 const sleepRows=rows.filter(x=>x.sleepHours!=null||x.sleepQuality!=null);
 const lifeRows=rows.filter(x=>x.activityMinutes!=null||x.screenTimeMinutes!=null||x.hydrationMl!=null||x.workLifeBalance!=null);
 const enoughWellness=enough&&categories.size>=2;
 const wellnessParts=[];
 if(enough&&rows.some(x=>x.reflectionScore!=null))wellnessParts.push(100-average(rows.slice(0,7).map(x=>Math.max(0,Math.min(100,score(x))))));
 if(sleepRows.length>=2){const vals=sleepRows.slice(0,7).map(x=>{let v=100;if(x.sleepHours!=null)v-=Math.max(0,7-Number(x.sleepHours))*10;if(x.sleepQuality!=null)v-=(Number(x.sleepQuality)-1)*12;return Math.max(0,Math.min(100,v));});wellnessParts.push(average(vals));}
 if(lifeRows.length>=2){const vals=lifeRows.slice(0,7).map(x=>{let parts=[];if(x.activityMinutes!=null)parts.push(Math.min(100,Number(x.activityMinutes)/30*50));if(x.hydrationMl!=null)parts.push(Math.min(100,Number(x.hydrationMl)/2000*100));if(x.workLifeBalance!=null)parts.push(Number(x.workLifeBalance)*20);if(x.dailyRoutine!=null)parts.push(Number(x.dailyRoutine)*20);if(x.screenTimeMinutes!=null)parts.push(Math.max(0,100-(Number(x.screenTimeMinutes)/60-3)*8));return parts.length?average(parts):null;}).filter(x=>x!=null);if(vals.length>=2)wellnessParts.push(average(vals));}
 const wellness=enoughWellness&&wellnessParts.length>=2?average(wellnessParts):null;
 const triggerCounts={};rows.forEach(x=>{(x.moodTriggers||[]).forEach(t=>triggerCounts[t]=(triggerCounts[t]||0)+1);const t=x.mainStressor;if(t&&t!=='not-sure')triggerCounts[stressor[t]||t]=(triggerCounts[stressor[t]||t]||0)+1;});
 const triggers=Object.entries(triggerCounts).filter(x=>x[1]>=2).sort((a,b)=>b[1]-a[1]).slice(0,4);
 const moodCounts={};rows.forEach(x=>{const m=x.moodLabel||x.mood;if(m)moodCounts[m]=(moodCounts[m]||0)+1;});
 const patterns=Object.entries(moodCounts).sort((a,b)=>b[1]-a[1]);
 const energyLevels=['Low','Medium','High'];
 const matrixMoods=[...new Set(rows.map(x=>x.moodLabel||x.mood).filter(Boolean))].slice(0,6);
 const moodEnergyMatrix='<article class="detect-panel"><div class="detect-panel-head"><h4>Mood + Energy Matrix</h4><span>Cross-reference of saved mood and energy check-ins</span></div>'+(rows.filter(x=>x.moodEnergy).length?'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="text-align:left;padding:8px">Mood</th>'+energyLevels.map(e=>'<th style="padding:8px">'+e+'</th>').join('')+'</tr></thead><tbody>'+matrixMoods.map(m=>'<tr><th style="text-align:left;padding:8px;border-top:1px solid var(--line)">'+esc(mood[m]||m)+'</th>'+energyLevels.map(e=>'<td style="text-align:center;padding:8px;border-top:1px solid var(--line)">'+rows.filter(x=>(x.moodLabel||x.mood)===m&&x.moodEnergy===e).length+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="detect-empty">Record mood and energy together to populate this matrix. No values are estimated.</p>')+'</article>';

 const now=new Date(),week=rows.filter(x=>now-dt(x)<=7*86400000),month=rows.filter(x=>dt(x).getMonth()===now.getMonth()&&dt(x).getFullYear()===now.getFullYear());
 const weekBars=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const vals=rows.filter(x=>dt(x).toDateString()===d.toDateString());const v=vals.length?average(vals.map(x=>100-Math.max(0,Math.min(100,score(x))))):0;return '<div class="detect-bar-col"><div class="detect-bar" style="height:'+Math.max(3,v)+'%"></div><small>'+d.toLocaleDateString('en',{weekday:'short'})+'</small></div>';}).join('');
 const tips=[];if(latest){if(latest.sleepHours!=null&&latest.sleepHours<7)tips.push('Your latest sleep entry is under 7 hours. Try a consistent wind-down and review your energy tomorrow.');if(latest.workloadLevel>=4||latest.stressIntensity>=7)tips.push('Your latest reflection shows a high-pressure moment. Break one task into a 10-minute first step and take a short pause.');if(latest.activityMinutes!=null&&latest.activityMinutes<20)tips.push('Consider a gentle 10–15 minute walk or stretch break if it feels comfortable.');if(latest.screenTimeMinutes>=480)tips.push('Your recorded screen time is high. Try a brief screen-free break between tasks.');}
 if(triggers[0])tips.push('You have reported '+triggers[0][0]+' most often. Notice when it appears and identify one small support or boundary.');
 if(!tips.length&&count)tips.push('Keep recording a few details consistently. Small, repeatable habits make your personal trends more useful.');
 const history=rows.slice(0,5).map((x,i)=>'<button type="button" class="detect-history-row" data-detect-history="'+i+'"><span><b>'+esc(mood[x.moodLabel||x.mood]||x.moodLabel||x.mood||'Reflection')+'</b><small>'+dt(x).toLocaleString()+'</small></span><strong>'+score(x)+'/100</strong><span aria-hidden="true">›</span></button>').join('');
 host.innerHTML='<div class="detect-dashboard-head"><div><span class="detect-eyebrow">YOUR PERSONAL WELLNESS SNAPSHOT</span><h3>Detect & check-in dashboard</h3><p>One place to review your reflections, sleep, habits and emerging patterns.</p></div><button type="button" class="detect-refresh" id="detectRefresh">↻ Refresh</button></div>'+
 '<div class="detect-metrics"><article><small>WEIGHTED STRESS INDEX</small><strong>'+(weightedAverage==null?'—':weightedAverage+'/100')+'</strong><p>Latest 7 saved entries · reflection only</p></article><article><small>WELLNESS SCORE</small><strong>'+(wellness==null?'—':wellness+'/100')+'</strong><p>'+(wellness==null?'Need 3+ records across 2 areas':'Reflective indicator · not a diagnosis')+'</p></article><article><small>RECORDED CHECK-INS</small><strong>'+count+'</strong><p>'+week.length+' in the last 7 days</p></article><article><small>AVERAGE REFLECTION</small><strong>'+(avgScore==null?'—':avgScore+'/100')+'</strong><p>Latest 7 saved entries</p></article><article><small>THIS MONTH</small><strong>'+month.length+'</strong><p>Saved assessments</p></article></div>'+
 '<div class="detect-panels"><article class="detect-panel"><div class="detect-panel-head"><h4>7-day reflection trend</h4><span>Higher bars = lower stress reflection score</span></div><div class="detect-chart" role="img" aria-label="Seven day reflection trend">'+weekBars+'</div></article><article class="detect-panel"><div class="detect-panel-head"><h4>Emotional patterns</h4><span>Based on repeated self-reports</span></div>'+(count<3?'<p class="detect-empty">Record at least 3 check-ins to identify recurring mood patterns. No pattern is inferred yet.</p>':patterns.length?patterns.slice(0,3).map(x=>'<div class="detect-rank"><span>'+esc(mood[x[0]]||x[0])+'</span><b>'+x[1]+'×</b></div>').join(''):'<p class="detect-empty">Not enough mood information yet.</p>')+'</article>'+moodEnergyMatrix+
 '<article class="detect-panel"><div class="detect-panel-head"><h4>Frequently reported triggers</h4><span>Self-reported causes</span></div>'+(triggers.length?triggers.map(x=>'<div class="detect-rank"><span>'+esc(x[0])+'</span><b>'+x[1]+'×</b></div>').join(''):'<p class="detect-empty">No triggers recorded yet. Add them during a mood or stress check-in.</p>')+'</article><article class="detect-panel"><div class="detect-panel-head"><h4>Personalized next steps</h4><span>Based on available entries</span></div>'+(count?'<ul class="detect-tips">'+tips.slice(0,4).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="detect-empty">Complete a check-in to receive relevant suggestions.</p>')+'</article></div>'+
 '<article class="detect-panel"><div class="detect-panel-head"><h4>Advanced sleep pattern</h4><span>Based on your saved sleep entries</span></div>'+(sleepRows.length?(()=>{const recentSleep=sleepRows.slice(0,7),durations=recentSleep.map(x=>Number(x.sleepHours)).filter(Number.isFinite),qualities=recentSleep.map(x=>Number(x.sleepQuality)).filter(Number.isFinite),bedtimes=recentSleep.map(x=>x.bedtime).filter(Boolean).map(t=>Number(t.slice(0,2))*60+Number(t.slice(3,5)));const avgClock=values=>{if(!values.length)return null;const angles=values.map(v=>v/1440*2*Math.PI),sin=angles.reduce((a,b)=>a+Math.sin(b),0),cos=angles.reduce((a,b)=>a+Math.cos(b),0);return Math.round(((Math.atan2(sin,cos)/(2*Math.PI)+1)%1)*1440)%1440;};const avgBed=avgClock(bedtimes),wakeTimes=recentSleep.map(x=>x.wakeTime).filter(Boolean).map(t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))),avgWake=avgClock(wakeTimes);const sleepPairs=recentSleep.filter(x=>Number.isFinite(x.sleepHours)).map(x=>({sleepHours:Number(x.sleepHours),weightedStressIndex:Number.isFinite(x.weightedStressIndex)?x.weightedStressIndex:score(x)}));const corr=(pairs)=>{if(pairs.length<3)return null;const mx=pairs.reduce((s,x)=>s+x.sleepHours,0)/pairs.length,my=pairs.reduce((s,x)=>s+x.weightedStressIndex,0)/pairs.length;const n=pairs.reduce((s,x)=>s+(x.sleepHours-mx)*(x.weightedStressIndex-my),0),dx=Math.sqrt(pairs.reduce((s,x)=>s+(x.sleepHours-mx)**2,0)),dy=Math.sqrt(pairs.reduce((s,x)=>s+(x.weightedStressIndex-my)**2,0));return dx&&dy?n/(dx*dy):null;};const r=corr(sleepPairs);return '<div class="detect-rank"><span>Average duration</span><b>'+(average(durations)??'—')+' h</b></div><div class="detect-rank"><span>Average quality</span><b>'+(average(qualities)??'—')+'/5</b></div><div class="detect-rank"><span>Average bedtime</span><b>'+(avgBed==null?'Not recorded':String(Math.floor(avgBed/60)).padStart(2,'0')+':'+String(avgBed%60).padStart(2,'0'))+'</b></div><div class="detect-rank"><span>Average wake-up</span><b>'+(avgWake==null?'Not recorded':String(Math.floor(avgWake/60)).padStart(2,'0')+':'+String(avgWake%60).padStart(2,'0'))+'</b></div><div class="detect-rank"><span>Sleep-stress correlation</span><b>'+(r==null?'Need 3 paired entries':r.toFixed(2))+'</b></div><p class="detect-empty">'+(durations.length>=3?'Compare these values over time; correlation does not establish cause.':'Add at least 3 sleep and stress entries for a more useful pattern comparison.')+'</p>';})():'<p class="detect-empty">Add sleep duration, quality and times to build a sleep pattern.</p>')+'</article><article class="detect-panel"><div class="detect-panel-head"><h4>Lifestyle snapshot</h4><span>Latest recorded habits</span></div>'+(lifeRows.length?'<div class="detect-rank"><span>Activity</span><b>'+(latest?.activityMinutes==null?'—':latest.activityMinutes+' min')+'</b></div><div class="detect-rank"><span>Screen time</span><b>'+(latest?.screenTimeMinutes==null?'—':latest.screenTimeMinutes+' min')+'</b></div><div class="detect-rank"><span>Hydration</span><b>'+(latest?.hydrationMl==null?'—':latest.hydrationMl+' ml')+'</b></div><div class="detect-rank"><span>Work-life balance</span><b>'+(latest?.workLifeBalance==null?'—':latest.workLifeBalance+'/5')+'</b></div>':'<p class="detect-empty">Record activity, screen time and hydration to see your lifestyle snapshot.</p>')+'</article>'+'<article class="detect-panel detect-history"><div class="detect-panel-head"><h4>Previous assessments</h4><span>Open a record to revisit its details</span></div>'+(history||'<p class="detect-empty">Your saved assessments will appear here.</p>')+'</article><p class="detect-disclaimer">MindMetric provides self-reflection summaries, not medical diagnoses or validated clinical assessments. Scores are shown only when enough information is available.</p>';
 $('#detectRefresh')?.addEventListener('click',async()=>{await refresh();toast('Wellness snapshot refreshed.');});
 host.querySelectorAll('[data-detect-history]').forEach(b=>b.addEventListener('click',()=>{const x=rows[Number(b.dataset.detectHistory)];if(!x)return;const fields=[['Mood',mood[x.moodLabel||x.mood]||x.mood],['Reflection indicator',score(x)+'/100'],['Stress intensity',x.stressIntensity==null?'Not recorded':x.stressIntensity+'/10'],['Sleep duration',x.sleepHours==null?'Not recorded':x.sleepHours+' hours'],['Bedtime',x.bedtime||'Not recorded'],['Wake-up time',x.wakeTime||'Not recorded'],['Activity',x.activityMinutes==null?'Not recorded':x.activityMinutes+' min'],['Screen time',x.screenTimeMinutes==null?'Not recorded':x.screenTimeMinutes+' min'],['Hydration',x.hydrationMl==null?'Not recorded':x.hydrationMl+' ml'],['Work-life balance',x.workLifeBalance==null?'Not recorded':x.workLifeBalance+'/5'],['Triggers',(x.moodTriggers||[]).join(', ')||stressor[x.mainStressor]||'Not recorded']];open('Previous assessment','Saved '+dt(x).toLocaleString(),'<div class="feature-result">'+fields.map(a=>'<p><b>'+esc(a[0])+':</b> '+esc(a[1])+'</p>').join('')+'<p><b>Note:</b> '+esc(x.note||x.thoughtText||'No note added.')+'</p></div>');}));
}
function pss4Tool(){
 const questions=[
  'In the last month, how often have you felt unable to control the important things in your life?',
  'In the last month, how often have you felt confident about your ability to handle personal problems?',
  'In the last month, how often have you felt that things were going your way?',
  'In the last month, how often have you felt difficulties were piling up so high that you could not overcome them?'
 ];
 const options=['Never','Almost never','Sometimes','Fairly often','Very often'];
 open('PSS-4 stress reflection','Four short questions about the last month. This is a screening-style reflection, not a diagnosis.','<form class="feature-form" id="pss4Form">'+questions.map((q,i)=>'<fieldset class="feature-form"><legend><b>'+(i+1)+'. '+esc(q)+'</b></legend>'+options.map((o,n)=>'<label><input type="radio" name="pss'+i+'" value="'+n+'" '+(n===0?'':'')+' required> '+o+'</label>').join('')+'</fieldset>').join('')+'<div class="feature-actions"><button class="primary-btn">Save PSS-4 reflection</button></div></form><p class="feature-result">PSS-4 score range: 0–16. Items 2 and 3 are reverse-scored. The result is for personal reflection only.</p>');
 $('#pss4Form').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),answers=[0,1,2,3].map(i=>Number(d.get('pss'+i)));if(answers.some(x=>!Number.isInteger(x)||x<0||x>4))return toast('Please answer all four questions.');const total=answers[0]+(4-answers[1])+(4-answers[2])+answers[3];try{const saved=await saveCheckin(payload(checkins[0]?.mood||'okay',{pss4Answers:answers,stressIntensity:Math.max(1,Math.min(10,Math.round(total/16*9)+1))}));dashboard();renderDetectDashboard();open('PSS-4 reflection saved','Your answers are stored with your account check-in.','<div class="feature-result"><strong style="font-size:32px">'+total+'/16</strong><p>Four-item perceived-stress reflection. This is not a clinical diagnosis or standalone medical interpretation.</p><p>'+esc(recommendation(saved))+'</p></div>');}catch(error){toast(error.message||'Could not save PSS-4 answers.');}};
}
const tools={assessment:()=>{if(window.MindMetricMultiAssessment?.start)window.MindMetricMultiAssessment.start();else{close();$('#startCheckin').click();}},pss4:pss4Tool,quick,mood:moodTool,sleep:sleepTool,lifestyle:lifeTool,score:toolScore,reasons:toolReasons,emotion:toolEmotion,patterns:toolPatterns,insights:toolPatterns,tips,recommend:tips,meditation:()=>timerTool('Meditation','A short mindful pause.',180,['Notice your breath.','Relax your shoulders.','Let thoughts pass gently.','Notice a sound around you.']),breathing,music,mindfulness:()=>open('Mindfulness grounding','Try the 5–4–3–2–1 senses exercise.','<div class="feature-result"><ol><li>Name 5 things you see.</li><li>Notice 4 things you feel.</li><li>Listen for 3 sounds.</li><li>Notice 2 smells.</li><li>Notice 1 taste or slow breath.</li></ol></div>'),motivation,assistant,journal:journalPage,history,calendar,goals:goalTool,reminders,report,privacy};
document.addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(b&&tools[b.dataset.tool])tools[b.dataset.tool]();});
const toolkitHome=$('#toolkitHome'),toolkitSubpageNav=$('#toolkitSubpageNav'),toolkitBreadcrumb=$('#toolkitBreadcrumb');
const toolkitNames={detect:'DETECT & CHECK-IN',analyze:'ANALYZE & INSIGHTS',relax:'RELAX & RESET',assistant:'ASSISTANT & JOURNAL',track:'TRACK & PROCESS'};
function setToolkitSection(section='all',persist=true){
 const valid=Object.prototype.hasOwnProperty.call(toolkitNames,section)?section:'all';
 const isHome=valid==='all';
 if(toolkitHome){toolkitHome.hidden=!isHome;toolkitHome.setAttribute('aria-hidden',isHome?'false':'true');}
 if(toolkitSubpageNav){toolkitSubpageNav.hidden=isHome;toolkitSubpageNav.setAttribute('aria-hidden',isHome?'true':'false');}
 $$('[data-group]').forEach(group=>{
  const active=!isHome&&group.dataset.group===valid;
  group.hidden=!active;
  group.setAttribute('aria-hidden',active?'false':'true');
  group.inert=!active;
 });
 if(toolkitBreadcrumb)toolkitBreadcrumb.textContent=toolkitNames[valid]||'WELLNESS TOOLKIT';
 if(persist){if(isHome)sessionStorage.removeItem('mindmetric_toolkit_section');else sessionStorage.setItem('mindmetric_toolkit_section',valid);}
 if(valid==='relax')relaxToolkit();if(valid==='analyze')renderAdvancedInsights();
 if(!isHome){const page=$('#page-toolkit');if(page)page.scrollTop=0;window.scrollTo({top:0,behavior:'auto'});}
}
window.mindmetricOpenToolkitSection=setToolkitSection;
document.addEventListener('click',e=>{const card=e.target.closest('[data-open-toolkit-section]');if(card)setToolkitSection(card.dataset.openToolkitSection);});
$('#toolkitBackHome')?.addEventListener('click',()=>setToolkitSection('all'));
$$('[data-page="toolkit"]').forEach(b=>b.addEventListener('click',()=>setToolkitSection('all')));
setToolkitSection(sessionStorage.getItem('mindmetric_toolkit_section')||'all',false);
relaxToolkit();
function cognitiveDistortions(text){
 const t=String(text||'').toLowerCase(),found=[];
 if(/\b(always|never|every time|nothing ever)\b/.test(t))found.push('All-or-nothing wording');
 if(/\b(everyone|nobody|no one|everyone else)\b/.test(t))found.push('Overgeneralization wording');
 if(/\b(should|must|have to|supposed to)\b/.test(t))found.push('Should / must statements');
 if(/\b(disaster|catastrophe|ruined|worst possible|can't handle)\b/.test(t))found.push('Catastrophic wording');
 if(/\b(they think|everyone thinks|they must think|i know they)\b/.test(t))found.push('Possible mind-reading assumption');
 return found;
}
function journalSentiment(text){
 const words=(String(text||'').toLowerCase().match(/[a-z']+/g)||[]);
 const negative=['sad','anxious','anxiety','worried','worry','angry','stress','stressed','overwhelmed','hopeless','lonely','tired','exhausted','afraid','panic','frustrated','upset','fear'];
 const positive=['happy','grateful','excited','proud','hopeful','peaceful','calm','good','joy','confident','relieved','content'];
 const count=list=>words.reduce((n,w)=>n+(list.includes(w)?1:0),0);
 const neg=count(negative),pos=count(positive),first=words.filter(w=>['i','me','my','mine','myself'].includes(w)).length;
 return {negative:neg,positive:pos,first,rate:words.length?Math.round(neg/words.length*100):0,label:neg>pos?'More negative terms':pos>neg?'More positive terms':'Mixed / neutral wording'};
}
function renderJournal(){
 const host=$('#journalHistory');if(!host)return;
 if(!journals.length){host.innerHTML='<div class="empty-state"><div class="empty-icon">✎</div><h3>Your space is ready</h3><p>Your saved reflections will appear here.</p></div>';return;}
 const ordered=[...journals].sort((a,b)=>dt(b)-dt(a));
 const signals=ordered.map(x=>journalSentiment(x.body));
 const recent=signals.slice(0,5),older=signals.slice(5,10);
 const avg=a=>a.length?Math.round(a.reduce((s,x)=>s+x.rate,0)/a.length):null;
 const recentRate=avg(recent),olderRate=avg(older);
 const delta=recentRate==null||olderRate==null?null:recentRate-olderRate;
 host.innerHTML='';
 const summary=document.createElement('section');summary.className='panel';summary.style.marginBottom='12px';
 const trend=delta==null?'Save at least 6 entries to compare recent and earlier writing.':delta>0?'Negative-word rate is higher in your 5 most recent entries.':delta<0?'Negative-word rate is lower in your 5 most recent entries.':'Negative-word rate is similar across both groups.';
 summary.innerHTML='<h3 style="margin:0 0 8px">Journal pattern reflection</h3><p style="font-size:12px;color:var(--muted);line-height:1.6">Recent negative-word rate: <b>'+(recentRate==null?'—':recentRate+'%')+'</b> · First-person words in recent entries: <b>'+recent.reduce((n,x)=>n+x.first,0)+'</b></p><p style="font-size:12px;color:var(--muted);line-height:1.6">'+esc(trend)+'</p><small>Simple word-count signals only. Thought-pattern flags are prompts for reflection, not a diagnosis or proof that a thought is distorted. Context, sarcasm and meaning may be missed.</small>';
 host.append(summary);
 ordered.slice(0,30).forEach(x=>{
  const s=journalSentiment(x.body),distortions=cognitiveDistortions(x.body),c=document.createElement('article');c.className='panel';c.style.marginBottom='10px';
  const d=document.createElement('div');d.className='date';d.textContent=dt(x).toLocaleString();
  const p=document.createElement('p');p.style.cssText='font-size:12px;line-height:1.7;white-space:pre-wrap';p.textContent=x.body;
  const small=document.createElement('small');small.textContent='Themes: '+emotion(x.body)+' · '+s.label+' · negative terms '+s.negative+' · first-person words '+s.first+' · thought patterns: '+(distortions.length?distortions.join(', '):'none detected');
  const remove=document.createElement('button');remove.type='button';remove.className='record-delete-btn';remove.textContent='Remove entry';remove.dataset.deleteJournal=String(x._id||x.id||x.date||'');
  c.append(d,p,small,remove);host.append(c);
 });
}
document.addEventListener('click',async e=>{if(!e.target.closest('#saveJournal'))return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();const field=$('#journalText'),body=field.value.trim();if(!body)return toast('Add a thought before saving.');try{let x={body,date:new Date().toISOString()};if(account()){const d=await request('/api/journal',{method:'POST',body:JSON.stringify({body,prompt:'Daily reflection'})});x=d.entry;}else{const s=read();s.journals.unshift(x);s.journals=s.journals.slice(0,100);write(s);}journals.unshift(x);trackActivity('Journal reflection saved');field.value='';renderJournal();toast('Reflection saved.');}catch(err){toast(err.message);}},true);
let lastReminder='';setInterval(()=>{if(localStorage.getItem('mindmetric_reminder_enabled')!=='true'||!('Notification'in window)||Notification.permission!=='granted')return;const t=localStorage.getItem('mindmetric_reminder_time')||'20:00',n=new Date(),k=n.toDateString()+t;if(n.getHours()===+t.slice(0,2)&&n.getMinutes()===+t.slice(3,5)&&lastReminder!==k){lastReminder=k;new Notification('A gentle MindMetric reminder',{body:'Take a moment to check in with yourself.'});}},30000);
const pc=$('#page-profile .profile-layout>div:last-child');if(pc&&!$('#privacyTool')){const sec=document.createElement('section');sec.className='profile-card';sec.id='privacyTool';sec.innerHTML='<h3>Privacy controls</h3><p>Delete your check-ins and journal reflections, or permanently delete your account.</p><button class="logout-button" type="button" id="deleteWellnessData">Delete my wellness history</button><button class="logout-button" style="margin-top:8px" type="button" id="deleteMindMetricAccount">Permanently delete my account</button>';pc.append(sec);$('#deleteWellnessData').onclick=()=>privacy();
$('#deleteMindMetricAccount')?.addEventListener('click',async()=>{const answer=prompt('This permanently deletes your MindMetric account and its wellness data. Type DELETE to continue.');if(answer!=='DELETE')return;try{if(account())await request('/api/profile/account',{method:'DELETE'});localStorage.removeItem(KEY);localStorage.removeItem('mindmetric_relax_v1');localStorage.removeItem('mindmetric_bubble_pop_progress_v1');sessionStorage.removeItem('mindmetric_journal_entries');sessionStorage.removeItem('mindmetric_mode');sessionStorage.removeItem('mindmetric_user');location.reload();}catch(error){toast(error.message);}});}
window.addEventListener('mindmetric:session',()=>{behaviorSessionRecorded=false;recordBehaviorSession();refresh();});
window.openMindMetricRecentHistory=history;document.querySelectorAll('[data-page="history"]').forEach(button=>button.addEventListener("click",()=>{requestAnimationFrame(renderRecentHistory);}));
document.getElementById("sidebarRecentHistory")?.addEventListener("click",()=>{window.openMindMetricRecentHistory();});$$('[data-page="toolkit"],[data-page="insights"]').forEach(b=>b.addEventListener('click',refresh));$('#downloadReport')?.addEventListener('click',report);$('#reportExportButton')?.addEventListener('click',report);
recordBehaviorSession();
refresh();
})();