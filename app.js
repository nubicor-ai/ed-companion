{
const $=s=>document.querySelector(s),E=Eng,MIN=6e4;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
const RED=[1,2,3,4,5,6].map(n=>'R'+n),HDU=[1,2,3,4,5,6,7].flatMap(n=>['H'+n+'A','H'+n+'B']),BEDS=[...RED,...HDU];
const KEY='ed-command-v1';
const fresh=()=>({pts:{},arch:[],cur:null,curT:0,code:null,demo:false,set:{read:true,alerts:true,int:[...E.DEFAULT_INT],auto:true,dose:true},said:{}});
let S=load(),view='board',undo=[],sheetBed=null,ask=null,hold=null,heardT=0;
function load(){try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&x.pts){const f=fresh();return{...f,...x,set:{...f.set,...x.set}}}}catch{}return null}
let saveWarned=false;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{if(!saveWarned){saveWarned=true;heard('Storage is full or blocked on this phone. Entries will be lost if you close the app.')}}};
const snap=()=>{undo.push(JSON.stringify(S));if(undo.length>25)undo.shift();$('#undo').hidden=false;clearTimeout(snap.t);snap.t=setTimeout(()=>$('#undo').hidden=true,12000)};
const now=()=>Date.now();
const an=p=>E.analyse(p,now(),{int:S.set.int,code:S.code?.bed===p.bed});
const heard=(t,b)=>{$('#heard').innerHTML=(b?`<b>${esc(b)}</b> `:'')+esc(t)};
const say=(t,o)=>Voice.say(t,o);
const sayBed=b=>b[0]==='R'?'Red '+b[1]:`H ${b[1]} ${b[2]==='A'?'alpha':'bravo'}`;
const occupied=()=>Object.values(S.pts);
const ranked=()=>occupied().map(p=>({p,a:an(p)})).sort((x,y)=>y.a.pri-x.a.pri);
const speakable=t=>t.replace(/SpO₂/g,'sats').replace(/₂/g,' 2').replace(/→/g,'to').replace(/(\d)\/(\d)/g,'$1 by $2').replace(/mcg/g,'micrograms').replace(/\bmg\b/g,'milligrams').replace(/\bIV\b/g,'I V').replace(/\bIM\b/g,'I M').split(/; |\. | \(/)[0];

const speak3=a=>a.join(' ').replace(/SpO₂/g,'sats').replace(/₂/g,'2').replace(/₃/g,'3').slice(0,420);
/* ---------- taking in speech or text ---------- */
const NUMW=/^(zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)$/;
const SURE=.85;
function resolve(b){if(!b||!b.endsWith('?'))return b;const k=b.slice(0,2),o=[k+'A',k+'B'].filter(x=>S.pts[x]);
  if(S.cur?.startsWith(k)&&now()-S.curT<3*MIN)return S.cur;return o.length===1?o[0]:o.length?null:k+'A'}
function ingest(raw,words){
  const voice=!!words;raw=raw.trim();if(!raw)return;heardT=now();
  const low=raw.toLowerCase().replace(/[.!?]/g,'').trim();
  if(ask){
    if(/^(yes|yeah|yep|correct|right|confirm|ok|okay)$/.test(low)){const a=ask;ask=null;return commit(a.bed,a.f,a.raw,a.voice)}
    if(/^(no|nope|wrong|cancel)$/.test(low)){ask=null;heard('Not saved. Say it again.');say('Not saved');return render()}
    ask=null}
  const F=t=>Parse.facts(t,voice);
  const segs=Parse.split(raw),cmd=Parse.command(raw),cb=resolve(segs.find(s=>s.bed)?.bed)||null;
  const anyFacts=segs.some(s=>F(s.text).n);
  if(cmd&&(!anyFacts||['undo','sickest','due','handover','pause','quiet','move','clear','shock','rosc'].includes(cmd.c))&&run(cmd,cb,raw))return;
  for(const s of segs){
    let bed=resolve(s.bed);const f=F(s.text);
    if(s.bed&&!bed){if(f.n)hold={f,raw:s.text,t:now(),voice};const k=s.bed[1];heard(`HDU ${k} has two patients. Say “H ${k} alpha” or “H ${k} bravo”.`);say(`H ${k}, alpha or bravo?`);continue}
    // a stray leading number, or a second patient's age, means the bed name was probably missed: never guess the bed
    const cp=S.pts[sheetBed||S.cur];
    const lost=voice&&!s.bed&&(/^ *(?:(?:rate|bed|the|v|t|p|h|b) )?(?:one|two|three|four|five|six|seven) (?:b p|pulse|saturation|sugar|g c s|\w+ (?:\w+ )?years?)/.test(s.text)||/^ *(?:rate|bed) (?:one|two|three|four|five|six|seven)\b/.test(s.text)||(f.age!==undefined&&cp&&cp.age!==undefined&&cp.age!==f.age));
    if(lost&&/^ *(?:one|two|three|four|five|six) \w+ (?:\w+ )?years?/.test(s.text)){const g=F(s.text.replace(/^ *\w+ /,' '));Object.assign(f,g)}
    if(!bed&&!lost&&(sheetBed||(S.cur&&now()-S.curT<2*MIN)))bed=sheetBed||S.cur;
    if(!bed){if(f.n){hold={f,raw:s.text,t:now(),voice};heard(raw+' — which bed?');say('Which bed?')}else if(!voice)heard('Start with a bed, for example “R1 BP 90/60”.');continue}
    S.cur=bed;S.curT=now();
    if(!f.n){
      if(hold&&now()-hold.t<MIN){const h=hold;hold=null;commit(bed,h.f,h.raw,h.voice);continue}
      if(f.bad.length){heard(`Ignored ${f.bad.join(', ')}: not a possible value.`,sayBed(bed));say(`${sayBed(bed)}. Say that again: ${f.bad[0]}`);continue}
      if(s.bed){heard(S.pts[bed]?'Listening for this bed.':'Empty bed. Say age, sex and complaint to admit.',E.bedName(bed));say(sayBed(bed))}
      else if(!voice)heard('Nothing I can file in that. Try “pulse 120” or “aspirin 325 mg given”.',E.bedName(bed));
      continue}
    // confirm before saving when the ear is unsure or a value jumps
    const why=[];
    if(voice){const sg=s.text.split(/[ ,]+/);const wk=words.filter(w=>NUMW.test(w.word)&&sg.includes(w.word)&&w.conf<SURE);if(wk.length&&(Object.keys(f.v).length||Object.keys(f.lab).length||f.drugs.length||f.age!==undefined))why.push('unsure')}
    const p=S.pts[bed];
    if(p){const l=an(p).l;for(const[k,d]of[['sbp',50],['hr',50],['spo2',15],['gcs',5],['temp',3]])if(f.v[k]!==undefined&&l[k]!==undefined&&Math.abs(f.v[k]-l[k])>=d)why.push('jump')}
    if(f.drugs.some(d=>!d.stop&&E.drugCheck(p||E.newP(bed,now()),d,now()).some(x=>/hear that right/.test(x))))why.push('dose');
    if(voice&&S.set.dose&&f.drugs.some(d=>!d.stop&&d.dose))why.push('dose');
    if(why.length){ask={bed,f,raw:s.text,voice};const t=preview(bed,f);heard(`${t}? Say or tap yes or no.`,E.bedName(bed));say(`${sayBed(bed)}. ${digits(t)}. Correct?`);continue}
    commit(bed,f,s.text,voice)}
  save();render();
}
// fifteen and fifty sound alike, so spell the risky numbers digit by digit
const digits=t=>t.replace(/\b(\d?)(1[3-9]|[3-9]0)\b(?!\.)/g,(m)=>m.split('').join(' '));
function preview(bed,f){const t=E.newP(bed,now());return cap(E.apply(t,JSON.parse(JSON.stringify(f)),now(),'').read.join(', '))}
function commit(bed,f,raw,voice){const quiet=false;
  snap();const isNew=!S.pts[bed];const p=S.pts[bed]=S.pts[bed]||E.newP(bed,now());
  const old=new Set(isNew?[]:an(p).A.filter(a=>a.lv===3).map(a=>a.t.replace(/[\d./ ]+/g,'')));
  const n0=p.ev.length,r=E.apply(p,f,now(),raw);if(voice)p.ev.slice(n0).forEach(e=>e.vo=1);S.cur=bed;S.curT=now();delete S.said[bed];
  if(f.cc.some(c=>c[1]==='arrest')||f.find.some(x=>x[0]==='VF'))startCode(bed);
  if(S.code?.bed===bed&&f.drugs.some(d=>d.n==='adrenaline'&&!d.stop))S.code.adr.push(now());
  const a=an(p),neu=a.A.filter(x=>x.lv===3&&!old.has(x.t.replace(/[\d./ ]+/g,'')));
  heard(cap(r.read.join(', '))+'.'+(r.warn.length?' Check: '+r.warn.join('. '):''),E.bedName(bed));
  if(!quiet){
    if(S.set.read&&r.read.length)say(`${sayBed(bed)}. ${digits(r.read.join(', '))}`);
    if(r.warn.length)say('Caution. '+speakable(r.warn[0]),{});
    else if(S.set.alerts&&neu.length&&!f.dispo){say(`Alert. ${neu.slice(0,2).map(x=>speakable(x.t)).join(', ')}.${a.next[0]?' Next: '+speakable(a.next[0].t):''}`)}
  }
  if(f.dispo)archive(bed,f.dispo);
  save();render();
}
function archive(bed,why){const p=S.pts[bed];if(!p)return;p.out=now();p.dispo=why||p.dispo||'Cleared';p.sum=E.sbar(p,now(),{int:S.set.int});S.arch.unshift(p);delete S.pts[bed];delete S.said[bed];if(S.cur===bed)S.cur=null;if(S.code?.bed===bed)S.code=null;if(sheetBed===bed)closeSheet();heard(`${p.dispo}. Bed cleared; the summary is under Handover.`,E.bedName(bed))}
function doUndo(){if(!undo.length){heard('Nothing to undo.');return}S=JSON.parse(undo.pop());$('#undo').hidden=!undo.length;ask=null;save();render();heard('Last entry undone.');say('Undone')}
function run(cmd,cb,raw){
  const bed=cb||sheetBed||(now()-S.curT<3*MIN?S.cur:null),p=bed&&S.pts[bed];
  const need=()=>{heard('Which bed? Say it with the bed name.');say('Which bed?');return true};
  switch(cmd.c){
   case'sickest':{const r=ranked().slice(0,3);view='board';if(!r.length)say('No patients on the board');else say(r.map((x,i)=>`${i?'then ':''}${sayBed(x.p.bed)}, ${x.a.A[0]?speakable(x.a.A[0].t):E.BAND[x.a.band]}`).join('. ')+(r[0].a.next[0]?`. For ${sayBed(r[0].p.bed)}: ${speakable(r[0].a.next[0].t)}`:''));heard('Sickest first.');render();return true}
   case'due':{const d=dueList().filter(x=>x.at<=now()+10*MIN);view='due';say(d.length?`${d.length} due. ${d.slice(0,4).map(x=>`${sayBed(x.bed)}, ${speakable(x.t)}`).join('. ')}`:'Nothing due in the next ten minutes');render();return true}
   case'handover':{if(cb&&p){openSheet(bed);say(spoken(p))}else{view='hand';const r=ranked();say(`${r.length} patients. ${r.map(x=>spoken(x.p,true)).join('. ')}`);render()}return true}
   case'summary':if(!p)return need();S.cur=bed;S.curT=now();say(spoken(p));openSheet(bed);return true;
   case'next':{if(!p)return need();const a=an(p);say(a.next.slice(0,3).map(n=>speakable(n.t)).join('. Then ')||'Keep monitoring');openSheet(bed);return true}
   case'gas':case'ecg':case'miss':case'ddx':case'pilot':{if(!p)return need();const t=Agents.team(p,now(),{int:S.set.int});openSheet(bed);const k={gas:'abg',ecg:'ecg',miss:'safe',ddx:'ddx',pilot:'safe'}[cmd.c];const d=document.querySelector(`[data-k="ag-${k}"]`);if(d){d.open=true;d.scrollIntoView({block:'center'})}
    const o={gas:t.g?`${t.g.title}. ${t.g.W[0]||t.g.C[0]||''}`:'I need pH and p C O 2 for this bed first',ecg:t.ec?`${t.ec.title}. ${t.ec.F[0]?.a||''}`:'No ECG entered for this bed',miss:t.s.length?t.s.slice(0,3).map(x=>x.t.replace(/\.$/,'')).join('. '):'No gaps in what is recorded',ddx:t.d.length?'Do not miss: '+t.d.slice(0,4).map(x=>x.t).join(', '):p.cc.length?'No can’t-miss list for this complaint yet':'Record a complaint first'};
    const all=speak3([cmd.c==='pilot'?`${spoken(p,true)}. ${o.miss}${t.d.length?'. '+o.ddx:''}${t.g?'. Gas: '+t.g.title:''}`:o[cmd.c]]);say(`${sayBed(bed)}. ${all}`);heard(all,E.bedName(bed));return true}
   case'undo':doUndo();return true;
   case'again':Voice.again();return true;
   case'pause':Voice.say('Listening off');setTimeout(Voice.stop,900);return true;
   case'quiet':Voice.hush();Voice.quiet=true;heard('Silent. Say “talk to me” to hear me again.');return true;
   case'speak':Voice.quiet=false;say('Speaking again');return true;
   case'clear':if(!p)return need();snap();archive(bed,'Cleared');say(`${sayBed(bed)} cleared. Say undo to bring it back`);save();render();return true;
   case'move':{const a=resolve(cmd.a),b=cmd.b.endsWith('?')?(S.pts[cmd.b.slice(0,2)+'A']?cmd.b.slice(0,2)+'B':cmd.b.slice(0,2)+'A'):cmd.b;if(!a||!S.pts[a])return need();move(a,b);return true}
   case'shock':if(!S.code)return false;snap();S.code.sh.push(now());say(`Shock ${S.code.sh.length}. Resume CPR`);heard(`Shock ${S.code.sh.length} recorded. Resume CPR.`,E.bedName(S.code.bed));note(S.code.bed,`Shock ${S.code.sh.length}`);save();render();return true;
   case'rosc':if(!S.code)return false;endCode();return true;
  }return false}
function move(a,b){if(S.pts[b]){heard(`${E.bedName(b)} is occupied.`);say(`${sayBed(b)} is occupied`);return}snap();const p=S.pts[a];p.bed=b;S.pts[b]=p;delete S.pts[a];delete S.said[a];S.cur=b;S.curT=now();if(S.code?.bed===a)S.code.bed=b;if(sheetBed===a)sheetBed=b;note(b,`Moved from ${E.bedName(a)}`);heard(`Moved to ${E.bedName(b)}.`,E.bedName(a));say(`Moved to ${sayBed(b)}`);save();render()}
function note(bed,t){const p=S.pts[bed];if(p)p.ev.push({k:'n',t2:t,t:now(),id:Math.random().toString(36).slice(2)})}
const spoken=(p,short)=>{const a=an(p);const o=[sayBed(p.bed),p.age!==undefined?`${p.age} ${p.sex==='F'?'female':p.sex==='M'?'male':''}`:'',p.cc.slice(0,2).map(c=>c[0]).join(', '),E.BAND[a.band]];if(a.l.sbp)o.push(`BP ${a.l.sbp}${a.l.dbp?' by '+a.l.dbp:''}`);if(!short){o.push(speakable(E.vline({l:{...a.l,sbp:0}},', ')));const d=E.drugsOf(p).slice(-4).map(d=>d.n).join(', ');if(d)o.push('given '+d)}if(a.next[0])o.push('next, '+speakable(a.next[0].t));return o.filter(Boolean).join(', ')};

/* ---------- code timer ---------- */
function startCode(bed){if(S.code)return;S.code={bed,t0:now(),sh:[],adr:[],cy:0,al:0};note(bed,'Code started');say('Code started. Start CPR. Attach the defibrillator',{urgent:true})}
function endCode(){const c=S.code;if(!c)return;snap();note(c.bed,`Code ended after ${Math.round((now()-c.t0)/MIN)} min, ${c.sh.length} shocks, ${c.adr.length} adrenaline`);const p=S.pts[c.bed];if(p){p.cc=p.cc.filter(x=>x[1]!=='arrest');p.find=p.find.filter(x=>x[0]!=='VF')}S.code=null;heard('Code stopped. Recheck vitals and take a 12-lead ECG.',E.bedName(c.bed));say('Code stopped. Recheck vitals, twelve lead E C G, and avoid hypoxia and hypotension');save();render()}
const mmss=ms=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
function codeTick(){const c=S.code,el=$('#code');el.hidden=!c;if(!c)return;const n=now(),cy=Math.floor((n-c.t0)/12e4),la=c.adr.at(-1);
  if(cy>c.cy){c.cy=cy;say('Two minutes. Rhythm check, swap compressor',{urgent:true});save()}
  const ad=la?la+4*MIN:c.t0+MIN;if(n>=ad&&c.al<ad){c.al=n;say(la?'Four minutes since adrenaline. Next dose due':'Adrenaline: give now if non-shockable',{});save()}
  const h=`<div class="wrap"><div><strong>Code, ${E.bedName(c.bed)}</strong></div><div class="clock">${mmss(n-c.t0)}</div><p>Rhythm check in ${mmss(12e4-(n-c.t0)%12e4)}. Adrenaline ${c.adr.length} given${la?`, last ${mmss(n-la)} ago`:''}. Shocks ${c.sh.length}.</p><div class="row"><button data-code="adr">Adrenaline 1 mg</button><button data-code="sh">Shock</button><button data-code="end">Pulse back / stop</button></div></div>`;
  if(!el.firstChild)el.innerHTML=h;else{const t=document.createElement('div');t.innerHTML=h;el.querySelector('.clock').textContent=t.querySelector('.clock').textContent;el.querySelector('p').textContent=t.querySelector('p').textContent;el.querySelector('strong').textContent=t.querySelector('strong').textContent}}

/* ---------- reminders ---------- */
function dueList(){const o=[];for(const p of occupied()){const a=an(p);o.push({bed:p.bed,at:a.due,t:a.lastV?'Vitals':'First vitals',k:'v'});for(const r of a.RC)o.push({bed:p.bed,at:now()-1,t:r,k:'r'});for(const t of a.tasks)o.push({bed:p.bed,at:t.at,t:t.t,k:'t',id:t.id})}return o.sort((x,y)=>x.at-y.at)}
function shift(t=now()){const h=new Date(t).getHours();const n=h<8?'Night':h<16?'Morning':'Afternoon';const e=new Date(t);e.setHours(h<8?8:h<16?16:24,0,0,0);return{n,e:e.getTime()}}
function tick(){
  codeTick();const sh=shift(),left=Math.max(0,sh.e-now());$('#shift').textContent=`${sh.n} shift, ${Math.floor(left/36e5)} h ${Math.floor(left/MIN)%60} min left. ${occupied().length} patients`;
  if(hold&&now()-hold.t>MIN)hold=null;
  if(!S.set.alerts||S.code)return;
  const out=[];for(const d of dueList())if(d.at<=now()){const k=d.k+(d.id||d.t);const m=S.said[d.bed]=S.said[d.bed]||{};if(!m[k]||(now()-m[k]>10*MIN)){m[k]=now();out.push(d)}}
  if(out.length&&Voice.on){const v=out.filter(x=>x.k==='v'),r=out.filter(x=>x.k!=='v');const t=[...r.map(x=>`${sayBed(x.bed)}: ${speakable(x.t)}`),v.length?`Vitals due: ${v.map(x=>sayBed(x.bed)).join(', ')}`:''].filter(Boolean).join('. ');say(t);heard(t);save()}
  if(left<15*MIN&&S.hs!==sh.e&&occupied().length){S.hs=sh.e;say('Fifteen minutes to shift change. Your handover is ready');save()}
}
/* ---------- drawing ---------- */
const age=t=>{const m=Math.round((now()-t)/MIN);return m<1?'now':m<60?m+' min ago':Math.floor(m/60)+' h '+m%60+' min ago'};
const dueTxt=a=>{const m=Math.round(-a.od/MIN);return m<0?`${-m} min late`:m===0?'due now':`in ${m} min`};
const cls=b=>'b'+b;
function vBoard(){
  const r=ranked();
  if(!r.length)return `<div class="empty"><h2>No patients yet</h2><p>Tap the mic once and talk as you work. The bed name comes first.</p><p><code>“Red one, 45 year old male, chest pain, BP 90 by 60, pulse 120, saturation 88.”</code></p><p class="dim">Vitals, drugs, results and reminders file themselves. Say “undo” if I mishear.</p></div>`+map();
  const{p,a}=r[0];
  return `<div class="cols"><div class="q"><button class="focus ${cls(a.band)}" data-bed="${p.bed}"><span class="hd"><span class="bed">${p.bed}</span><span class="who">${esc(E.who(p))}, ${esc(p.cc.map(c=>c[0]).slice(0,2).join(', ').toLowerCase()||'complaint not recorded')}</span></span><span class="why">${esc(a.A.slice(0,3).map(x=>x.t).join(', ')||E.BAND[a.band])}</span><span>${esc(E.vline(a)||'No vitals yet')}</span>${a.next[0]?`<span class="nx"><strong>Next:</strong> ${esc(a.next[0].t)}</span>`:''}</button>
  ${r.slice(1,6).map(({p,a})=>`<button data-bed="${p.bed}"><span class="tag ${cls(a.band)}">${p.bed}</span><span><b>${esc(a.A[0]?.t||p.cc[0]?.[0]||E.BAND[a.band])}</b><span class="dim sm">${esc(E.who(p))}, ${esc((a.next[0]?.t||'keep monitoring').split(/; |\. | \(/)[0])}</span></span><span class="sm ${a.od>0?'late':'dim'}">${dueTxt(a)}</span></button>`).join('')}</div>${map()}</div>`}
function map(){
  const cell=b=>{const p=S.pts[b],on=S.cur===b&&now()-S.curT<3*MIN?' on':'';if(!p)return `<button class="e${on}" data-bed="${b}" aria-label="${E.bedName(b)}, empty"><span class="r">${b}</span><small>Empty</small></button>`;const a=an(p);
    return `<button class="${cls(a.band)}${on}" data-bed="${b}" aria-label="${E.bedName(b)}, ${E.BAND[a.band]}"><span class="r"><span>${b}</span><span>${a.N&&a.N.miss.length<4?a.N.s:''}</span></span><small>${esc(E.who(p))} ${esc(p.cc[0]?.[0]||'')}</small><small>${a.lastV?dueTxt(a):'No vitals'}</small></button>`};
  return `<div style="display:grid;gap:20px"><div><div class="zone"><h2>Redzone</h2><span class="dim sm">Number is NEWS2</span></div><div class="map red">${RED.map(cell).join('')}</div></div><div><div class="zone"><h2>HDU</h2><span class="dim sm">A and B share a bed</span></div><div class="map hdu">${HDU.map(cell).join('')}</div></div></div>`}
function vDue(){const d=dueList();return `<h2>What is due</h2>${d.length?`<div>${d.map(x=>`<div class="task"><span class="when ${x.at<=now()?'late':''}">${x.at<=now()?'Now':E.hm(x.at)}</span><button style="text-align:left;padding:0" data-bed="${x.bed}"><strong>${E.bedName(x.bed)}</strong><br>${esc(x.t)}</button>${x.k==='t'?`<button class="btn" data-done="${x.bed}|${x.id}">Done</button>`:'<span></span>'}</div>`).join('')}</div>`:'<p class="dim">Nothing scheduled. Say “repeat ABG in 30 minutes” with a bed name.</p>'}`}
const handText=()=>`ED HANDOVER, ${shift().n} shift, ${new Date().toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}\n${occupied().length} patients, sickest first\n\n`+ranked().map(x=>E.sbar(x.p,now(),{int:S.set.int})).join('\n\n');
function vHand(){const r=ranked();return `<div style="display:grid;gap:12px"><h2>Handover, sickest first</h2>${r.length?`<div class="bar"><button class="pri" data-copy="all">Copy all</button>${navigator.share?'<button class="btn" data-share="all">Share</button>':''}<button class="btn" data-speak="all">Read aloud</button></div><p class="dim sm">Check against the case sheets before you use it.</p>${r.map(x=>`<pre class="sb">${esc(E.sbar(x.p,now(),{int:S.set.int}))}</pre>`).join('')}`:'<p class="dim">No patients on the board.</p>'}</div>
  ${S.arch.length?`<div style="display:grid;gap:12px"><h2>Left in the last 48 hours</h2>${S.arch.map((p,i)=>`<details class="g"><summary>${E.bedName(p.bed)}, ${esc(E.who(p))}, ${esc(p.dispo)} at ${E.hm(p.out)}</summary><pre class="sb">${esc(p.sum)}</pre><p style="padding:10px 0"><button class="btn" data-back="${i}">Bring back</button></p></details>`).join('')}</div>`:''}`}
const SAYS=[['Admit','Red one, 45 year old male, chest pain'],['Vitals','BP 90 by 60, pulse 120, saturation 88, GCS 14, sugar 62'],['Drugs','Aspirin 325 mg given. Noradrenaline started'],['Tests','ECG done, ST elevation. Potassium 6.8, pH 7.1'],['Scan','EF 30, IVC collapsed, B lines both sides'],['Blood gas','pH 7.1, pCO2 30, sodium 135, chloride 95. Interpret ABG'],['Co-pilot','What am I missing. Differential. Full review red one'],['Reminder','Repeat ABG in 30 minutes'],['Ask','Who is sickest. What is pending. What next. Summary red one'],['Fix','Undo'],['Move','Move red one to H two bravo'],['Leave','Red one shifted to ICU'],['Arrest','Red one cardiac arrest. Shock given. Pulse is back'],['Handover','Give me the handover']];
function glist(q){q=(q||'').toLowerCase().trim();const G=Agents.GL.filter(g=>!q||g.join(' ').toLowerCase().includes(q)||KB.PATH[g[5]].t.toLowerCase().includes(q));
  const P=Object.entries(KB.PATH).filter(([id,P])=>!q||P.t.toLowerCase().includes(q)||P.s.some(([t])=>(typeof t==='function'?t({x:{},ev:[]}):t).toLowerCase().includes(q)));
  return `<div><h2>Recent guidelines</h2><p class="dim sm" style="padding-top:6px">Newest first, short notes in my words. Checked 25 December 2026. This list does not update itself.</p>${G.map(g=>`<div class="gl"><span class="dim sm">${gd(g[0])}</span><h3>${esc(g[1])}: ${esc(g[2])}</h3><p>${esc(g[3])}</p><a href="${esc(g[4])}" target="_blank" rel="noopener noreferrer">Open source</a></div>`).join('')||'<p style="padding:12px 0">Nothing in the guideline list matches.</p>'}</div>
  <div><h2>Treatment pathways</h2><p class="dim sm" style="padding-top:6px">Adult doses. They open by themselves on a patient when the findings fit. Check against your hospital protocol.</p>${P.map(([id,P])=>`<details class="g" data-k="p-${id}"><summary>${P.t}</summary><ol class="plain">${P.s.map(([t])=>`<li>${esc(typeof t==='function'?t({x:{},ev:[]}):t)}</li>`).join('')}</ol>${P.u?`<p style="padding-bottom:12px"><a href="${esc(P.u)}" target="_blank" rel="noopener noreferrer">Source (needs internet)</a></p>`:'<p class="dim sm" style="padding-bottom:12px">Standard practice summary, no single source linked.</p>'}</details>`).join('')||'<p style="padding:12px 0">No pathway matches.</p>'}</div>`}
let gq='';
function vGuide(){return `<label class="f">Search guidelines, drugs and pathways<input id="gq" type="search" placeholder="sepsis, tenecteplase, potassium" value="${esc(gq)}"></label><div id="gres" style="display:grid;gap:22px">${glist(gq)}</div><div><h2>What you can say</h2><div>${SAYS.map(([a,b])=>`<div class="task" style="grid-template-columns:86px minmax(0,1fr)"><strong>${a}</strong><span>“${b}”</span></div>`).join('')}</div></div>
 <div style="display:grid;gap:8px"><h2>How it decides</h2><p>Risk colour comes from <a href="${KB.U.news}" target="_blank" rel="noopener noreferrer">NEWS2</a> (Royal College of Physicians) plus red flags such as MAP below 65, shock index 1 or more, GCS 8 or less, or lactate 4 or more. NEWS2 is not used under 16 or in pregnancy.</p><p>The co-pilot agents are sets of fixed rules, not an AI model. That is why they work with no internet and always give the same answer to the same facts.</p><p>It works by fixed rules. It suggests; it does not diagnose, and it only knows what it has heard.</p></div>`}
const keepOpen=(el,fn)=>{const o=[...el.querySelectorAll('details[open]')].map(d=>d.dataset.k);fn();o.forEach(k=>{if(k){const d=el.querySelector(`[data-k="${k}"]`);if(d)d.open=true}})};
function render(){keepOpen($('#main'),render0)}
function render0(){
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===view));
  $('#demo').hidden=!S.demo;$('#ask').hidden=!ask;
  $('#main').innerHTML=`<section class="v">${{board:vBoard,due:vDue,tools:vTools,hand:vHand,guide:vGuide}[view]()}</section>`;
  if(sheetBed&&!$('#sheet').contains(document.activeElement?.matches?.('input,select')?document.activeElement:null))drawSheet();
  codeTick()}
