(()=>{
'use strict';
const host=()=>document.getElementById('gzApp');
const games=[
{id:'bubble-pop',name:'Bubble Pop',icon:'🫧',desc:'Pop floating bubbles and let the little bursts clear your head.',level:'Easy',time:'2–3 min',tone:'#e7eafa'},
{id:'water-ripple',name:'Water Ripple',icon:'💧',desc:'Tap a calm water surface and watch gentle ripples unfold.',level:'Easy',time:'1–3 min',tone:'#e2f1f3'},
{id:'breathing-bubble',name:'Breathing Bubble',icon:'🌬️',desc:'Follow a soft visual breathing rhythm and settle into the present.',level:'Easy',time:'2–5 min',tone:'#e7f1e7'},
{id:'color-sorting',name:'Color Sorting',icon:'🎨',desc:'Sort the colored balls into matching tubes, one move at a time.',level:'Medium',time:'3–5 min',tone:'#f4e9dc'},
{id:'memory-match',name:'Memory Match',icon:'🧠',desc:'Flip cards, find pairs and give your attention a gentle workout.',level:'Easy–Hard',time:'2–4 min',tone:'#eee8f7'},
{id:'puzzle-challenge',name:'Puzzle Challenge',icon:'🧩',desc:'Arrange the numbered tiles in order to complete the puzzle.',level:'Medium',time:'3–5 min',tone:'#e9efe5'},
{id:'connecting-dots',name:'Connecting Dots',icon:'🔵',desc:'Connect matching dots on a simple grid without crossing paths.',level:'Medium',time:'2–4 min',tone:'#e8edf7'}
];
const api=()=>window.MINDMETRIC_API_ROOT||'https://mindmetric-egrl.onrender.com';
const account=()=>sessionStorage.getItem('mindmetric_mode')==='account';
const guestKey='mindmetric_gamezone_guest_history';
let history=[],current=null,tick=null,elapsed=0,paused=false,sound=true,audio=null,gameState={},started=false,completed=false,breathPhase=0,breathInterval=null,breathCycleFn=null,breathDuration=5000;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=s=>{s=Math.max(0,Math.floor(s||0));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
const localDay=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
async function apiCall(path,options={}){const r=await fetch(api()+path,{credentials:'include',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});if(r.status===401){window.dispatchEvent(new Event('mindmetric:auth-expired'));throw Error('Your session expired. Please sign in again.');}const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||'Could not load game history.');return data;}
function loadGuest(){try{return JSON.parse(localStorage.getItem(guestKey)||'[]')}catch(_){return[]}}
async function loadHistory(){if(account()){try{const d=await apiCall('/api/games');history=d.sessions||[];}catch(e){history=[];showToast(e.message);}}else history=loadGuest();}
function showToast(msg){const el=host()?.querySelector('.gz-status-toast');if(el){el.textContent=msg;el.hidden=false;setTimeout(()=>{if(el.isConnected)el.hidden=true},2600)}}
function playTone(freq=520,duration=.09){if(!sound)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.07,audio.currentTime+.015);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration+.02)}catch(_){}}
function todaySessions(){return history.filter(x=>new Date(x.playedAt||x.createdAt||Date.now()).toLocaleDateString()===new Date().toLocaleDateString())}
function renderHome(){
const today=todaySessions(),seconds=today.reduce((n,x)=>n+(x.durationSeconds||0),0),counts={};today.forEach(x=>counts[x.gameName]=(counts[x.gameName]||0)+1);
const recent=history.slice(0,4);
host().innerHTML='<div class="gz-hero"><div><span class="eyebrow" style="color:#c8e0d0">A MOMENT FOR YOU</span><h2>Play your way to a calmer moment.</h2><p>Choose a small, playful reset. There is no score to chase and no pressure to finish — just a little space to recharge.</p></div><div class="gz-hero-art" aria-hidden="true">✦ 🎮</div></div><div class="gz-stats"><div class="gz-stat"><small>GAMES AVAILABLE</small><strong>07</strong><span>Mindful mini-games</span></div><div class="gz-stat"><small>PLAYED TODAY</small><strong>'+today.length+'</strong><span>Sessions completed or started</span></div><div class="gz-stat"><small>PLAYTIME TODAY</small><strong>'+fmt(seconds)+'</strong><span>Total time in games</span></div><div class="gz-stat"><small>MOST PLAYED</small><strong style="font-size:15px">'+(Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0]||'—')+'</strong><span>Based on today</span></div></div><div class="gz-section-head"><div><h3>Choose a game</h3><p>Pick what feels right for this moment.</p></div></div><div class="gz-game-grid">'+games.map(g=>'<article class="gz-card"><div class="gz-thumb" style="background:'+g.tone+'">'+g.icon+'</div><div><h4>'+g.name+'</h4><p>'+g.desc+'</p><div class="gz-meta"><span class="gz-chip">'+g.level+'</span><span class="gz-chip">'+g.time+'</span></div><button class="gz-play" data-play="'+g.id+'">Play Now →</button></div></article>').join('')+'</div><div class="gz-section-head"><div><h3>Daily play history</h3><p>Your recent sessions and mindful breaks.</p></div><button class="gz-control" id="gzAllHistory" type="button">View all history →</button></div><section class="gz-history"><div class="gz-history-list">'+(recent.length?recent.map(sessionRow).join(''):'<div class="gz-empty">No games played yet. Your sessions will appear here.</div>')+'</div></section><div class="gz-status-toast" role="status" hidden style="margin-top:10px;font-size:11px;color:var(--muted)"></div>';
host().querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click',()=>startGame(b.dataset.play)));const allHistoryButton=host().querySelector('#gzAllHistory');if(allHistoryButton)allHistoryButton.onclick=renderFullHistory;
}
function renderFullHistory(){const root=host();root.innerHTML='<div class="gz-section-head"><div><h3>Daily play history</h3><p>Every game session saved to your account or guest device.</p></div><button class="gz-control" id="gzHistoryBack">← Game Zone</button></div><section class="gz-history"><div class="gz-history-list">'+(history.length?history.map(sessionRow).join(''):'<div class="gz-empty">No sessions yet. Play a game to start your history.</div>')+'</div></section>';root.querySelector('#gzHistoryBack').onclick=renderHome;}
function sessionRow(x){const g=games.find(y=>y.id===x.gameId);return '<div class="gz-history-row"><div><strong>'+(g?.icon||'🎮')+' '+esc(x.gameName||g?.name||'Game')+'</strong><small>'+new Date(x.playedAt||x.createdAt||Date.now()).toLocaleString()+'</small></div><span>'+fmt(x.durationSeconds)+' · '+(x.completed?'Completed':'Incomplete')+(x.score!=null?' · '+x.score+' pts':'')+'</span></div>'}
function stopClock(){if(tick){clearInterval(tick);tick=null}if(breathInterval){clearInterval(breathInterval);breathInterval=null}breathCycleFn=null}
function updateClock(){const e=host()?.querySelector('#gzTimer');if(e)e.textContent=fmt(elapsed)}
function clockStart(){stopClock();tick=setInterval(()=>{if(!paused){elapsed++;updateClock()}},1000)}
function controls(g){return '<div class="gz-game-top"><div><h3>'+g.icon+' '+g.name+'</h3><div style="font-size:10px;color:var(--muted);margin-top:4px">Take your time. This is a gentle break.</div></div><div class="gz-game-controls"><span class="gz-control" id="gzTimer">00:00</span><button class="gz-control" id="gzSound">'+(sound?'Sound ON':'Sound OFF')+'</button><button class="gz-control" id="gzPause">Pause</button><button class="gz-control" id="gzRestart">Restart</button><button class="gz-control" id="gzExit">Exit game</button></div></div>'}
function startGame(id){if(id==='bubble-pop'){openBubbleSetup();return;}const g=games.find(x=>x.id===id);if(!g)return;current=g;elapsed=0;paused=false;started=true;completed=false;gameState={score:0,moves:0,matched:[],flips:[],selected:null,level:1};renderGame();clockStart()}


