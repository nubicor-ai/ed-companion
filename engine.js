/* Risk engine. Pure functions: patient record in, analysis out. Adult logic; children are flagged for PEWS. */
{
const {PATH,DRUGS}=KB;
const MIN=6e4;
const DEFAULT_INT=[120,60,30,15]; // minutes between checks: stable, watch, urgent, critical
const VN={sbp:'Systolic',dbp:'Diastolic',hr:'Pulse',rr:'Resp rate',spo2:'SpO₂',temp:'Temp',gcs:'GCS',sugar:'Sugar'};
const LN={k:'Potassium',na:'Sodium',ph:'pH',hco3:'Bicarbonate',pco2:'pCO₂',lact:'Lactate',cr:'Creatinine',hb:'Hb',inr:'INR',plt:'Platelets',trop:'Troponin',ef:'EF',cl:'Chloride',alb:'Albumin',po2:'pO₂',fio2:'FiO₂ %',urea:'Urea',qrs:'QRS',qt:'QT'};
const newP=(bed,t)=>({bed,t0:t,ev:[],cc:[],hx:[],alg:[],find:[],us:[],tasks:[],done:{},tick:{},off:{}});
const series=(p,k)=>p.ev.filter(e=>e.k==='v'&&e.v[k]!==undefined).map(e=>[e.t,e.v[k]]);
const labs=(p,k)=>p.ev.filter(e=>e.k==='l'&&e.v[k]!==undefined).map(e=>[e.t,e.v[k]]);
const last=a=>a.length?a[a.length-1]:null;
const drugsOf=p=>p.ev.filter(e=>e.k==='d');
function news(l,p){
  let s=0,miss=[],three=null;const add=(k,v,f)=>{if(v===undefined){miss.push(k);return}const x=f(v);s+=x;if(x===3)three=three||k};
  add('resp rate',l.rr,v=>v<=8?3:v<=11?1:v<=20?0:v<=24?2:3);
  const o2=p.o2?.on;
  add('SpO₂',l.spo2,v=>p.s2?(v<=83?3:v<=85?2:v<=87?1:v<=92||!o2?0:v<=94?1:v<=96?2:3):(v<=91?3:v<=93?2:v<=95?1:0));
  if(o2)s+=2;
  add('BP',l.sbp,v=>v<=90?3:v<=100?2:v<=110?1:v<=219?0:3);
  add('pulse',l.hr,v=>v<=40?3:v<=50?1:v<=90?0:v<=110?1:v<=130?2:3);
  add('GCS',l.gcs,v=>v<15?3:0);
  add('temp',l.temp,v=>v<=35?3:v<=36?1:v<=38?0:v<=39?1:2);
  return {s,miss,three};
}
function analyse(p,now,opt={}){
  const INT=opt.int||DEFAULT_INT;
  const l={},at={};for(const k of ['sbp','dbp','hr','rr','spo2','temp','gcs','sugar']){const e=last(series(p,k));if(e){l[k]=e[1];at[k]=e[0]}}
  const b={};for(const k in LN){const e=last(labs(p,k));if(e){b[k]=e[1];at['l'+k]=e[0]}}
  const nobp=(()=>{const e=p.ev.filter(e=>e.k==='v'&&(e.v.nobp||e.v.sbp)).pop();return e&&e.v.nobp})();
  const child=p.age!==undefined&&p.age<16, preg=p.hx.includes('Pregnant');
  const tags=new Set([...p.cc,...p.find].flatMap(c=>(c[1]||'').split(' ')).filter(Boolean));
  const map=l.sbp&&l.dbp?Math.round((l.sbp+2*l.dbp)/3):null;
  const si=l.sbp&&l.hr&&Math.abs(at.sbp-at.hr)<30*MIN?+(l.hr/l.sbp).toFixed(2):null;
  const A=[];const al=(lv,t,why)=>A.push({lv,t,why}); // lv 3 critical, 2 urgent, 1 watch
  const N=(child||preg)?null:news(l,p);
  p.x={shock:!child&&(nobp||l.sbp<90||(map&&map<65)||false),copd:p.hx.includes('COPD')||p.s2,head:tags.has('head')||p.find.some(f=>/Unequal|Bleed/.test(f[0]))};
  if(opt.code)al(3,'Cardiac arrest in progress','Code timer running');
  if(nobp)al(3,'BP not recordable','Check pulse and call for help');
  else if(!child&&l.sbp<90)al(3,`Hypotension ${l.sbp}${l.dbp?'/'+l.dbp:''}`,map?`MAP ${map}`:'');
  else if(!child&&map&&map<65)al(3,`MAP ${map}`,'Below 65');
  if(child&&l.sbp&&p.age>=1&&l.sbp<(p.age<=10?70+2*p.age:90))al(3,`Low BP for age: ${l.sbp}`,`Lower limit about ${p.age<=10?Math.round(70+2*p.age):90}`);
  const lo=p.s2?88:child?92:90;
  if(l.spo2<lo)al(3,`SpO₂ ${l.spo2}%`,p.o2?.on?`On ${p.o2.how}`:p.o2?'On room air':'Oxygen not recorded');
  else if(l.spo2<94&&!p.s2)al(1,`SpO₂ ${l.spo2}%`,'');
  if(p.s2&&p.o2?.on&&l.spo2>92)al(1,`SpO₂ ${l.spo2}% is above the 88–92 target`,'Turn oxygen down if CO₂ retainer');
  if(!child){
    if(l.rr>=30||l.rr<=8)al(3,`Resp rate ${l.rr}`,l.rr<=8?'Support breathing':'Tiring risk');else if(l.rr>=25)al(2,`Resp rate ${l.rr}`,'');
    if(l.hr>=140||l.hr<=40)al(3,`Pulse ${l.hr}`,'Get an ECG');else if(l.hr>130)al(2,`Pulse ${l.hr}`,'');
    if(si>=1)al(l.sbp<100||si>=1.3?3:2,`Shock index ${si}`,'Pulse exceeds systolic: hidden shock?');
  }
  if(l.gcs<=8)al(3,`GCS ${l.gcs}`,p.done.tube?'Tube in place':'Airway at risk');else if(l.gcs<15)al(2,`GCS ${l.gcs}`,'');
  if(l.sugar<54)al(3,`Sugar ${l.sugar}`,'Treat now');else if(l.sugar<70)al(3,`Sugar ${l.sugar}`,'Low');
  else if(l.sugar>=300)al(1,`Sugar ${l.sugar>=600?'very high':l.sugar}`,'Check ketones and gas');
  if(l.temp>=40)al(2,`Temp ${l.temp} °C`,'');if(l.temp<=35)al(2,`Temp ${l.temp} °C`,'Warm the patient');
  if(b.k>=6.5)al(3,`Potassium ${b.k}`,'Severe: ECG now');else if(b.k>=6)al(2,`Potassium ${b.k}`,'ECG now');else if(b.k<2.5)al(3,`Potassium ${b.k}`,'Arrhythmia risk');else if(b.k<3)al(2,`Potassium ${b.k}`,'');
  if(b.na<120)al(2,`Sodium ${b.na}`,'Seizing or drowsy: hypertonic saline');if(b.na>160)al(2,`Sodium ${b.na}`,'');
  if(b.ph<7.2)al(3,`pH ${b.ph}`,'Severe acidosis');else if(b.ph<7.3)al(2,`pH ${b.ph}`,'');if(b.ph>7.6)al(2,`pH ${b.ph}`,'');
  if(b.lact>=4)al(3,`Lactate ${b.lact}`,'Hypoperfusion');else if(b.lact>2)al(2,`Lactate ${b.lact}`,'');
  if(b.hb<7)al(2,`Hb ${b.hb}`,'Consider transfusion');
  if(b.trop==='positive')al(2,'Troponin positive','');
  if(b.plt&&b.plt<20000)al(2,`Platelets ${b.plt}`,'Bleeding risk');if(b.inr>=4)al(2,`INR ${b.inr}`,'Bleeding risk');
  for(const [f,lv,why] of [['ST elevation',3,'Reperfusion clock is running'],['VT',3,''],['VF',3,'Shock'],['Heart block',2,'Pacing ready?'],['Tall T waves',2,'High potassium?'],['Unequal pupils',3,'Raised ICP: refer now'],['Bleed on CT',3,'Neurosurgery: refer'],['Ptosis',2,'Watch breathing'],['Clotting test: not clotted',3,'Envenomed: ASV'],['Active bleeding',3,'Control it now'],['Actively seizing',3,'Benzodiazepine now'],['Crepitations',1,'']])if(p.find.some(x=>x[0]===f))al(lv,f,why);
  for(const [u,lv,why] of [['Lung sliding absent',3,'Pneumothorax? Decompress if unstable'],['Pneumothorax',2,'Chest drain?'],['Pericardial effusion',l.sbp<100?3:2,'Tamponade?'],['RV dilated',2,'PE or RV infarct?'],['Free fluid',3,'Bleeding into the belly?']])if(p.us.includes(u)&&!(p.done.icd&&/sliding|Pneumo/.test(u)))al(lv,u,why);
  if(tags.has('ana')&&!drugsOf(p).some(d=>d.n==='adrenaline'))al(3,'Anaphylaxis: no adrenaline recorded','0.5 mg IM now if criteria met');
  // trends within 3 hours
  const T=[];
  const tr=(k,bad,txt)=>{const a=series(p,k).filter(e=>now-e[0]<180*MIN);if(a.length>1){const d=a[a.length-1][1]-a[a.length-2][1],D=a[a.length-1][1]-a[0][1];const x=bad(d,D,a);if(x)T.push({k,t:txt(a[0][1],a[a.length-1][1],a),bad:x>0})}};
  if(!child){
  tr('sbp',(d,D,a)=>D<=-20&&a[a.length-1][1]<120?1:(D>=20&&a[0][1]<100?-1:0),(x,y)=>`BP ${y<x?'falling':'rising'} ${x} → ${y}`);
  tr('hr',(d,D,a)=>D>=20&&a[a.length-1][1]>100?1:(D<=-20&&a[0][1]>100?-1:0),(x,y)=>`Pulse ${y>x?'rising':'settling'} ${x} → ${y}`);
  tr('rr',(d,D,a)=>D>=6&&a[a.length-1][1]>20?1:(D<=-6&&a[0][1]>24?-1:0),(x,y)=>`Resp rate ${x} → ${y}`);}
  tr('spo2',(d,D,a)=>D<=-4?1:(D>=4?-1:0),(x,y)=>`SpO₂ ${x} → ${y}`);
  tr('gcs',(d,D)=>D<=-2?2:(D>=2?-1:0),(x,y)=>`GCS ${x} → ${y}`);
  for(const x of T)if(x.bad)al(x.k==='gcs'?3:2,x.t,'Worsening');
  // likely pathways
  const S=[];const sy=(id,why)=>{if(!p.off[id]&&!S.some(x=>x.id===id))S.push({id,why})};
  if(opt.code||tags.has('arrest'))sy('arrest','Arrest reported');
  if(tags.has('ana'))sy('ana','Allergic reaction reported');
  if(tags.has('snake'))sy('snake','Snake bite reported');
  if(tags.has('op'))sy('op','Pesticide or toxidrome reported');
  if(tags.has('trauma'))sy('trauma','Injury reported');
  if(tags.has('stroke'))sy('stroke',l.sugar?'Focal deficit reported':'Focal deficit; sugar not checked');
  if(tags.has('acs'))sy('acs',tags.has('stemi')?'ST elevation reported':'Chest pain or ECG change');
  if(tags.has('gibleed'))sy('gibleed','GI bleeding reported');
  if(tags.has('seizure'))sy('seizure','Seizure reported');
  if(l.sugar<70)sy('hypo',`Sugar ${l.sugar}`);
  if(b.k>=6||tags.has('hyperk'))sy('hyperk',b.k?`Potassium ${b.k}`:'Tall T waves');
  if(tags.has('dka')||(l.sugar>250&&(b.ph<7.3||b.hco3<18))||l.sugar>=600)sy('dka',`Sugar ${l.sugar||'?'}${b.ph?', pH '+b.ph:''}`);
  if(tags.has('apo')||(tags.has('resp')&&p.us.includes('B-lines both sides')))sy('apo','Breathless with fluid signs');
  if(tags.has('airway')||(tags.has('resp')&&(p.hx.includes('Asthma')||p.hx.includes('COPD'))))sy('airway','Breathless with wheeze or airway disease');
  if(tags.has('pe')||(p.us.includes('RV dilated')&&(tags.has('resp')||l.sbp<100)))sy('pe','RV strain or PE suspected');
  const inf=tags.has('infection')||l.temp>=38.3;
  if(tags.has('sepsis')||(inf&&((N&&N.s>=5)||p.x.shock||b.lact>2||l.gcs<15)))sy('sepsis',tags.has('sepsis')?'Sepsis reported':`Infection signs with ${p.x.shock?'shock':N&&N.s>=5?'NEWS2 '+N.s:b.lact>2?'lactate '+b.lact:'altered GCS'}`);
  const given=n=>drugsOf(p).some(d=>n.split('|').includes(d.n)&&!d.stop);
  const paths=S.map(x=>{const P=PATH[x.id];const st=P.s.map(([t,det],i)=>{const auto=det&&det.split('|').some(k=>k==='sugar'?l.sugar!==undefined:k==='resugar'?series(p,'sugar').length>1:k==='k'?b.k!==undefined:k==='oxygen'?p.o2?.on:DRUGS[k]?given(k):p.done[k]);
      const key=x.id+i;return{t:typeof t==='function'?t(p):t,done:p.tick[key]!==undefined?p.tick[key]:!!auto,key}});return{...x,title:P.t,u:P.u,steps:st}});
  // band
  let band=A.some(a=>a.lv===3)?3:A.some(a=>a.lv===2)?2:A.some(a=>a.lv===1)?1:0;
  if(N){if(N.s>=7)band=3;else if(N.s>=5||N.three)band=Math.max(band,2);else if(N.s>=1)band=Math.max(band,1)}
  if(['acs','stroke','snake','op','ana','trauma','gibleed','arrest','pe'].some(i=>S.some(s=>s.id===i)))band=Math.max(band,2);
  const lastV=Math.max(0,...p.ev.filter(e=>e.k==='v').map(e=>e.t));
  if(!lastV&&band<1)band=1;
  const every=p.every||INT[band];
  const due=lastV?lastV+every*MIN:p.t0+5*MIN;
  // interventions that need a recheck
  const RC=[];
  for(const d of drugsOf(p)){if(d.stop)continue;const m=now-d.t;const after=(k)=>series(p,k).some(e=>e[0]>d.t+2*MIN);
    if(d.n==='dextrose'&&m>15*MIN&&!after('sugar'))RC.push('Recheck sugar after dextrose');
    if((d.n==='normal saline'||d.n==='ringer lactate')&&d.dose>=250&&m>15*MIN&&!after('sbp'))RC.push('Recheck BP after fluid');
    if(d.n==='adrenaline'&&tags.has('ana')&&m>5*MIN&&!after('sbp')&&!after('spo2'))RC.push('5 minutes since IM adrenaline: reassess, repeat if no better');
    if(d.n==='antivenom'&&m>60*MIN&&!after('gcs')&&!after('rr'))RC.push('1 hour since ASV: recheck neuro signs and breathing');
    if(d.n==='insulin'&&m>60*MIN&&!after('sugar'))RC.push('Hourly sugar due on insulin');
  }
  const tasks=p.tasks.filter(t=>!t.done).sort((a,c)=>a.at-c.at);
  const od=now-due,oT=tasks.filter(t=>t.at<=now).length;
  // next thing to do
  const stemi=tags.has('stemi'),skip=(x,s)=>x.id==='acs'&&(stemi?/^Troponin/:/^STEMI|^Tenecteplase|^With lysis/).test(s.t);
  const steps=paths.flatMap(x=>x.steps.filter(s=>!s.done&&!skip(x,s)).slice(0,3).map(s=>({t:s.t,from:x.title,key:s.key})));
  const next=[];
  if(RC.length)next.push({t:RC[0],from:'Recheck'});
  if(tasks[0]&&tasks[0].at<=now)next.push({t:tasks[0].t,from:'Your reminder'});
  next.push(...steps);
  if(!paths.length){
    if(l.spo2<lo)next.push({t:'Give oxygen, listen to the chest, scan the lungs',from:'Low SpO₂'});
    if(p.x.shock)next.push({t:'Scan heart, IVC, lungs and belly to find the type of shock',from:'Shock'});
    if(l.gcs<=8&&!p.done.tube)next.push({t:'Protect the airway; check sugar and pupils',from:'Low GCS'});
  }
  if(N&&N.miss.length)next.push({t:`Record ${N.miss.join(', ')}`,from:'Missing for NEWS2'});
  if(tags.has('ams')&&l.sugar===undefined)next.unshift({t:'Check sugar now',from:'Altered sensorium'});
  A.sort((a,c)=>c.lv-a.lv);
  const n3=A.filter(a=>a.lv===3).length,n2=A.filter(a=>a.lv===2).length;
  const pri=band*1000+n3*120+n2*30+(N?N.s*12:0)+Math.max(0,Math.min(90,od/MIN))*2+oT*40+(T.some(x=>x.bad)?60:0)+(opt.code?9000:0);
  const tot={};for(const d of drugsOf(p))if(d.dose&&!d.inf&&!d.stop){const k=d.n+'|'+d.u;tot[k]=tot[k]||{n:d.n,u:d.u,s:0,c:0};tot[k].s+=d.dose;tot[k].c++}
  return{l,at,b,map,si,N,child,preg,A,T,paths,band,due,every,od,tasks,RC,next,pri,tot,lastV};
}
/* safety check when a drug is recorded */
function drugCheck(p,d,now){
  const W=[],c=DRUGS[d.n]?.[2],a=analyse(p,now),l=a.l,b=a.b,hx=h=>p.hx.includes(h);
  if(d.stop)return W;
  for(const g of p.alg){const G=g.toLowerCase();
    if(d.n.includes(G)||G.includes(d.n)||(DRUGS[d.n]?.[0]||'').split('|').includes(G)||(/penicill|amox|augmentin|pip/.test(G)&&c==='pen')||(/nsaid|aspirin|diclo|ibupro/.test(G)&&c==='nsaid')||(/ceph|cef/.test(G)&&c==='ceph'))W.push(`Allergy recorded: ${g}`);
    else if(/penicill|amox|augmentin/.test(G)&&(c==='ceph'||c==='carbapenem'))W.push('Penicillin allergy recorded: small cross-reaction risk, check how severe it was')}
  if(c==='nitrate'&&(l.sbp<90||a.l.sbp<100))W.push(`Systolic is ${l.sbp}: nitrates can drop it further`);
  if(c==='bb'){if(hx('Asthma')||p.cc.some(x=>x[0]==='Wheeze'))W.push('Asthma or wheeze recorded: beta-blocker may worsen it');if(l.hr<60)W.push(`Pulse is ${l.hr}`);if(l.sbp<100)W.push(`Systolic is ${l.sbp}`)}
  if(c==='lytic'){if(hx('Past brain bleed')||p.find.some(f=>f[0]==='Bleed on CT'))W.push('Brain bleed recorded: thrombolysis contraindicated');if(hx('On blood thinner'))W.push('On a blood thinner: check before thrombolysis');if(l.sbp>=185||l.dbp>=110)W.push(`BP is ${l.sbp}/${l.dbp}: above the lysis limit`);if(p.cc.some(x=>/bleed|gibleed|trauma/.test(x[1])))W.push('Bleeding or injury recorded: check contraindications');if(hx('Pregnant'))W.push('Pregnant')}
  if((c==='anticoag'||c==='nsaid')&&(p.cc.some(x=>x[1]==='gibleed')||p.find.some(f=>/bleed/i.test(f[0]))))W.push('Bleeding recorded');
  if(d.n==='insulin'&&b.k!==undefined&&b.k<3.5)W.push(`Potassium is ${b.k}: replace it before insulin`);
  if(d.n==='insulin'&&l.sugar<100&&!p.ev.some(e=>e.k==='d'&&e.n==='dextrose'&&now-e.t<30*MIN))W.push(`Sugar is ${l.sugar}: give glucose with it`);
  if((c==='opioid'||c==='benzo')&&!p.cc.some(x=>x[1]==='seizure')){if(l.rr<12)W.push(`Resp rate is ${l.rr}`);if(l.sbp<90)W.push(`Systolic is ${l.sbp}`);if(l.gcs<13&&!p.done.tube)W.push(`GCS is ${l.gcs} without a protected airway`)}
  if(d.n==='furosemide'&&l.sbp<90)W.push(`Systolic is ${l.sbp}`);
  if(c==='fluid'&&d.dose>=500&&(p.cc.some(x=>x[1].includes('apo'))||p.us.includes('B-lines both sides')))W.push('Wet lungs recorded: use small boluses');
  if(d.n==='metoprolol'&&p.find.some(f=>f[0]==='Heart block'))W.push('Heart block recorded');
  if(d.n==='neostigmine'&&p.ev.some(e=>/krait/.test(e.raw||'')))W.push('Krait mentioned: guideline advises against atropine-neostigmine in confirmed krait bite');
  const MAX={'adrenaline|mg':[1,'more than 1 mg at once'],'aspirin|mg':[325,'above 325 mg'],'paracetamol|g':[1,'above 1 g'],'paracetamol|mg':[1000,'above 1 g'],'morphine|mg':[10,'above 10 mg'],'midazolam|mg':[10,'above 10 mg'],'lorazepam|mg':[4,'above 4 mg'],'insulin|unit':[20,'above 20 units'],'magnesium sulphate|g':[6,'above 6 g'],'levetiracetam|mg':[4500,'above 4500 mg'],'furosemide|mg':[200,'above 200 mg'],'tranexamic acid|g':[2,'above 2 g'],'labetalol|mg':[80,'above 80 mg'],'ketamine|mg':[300,'above 300 mg'],'fentanyl|mcg':[300,'above 300 mcg'],'tenecteplase|mg':[50,'above 50 mg'],'pantoprazole|mg':[80,'above 80 mg']};
  const mx=MAX[d.n+'|'+d.u];if(mx&&d.dose>mx[0])W.push(`${d.dose} ${d.u} is ${mx[1]}. Did I hear that right?`);
  if(p.age<16)W.push('Child: check the dose per kg');
  const gap={paracetamol:240,aspirin:720,'clopidogrel':720,'tenecteplase':1440,'streptokinase':1440,'tranexamic acid':30,ceftriaxone:360,'enoxaparin':480}[d.n];
  const pr=p.ev.filter(e=>e.k==='d'&&e.n===d.n&&!e.stop&&e!==d&&e.t<=now).pop();
  if(gap&&pr&&now-pr.t<gap*MIN)W.push(`Already given ${Math.max(1,Math.round((now-pr.t)/MIN))} min ago`);
  return W;
}
/* merge facts into the patient. Returns {read:[short phrases], warn:[]} */
function apply(p,f,now,raw){
  const read=[],warn=[];
  const push=e=>{e.t=now;e.id=now.toString(36)+Math.random().toString(36).slice(2,6);e.raw=raw;p.ev.push(e);return e};
  if(f.age!==undefined){p.age=f.age;read.push(f.age<1?'infant':`${f.age} years`)}
  if(f.sex){p.sex=f.sex;read.push(f.sex==='F'?'female':'male')}
  if(f.wt){p.wt=f.wt;read.push(f.wt+' kilos')}
  if(f.s2){p.s2=1;read.push('target 88 to 92')}
  if(Object.keys(f.v).length){push({k:'v',v:f.v,gt:f.gcsText});const v=f.v;if(v.nobp)read.push('BP not recordable');if(v.sbp)read.push(`BP ${v.sbp}${v.dbp?' by '+v.dbp:''}`);if(v.hr)read.push('pulse '+v.hr);if(v.spo2)read.push('sats '+v.spo2);if(v.rr)read.push('resp rate '+v.rr);if(v.temp)read.push('temp '+v.temp);if(v.gcs)read.push('GCS '+v.gcs);if(v.sugar)read.push('sugar '+(v.sugar===600?'high':v.sugar===20?'low':v.sugar))}
  if(f.o2){p.o2=f.o2;push({k:'n',t2:f.o2.on?'On '+f.o2.how:'Room air'});read.push(f.o2.how)}
  if(Object.keys(f.lab).length){push({k:'l',v:f.lab});for(const k in f.lab)read.push(`${LN[k].replace('₂',' 2')} ${f.lab[k]}`)}
  const addTo=(k,arr,nm=x=>x)=>{for(const x of arr)if(!p[k].some(y=>nm(y)===nm(x))){p[k].push(x);read.push(nm(x).toLowerCase());push({k:'n',t2:nm(x),src:k})}};
  addTo('cc',f.cc,x=>x[0]);addTo('hx',f.hx);addTo('find',f.find,x=>x[0]);
  for(const u of f.us){const opp={'IVC collapsed':'IVC plethoric','IVC plethoric':'IVC collapsed','FAST negative':'Free fluid','Free fluid':'FAST negative'}[u];if(opp)p.us=p.us.filter(x=>x!==opp)}
  addTo('us',f.us);
  if(f.nkda&&!p.alg.length){p.nkda=1;read.push('no allergies')}
  for(const a of f.alg)if(!p.alg.includes(a)){p.alg.push(a);p.nkda=0;read.push('allergic to '+a);push({k:'n',t2:'Allergy: '+a,src:'alg'});
    for(const d of drugsOf(p).filter(d=>!d.stop&&!d.off))for(const x of drugCheck(p,d,now))if(/Allergy recorded/.test(x))warn.push(`${d.n} was already given. ${x}`)}
  for(const d of f.drugs){const e=push({k:'d',...d});const w=drugCheck(p,e,now);if(w.length){e.w=w;warn.push(...w.map(x=>`${d.n}: ${x}`))}
    read.push(d.stop?`${d.n} stopped`:`${d.n}${d.dose?` ${d.dose} ${d.u}`:''}${d.rt?' '+d.rt:''} given`)}
  for(const k of f.done)if(!p.done[k]){p.done[k]=now;push({k:'n',t2:KB.DONE[k][0]+' done',src:'done',ref:k});read.push(KB.DONE[k][0]+' done')}
  for(const t of f.tasks){p.tasks.push({id:now.toString(36)+Math.random().toString(36).slice(2,5),t:t.t,at:now+t.min*MIN});read.push(`reminder in ${t.min} minutes: ${t.t}`)}
  if(f.refer){p.refer=f.refer;push({k:'n',t2:'Referred to '+f.refer,src:'refer'});read.push('referred to '+f.refer)}
  if(f.dispo){p.dispo=f.dispo;push({k:'n',t2:f.dispo});read.push(f.dispo)}
  p.upd=now;
  return{read,warn};
}
const hm=t=>new Date(t).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
const who=p=>`${p.age!==undefined?p.age+(p.sex||' y'):p.sex||'age not recorded'}`;
const vline=(a,sep=', ')=>{const l=a.l,o=[];if(l.sbp)o.push(`BP ${l.sbp}${l.dbp?'/'+l.dbp:''}`);if(l.hr)o.push('HR '+l.hr);if(l.rr)o.push('RR '+l.rr);if(l.spo2)o.push('SpO₂ '+l.spo2+'%');if(l.temp)o.push('T '+l.temp);if(l.gcs)o.push('GCS '+l.gcs);if(l.sugar)o.push('Sugar '+(l.sugar>=600?'high':l.sugar));return o.join(sep)};
const dline=d=>`${d.n}${d.dose?` ${d.dose} ${d.u}`:''}${d.rt?' '+d.rt:''}${d.inf?' infusion':''}${d.stop?' stopped':''} at ${hm(d.t)}`;
const bedName=b=>b[0]==='R'?'Red '+b[1]:`HDU ${b[1]}${b[2]}`;
const BAND=['Stable','Watch','Urgent','Critical'];
function sbar(p,now,opt){
  const a=analyse(p,now,opt),L=[];
  L.push(`${bedName(p.bed)} · ${who(p)} · ${BAND[a.band]}${a.N?` · NEWS2 ${a.N.s}${a.N.miss.length?' (incomplete)':''}`:''}`);
  L.push(`S: ${p.cc.map(c=>c[0]).join(', ')||'Complaint not recorded'}. In since ${hm(p.t0)}.`);
  L.push(`B: ${p.hx.join(', ')||'No history recorded'}. Allergies: ${p.alg.join(', ')||(p.nkda?'none known':'not recorded')}.`);
  const lb=Object.entries(a.b).map(([k,v])=>`${LN[k]} ${v}`);
  L.push(`A: ${vline(a)||'No vitals'}${a.lastV?` (${hm(a.lastV)})`:''}${p.o2?`, ${p.o2.how}`:''}.${lb.length?' '+lb.join(', ')+'.':''}${[...p.find.map(f=>f[0]),...p.us].length?' '+[...p.find.map(f=>f[0]),...p.us].join(', ')+'.':''}${a.T.length?' Trend: '+a.T.map(t=>t.t).join('; ')+'.':''}`);
  const ds=drugsOf(p);L.push(`   Given: ${ds.map(dline).join('; ')||'nothing recorded'}.`);
  const dn=Object.keys(p.done).map(k=>KB.DONE[k][0]);if(dn.length)L.push(`   Done: ${dn.join(', ')}.`);
  L.push(`R: ${[p.dispo,p.refer&&'Referred to '+p.refer,...a.tasks.map(t=>`${t.t} at ${hm(t.at)}`),...a.next.slice(0,3).map(n=>n.t)].filter(Boolean).join('. ')||'Continue monitoring'}.`);
  return L.join('\n');
}
function referral(p,now,opt){
  const a=analyse(p,now,opt);const n3=a.A.filter(x=>x.lv>=2).map(x=>x.t).join(', ');
  return [`EMERGENCY REFERRAL${p.refer?' TO '+p.refer.toUpperCase():''}`,`Date and time: ${new Date(now).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}`,`Patient name / IP number: ____________________`,`Age and sex: ${who(p)}${p.wt?`, ${p.wt} kg`:''}`,'',`Reason for referral: ____________________`,`Presenting with: ${p.cc.map(c=>c[0]).join(', ')||'____________________'}. Arrived ${hm(p.t0)}.`,`History: ${p.hx.join(', ')||'not recorded'}. Allergies: ${p.alg.join(', ')||(p.nkda?'none known':'not recorded')}.`,`Current status (${a.lastV?hm(a.lastV):'no time'}): ${vline(a)||'not recorded'}${p.o2?', '+p.o2.how:''}`,`Findings: ${[...p.find.map(f=>f[0]),...p.us,...Object.entries(a.b).map(([k,v])=>`${LN[k]} ${v}`)].join(', ')||'none recorded'}`,`Concerns: ${n3||'none flagged'}`,`Treatment given: ${drugsOf(p).map(dline).join('; ')||'none recorded'}`,`Procedures and tests: ${Object.entries(p.done).map(([k,t])=>`${KB.DONE[k][0]} ${hm(t)}`).join(', ')||'none recorded'}`,'',`Before departure: airway secure ☐  two IV lines ☐  oxygen for the journey ☐  drugs and pumps ☐  images and reports ☐  escort ☐  receiving doctor informed ☐  relatives informed ☐`,'',`Receiving doctor: ____________________   Referring doctor: ____________________`].join('\n');
}
globalThis.Eng={newP,analyse,apply,drugCheck,sbar,referral,series,labs,drugsOf,hm,who,vline,dline,bedName,BAND,LN,VN,DEFAULT_INT,news,MIN};
}