/* co-pilot team */
const dot=lv=>`<i class="b${lv}"></i>`,li=x=>`<li>${x}</li>`;
function pilot(p){const t=Agents.team(p,now(),{int:S.set.int,code:S.code?.bed===p.bed}),A=[];
  const ag=(k,n,lv,sum,body)=>A.push(`<details class="ag" data-k="ag-${k}"><summary>${dot(lv)}<span><b>${n}</b><span>${esc(sum)}</span></span></summary><div class="in">${body}</div></details>`);
  if(t.s.length)ag('safe','Safety Critic',t.s[0].lv,t.s[0].t+(t.s.length>1?` (+${t.s.length-1} more)`:''),`<ul>${t.s.map(x=>li(esc(x.t))).join('')}</ul>`);else ag('safe','Safety Critic',0,'No gaps found in what is recorded','<p>It can only check what it has heard or been told.</p>');
  if(t.d.length)ag('ddx','Differential Engine',t.d[0].s>=3?3:2,'Do not miss: '+t.d.slice(0,3).map(x=>x.t.toLowerCase()).join(', '),`<p class="dim sm">Ordered by how well the recorded facts fit, not by probability.</p><ul>${t.d.map(x=>li(`<strong>${esc(x.t)}</strong>${x.s>=3?' <span class="wn sm">fits now</span>':''}<br>${esc(x.w)}. <em>${esc(x.c)}.</em>`)).join('')}</ul>`);
  if(t.g)ag('abg','Gas Reader',t.g.lv,t.g.title,gasBody(t.g));
  if(t.ec)ag('ecg','ECG Reader',t.ec.lv,t.ec.title,ecgBody(t.ec));
  if(t.t.length)ag('tox','Tox Guardian',t.t[0].lv,t.t[0].t,`<ul>${t.t.map(x=>li(`<strong>${esc(x.t)}</strong>. ${esc(x.why)}.<br>${esc(x.act)}.`)).join('')}</ul>`);
  if(t.sc.length)ag('sc','Scores',t.sc.some(x=>x[2]&&x[2]!=='Low risk')?2:0,t.sc.map(x=>`${x[0]} ${x[1]}`).join(', '),`<ul>${t.sc.map(x=>li(`${esc(x[0])}: <strong>${esc(x[1])}</strong> ${esc(x[2])}`)).join('')}</ul>`);
  const gl=Agents.GL.filter(g=>t.a.paths.some(x=>x.id===g[5]));if(gl.length)ag('gl','Guideline Keeper',1,gl[0][2],`<ul>${gl.map(g=>li(`<strong>${esc(g[2])}</strong> (${gd(g[0])}). ${esc(g[3])} <a href="${esc(g[4])}" target="_blank" rel="noopener noreferrer">Source</a>`)).join('')}</ul>`);
  return `<div><h2>Co-pilot</h2><p class="dim sm" style="padding-top:4px">Rule-based checks running on this device. Tap one to open it.</p>${A.join('')}<div class="bar" style="padding-top:10px"><button class="btn" data-tool="abg">Enter ABG</button><button class="btn" data-tool="ecg">Enter ECG</button></div></div>`}