/* Bubble Pop is the only game with the premium arcade upgrade. */
let bp={mode:'easy',level:1,score:0,hits:0,remaining:45,paused:false,finished:false,raf:0,clock:0,last:0,lastSpawn:0,combo:0,bubbles:[],audioOn:true};
const bpKey='mindmetric_bubble_pop_progress_v1';
const bpConfig={easy:{time:60,goal:12,size:54,speed:.55,spawn:1050},medium:{time:50,goal:20,size:40,speed:1.05,spawn:780},hard:{time:45,goal:28,size:30,speed:1.65,spawn:580}};
function bpProgress(){try{return JSON.parse(localStorage.getItem(bpKey)||'{}')}catch(_){return{}}}
function bpMode(mode){return bpProgress()[mode]||{unlocked:1,best:0,completed:[]}}
function openBubbleSetup(){
 const p=bpProgress(),mode='easy';
 host().innerHTML='<div class="bp-setup"><button class="gz-control" id="bpBack">← Game Zone</button><div class="bp-heading"><span>🫧</span><div><small>MINDFUL ARCADE · EXCLUSIVE UPGRADE</small><h2>Bubble Pop</h2><p>Pop floating bubbles, build combos and unlock new levels.</p></div></div><h3>Choose difficulty</h3><div class="bp-modes">'+Object.entries(bpConfig).map(([id,c])=>'<button data-bpmode="'+id+'" class="'+(id===mode?'active':'')+'"><b>'+id.toUpperCase()+'</b><span>'+(id==='easy'?'Large bubbles · gentle pace':id==='medium'?'Smaller bubbles · quicker spawn':'Tiny bubbles · fastest pace · hazards')+'</span><small>Best: '+(bpMode(id).best||0)+'</small></button>').join('')+'</div><h3>Choose level</h3><div class="bp-levels" id="bpLevels"></div><div class="bp-setup-foot"><span id="bpLevelNote">Complete each level to unlock the next.</span><button class="gz-play" id="bpStart">Play Level 1 →</button></div></div>';
 let selected='easy',level=1;
 const draw=()=>{const data=bpMode(selected);level=Math.min(level,data.unlocked);host().querySelector('#bpLevels').innerHTML=Array.from({length:10},(_,i)=>i+1).map(n=>'<button data-bplevel="'+n+'" '+(n>data.unlocked?'disabled':'')+' class="'+(n===level?'active':'')+'">'+(n>data.unlocked?'🔒':n)+'</button>').join('');host().querySelectorAll('[data-bplevel]').forEach(b=>b.onclick=()=>{level=Number(b.dataset.bplevel);draw()});host().querySelector('#bpLevelNote').textContent='Unlocked through level '+data.unlocked+' · Best score '+data.best;host().querySelector('#bpStart').textContent='Play Level '+level+' →'};
 host().querySelectorAll('[data-bpmode]').forEach(b=>b.onclick=()=>{selected=b.dataset.bpmode;level=1;host().querySelectorAll('[data-bpmode]').forEach(x=>x.classList.toggle('active',x===b));draw()});
 host().querySelector('#bpBack').onclick=renderHome;
 host().querySelector('#bpStart').onclick=()=>startBubbleLevel(selected,level);
 draw();
}
function startBubbleLevel(mode,level){
 current=games.find(x=>x.id==='bubble-pop');elapsed=0;paused=false;started=true;completed=false;
 bp={...bp,mode,level,score:0,hits:0,remaining:Math.max(25,bpConfig[mode].time-(level-1)*2),paused:false,finished:false,raf:0,clock:0,last:0,lastSpawn:0,combo:0,bubbles:[]};
 gameState={score:0,level};renderBubbleScreen();bp.clock=setInterval(()=>{if(bp.paused||bp.finished)return;bp.remaining--;elapsed++;const t=host().querySelector('#bpTimer');if(t)t.textContent=bp.remaining+'s';const bar=host().querySelector('#bpTimeFill');if(bar)bar.style.width=(bp.remaining/Math.max(1,bpConfig[mode].time-(level-1)*2)*100)+'%';if(bp.remaining<=0)endBubble(false)},1000);bp.last=performance.now();bp.raf=requestAnimationFrame(bubbleFrame);playTone(620,.08);
}
function bpRoot(){let el=document.getElementById('bpOverlay');if(!el){el=document.createElement('div');el.id='bpOverlay';document.body.appendChild(el)}return el}
function renderBubbleScreen(){
 const cfg=bpConfig[bp.mode];
 bpRoot().innerHTML='<div class="bp-screen"><header><button class="gz-control" id="bpExit">← Back to Game Zone</button><div><small>MINDMETRIC ARCADE</small><b>🫧 Bubble Pop</b></div><button class="gz-control" id="bpFull">⛶ Fullscreen</button></header><div class="bp-hud"><div><small>DIFFICULTY</small><b>'+bp.mode.toUpperCase()+'</b></div><div><small>LEVEL</small><b>'+bp.level+' / 10</b></div><div><small>SCORE</small><b id="bpScore">0</b></div><div><small>BEST</small><b>'+(bpMode(bp.mode).best||0)+'</b></div><div><small>TIME</small><b id="bpTimer">'+bp.remaining+'s</b></div></div><div class="bp-progress"><i id="bpTimeFill" style="width:100%"></i></div><div class="bp-stage" id="bpStage"><div class="bp-stage-label"><b>POP THE BUBBLES</b><span id="bpCombo">Combo ×0</span></div><div class="bp-target">Target: <b>'+Math.max(8,cfg.goal+(bp.level-1)*2)+'</b> bubbles</div></div><div class="bp-controls"><button class="gz-control primary" id="bpPause">Ⅱ Pause</button><button class="gz-control" id="bpRestart">↻ Restart</button><button class="gz-control" id="bpSound">'+(bp.audioOn?'♫ Sound ON':'♫ Sound OFF')+'</button></div><p class="bp-tip">Tap the floating bubbles · golden bubbles give bonus points · avoid red hazards in Expert mode.</p></div>';

 // Persistent floating Back button stays visible during play and result screens.
 bpRoot().querySelector('#bpFloatingBack')?.remove();
 const back=document.createElement('button');
 back.type='button';back.id='bpFloatingBack';back.className='bp-floating-back';
 back.textContent='← Back to Game Zone';
 back.setAttribute('aria-label','Back to Game Zone');
 back.onclick=()=>{if(confirm('Leave Bubble Pop and return to the Game Zone?'))endBubble(false,true)};
 bpRoot().appendChild(back);
 bpRoot().querySelector('#bpPause').onclick=toggleBubblePause;
 bpRoot().querySelector('#bpRestart').onclick=()=>{if(confirm('Restart this Bubble Pop level?'))startBubbleLevel(bp.mode,bp.level)};
 bpRoot().querySelector('#bpExit').onclick=()=>{if(confirm('Exit Bubble Pop and return to Game Zone?'))endBubble(false,true)};
 bpRoot().querySelector('#bpFull').onclick=()=>{const el=bpRoot().querySelector('.bp-screen');if(!document.fullscreenElement)el.requestFullscreen?.();else document.exitFullscreen?.()};
 bpRoot().querySelector('#bpSound').onclick=()=>{bp.audioOn=!bp.audioOn;sound=bp.audioOn;bpRoot().querySelector('#bpSound').textContent=bp.audioOn?'♫ Sound ON':'♫ Sound OFF';playTone(500,.06)};
}
function toggleBubblePause(){if(bp.finished)return;bp.paused=!bp.paused;bpRoot().querySelector('#bpPause').textContent=bp.paused?'▶ Resume':'Ⅱ Pause';bpRoot().querySelector('#bpStage').classList.toggle('paused',bp.paused);if(bp.paused){cancelAnimationFrame(bp.raf)}else{bp.last=performance.now();bp.raf=requestAnimationFrame(bubbleFrame)}}
function bubbleFrame(now){
 if(bp.paused||bp.finished)return;
 const stage=bpRoot().querySelector('#bpStage');if(!stage)return;
 const cfg=bpConfig[bp.mode],rect=stage.getBoundingClientRect();
 if(now-bp.lastSpawn>Math.max(250,cfg.spawn-(bp.level-1)*35)){bp.lastSpawn=now;spawnBubblePop(stage,rect,cfg)}
 const dt=Math.min(2,(now-bp.last)/16.67||1);bp.last=now;
 bp.bubbles=bp.bubbles.filter(o=>{o.y-=o.speed*dt;o.el.style.transform='translate3d('+o.x+'px,'+o.y+'px,0)';if(o.y<-o.size){o.el.remove();bp.combo=0;const c=bpRoot().querySelector('#bpCombo');if(c)c.textContent='Combo ×0';return false}return true});
 bp.raf=requestAnimationFrame(bubbleFrame);
}
function spawnBubblePop(stage,rect,cfg){
 if(bp.bubbles.length>=12)return;
 const size=Math.max(24,cfg.size*(.82+Math.random()*.35)),x=Math.random()*Math.max(1,rect.width-size),y=rect.height+size;
 const hazard=bp.mode==='hard'&&Math.random()<.13,bonus=!hazard&&Math.random()<.12;
 const el=document.createElement('button');el.type='button';el.className='bp-bubble'+(bonus?' bonus':'')+(hazard?' hazard':'');el.style.width=size+'px';el.style.height=size+'px';el.style.transform='translate3d('+x+'px,'+y+'px,0)';el.setAttribute('aria-label',hazard?'Hazard bubble':'Pop bubble');el.textContent=bonus?'✦':hazard?'!':'';
 el.onclick=()=>{if(bp.paused||bp.finished)return;if(hazard){bp.combo=0;bp.score=Math.max(0,bp.score-3);playTone(160,.12);el.remove();bp.bubbles=bp.bubbles.filter(b=>b.el!==el);updateBubbleScore();return}
 bp.hits++;bp.combo++;const points=(bonus?5:1)+Math.min(6,Math.floor(bp.combo/4));bp.score+=points;playTone(bonus?880:540,.07);const pop=document.createElement('span');pop.className='bp-points';pop.textContent='+'+points;pop.style.left=(x+size/2)+'px';pop.style.top=(y+size/2)+'px';stage.append(pop);el.classList.add('pop');setTimeout(()=>{el.remove();pop.remove()},230);bp.bubbles=bp.bubbles.filter(b=>b.el!==el);updateBubbleScore();if(bp.hits>=Math.max(8,cfg.goal+(bp.level-1)*2))endBubble(true)};
 stage.append(el);bp.bubbles.push({el,x,y,size,speed:cfg.speed*(.8+Math.random()*.6)*(1+(bp.level-1)*.09)});
}
function updateBubbleScore(){const s=bpRoot().querySelector('#bpScore'),c=bpRoot().querySelector('#bpCombo');if(s)s.textContent=bp.score;if(c)c.textContent='Combo ×'+bp.combo;const target=Math.max(8,bpConfig[bp.mode].goal+(bp.level-1)*2);const t=bpRoot().querySelector('.bp-target b');if(t)t.textContent=target}
function endBubble(won,exit=false){
 if(bp.finished)return;bp.finished=true;bp.paused=true;cancelAnimationFrame(bp.raf);clearInterval(bp.clock);bp.bubbles.forEach(b=>b.el.remove());bp.bubbles=[];
 if(won){const p=bpProgress(),m=p[bp.mode]||{unlocked:1,best:0,completed:[]};m.completed=[...new Set([...(m.completed||[]),bp.level])];m.best=Math.max(m.best,bp.score);m.unlocked=Math.min(10,Math.max(m.unlocked,bp.level+1));p[bp.mode]=m;try{localStorage.setItem(bpKey,JSON.stringify(p))}catch(_){}playTone(850,.22);completed=true}
 saveSession(!!won);
 if(exit){bpRoot().remove();current=null;renderHome();return}
 const target=Math.max(8,bpConfig[bp.mode].goal+(bp.level-1)*2),next=Math.min(10,bp.level+1);
 const field=bpRoot().querySelector('.bp-screen');if(!field)return;
 field.innerHTML='<div class="bp-result"><div class="bp-celebrate">'+(won?'✨ 🫧 ✨':'🌿')+'</div><small>'+(won?'LEVEL COMPLETE':'TIME IS UP')+'</small><h2>'+(won?'Beautifully done!':'Nice try. Take a breath.')+'</h2><p>'+(won?'You popped '+bp.hits+' bubbles and reached your target.':'You popped '+bp.hits+' of '+target+' bubbles. Every little break counts.')+'</p><div class="bp-result-score">Score <b>'+bp.score+'</b></div><div class="bp-result-actions">'+(won&&bp.level<10?'<button class="gz-play" id="bpNext">Next Level →</button>':'')+'<button class="gz-control" id="bpAgain">Play Again</button><button class="gz-control" id="bpReturn">Game Zone</button></div></div>';
 bpRoot().querySelector('#bpAgain').onclick=()=>startBubbleLevel(bp.mode,bp.level);
 bpRoot().querySelector('#bpReturn').onclick=()=>{bpRoot().remove();current=null;renderHome()};
 bpRoot().querySelector('#bpNext')?.addEventListener('click',()=>startBubbleLevel(bp.mode,next));
}
function renderGame(){const g=current;host().innerHTML='<div class="gz-game-shell">'+controls(g)+'<div class="gz-playfield" id="gzField">'+gameMarkup(g.id)+'</div><div class="gz-game-footer"><span id="gzScore">Score: 0</span><span id="gzLevel">Level 1</span></div><p class="gz-status" id="gzStatus">Enjoy the moment.</p></div><div class="gz-status-toast" role="status" hidden></div>';bindControls();bindGame(g.id);updateClock()}
function gameMarkup(id){
if(id==='bubble-pop')return '<div style="width:100%;text-align:center"><strong>Pop a few bubbles</strong><p style="font-size:11px;color:#61756b">Tap or click as many as you like.</p><div class="gz-bubble-field" id="gzBubbles"></div></div>';
if(id==='water-ripple')return '<div style="width:100%;text-align:center"><strong>Make a little ripple</strong><p style="font-size:11px;color:#61756b">Tap anywhere on the water.</p><div class="gz-water" id="gzWater" aria-label="Interactive water surface"></div></div>';
if(id==='breathing-bubble')return '<div style="text-align:center"><strong>Follow your breath</strong><p style="font-size:11px;color:#61756b">Breathe comfortably. You can stop whenever you need.</p><div class="gz-breath-orb" id="gzOrb"><strong id="gzBreathLabel">Ready?</strong></div><p id="gzBreathHint" style="font-size:12px;color:#456a55">Press Start when you feel ready.</p><div style="display:flex;gap:8px;justify-content:center;align-items:center"><label style="font-size:10px">Cycle <select id="gzBreathDuration"><option value="4">4 seconds</option><option value="5" selected>5 seconds</option><option value="6">6 seconds</option></select></label><button class="gz-control primary" id="gzBreathStart">Start breathing</button></div></div>';
if(id==='memory-match')return '<div style="width:100%;text-align:center"><strong>Find the matching pairs</strong><p style="font-size:11px;color:#61756b">Moves: <b id="gzMoves">0</b> · Pairs: <b id="gzPairs">0/6</b></p><div class="gz-memory-grid" id="gzMemory"></div><div style="margin-top:10px"><label style="font-size:10px">Difficulty <select id="gzDifficulty"><option value="6">Easy · 6 pairs</option><option value="8">Medium · 8 pairs</option><option value="10">Hard · 10 pairs</option></select></label></div></div>';
if(id==='color-sorting')return '<div style="width:100%;text-align:center"><strong>Sort each color into its tube</strong><p style="font-size:11px;color:#61756b">Select a tube, then select the tube to move its top ball.</p><label style="font-size:10px">Difficulty <select id="gzSortDifficulty"><option value="3">Easy · 3 colors</option><option value="4" selected>Medium · 4 colors</option><option value="5">Hard · 5 colors</option></select></label><div class="gz-tubes" id="gzTubes"></div><p style="font-size:10px;color:#61756b">Complete when every tube contains one color.</p></div>';
if(id==='puzzle-challenge')return '<div style="width:100%;text-align:center"><strong>Arrange the numbers from 1 to 8</strong><p style="font-size:11px;color:#61756b">Move a tile into the empty space next to it.</p><label style="font-size:10px">Difficulty <select id="gzPuzzleDifficulty"><option value="easy">Easy</option><option value="medium">Medium</option></select></label><div class="gz-puzzle-grid" id="gzPuzzle"></div></div>';
return '<div style="width:100%;text-align:center"><strong>Connect the matching colors</strong><p style="font-size:11px;color:#61756b">Tap two dots of the same color to connect a pair.</p><div class="gz-dots-grid" id="gzDots"></div><p style="font-size:10px;color:#61756b" id="gzDotProgress">0 / 3 pairs connected</p></div>';
}
function bindControls(){host().querySelector('#gzSound').onclick=()=>{sound=!sound;host().querySelector('#gzSound').textContent=sound?'Sound ON':'Sound OFF';playTone()};host().querySelector('#gzPause').onclick=()=>{paused=!paused;host().querySelector('#gzPause').textContent=paused?'Resume':'Pause';host().querySelector('#gzStatus').textContent=paused?'Game paused. Take your time.':'You are back in the game.';if(current.id==='breathing-bubble'&&breathCycleFn){if(paused){if(breathInterval)clearInterval(breathInterval);breathInterval=null}else{breathInterval=setInterval(breathCycleFn,breathDuration)}}};host().querySelector('#gzRestart').onclick=()=>startGame(current.id);host().querySelector('#gzExit').onclick=()=>finish(false,true)}
function score(n=1){gameState.score=(gameState.score||0)+n;const e=host().querySelector('#gzScore');if(e)e.textContent='Score: '+gameState.score;playTone(550+n*35)}
function done(){if(completed)return;completed=true;paused=true;stopClock();playTone(760,.2);const field=host().querySelector('#gzField');field.innerHTML='<div class="gz-complete"><div style="font-size:42px">🌿 ✨</div><strong>Lovely work!</strong><p>You completed '+esc(current.name)+'. You made space for a mindful break.</p><p>Time: '+fmt(elapsed)+' · Score: '+gameState.score+'</p><button class="gz-play" id="gzAgain">Play again</button> <button class="gz-control" id="gzBack">Back to Game Zone</button></div>';host().querySelector('#gzAgain').onclick=()=>startGame(current.id);host().querySelector('#gzBack').onclick=()=>finish(true,true);saveSession(true)}
async function saveSession(isComplete,exiting=false){if(!started||!current)return;started=false;const data={gameId:current.id,gameName:current.name,durationSeconds:elapsed,score:gameState.score??null,completed:isComplete};try{if(account()){const d=await apiCall('/api/games/session',{method:'POST',body:JSON.stringify(data)});history.unshift(d.session)}else{history.unshift({...data,playedAt:new Date().toISOString()});localStorage.setItem(guestKey,JSON.stringify(history.slice(0,200)))}}catch(e){showToast('Could not save this session: '+e.message)}}
function finish(isComplete,exit){stopClock();if(started)saveSession(isComplete);if(exit){current=null;renderHome()}}
window.mindmetricGameZoneBack=function(){if(document.getElementById('bpOverlay'))return false;if(current&&started){finish(false,true);return true;}return false;};
function bindGame(id){
if(id==='bubble-pop'){const box=host().querySelector('#gzBubbles');for(let i=0;i<17;i++){const b=document.createElement('button');const size=25+Math.random()*35;b.className='gz-bubble';b.style.width=size+'px';b.style.height=size+'px';b.style.left=Math.random()*90+'%';b.style.top=Math.random()*78+'%';b.style.background=['#a7c9ee','#efb9c8','#d6c4ef','#b5dec7','#f2d49b'][i%5];b.setAttribute('aria-label','Pop bubble');b.onclick=()=>{b.animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.6)',opacity:0}],{duration:180});setTimeout(()=>b.remove(),170);score(1);if(!box.children.length)done()};box.appendChild(b)}}
if(id==='water-ripple'){const w=host().querySelector('#gzWater');w.onclick=e=>{const r=w.getBoundingClientRect(),s=document.createElement('span');s.className='gz-ripple';s.style.left=(e.clientX-r.left)+'px';s.style.top=(e.clientY-r.top)+'px';w.appendChild(s);score(1);if(gameState.score>=12)done();setTimeout(()=>s.remove(),2100)};w.ontouchstart=e=>{const t=e.touches[0],r=w.getBoundingClientRect(),s=document.createElement('span');s.className='gz-ripple';s.style.left=(t.clientX-r.left)+'px';s.style.top=(t.clientY-r.top)+'px';w.appendChild(s);score(1);if(gameState.score>=12)done();setTimeout(()=>s.remove(),2100)}}
if(id==='breathing-bubble'){let interval=null;host().querySelector('#gzBreathStart').onclick=()=>{if(breathInterval)clearInterval(breathInterval);breathPhase=0;let phase=0;const duration=Number(host().querySelector('#gzBreathDuration').value);breathDuration=duration*1000;const label=host().querySelector('#gzBreathLabel'),hint=host().querySelector('#gzBreathHint'),orb=host().querySelector('#gzOrb');const phases=[['Inhale','Breathe in gently',true],['Hold','Pause softly',true],['Exhale','Breathe out slowly',false]];const cycle=()=>{if(phase>=18){done();return;}const p=phases[phase%3];label.textContent=p[0];hint.textContent=p[1];orb.classList.toggle('expand',p[2]);phase++;breathPhase=phase;};breathCycleFn=cycle;cycle();breathInterval=setInterval(cycle,breathDuration);host().querySelector('#gzBreathStart').textContent='Breathing…';host().querySelector('#gzBreathStart').onclick=()=>{clearInterval(breathInterval);breathInterval=null;host().querySelector('#gzBreathStart').textContent='Start breathing';label.textContent='Paused';hint.textContent='Take a comfortable breath.'}}}
if(id==='memory-match')initMemory(6);
if(id==='color-sorting')initSort();
if(id==='puzzle-challenge')initPuzzle();
if(id==='connecting-dots')initDots();
}
function initMemory(pairs){const icons=['🌿','🌙','☁️','🌼','🍃','⭐','🫧','🌸','🌊','🦋'].slice(0,pairs),deck=[...icons,...icons].sort(()=>Math.random()-.5),box=host().querySelector('#gzMemory');gameState.flips=[];gameState.matched=[];gameState.moves=0;box.innerHTML=deck.map((x,i)=>'<button class="gz-memory-card" data-card="'+i+'">?</button>').join('');box.style.gridTemplateColumns='repeat('+(pairs>6?5:4)+',1fr)';box.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{if(paused||gameState.matched.includes(i)||gameState.flips.includes(i)||gameState.flips.length===2)return;gameState.flips.push(i);b.textContent=deck[i];b.classList.add('flipped');if(gameState.flips.length===2){gameState.moves++;host().querySelector('#gzMoves').textContent=gameState.moves;const [a,z]=gameState.flips;if(deck[a]===deck[z]){gameState.matched.push(a,z);[a,z].forEach(k=>box.children[k].classList.add('matched'));gameState.flips=[];score(10);host().querySelector('#gzPairs').textContent=(gameState.matched.length/2)+'/'+pairs;if(gameState.matched.length===deck.length)done()}else setTimeout(()=>{[a,z].forEach(k=>{box.children[k].textContent='?';box.children[k].classList.remove('flipped')});gameState.flips=[]},650)}});host().querySelector('#gzDifficulty').onchange=e=>{const n=Number(e.target.value);startGame('memory-match');initMemory(n)}}
function initSort(){
 const palette=['#e56f70','#65a6d8','#e6b75c','#8d78c7','#64b79b'];
 const count=Number(host().querySelector('#gzSortDifficulty')?.value||4);
 const colors=palette.slice(0,count);
 const balls=colors.flatMap(color=>[color,color,color,color]).sort(()=>Math.random()-.5);
 const tubes=Array.from({length:count},(_,i)=>balls.slice(i*4,i*4+4)).concat([[],[]]);
 const box=host().querySelector('#gzTubes');
 gameState.tubes=tubes; gameState.selected=null;
 function draw(){
  box.innerHTML=tubes.map((arr,i)=>'<button class="gz-tube '+(gameState.selected===i?'selected':'')+'" data-tube="'+i+'">'+arr.map(color=>'<i class="gz-ball" style="background:'+color+'"></i>').join('')+'</button>').join('');
  box.querySelectorAll('button').forEach(button=>{
   button.onclick=()=>{
    const index=Number(button.dataset.tube);
    if(gameState.selected===null){if(tubes[index].length)gameState.selected=index;}
    else if(index!==gameState.selected){
     const from=tubes[gameState.selected],to=tubes[index];
     if(from.length&&to.length<4&&(!to.length||to[to.length-1]===from[from.length-1])){to.push(from.pop());score(2);}
     gameState.selected=null;
     if(tubes.filter(tube=>tube.length===4&&tube.every(color=>color===tube[0])).length===colors.length)done();
    }else{gameState.selected=null;}
    draw();
   };
  });
 }
 draw();
 host().querySelector('#gzSortDifficulty').onchange=()=>initSort();
}
function initPuzzle(){const a=[1,2,3,4,5,6,7,8,0],difficulty=host().querySelector('#gzPuzzleDifficulty')?.value||'easy';for(let i=0;i<(difficulty==='medium'?90:28);i++){const z=a.indexOf(0),opts=[z-3,z+3,z%3?z-1:-1,z%3<2?z+1:-1].filter(n=>n>=0&&n<9);const n=opts[Math.floor(Math.random()*opts.length)];[a[z],a[n]]=[a[n],a[z]]}gameState.tiles=a;const box=host().querySelector('#gzPuzzle');draw();function draw(){box.innerHTML=a.map((v,i)=>'<button class="gz-puzzle-piece" data-tile="'+i+'" style="'+(!v?'opacity:.25;background:transparent':'')+'">'+(v||'')+'</button>').join('');box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.tile),z=a.indexOf(0);if([z-3,z+3,z%3?z-1:-1,z%3<2?z+1:-1].includes(i)){[a[i],a[z]]=[a[z],a[i]];score(1);draw();if(a.every((v,k)=>v===(k===8?0:k+1)))done()}});host().querySelector('#gzPuzzleDifficulty').onchange=()=>initPuzzle()}}function initDots(){
 const box=host().querySelector('#gzDots');
 const pairs=[[0,4],[5,9],[10,14]],colors=['#e27a7a','#65a6d8','#8d78c7'];
 gameState.dotPairs=[];
 box.innerHTML=Array.from({length:15},(_,index)=>{
  const pairIndex=pairs.findIndex(pair=>pair.includes(index));
  return '<button class="gz-dot" style="--dot:'+colors[pairIndex]+'" data-dot="'+index+'" aria-label="Dot '+(index+1)+'"></button>';
 }).join('');
 let selected=null;
 box.querySelectorAll('button').forEach(button=>{
  button.onclick=()=>{
   const index=Number(button.dataset.dot);
   if(selected===null){selected=index;button.style.background='var(--dot)';return;}
   const pairIndex=pairs.findIndex(pair=>pair.includes(selected)&&pair.includes(index));
   if(pairIndex>=0&&selected!==index&&!gameState.dotPairs.includes(pairIndex)){
    gameState.dotPairs.push(pairIndex);
    box.querySelectorAll('button').forEach(dot=>{if(pairs[pairIndex].includes(Number(dot.dataset.dot)))dot.classList.add('connected');});
    score(10);
    host().querySelector('#gzDotProgress').textContent=gameState.dotPairs.length+' / 3 pairs connected';
    if(gameState.dotPairs.length===3)done();
   }
   selected=null;
  };
 });
}
document.addEventListener('click',e=>{const target=e.target instanceof Element?e.target:null;const pageNav=target?.closest('[data-page]');if(pageNav&&pageNav.dataset.page!=='gamezone'&&current&&started){finish(false,false);current=null;}const nav=target?.closest('[data-page="gamezone"]');if(nav){setTimeout(()=>{if(!host())return;renderHome();loadHistory().then(()=>{if(document.getElementById('page-gamezone')?.classList.contains('active'))renderHome()}).catch(()=>renderHome())},0)}},{capture:true});
const gamePage=document.getElementById('page-gamezone');
if(gamePage&&'MutationObserver'in window){const gamePageObserver=new MutationObserver(()=>{if(gamePage.classList.contains('active')&&host()?.querySelector('.gz-loading')){renderHome();loadHistory().then(()=>{if(gamePage.classList.contains('active'))renderHome()}).catch(()=>renderHome())}});gamePageObserver.observe(gamePage,{attributes:true,attributeFilter:['class']});}
// Render the game catalogue immediately, even when this page is initially hidden.
try{renderHome()}catch(error){console.error('Game Zone render failed:',error);const root=host();if(root)root.innerHTML='<div class="gz-empty">Games could not be displayed. Please refresh this page.</div>'}
loadHistory().then(()=>{if(gamePage?.classList.contains('active'))renderHome()}).catch(()=>{if(gamePage?.classList.contains('active'))renderHome()})
window.addEventListener('mindmetric:session',()=>{if(document.getElementById('page-gamezone')?.classList.contains('active')){renderHome();loadHistory().then(()=>{if(document.getElementById('page-gamezone')?.classList.contains('active'))renderHome()}).catch(()=>renderHome())}});
})();