const gd=d=>new Date(d+'-15').toLocaleDateString('en-IN',{month:'short',year:'numeric'});
const gasBody=g=>`${g.W.map(x=>`<p class="wn">${esc(x)}</p>`).join('')}<ul>${g.S.map(x=>li(esc(x))).join('')}</ul>${g.C.length?`<p><strong>Think of:</strong> ${esc(g.C.join('. '))}.</p>`:''}${g.est?`<p class="dim sm">Bicarbonate ${g.hco3} was calculated from pH and pCO₂.</p>`:''}`;
const ecgBody=e=>`<ul>${e.F.map(x=>li(`<strong>${esc(x.t)}</strong>. ${esc(x.a)}`)).join('')}</ul>${e.S.length?`<p class="dim">${esc(e.S.join('. '))}.</p>`:''}`;
/* tools tab */
let tool='abg',tbed='';const TF={abg:{},ecg:{ste:[],pat:[]}};
const GF=[['ph','pH','7.25'],['pco2','pCO₂ mmHg','30'],['hco3','HCO₃','12'],['na','Sodium','138'],['cl','Chloride','100'],['alb','Albumin g/dl','4'],['lact','Lactate','2'],['po2','pO₂ mmHg','90'],['fio2','FiO₂ %','21'],['sugar','Sugar','120'],['age','Age','50']];
const EF=[['rate','Rate','80'],['pr','PR ms','160'],['qrs','QRS ms','90'],['qt','QT ms','400']];
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:undefined};
const gasOf=()=>{const o={};for(const[k]of GF)o[k]=num(TF.abg[k]);if(o.fio2<=1)o.fio2*=100;o.ven=!!TF.abg.ven;o.copd=!!TF.abg.copd;return o};
const ecgOf=()=>{const o={ste:TF.ecg.ste,pat:TF.ecg.pat,rh:TF.ecg.rh||'',sex:TF.ecg.sex};for(const[k]of EF)o[k]=num(TF.ecg[k]);return o};
const LIM={ph:[6.5,7.9],pco2:[5,200],hco3:[1,60],na:[90,200],cl:[60,150],alb:[.5,6.5],lact:[.1,30],po2:[15,650],fio2:[21,100],sugar:[10,1500],age:[0,115],rate:[15,350],pr:[40,600],qrs:[40,300],qt:[150,800]};
function toolRes(){let x,h;const bad=Object.entries(tool==='abg'?gasOf():ecgOf()).filter(([k,v])=>LIM[k]&&v!==undefined&&(v<LIM[k][0]||v>LIM[k][1])).map(([k])=>[...GF,...EF].find(f=>f[0]===k)[1]);
  if(bad.length)return `<div class="res b2"><h3>Check ${esc(bad.join(', '))}</h3><p>That value is outside what is possible.</p></div>`;
  if(tool==='abg'){x=Agents.abg(gasOf());if(!x)return '<div class="res b1"><h3>Enter pH and pCO₂ to start</h3><p>Add sodium and chloride for the anion gap.</p></div>';h=gasBody(x)}
  else{const e=ecgOf();x=Agents.ecg(e);if(!x.F.length&&!x.S.length)return '<div class="res b1"><h3>Describe the trace below</h3><p>It reads what you enter. It cannot see the ECG itself.</p></div>';h=ecgBody(x)}
  return `<div class="res b${x.lv}"><h3>${esc(x.title)}</h3></div><div style="padding:12px 0;display:grid;gap:8px">${h}</div>`}
function vTools(){const beds=ranked().map(x=>x.p.bed).sort();if(tbed&&!S.pts[tbed])tbed='';
  const inp=(o,F)=>`<div class="grid">${F.map(([k,l,ph])=>`<label class="f">${l}<input id="t-${k}" data-tf="${k}" inputmode="decimal" placeholder="${ph}" value="${esc(o[k]??'')}"></label>`).join('')}</div>`;
  return `<div class="seg"><button data-seg="abg" aria-pressed="${tool==='abg'}">Blood gas</button><button data-seg="ecg" aria-pressed="${tool==='ecg'}">ECG</button></div>
  <div id="tres" aria-live="polite">${toolRes()}</div>
  ${tool==='abg'?`${inp(TF.abg,GF)}<div class="chips"><label><input type="checkbox" id="t-ven" data-tc="ven" ${TF.abg.ven?'checked':''}><span>Venous sample</span></label><label><input type="checkbox" id="t-copd" data-tc="copd" ${TF.abg.copd?'checked':''}><span>COPD</span></label></div>`
  :`${inp(TF.ecg,EF)}<label class="f">Rhythm<select id="t-rh" data-tf="rh">${Agents.RH.map(([v,l])=>`<option value="${v}" ${(TF.ecg.rh||'')===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <div><h3 style="padding-bottom:8px">ST elevation in</h3><div class="chips">${Agents.LEADS.map((l,i)=>`<label><input type="checkbox" id="t-l${i}" data-lead="${l}" ${TF.ecg.ste.includes(l)?'checked':''}><span>${l}</span></label>`).join('')}</div><p class="dim sm" style="padding-top:8px">Usual limits: 1 mm in most leads. V2–V3: 2.5 mm in men under 40, 2 mm in men 40 and over, 1.5 mm in women. V7–V9 and V4R: 0.5 mm.</p></div>
  <div><h3>Also look for</h3>${Agents.EP.map(e=>`<div class="ck"><input type="checkbox" id="t-p${e[0]}" data-pat="${e[0]}" ${TF.ecg.pat.includes(e[0])?'checked':''}><label for="t-p${e[0]}">${esc(e[1])}</label></div>`).join('')}</div>`}
  <div class="bar" style="align-items:end"><label class="f" style="flex:1">Save to bed<select id="t-bed" data-tbed="1"><option value="">Choose bed</option>${beds.map(b=>`<option ${b===tbed?'selected':''}>${b}</option>`).join('')}</select></label><button class="pri" data-tsave="1">Save</button><button class="btn" data-tclear="1">Clear</button></div>`}
function toolSave(){if(!tbed){heard('Choose a bed to save to.');return}const p=S.pts[tbed];
  if(tool==='abg'){const g=gasOf(),x=Agents.abg(g);if(!x){heard('Enter pH and pCO₂ first.');return}snap();const v={};for(const k of ['ph','pco2','hco3','na','cl','alb','lact','po2','fio2'])if(g[k]!==undefined)v[k]=g[k];if(g.ven)delete v.po2;p.ven=g.ven;const t=now();p.ev.push({k:'l',v,t,id:Math.random().toString(36).slice(2),raw:'ABG tool'});if(g.sugar)p.ev.push({k:'v',v:{sugar:g.sugar},t,id:Math.random().toString(36).slice(2)});p.done.abg=p.done.abg||t;note(tbed,'Gas: '+x.title);heard(x.title,E.bedName(tbed));say(`${sayBed(tbed)}. ${speakable(x.title)}`)}
  else{const e=ecgOf(),x=Agents.ecg(e);if(!x.F.length&&!x.S.length){heard('Enter something from the ECG first.');return}snap();const old=(p.ecg?.fed)||[];p.find=p.find.filter(q=>!old.includes(q[0]));e.fed=[];const TG={'ST elevation':'stemi acs','Tall T waves':'hyperk'};for(const q of x.F)if(q.f&&!p.find.some(y=>y[0]===q.f)){p.find.push([q.f,TG[q.f]||'']);e.fed.push(q.f)}p.ecg=e;p.done.ecg=p.done.ecg||now();note(tbed,'ECG: '+x.title);heard(x.title,E.bedName(tbed));say(`${sayBed(tbed)}. ${speakable(x.title)}`)}
  TF[tool]=tool==='abg'?{}:{ste:[],pat:[]};save();const b=tbed;tbed='';view='board';render();openSheet(b)}
/* patient sheet */
function spark(p,k){const s=E.series(p,k).slice(-12);if(s.length<2)return '';const v=s.map(x=>x[1]),a=Math.min(...v),b=Math.max(...v),t0=s[0][0],t1=s.at(-1)[0]||1;const pt=s.map(([t,y])=>[3+94*(t-t0)/((t1-t0)||1),21-18*(y-a)/((b-a)||1)]);return `<svg viewBox="0 0 100 24" width="100%" height="24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pt.map(x=>x.map(n=>n.toFixed(1)).join()).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`}
function openSheet(b){sheetBed=b;S.cur=b;S.curT=now();drawSheet(true);if(!$('#sheet').open)$('#sheet').showModal();$('#sheet').append($('#dock'));}
function closeSheet(){document.body.append($('#dock'));$('#sheet').close();sheetBed=null;$('#sheet').innerHTML=''}
function drawSheet(top){keepOpen($('#sheet'),()=>drawSheet0(top))}
function drawSheet0(top){
  const b=sheetBed,p=S.pts[b],el=$('#sheet'),y=el.scrollTop,dock=$('#dock');const inside=el.contains(dock);if(inside)document.body.append(dock);
  if(!p){el.innerHTML=`<div class="sh b1"><span class="bed">${b}</span><div>Empty bed</div><button data-x="1">Close</button></div><div class="bd"><h2>Admit to ${E.bedName(b)}</h2><p>Say or type age, sex and complaint below. The bed name is already set.</p><p class="dim">“60 year old female, fever, cough, BP 100 by 60”</p></div>`}
  else{const a=an(p),hot={sbp:a.l.sbp<100,hr:a.l.hr>110||a.l.hr<50,rr:a.l.rr>=25||a.l.rr<=8,spo2:a.l.spo2<(p.s2?88:94),temp:a.l.temp>=39||a.l.temp<=35,gcs:a.l.gcs<15,sugar:a.l.sugar<70||a.l.sugar>=300};
   const vit=[['sbp','BP',a.l.sbp?`${a.l.sbp}/${a.l.dbp||'?'}`:'–'],['hr','Pulse',a.l.hr],['spo2','SpO₂',a.l.spo2],['rr','Resp',a.l.rr],['gcs','GCS',a.l.gcs],['temp','Temp',a.l.temp],['sugar','Sugar',a.l.sugar>=600?'High':a.l.sugar]];if(a.map)vit.push(['','MAP',a.map]);if(a.si)vit.push(['si','Shock ix',a.si]);
   el.innerHTML=`<div class="sh ${cls(a.band)}"><span class="bed">${b}</span><div>${esc(E.who(p))}${p.wt?`, ${p.wt} kg`:''}<br>${E.BAND[a.band]}${a.N&&a.N.miss.length<6?`, NEWS2 ${a.N.s}${a.N.miss.length?'+':''}`:a.child?', use PEWS':a.preg?', use obstetric score':''}</div><button data-x="1">Close</button></div>
   <div class="bd">
   <div style="display:grid;gap:12px"><div class="vit">${vit.map(([k,n,v])=>`<div class="${hot[k]||(k==='si'&&a.si>=1)?'hot':''}"><span class="sm dim">${n}</span><strong>${v??'–'}</strong>${k&&k!=='si'?spark(p,k):''}</div>`).join('')}</div><p class="dim sm">${a.lastV?`Vitals ${age(a.lastV)}, next ${dueTxt(a)}`:'No vitals yet'}${p.o2?`. ${esc(cap(p.o2.how))}`:''}${a.N?.miss.length?`. NEWS2 still needs ${a.N.miss.join(', ')}`:''}</p>
   ${Object.keys(a.b).length?`<p>${Object.entries(a.b).map(([k,v])=>`${E.LN[k]} <strong>${esc(v)}</strong>`).join(', ')}</p>`:''}</div>
   ${a.A.length?`<ul class="al">${a.A.map(x=>`<li class="${cls(x.lv)}">${esc(x.t)}${x.why?`<span>${esc(x.why)}</span>`:''}</li>`).join('')}</ul>`:''}
   ${pilot(p)}
   <div><h3>${esc(p.cc.map(c=>c[0]).join(', ')||'Complaint not recorded')}</h3><p>${esc([p.hx.join(', '),[...p.find.map(f=>f[0]),...p.us].join(', ')].filter(Boolean).join('. '))}</p><p class="${p.alg.length?'wn':'dim'}">Allergies: ${esc(p.alg.join(', ')||(p.nkda?'none known':'not recorded'))}</p></div>
   ${a.RC.length||a.tasks.length?`<div><h3>Waiting for you</h3>${a.RC.map(r=>`<p class="wn" style="padding:8px 0">${esc(r)}</p>`).join('')}${a.tasks.map(t=>`<div class="task"><span class="when ${t.at<=now()?'late':''}">${E.hm(t.at)}</span><span>${esc(t.t)}</span><button class="btn" data-done="${b}|${t.id}">Done</button></div>`).join('')}</div>`:''}
   ${a.paths.map(x=>`<div><div class="zone"><h2>Consider: ${esc(x.title)}</h2><button class="sm dim" data-off="${x.id}">Not this</button></div><p class="dim sm">${esc(x.why)}. Adult doses, confirm before giving.</p><ul class="steps">${x.steps.map(s=>`<li><input type="checkbox" id="s-${s.key}" data-tick="${s.key}" ${s.done?'checked':''}><label for="s-${s.key}" class="${s.done?'ok':''}">${esc(s.t)}</label></li>`).join('')}</ul>${x.u?`<a class="sm" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">Source guideline</a>`:''}</div>`).join('')}
   <div class="bar"><button class="pri" data-copy="${b}">Copy handover</button><button class="btn" data-ref="${b}">Referral letter</button><button class="btn" data-speak="${b}">Read aloud</button></div><div id="refbox"></div>
   <div><h3>Timeline</h3>${[...p.ev].reverse().map(e=>`<div class="ev"><span class="dim sm">${E.hm(e.t)}</span><span>${e.k==='v'?esc(E.vline({l:e.v})||(e.v.nobp?'BP not recordable':''))+(e.gt?` (${esc(e.gt)})`:''):e.k==='l'?Object.entries(e.v).map(([k,v])=>`${E.LN[k]} ${esc(v)}`).join(', '):e.k==='d'?`<strong>${esc(cap(e.n))}</strong>${e.dose?` ${e.dose} ${e.u}`:''}${e.rt?' '+e.rt:''}${e.stop?' stopped':''}`:esc(e.t2)}${e.w?`<br><span class="wn sm">${esc(e.w.join('. '))}</span>`:''}${e.vo&&e.k!=='n'?`<br><span class="dim sm">Heard: “${esc((e.raw||'').trim().slice(0,90))}”</span>`:''}</span><button data-del="${e.id}" aria-label="Delete this entry">×</button></div>`).join('')||'<p class="dim">Nothing yet.</p>'}
   ${Object.values(a.tot).filter(t=>t.c>1).map(t=>`<p style="padding-top:8px"><strong>Total ${esc(t.n)}:</strong> ${+t.s.toFixed(2)} ${t.u} in ${t.c} doses</p>`).join('')}</div>
   <details class="g" data-k="edit"><summary>Edit details</summary><div style="display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));padding-bottom:16px">
    <label class="f">Age<input id="e-age" data-ed="age" inputmode="decimal" value="${esc(p.age??'')}"></label><label class="f">Sex<select id="e-sex" data-ed="sex">${['','F','M'].map(x=>`<option value="${x}" ${(p.sex||'')===x?'selected':''}>${{'':'Not set',F:'Female',M:'Male'}[x]}</option>`).join('')}</select></label>
    <label class="f">Weight, kg<input id="e-wt" data-ed="wt" inputmode="decimal" value="${esc(p.wt??'')}"></label><label class="f">Vitals every, min<input id="e-ev" data-ed="every" inputmode="numeric" value="${esc(p.every??'')}" placeholder="Auto ${a.every}"></label>
    <label class="f">SpO₂ target<select id="e-s2" data-ed="s2"><option value="">94–98%</option><option value="1" ${p.s2?'selected':''}>88–92% (CO₂ retainer)</option></select></label><label class="f">Move to<select id="e-mv" data-mv="1"><option value="">Choose bed</option>${BEDS.filter(x=>!S.pts[x]).map(x=>`<option>${x}</option>`).join('')}</select></label></div>
    <button class="btn" data-clear="${b}">Clear this bed</button></details></div>`}
  if(inside)el.append(dock);el.scrollTop=top?0:y}
function drawSettings(){const c=S.set;sheetBed=null;const el=$('#sheet');el.innerHTML=`<div class="sh b1"><h2 style="flex:1">Settings</h2><button data-x="1">Close</button></div><div class="bd">
 <div>${[['read','Read back what it heard'],['dose','Ask “correct?” before saving spoken drug doses'],['alerts','Speak alerts and reminders'],['auto','Start listening when the app opens']].map(([k,t])=>`<label class="sw"><span>${t}</span><input type="checkbox" id="o-${k}" data-opt="${k}" ${c[k]?'checked':''}></label>`).join('')}
 ${['Stable','Watch','Urgent','Critical'].map((t,i)=>`<label class="sw"><span>${t}: vitals every (min)</span><input type="number" id="o-i${i}" min="5" max="720" data-int="${i}" value="${c.int[i]}"></label>`).join('')}</div>
 <div style="display:grid;gap:10px"><h3>Voice pack</h3><p id="vp" class="dim">Checking…</p><progress id="pg" max="1" value="0" hidden></progress></div>
 <div style="display:grid;gap:10px"><h3>Your data</h3><p>Everything stays in this browser on this phone. There is no account, cloud copy or automatic backup. Use bed numbers, never names. Anyone who can unlock this phone can read it.</p><div class="bar"><button class="btn" data-bk="1">Copy backup</button><button class="btn" data-rs="1">Restore backup</button><button class="btn wn" data-wipe="1">Erase everything</button></div><div id="bkbox"></div></div>
 <div style="display:grid;gap:8px"><h3>Know its limits</h3><p>It hears English with medical words. It does not understand Tamil or Hindi. In my tests with computer voices it caught about 3 in 4 facts in quiet and little over half in noise, and about 1 phrase in 20 was wrong but sounded sure. Always listen to the read-back and say “undo” if it is off.</p><p>It stops listening when the screen locks or you switch apps. Reminders speak only while it is open and listening.</p><p>This is a prototype aid, not a medical device. Get hospital approval before using it with real patients.</p></div></div>`;
 if(!el.open)el.showModal();
 (async()=>{const t=$('#vp');if(!Voice.supported()){t.textContent='The built-in ear is not available in this preview. Use the mic on your keyboard, or install the offline app.';return}
  const h=await caches.match(new URL('model.tar.gz',location.href).href).catch(()=>0);t.textContent=h?'Saved on this phone. Voice works with no internet.':'Not downloaded yet: 36 MB, once. Tap the mic while on Wi-Fi.'})()}
const copy=async(t,b)=>{try{await navigator.clipboard.writeText(t);if(b){const o=b.textContent;b.textContent='Copied';setTimeout(()=>b.textContent=o,1500)}}catch{heard('Copy was blocked. Press and hold the text to select it.')}};

/* ---------- events ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.seg){tool=d.seg;render()}
  else if(d.tool){tool=d.tool;tbed=sheetBed;const p=S.pts[tbed],a=an(p);if(tool==='abg'){TF.abg={};for(const[k]of GF)if(a.b[k]!==undefined)TF.abg[k]=a.b[k];if(p.age!==undefined)TF.abg.age=p.age;if(a.l.sugar)TF.abg.sugar=a.l.sugar;if(p.o2&&!p.o2.on)TF.abg.fio2=21;TF.abg.copd=!!p.x.copd}else TF.ecg=p.ecg?{...p.ecg,ste:[...p.ecg.ste||[]],pat:[...p.ecg.pat||[]]}:{ste:[],pat:[],rate:a.l.hr,sex:p.sex};closeSheet();view='tools';render();scrollTo(0,0)}
  else if(d.tsave)toolSave();
  else if(d.tclear){TF[tool]=tool==='abg'?{}:{ste:[],pat:[]};render()}
  else if(d.v){view=d.v;render();scrollTo(0,0)}
  else if(d.bed)openSheet(d.bed);
  else if(d.x)closeSheet(),render();
  else if(d.yes){const a=ask;ask=null;if(d.yes==='1')commit(a.bed,a.f,a.raw,a.voice);else{heard('Not saved.');render()}}
  else if(d.done){const[x,id]=d.done.split('|');snap();const t=S.pts[x].tasks.find(t=>t.id===id);t.done=now();note(x,t.t+': done');save();render()}
  else if(d.off){snap();S.pts[sheetBed].off[d.off]=1;save();render()}
  else if(d.del){snap();const p=S.pts[sheetBed],i=p.ev.findIndex(x=>x.id===d.del),v=p.ev[i];p.ev.splice(i,1);if(v.src==='done')delete p.done[v.ref];else if(v.src==='alg')p.alg=p.alg.filter(a=>'Allergy: '+a!==v.t2);else if(v.src==='refer')p.refer=null;else if(v.src)p[v.src]=p[v.src].filter(q=>(Array.isArray(q)?q[0]:q)!==v.t2);else if(p.o2&&v.t2===(p.o2.on?'On '+p.o2.how:'Room air'))p.o2=null;save();render()}
  else if(d.copy)copy(d.copy==='all'?handText():E.sbar(S.pts[d.copy],now(),{int:S.set.int}),b);
  else if(d.share)navigator.share({title:'ED handover',text:handText()}).catch(()=>{});
  else if(d.speak){Voice.hush();const q=Voice.quiet;Voice.quiet=false;d.speak==='all'?ranked().forEach(x=>say(spoken(x.p,true))):say(spoken(S.pts[d.speak]));Voice.quiet=q}
  else if(d.ref){const t=E.referral(S.pts[d.ref],now(),{int:S.set.int});$('#refbox').innerHTML=`<pre class="sb">${esc(t)}</pre><p style="padding-top:10px"><button class="pri" id="rc">Copy letter</button></p>`;$('#rc').onclick=()=>copy(t,$('#rc'))}
  else if(d.back!==undefined){const p=S.arch[+d.back];if(S.pts[p.bed]){heard(`${E.bedName(p.bed)} is occupied now. Move that patient first.`);return}snap();S.arch.splice(+d.back,1);p.dispo=null;S.pts[p.bed]=p;save();render()}
  else if(d.clear){snap();archive(d.clear,'Cleared');save();render()}
  else if(d.code==='adr'){commit(S.code.bed,Parse.facts('adrenaline 1 mg iv given'),'tap')}
  else if(d.code==='sh')run({c:'shock'});
  else if(d.code==='end')endCode();
  else if(d.bk)copy(JSON.stringify(S),b);
  else if(d.rs){$('#bkbox').innerHTML='<label class="f">Paste the backup text<input id="bkin"></label><p style="padding-top:8px"><button class="pri" id="bkgo">Restore</button></p>';$('#bkgo').onclick=()=>{try{const x=JSON.parse($('#bkin').value);if(!x.pts||!x.set)throw 0;snap();S={...fresh(),...x};save();closeSheet();render();heard('Backup restored.')}catch{$('#bkbox').append('That is not a backup from this app.')}}}
  else if(d.wipe){if(b.textContent!=='Tap again to erase'){b.textContent='Tap again to erase';return}S=fresh();undo=[];save();closeSheet();render();heard('Everything erased.')}
});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.id==='gq'){gq=t.value;$('#gres').innerHTML=glist(gq)}
  else if(d.tf){TF[tool][d.tf]=t.value;$('#tres').innerHTML=toolRes()}
  else if(d.tc||d.lead||d.pat){if(d.tc)TF.abg[d.tc]=t.checked;else{const k=d.lead?'ste':'pat',v=d.lead||d.pat;TF.ecg[k]=t.checked?[...TF.ecg[k],v]:TF.ecg[k].filter(x=>x!==v)}$('#tres').innerHTML=toolRes()}
  else if(d.tbed)tbed=t.value});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset,p=S.pts[sheetBed];
  if(d.tick){snap();p.tick[d.tick]=t.checked;save();t.blur();render()}
  else if(d.ed){snap();const v=t.value.trim();if(d.ed==='sex')p.sex=v||undefined;else if(d.ed==='s2')p.s2=v?1:0;else{const n=parseFloat(v),lim={age:[0,115],wt:[1,250],every:[5,720]}[d.ed];p[d.ed]=n>=lim[0]&&n<=lim[1]?n:undefined}save();t.blur();render()}
  else if(d.mv&&t.value){const v=t.value;t.blur();move(sheetBed,v)}
  else if(d.opt){S.set[d.opt]=t.checked;save()}
  else if(d.int!==undefined){const n=+t.value;if(n>=5&&n<=720){S.set.int[+d.int]=n;save();render()}}});
$('#sheet').addEventListener('cancel',e=>{e.preventDefault();closeSheet();render()});
$('#say').addEventListener('submit',e=>{e.preventDefault();const v=$('#txt').value;$('#txt').value='';ingest(v)});
$('#undo').onclick=doUndo;$('#setb').onclick=drawSettings;
$('#real').onclick=()=>{S={...fresh(),set:S.set};undo=[];save();view='board';render();heard('Board cleared. Tap the mic and start.')};
async function mic(){if(Voice.on)return Voice.stop();
  if(!Voice.supported()){$('#txt').focus();heard('Use the mic on your keyboard here. The built-in offline ear is in the installed app.');return}
  try{await Voice.start();heard('Listening. Say a bed, then what you see.');S.mic=1;save();navigator.storage?.persist?.().catch(()=>{})}catch(e){heard(/denied|NotAllowed/i.test(e.name+e.message)?'Microphone is blocked. Allow it in the browser’s site settings, then tap the mic again.':e.message||'The microphone did not start. Tap to try again.')}}
$('#mic').onclick=mic;
Voice.cb={state(){const m=$('#mic');m.classList.toggle('on',Voice.on);m.setAttribute('aria-pressed',Voice.on);m.setAttribute('aria-label',Voice.on?'Stop listening':'Start listening');if(Voice.state==='loading')heard('Waking the offline ear…');else if(!Voice.on)heard('Not listening. Tap the mic.')},
 progress(x){heard(x<1?`Saving the voice pack on this phone, ${Math.round(x*100)}%. Only once.`:'Waking the offline ear…');const g=$('#pg');if(g){g.hidden=false;g.value=x}},
 partial(t){if(t&&!ask&&now()-heardT>1500)heard(t)},final(t,w){ingest(t,w)},error(t){heard(t)},level(v){$('#mic').style.setProperty('--lv',(1+Math.min(.35,v*4)).toFixed(2))},
 novoice(){if(!Voice.nv){Voice.nv=1;heard('No offline English voice on this phone, so I stay silent. Add one under Text-to-speech in phone settings.')}}};
/* ---------- practice patients ---------- */
function demo(){S=fresh();S.demo=true;const T=now(),at=(b,m,t)=>{const p=S.pts[b]=S.pts[b]||E.newP(b,T-m*MIN);E.apply(p,Parse.facts(t),T-m*MIN,t)};
  at('R1',70,'58 year old male chest pain known diabetic weight 70 kg');at('R1',68,'bp 118/76 pulse 96 spo2 95 rr 20 temp 36.8 gcs 15 sugar 212 room air');at('R1',60,'aspirin 325 mg given, ecg done');at('R1',6,'bp 88/54 pulse 122 spo2 91 rr 26 gcs 15');at('R1',5,'ecg shows st elevation');
  at('R2',45,'34 year old male snake bite bp 124/80 pulse 104 spo2 98 rr 18 temp 37 gcs 15 room air');at('R2',22,'blood not clotted, 10 vials asv given');
  at('R4',30,'26 year old female pesticide poisoning pinpoint pupils bp 104/60 pulse 54 spo2 89 rr 28 gcs 13 temp 36.6');at('R4',26,'atropine 3 mg iv given, on 10 litre oxygen by mask');
  at('H1A',95,'66 year old female fever burning urine known hypertensive bp 108/62 pulse 112 rr 24 spo2 95 temp 39.3 gcs 15 weight 58 kg');at('H1A',80,'blood cultures sent, ceftriaxone 2 g given, lactate 2.8, repeat lactate in 2 hours');
  at('H3A',50,'41 year old male road accident head injury bp 138/84 pulse 88 spo2 98 rr 16 gcs 15 temp 36.7');at('H3A',8,'gcs 12 bp 152/90 pulse 72');
  at('H3B',40,'23 year old female wheeze known asthma bp 122/74 pulse 108 spo2 95 rr 22 temp 36.9 gcs 15');at('H3B',35,'salbutamol 5 mg given, hydrocortisone 100 mg given');
  at('H6A',60,'52 year old male giddiness bp 132/82 pulse 78 spo2 98 rr 16 temp 36.6 gcs 15 sugar 128 room air');at('H1A',70,'ph 7.31 pco2 28 hco3 14 sodium 136 chloride 101 albumin 3.2');S.said={}}
/* ---------- boot ---------- */
if(!S)demo();S.arch=S.arch.filter(p=>now()-p.out<48*36e5);save();
window.claude?.hot?.snapshot?.(()=>({}));
render();tick();setInterval(tick,1000);setInterval(()=>{if((view==='tools'||view==='guide')&&!sheetBed)return;render()},20000);
addEventListener('storage',e=>{if(e.key===KEY){const x=load();if(x){S=x;render()}}});
if('serviceWorker'in navigator&&/^https?:/.test(location.protocol)&&document.querySelector('link[rel=manifest]'))navigator.serviceWorker.register('sw.js').catch(()=>{});
(async()=>{ // hands-free start: only when the mic was already allowed and the voice pack is saved
  try{if(!S.set.auto||!S.mic||!Voice.supported())return;const q=await navigator.permissions.query({name:'microphone'});if(q.state!=='granted')return;
    const go=()=>{removeEventListener('pointerdown',go);if(!Voice.on&&Voice.state==='off')mic()};
    const c=new AudioContext();const ok=c.state==='running';c.close();ok?go():(addEventListener('pointerdown',go),heard('Touch anywhere to start listening.'))}catch{}})();
globalThis.App={ingest,get S(){return S}};
}
