/* The co-pilot team. Each agent is a set of fixed clinical rules that runs on this device. No AI model, no internet. */
{
const {analyse,drugsOf,series,labs,MIN,hm}=Eng;
const r1=x=>Math.round(x*10)/10,r0=Math.round;
/* ---------- Gas Reader ---------- */
function abg(i){
  let {ph,pco2,hco3,na,cl,alb,po2,fio2,lact,sugar,age,ven,copd}=i;const S=[],W=[],D=[],C=[];
  if(!ph||!pco2)return null;
  const calc=0.0307*pco2*Math.pow(10,ph-6.1);let est=false;
  if(hco3===undefined){hco3=r1(calc);est=true}
  else if(Math.abs(calc-hco3)>Math.max(3,hco3*.15))W.push(`These three values do not fit together (pH and pCO₂ predict a bicarbonate near ${r0(calc)}). Recheck what was typed or heard.`);
  const ac=ph<7.35,al=ph>7.45,rA=pco2>45,rB=pco2<35,mA=hco3<22,mB=hco3>26;let prim='';
  S.push(`pH ${ph}: ${ac?(ph<7.1?'severe acidaemia':'acidaemia'):al?'alkalaemia':'in the normal range'}`);
  if(ac)prim=mA&&rA?'mix-ac':mA?'ma':rA?'ra':'';
  else if(al)prim=mB&&rB?'mix-al':mB?'mb':rB?'rb':'';
  else if(rA&&mB)prim=ph<7.4?'ra':'mb';else if(rB&&mA)prim=ph<7.4?'ma':'rb';else if(mA&&!rB)prim='ma';else if(mB&&!rA)prim='mb';
  const NM={ma:'Metabolic acidosis',mb:'Metabolic alkalosis',ra:'Respiratory acidosis',rb:'Respiratory alkalosis','mix-ac':'Metabolic and respiratory acidosis together','mix-al':'Metabolic and respiratory alkalosis together'};
  if(prim)D.push(NM[prim]);
  if(prim==='ma'){const e=1.5*hco3+8;S.push(`Expected pCO₂ ${r0(e-2)}–${r0(e+2)} (1.5 × HCO₃ + 8 ± 2), actual ${pco2}`);if(pco2>e+2){D.push('with respiratory acidosis: not blowing off enough CO₂');W.push('CO₂ is higher than it should be: tiring or sedated. Think about ventilation now.')}else if(pco2<e-2)D.push('with respiratory alkalosis')}
  if(prim==='mb'){const e=40+.7*(hco3-24);S.push(`Expected pCO₂ ${r0(e-5)}–${r0(e+5)} (40 + 0.7 × rise in HCO₃), actual ${pco2}`);if(pco2>e+5)D.push('with respiratory acidosis');else if(pco2<e-5)D.push('with respiratory alkalosis')}
  if(prim==='ra'){const a=24+.1*(pco2-40),c=24+.4*(pco2-40);S.push(`Expected HCO₃: acute ${r0(a)}, chronic ${r0(c)}, actual ${r1(hco3)}`);if(hco3<a-2)D.push('with metabolic acidosis');else if(hco3>c+2)D.push('with metabolic alkalosis');else D.push(hco3<=a+1.5?'acute':hco3>=c-1.5?'chronic, compensated':'acute on chronic')}
  if(prim==='rb'){const a=24-.2*(40-pco2),c=24-.5*(40-pco2);S.push(`Expected HCO₃: acute ${r0(a)}, chronic ${r0(c)}, actual ${r1(hco3)}`);if(hco3>a+2)D.push('with metabolic alkalosis');else if(hco3<c-2)D.push('with metabolic acidosis');else D.push(hco3>=a-1?'acute':'chronic')}
  let ag=null,agc=null;
  if(na&&cl){ag=r1(na-cl-hco3);agc=alb?r1(ag+2.5*(4-alb)):ag;const hi=agc>12;S.push(`Anion gap ${ag}${alb?`, ${agc} corrected for albumin`:' (add albumin to correct it)'}: ${hi?'raised':'not raised'}`);
    if(hi&&hco3<24){const d=(agc-12)/(24-hco3);S.push(`Delta ratio ${d.toFixed(1)}`);const n0=D.length;if(d<.4)D.push('mostly normal-gap acidosis');else if(d<1)D.push('high-gap plus normal-gap acidosis');else if(d<=2)D.push('high anion gap acidosis');else D.push('high anion gap acidosis plus metabolic alkalosis or chronic CO₂ retention');if(prim[0]==='r')D[n0]='plus '+D[n0]}
    else if(hi&&agc>=16)D.push('hidden high anion gap acidosis');
    else if(prim==='ma'&&!hi)D.push('normal anion gap');
    if(hi)C.push('High gap: lactate, ketones (diabetic, alcoholic, starvation), kidney failure, toxins (methanol, ethylene glycol, salicylate, paracetamol)');
    else if(prim==='ma')C.push('Normal gap: diarrhoea, renal tubular acidosis, saline excess, acetazolamide')}
  else if(prim==='ma'||prim==='mix-ac')W.push('Add sodium and chloride to get the anion gap.');
  if(prim==='mb')C.push('Vomiting, diuretics, low potassium, steroid excess. Check urine chloride');
  if(prim==='ra'||prim==='mix-ac')C.push('Low breathing drive (opioids, stroke), weak muscles (snake bite, OP, GBS), lungs (COPD, asthma, oedema), chest wall');
  if(prim==='rb')C.push('Hypoxia, PE, pneumonia, early sepsis, salicylate, pregnancy, liver failure, pain or anxiety');
  if(lact>2)S.push(`Lactate ${lact}: ${lact>=4?'significant hypoperfusion until proven otherwise':'raised'}`);
  if(ven)S.push('Venous sample: oxygen values cannot be used, and pCO₂ runs a little higher than arterial');
  else if(po2){const f=fio2?(fio2>1?fio2/100:fio2):null;if(f){const pf=r0(po2/f),aa=r0(f*713-pco2/.8-po2);S.push(`P/F ratio ${pf}${pf<=100?': severe':pf<=200?': moderate':pf<=300?': mild':': above 300'}${pf<=300?' oxygenation failure range':''}`);if(f<=.22)S.push(`A–a gradient ${aa}${age?` (expected about ${r0(age/4+4)})`:''}`);if(pf<=200)W.push('Poor oxygenation for the oxygen given: escalate support.')}else S.push(`pO₂ ${po2}. Add FiO₂ to judge it`)}
  if(ac&&rA&&copd)W.push('COPD with acidosis and high CO₂: NIV if no contraindication, and target SpO₂ 88–92%.');
  else if(ac&&rA&&ph<7.25)W.push('Ventilatory failure: assist breathing now.');
  if((prim==='ma'||prim==='mix-ac')&&sugar>200)W.push('High sugar with metabolic acidosis: check ketones for DKA.');
  if(ph<7.1)W.push('pH below 7.1: treat the cause now and call for senior help.');
  const title=D.length?D[0]+(D.length>1?', '+D.slice(1).join(', '):''):(ac||al?'pH is abnormal but CO₂ and bicarbonate look normal: recheck values':'Normal acid–base');
  return{title,S,W,C,hco3:r1(hco3),est,ag,agc,lv:ph<7.2||W.some(w=>/now/.test(w))?3:D.length?2:0}}
/* ---------- ECG Reader: you describe the trace, it interprets ---------- */
const LEADS=['I','aVL','V5','V6','II','III','aVF','V1','V2','V3','V4','V4R','V7–V9','aVR'];
const EP=[ // id, tick label, conclusion, action, level, finding fed to the board
 ['post','Horizontal ST depression V1–V4 with tall R and upright T','Posterior MI pattern','Record V7–V9. Treat as an occlusion if it fits.',3,'ST elevation'],
 ['dew','Upsloping ST depression V1–V6 running into tall symmetric T waves','de Winter pattern: proximal LAD occlusion','Treat like STEMI.',3,'ST elevation'],
 ['wel','Biphasic or deeply inverted T in V2–V3, pain now gone','Wellens pattern: critical LAD stenosis','Urgent angiography pathway. No stress test. Repeat if pain returns.',2,''],
 ['hyp','Broad, bulky T waves large for the QRS','Hyperacute T waves: early occlusion','Repeat the ECG every 10–15 minutes; compare with an old one.',3,''],
 ['sga','LBBB or paced, with ST change in the same direction as QRS, or ST over 25% of the S wave','Positive modified Sgarbossa','Treat as an occlusion MI.',3,'ST elevation'],
 ['avr','ST elevation in aVR with depression in 6 or more leads','Diffuse ischaemia: left main or multivessel disease, or shock, bleed, hypoxia','Correct shock and hypoxia first, then urgent angiography.',3,''],
 ['peri','Widespread concave ST elevation with PR depression','Pericarditis pattern','Exclude occlusion MI before accepting this. Scan for effusion.',2,''],
 ['ber','Notched J point, concave ST, unchanged from old ECG','Probable early repolarisation','Repeat if there is chest pain.',1,''],
 ['tall','Tall narrow peaked T, flat P or widening QRS','High potassium pattern','Calcium gluconate now if QRS is wide or P waves are lost. Do not wait for the lab.',3,'Tall T waves'],
 ['u','Flat T, U waves, long QU','Low potassium pattern','Check K and Mg. Replace both.',2,''],
 ['s1','S1Q3T3, new RBBB, or T inversion V1–V4 and III','Right heart strain','Think PE. Do an echo.',2,''],
 ['bru','Coved ST elevation with T inversion in V1–V2','Brugada type 1 pattern','Treat fever, avoid sodium channel blockers, cardiology referral. High risk if syncope.',3,''],
 ['wpw','Short PR with delta wave','Pre-excitation','If also irregular and wide: no adenosine, verapamil, digoxin or beta-blocker. Cardiovert if unstable.',2,''],
 ['tca','Wide QRS with tall terminal R in aVR','Sodium channel blockade (tricyclic overdose)','Sodium bicarbonate 1–2 mmol/kg IV, repeat until QRS narrows.',3,''],
 ['alt','Low voltage or beat-to-beat QRS height change','Possible tamponade','Scan the heart now.',3,''],
 ['osb','J (Osborn) waves','Hypothermia','Check core temperature. Handle gently.',2,''],
 ['chb','P waves and QRS unrelated','Complete heart block','Pacing pads on. Atropine may fail; adrenaline or dopamine infusion as a bridge.',3,'Heart block'],
 ['mob','Dropped beats with a fixed PR','Mobitz type II','High risk of complete block: pads on, pacing ready.',3,'Heart block'],
 ['epi','Epsilon wave, or large Q waves with big voltages in a young person who fainted','Inherited cardiomyopathy possible','Monitor and refer to cardiology.',2,'']];
const RH=[['','Regular, P before every QRS'],['af','Irregular, no P waves'],['fl','Sawtooth flutter waves'],['reg','Regular, no visible P waves']];
function ecg(e){
  const S=[],F=[],add=(t,a,l,f)=>F.push({t,a,lv:l,f});const L=new Set(e.ste||[]),P=new Set(e.pat||[]),n=a=>a.filter(x=>L.has(x)).length;
  const{rate,qrs,qt,pr,rh,sex}=e;
  if(rate)S.push(`Rate ${rate}: ${rate<50?'slow':rate>100?'fast':'normal'}`);
  if(rh==='af')S.push('Irregular without P waves: atrial fibrillation');if(rh==='fl')S.push('Atrial flutter');
  if(pr>200)S.push(`PR ${pr} ms: first-degree block`);if(pr&&pr<120)S.push(`PR ${pr} ms: short`);
  if(qrs)S.push(`QRS ${qrs} ms: ${qrs>=120?'wide':qrs>100?'borderline wide':'narrow'}`);
  let qtc=null;if(qt&&rate){const rr=60/rate;qtc={f:r0(qt/Math.cbrt(rr)),b:r0(qt/Math.sqrt(rr))};const q=qtc.f,lim=sex==='F'?460:450;S.push(`QTc ${q} ms Fridericia, ${qtc.b} Bazett`);if(q>=500)add('QTc 500 ms or more: torsades risk','Stop QT-prolonging drugs (ondansetron, azithromycin, haloperidol). Correct K and Mg. Magnesium 2 g IV if torsades.',3);else if(q>lim)add('QTc prolonged','Check K, Mg, calcium and drugs.',1)}
  if(rate>=120&&qrs>=120&&rh!=='af')add('Fast, wide and regular','Treat as VT until proven otherwise. Unstable: synchronised cardioversion.',3,'VT');
  if(rate>=120&&qrs>=120&&rh==='af')add('Fast, wide and irregular','AF with block or pre-excited AF. If very fast and bizarre: no AV nodal blockers, cardiovert.',3);
  if(rate>=150&&(!qrs||qrs<120)&&rh==='reg')add('Fast, narrow and regular','Likely SVT; near 150 think flutter. Stable: vagal manoeuvres, then adenosine 6 mg, then 12 mg. Unstable: cardiovert.',2);
  if(rh==='af'&&(!qrs||qrs<120)&&rate>110)add('Fast AF','Look for a cause first: sepsis, bleed, PE. Unstable from the rhythm: cardiovert at 200 J or more.',2,'Atrial fibrillation');else if(rh==='af')add('Atrial fibrillation','Assess stroke risk and cause.',1,'Atrial fibrillation');
  if(rate&&rate<50)add('Slow heart rate','If shocked, faint or in failure: atropine 1 mg, repeat to 3 mg, then pacing or infusion. Check K, drugs, inferior MI.',2);
  const inf=n(['II','III','aVF']),ant=n(['V1','V2','V3','V4']),lat=n(['I','aVL','V5','V6']);const ter=[];
  if(inf>=2)ter.push('inferior');if(ant>=2)ter.push('anterior');if(lat>=2)ter.push('lateral');if(L.has('V7–V9'))ter.push('posterior');
  if(ter.length&&!P.has('peri')&&!P.has('ber')){add(`ST elevation, ${ter.join(' and ')}: STEMI pattern`,`Start the reperfusion clock.${ter.includes('inferior')?' Record V4R for RV infarct; avoid nitrates until excluded.':''} Consider aortic dissection before lysis.`,3,'ST elevation')}
  else if(L.size&&!P.has('peri')&&!P.has('ber')&&!P.has('avr')&&!P.has('sga'))add('ST elevation without two neighbouring leads','Repeat in 10–15 minutes and compare with an old ECG.',2);
  if(L.has('V4R'))add('RV infarct','Avoid nitrates and diuretics. Give fluid cautiously if hypotensive.',3,'ST elevation');
  for(const x of EP)if(P.has(x[0]))add(x[2],x[3],x[4],x[5]);
  F.sort((a,b)=>b.lv-a.lv);
  return{F,S,qtc,lv:F[0]?.lv||0,title:F.length?F.slice(0,2).map(f=>f.t).join('. '):S.length?'No danger pattern in what you entered':'Nothing entered'}}
/* ---------- Differential Engine: the diagnoses that must not be missed ---------- */
// [diagnosis, what points to it, how to check, boost(p,l,tags)]
const f=(p,t)=>p.find.some(x=>x[0]===t),u=(p,t)=>p.us.includes(t),h=(p,t)=>p.hx.includes(t);
const DX={
 chest:{k:['acs'],t:'Chest pain',d:[
  ['Acute coronary occlusion','Pressure, sweating, radiation, ECG change','Serial ECG, troponin',p=>f(p,'ST elevation')||f(p,'ST depression')?3:h(p,'Diabetes')||p.age>45?1:0],
  ['Aortic dissection','Sudden tearing pain, BP difference between arms, neuro sign, wide mediastinum','Both-arm BP, echo, CT aortogram before lysis',(p,l,T)=>T.has('stroke')?3:h(p,'Hypertension')||l.sbp>180?1:0],
  ['Pulmonary embolism','Breathless with clear chest, leg swelling, immobility','Echo, D-dimer or CTPA by probability',(p,l)=>u(p,'RV dilated')?3:l.hr>100&&l.spo2<94?2:0],
  ['Tension pneumothorax','One-sided absent sounds, shock','Lung scan; decompress if unstable',p=>u(p,'Lung sliding absent')||u(p,'Pneumothorax')?3:0],
  ['Tamponade','Raised JVP, quiet heart, shock','Echo',p=>u(p,'Pericardial effusion')?3:0],
  ['Oesophageal rupture','Pain after vomiting, neck crepitus','Chest X-ray, CT',(p,l,T)=>p.cc.some(c=>c[0]==='Vomiting')?1:0]]},
 breath:{k:['resp','airway','apo','pe'],t:'Breathlessness',d:[
  ['Pulmonary oedema or MI','Orthopnoea, B-lines, crepitations','ECG, lung scan, echo',p=>u(p,'B-lines both sides')?3:h(p,'Heart disease')||h(p,'Hypertension')?1:0],
  ['Pulmonary embolism','Clear chest with hypoxia, leg swelling','Echo, CTPA',(p,l)=>u(p,'RV dilated')?3:l.hr>100&&!p.cc.some(c=>c[0]==='Wheeze')?1:0],
  ['Severe asthma or COPD','Wheeze, silent chest, tiring','Blood gas, peak flow',(p,l,T)=>T.has('airway')||h(p,'Asthma')||h(p,'COPD')?3:0],
  ['Pneumonia or sepsis','Fever, focal signs','X-ray or lung scan, lactate',(p,l,T)=>T.has('infection')?2:0],
  ['Pneumothorax','Sudden, one-sided','Lung scan',p=>u(p,'Lung sliding absent')?3:0],
  ['Anaphylaxis','Exposure, rash, swelling, low BP','Clinical: adrenaline IM',(p,l,T)=>T.has('ana')?3:0],
  ['Metabolic acidosis','Deep fast breathing, clear chest, good SpO₂','Blood gas, sugar, ketones',(p,l)=>l.rr>24&&l.spo2>=96?2:0]]},
 ams:{k:['ams','seizure'],t:'Altered sensorium',d:[
  ['Low sugar','Any altered patient','Sugar now',(p,l)=>l.sugar===undefined?3:l.sugar<70?3:-1],
  ['Hypoxia or CO₂ narcosis','Low SpO₂, COPD, sedatives','SpO₂, blood gas',(p,l)=>l.spo2<92?3:0],
  ['Brain bleed or stroke','Focal sign, unequal pupils, blood thinner, fall','CT brain',(p,l,T)=>f(p,'Unequal pupils')||T.has('head')||T.has('stroke')||h(p,'On blood thinner')?3:1],
  ['Meningitis or encephalitis','Fever, neck stiffness','Antibiotics first, then CT/LP',(p,l,T)=>T.has('infection')||l.temp>=38?3:0],
  ['Poisoning','Pupils, smell, secretions, tablets nearby','Toxidrome check, ECG, paracetamol level',(p,l,T)=>T.has('op')||T.has('tox')||f(p,'Pinpoint pupils')?3:1],
  ['Non-convulsive seizure','Eye deviation, twitching, slow recovery','Trial of benzodiazepine, EEG',(p,l,T)=>T.has('seizure')?2:0],
  ['Sodium or uraemia','Diuretics, kidney disease','Electrolytes',p=>h(p,'Kidney disease')?2:0],
  ['Snake bite (krait)','Woke with weakness, ptosis, abdominal pain, no bite mark','Ptosis, neck lift, single breath count',(p)=>f(p,'Ptosis')?3:0]]},
 head:{k:[],c:'Headache',t:'Headache',d:[
  ['Subarachnoid bleed','Worst ever, sudden, collapse','CT brain, then LP or angiogram',()=>1],['Meningitis','Fever, stiff neck, rash','Antibiotics early, LP',(p,l)=>l.temp>=38?3:0],['Raised pressure or bleed','Vomiting, drowsy, focal sign','CT brain',(p,l)=>l.gcs<15?3:0],['Venous sinus thrombosis','Postpartum, pills, dehydration','CT or MR venogram',p=>p.sex==='F'?1:0],['Acute glaucoma','Red painful eye, halos','Eye pressure',()=>0],['Pre-eclampsia','Pregnant or just delivered, high BP','BP, urine protein, magnesium',(p,l)=>h(p,'Pregnant')?3:0],['Carbon monoxide','Several people ill, enclosed fire','Co-oximetry',()=>0]]},
 abdo:{k:[],c:'Abdominal pain',t:'Abdominal pain',d:[
  ['Ruptured ectopic','Any woman who could be pregnant','Pregnancy test, FAST',p=>p.sex==='F'&&p.age>=12&&p.age<=50?(u(p,'Free fluid')?3:2):-1],['Aortic aneurysm','Over 60, back pain, collapse','Bedside aorta scan',(p,l)=>p.age>=60?(l.sbp<100?3:2):-1],['Perforation','Rigid abdomen','Erect X-ray or CT, surgeon',()=>1],['Mesenteric ischaemia','Pain out of proportion, AF','Lactate, CT angiogram',(p)=>f(p,'Atrial fibrillation')?3:p.age>60?1:0],['Inferior MI','Upper abdominal pain, sweating','ECG',p=>p.age>40?2:0],['Pancreatitis','Back radiation, alcohol, stones','Lipase',p=>h(p,'Alcohol use')?2:0],['DKA','Vomiting, deep breathing','Sugar, ketones, gas',(p,l)=>l.sugar>250?3:0],['Torsion','Sudden lower pain, young','Examine, Doppler',p=>p.age<35?1:0],['Obstruction or strangulated hernia','Distension, vomiting','Check hernia sites, X-ray',()=>0]]},
 sync:{k:['syncope'],t:'Syncope',d:[
  ['Arrhythmia','No warning, during effort, palpitations','ECG: QT, delta, Brugada, block',()=>2],['MI','Chest pain, sweating','ECG, troponin',p=>p.age>45?1:0],['PE','Breathless, fast pulse','Echo',(p,l)=>l.hr>100&&l.spo2<94?3:0],['Hidden bleed or ectopic','Low BP, pale, abdominal pain','FAST, pregnancy test, Hb',(p,l)=>l.sbp<100?3:p.sex==='F'&&p.age<50?1:0],['Aortic dissection','Pain with collapse','Echo, CT aortogram',()=>0],['Subarachnoid bleed','Headache before collapse','CT brain',p=>p.cc.some(c=>c[0]==='Headache')?3:0]]},
 giddy:{k:[],c:'Giddiness',t:'Giddiness',d:[
  ['Posterior stroke','Cannot walk, double vision, new headache, vertical nystagmus','HINTS exam if constant vertigo; CT alone can miss it',(p)=>h(p,'Hypertension')||h(p,'Diabetes')||p.age>60?2:1],['Low sugar','Diabetes treatment','Sugar',(p,l)=>l.sugar===undefined?2:l.sugar<70?3:-1],['Arrhythmia','Palpitations, fainting','ECG',(p,l)=>l.hr<50||l.hr>120?3:1],['Bleed or shock','Black stools, low BP','BP lying and standing, Hb',(p,l)=>l.sbp<100?3:0]]},
 fever:{k:['infection','sepsis'],t:'Fever',d:[
  ['Septic shock','Low BP, confusion, lactate','Lactate, cultures, antibiotics',(p,l)=>p.x?.shock||l.gcs<15?3:1],['Dengue with leak','Abdominal pain, bleeding, falling pulse pressure as fever settles','Haematocrit, platelets, serial pulse pressure',(p,l)=>l.sbp&&l.dbp&&l.sbp-l.dbp<=20?3:1],['Meningitis','Headache, neck stiffness, drowsy','Early antibiotics, LP',(p,l)=>l.gcs<15?3:0],['Severe malaria','Travel, jaundice, drowsy','Smear or rapid test',()=>1],['Scrub typhus','Eschar, liver and lung signs','Look for eschar; doxycycline early',()=>1],['Leptospirosis','Calf pain, jaundice, low urine','Kidney and liver tests',()=>0],['Necrotising infection','Pain beyond the skin change','Surgeon now',p=>p.cc.some(c=>/Cellulitis/.test(c[0]))?2:0]]},
 trauma:{k:['trauma'],t:'Injury',d:[
  ['Bleeding inside: chest, belly, pelvis, thigh','Fast pulse, pale, low BP late','eFAST, pelvic X-ray, binder',(p,l)=>l.sbp<100||l.hr>=l.sbp||u(p,'Free fluid')?3:1],['Brain bleed','Falling GCS, vomiting, blood thinner','CT brain, early Madurai referral',(p,l,T)=>(p.x&&p.x.head)||l.gcs<15||h(p,'On blood thinner')?3:1],['Tension pneumothorax','Shock with one silent side','Decompress, then ICD',p=>u(p,'Lung sliding absent')||u(p,'Pneumothorax')?3:1],['Tamponade','Shock with chest injury','Echo',p=>u(p,'Pericardial effusion')?3:0],['Cervical spine injury','Neck pain, drowsy, high-energy','Protect the neck, CT',(p,l)=>l.gcs<15?2:1],['Aortic injury','Sudden deceleration, wide mediastinum','CT aortogram',()=>0],['Limb vessel injury or compartment syndrome','Pain on stretch, cold or pulseless limb','Compare pulses; refer early',p=>p.cc.some(c=>c[0]==='Fracture')?2:0]]},
 weak:{k:['stroke'],t:'Focal weakness',d:[
  ['Ischaemic stroke in the window','Clear time of onset','CT now, lysis check',()=>2],['Brain bleed','Headache, vomiting, very high BP','CT now',(p,l)=>l.sbp>=200||h(p,'On blood thinner')?3:1],['Low sugar','Any','Sugar now',(p,l)=>l.sugar===undefined?3:l.sugar<70?3:-1],['Aortic dissection','Chest or back pain','Both-arm BP before lysis',(p,l,T)=>T.has('acs')?3:0],['Post-seizure weakness','Seen fitting','Observe; CT',(p,l,T)=>T.has('seizure')?2:0]]}
};
function ddx(p,a){const T=new Set([...p.cc,...p.find].flatMap(c=>(c[1]||'').split(' ')));const out=[];
  for(const g of Object.values(DX))if(g.k.some(k=>T.has(k))||p.cc.some(c=>c[0]===g.c))for(const[t,w,c,b]of g.d){const s=b(p,a.l,T);if(s<0)continue;const o=out.find(x=>x.t===t);if(o)o.s=Math.max(o.s,s);else out.push({t,w,c,s,g:g.t})}
  return out.sort((x,y)=>y.s-x.s)}
/* ---------- Tox Guardian ---------- */
function tox(p,a){const l=a.l,o=[],pin=f(p,'Pinpoint pupils'),dil=f(p,'Dilated pupils'),wet=f(p,'Heavy secretions'),T=new Set(p.cc.flatMap(c=>c[1].split(' ')));
  const ag=(t,why,act,lv)=>o.push({t,why,act,lv});
  if(T.has('op')||((pin||wet)&&(l.hr<60||wet)&&!(l.rr<=10)))ag('Cholinergic (organophosphate or carbamate)','Pinpoint pupils, secretions, slow pulse or reported exposure','Decontaminate, atropine doubling every 5 minutes to a dry chest',3);
  if(l.rr<=10&&(l.gcs<14||pin))ag('Opioid','Slow breathing with low GCS'+(pin?' and pinpoint pupils':''),'Support breathing first. Naloxone 0.04–0.4 mg IV, repeat every 2–3 minutes to breathing, not waking',3);
  if(dil&&l.hr>100)ag('Anticholinergic, tricyclic or stimulant','Dilated pupils with fast pulse','ECG now. QRS over 100 ms: sodium bicarbonate. Dry skin suggests anticholinergic, sweating suggests stimulant',3);
  if(T.has('tox'))ag('Unknown ingestion','Overdose or poisoning reported','ECG, sugar, gas, and a paracetamol level at 4 hours or later. Start acetylcysteine if the level will be delayed and the dose may be toxic',2);
  if(a.b.ph<7.3&&T.has('tox'))ag('Acidosis after ingestion','Low pH','Think methanol, ethylene glycol, salicylate, metformin. Ask about dialysis early',3);
  if(T.has('snake'))ag('Snake envenoming',f(p,'Clotting test: not clotted')?'Blood not clotting: vasculotoxic':f(p,'Ptosis')?'Ptosis: neurotoxic':'Watch for both patterns',drugsOf(p).some(d=>d.n==='antivenom')?'ASV recorded. Repeat signs and clotting test on schedule':'ASV as soon as signs of envenoming appear',f(p,'Clotting test: not clotted')||f(p,'Ptosis')?3:2);
  return o}
/* ---------- Safety Critic ---------- */
function safety(p,a,now){
  const o=[],add=(lv,t)=>o.push({lv,t}),l=a.l,b=a.b,T=new Set([...p.cc,...p.find].flatMap(c=>(c[1]||'').split(' '))),D=drugsOf(p),got=n=>D.some(d=>n.split('|').includes(d.n)&&!d.stop),m=(now-p.t0)/MIN,cls=c=>D.some(d=>KB.DRUGS[d.n]?.[2]===c&&!d.stop);
  const abx='ceftriaxone|piperacillin tazobactam|meropenem|cefotaxime|amoxicillin clavulanate|vancomycin|azithromycin|doxycycline|gentamicin';
  const crit=p.ev.filter(e=>e.vo&&(e.k==='v'||e.k==='l')).pop();if(crit&&a.band===3&&now-crit.t<30*MIN)add(2,'The latest numbers came by voice. Confirm them on the monitor before acting.');
  if(T.has('acs')&&!p.done.ecg&&m>=10)add(3,`Chest pain for ${r0(m)} minutes here with no ECG recorded.`);
  if((T.has('ams')||T.has('seizure')||T.has('stroke'))&&l.sugar===undefined)add(3,'Brain symptoms with no sugar recorded.');
  if(p.sex==='F'&&p.age>=12&&p.age<=50&&!h(p,'Pregnant')&&(p.cc.some(c=>/Abdominal|Syncope|Vomiting$/.test(c[0]))||T.has('trauma')||p.x.shock))add(2,'Could she be pregnant? No pregnancy status recorded.');
  if(a.paths.some(x=>x.id==='sepsis')&&!got(abx))add(p.x.shock?3:2,p.x.shock&&m>60?'Septic shock for over an hour with no antibiotic recorded.':'Sepsis suspected and no antibiotic recorded.');
  if(f(p,'ST elevation')){if(!cls('lytic')&&!p.dispo&&!p.refer)add(3,'ST elevation with no reperfusion plan recorded: PCI transfer or lysis?');if(T.has('stroke')||h(p,'Past brain bleed')||h(p,'On blood thinner')||l.sbp>180)add(3,'Something here may rule out lysis. Go through the contraindications aloud.')}
  if(T.has('acs')&&T.has('stroke'))add(3,'Chest pain with a neuro deficit: exclude aortic dissection before any thrombolysis.');
  if(l.gcs<=8&&!p.done.tube)add(3,'GCS 8 or less and no airway plan recorded.');
  if(T.has('snake')&&!p.done.clot&&!f(p,'Clotting test: not clotted'))add(2,'Snake bite with no clotting test recorded.');
  if(T.has('trauma')&&p.x.shock&&!got('tranexamic acid')&&m<180)add(3,`Bleeding trauma: tranexamic acid not recorded. ${r0(180-m)} minutes left of the 3-hour window, less the time before arrival.`);
  if(p.x.head&&l.sbp<100)add(3,'Head injury with low BP: raise it now, low BP doubles harm.');
  if(b.k>=6&&!p.done.ecg)add(3,'High potassium with no ECG recorded.');
  if(got('noradrenaline|adrenaline|dopamine|vasopressin')){const d=D.filter(d=>KB.DRUGS[d.n]?.[2]==='pressor').pop();if(d&&now-d.t>15*MIN&&!series(p,'sbp').some(e=>e[0]>d.t+2*MIN))add(2,`BP not rechecked since ${d.n}.`)}
  const fl=D.filter(d=>KB.DRUGS[d.n]?.[2]==='fluid'&&d.u==='ml'&&d.dose).reduce((s,d)=>s+d.dose,0);if(fl&&p.wt&&fl/p.wt>30)add(2,`${fl} ml crystalloid (${r0(fl/p.wt)} ml/kg) so far. Check for overload; vasopressor instead?`);
  if((p.x.copd)&&p.o2?.on&&l.spo2>94)add(2,`COPD with SpO₂ ${l.spo2} on oxygen: aim for 88–92.`);
  if(D.filter(d=>!d.stop).length&&!p.alg.length&&!p.nkda)add(2,'Drugs given but allergy status never recorded.');
  if(p.age===undefined)add(1,'Age not recorded: risk scores and doses depend on it.');
  if(!p.wt&&a.paths.some(x=>['stroke','seizure','dka','op','sepsis','acs'].includes(x.id)))add(1,'Weight not recorded: needed for the doses here.');
  if(l.hr<60&&p.x.shock)add(2,'Shock with a slow pulse: beta-blocker, heart block, inferior MI, spinal injury, OP or high potassium?');
  const old=now-a.lastV;if(a.band>=2&&a.lastV&&old>60*MIN)add(2,`Working from vitals ${r0(old/MIN)} minutes old.`);
  return o.sort((x,y)=>y.lv-x.lv)}
/* ---------- quick scores from what is already recorded ---------- */
function scores(p,a){const l=a.l,b=a.b,o=[];
  if(l.rr!==undefined&&l.gcs!==undefined&&l.sbp!==undefined){const q=(l.rr>=22)+(l.gcs<15)+(l.sbp<=100);o.push(['qSOFA',`${q} of 3`,q>=2?'High risk if infection':''])}
  if(p.cc.some(c=>c[1].includes('infection'))&&p.age!==undefined&&l.rr!==undefined&&l.sbp!==undefined){const c=(l.gcs<15)+(b.urea>42)+(l.rr>=30)+(l.sbp<90||l.dbp<=60)+(p.age>=65);o.push([b.urea?'CURB-65 (if pneumonia)':'CRB-65 (if pneumonia)',String(c),c>=3?'Severe':''])}
  if(b.na&&l.sugar&&l.sugar<600&&l.sugar>150)o.push(['Corrected sodium',String(r0(b.na+1.6*(l.sugar-100)/100)),'']);
  if(b.na&&l.sugar&&l.sugar<600)o.push(['Effective osmolality',String(r0(2*b.na+l.sugar/18)),2*b.na+l.sugar/18>300?'High':'']);
  if(p.cc.some(c=>/pe|acs|resp/.test(c[1]))&&p.age!==undefined&&l.hr&&l.sbp&&l.spo2){const s=(p.age>80)+(h(p,'Cancer')?1:0)+(h(p,'Heart failure')||h(p,'COPD')?1:0)+(l.hr>=110)+(l.sbp<100)+(l.spo2<90);o.push(['sPESI (if PE)',String(s),s?'Not low risk':'Low risk'])}
  return o}
const gasIn=(p,a)=>({ph:a.b.ph,pco2:a.b.pco2,hco3:a.b.hco3,na:a.b.na,cl:a.b.cl,alb:a.b.alb,po2:a.b.po2,fio2:a.b.fio2||(p.o2&&!p.o2.on?21:undefined),lact:a.b.lact,sugar:a.l.sugar,age:p.age,copd:p.x?.copd,ven:p.ven});
/* ---------- Synthesiser: runs the team ---------- */
function team(p,now,opt){const a=analyse(p,now,opt),g=abg(gasIn(p,a)),d=ddx(p,a),t=tox(p,a),s=safety(p,a,now),sc=scores(p,a);
  const e=p.ecg||(a.b.qt||a.b.qrs?{qt:a.b.qt,qrs:a.b.qrs,rate:a.l.hr,sex:p.sex}:null),ec=e?ecg(e):null;
  return{a,g,d,t,s,sc,ec}}
/* ---------- Guideline Keeper ---------- */
const GL=[
 ['2026-11','COPD','GOLD 2027 report','Consider troponin and BNP during an exacerbation: heart risk rises sharply in the first week and stays up for a year. LAMA is now the first choice for untreated group A.','https://www.patientcareonline.com/view/2027-gold-report-exacerbations-raise-cardiovascular-risk-in-copd','airway'],
 ['2026-08','Heart failure','ESC heart failure guideline','New stage-based classification and revised ejection fraction groups, plus a section on decompensated failure.','https://www.escardio.org/Guidelines/Clinical-Practice-Guidelines/acute-and-chronic-heart-failure','apo'],
 ['2026-08','Heart attack','Fifth Universal Definition of Myocardial Infarction','A new definition replaces the fourth. Read it before you label a troponin rise.','https://www.escardio.org/Guidelines/Clinical-Practice-Guidelines/all-esc-practice-guidelines/','acs'],
 ['2026-07','High potassium','UK Kidney Association update','Calcium gluconate 10% 30 ml now runs over 10 minutes; calcium chloride is for resuscitation. Follow insulin with 10% glucose if sugar was below 7 mmol/L (126 mg/dl).',KB.U.k,'hyperk'],
 ['2026-05','Asthma','GINA 2026 strategy','New flowcharts for acute asthma in emergency care. ICS–formoterol is now an option for mild attacks at age 6 and over.','https://www.guidelinecentral.com/insights/may-2026-gina-asthma-guideline-spotlight/','airway'],
 ['2026-03','Sepsis','Surviving Sepsis Campaign 2026','MAP 65 to start; 60–65 at age 65 and over. Antibiotics within 1 hour if shock or probable sepsis, within 3 hours if only possible. At least 30 ml/kg in 3 hours, balanced fluid preferred. No routine anaerobic cover at low risk.',KB.U.sepsis,'sepsis'],
 ['2026-02','Pulmonary embolism','First AHA/ACC PE guideline','New categories A to E. A can go home, B usually early discharge, C to E are admitted. LMWH preferred over unfractionated heparin; DOAC preferred over warfarin.','https://professional.heart.org/en/science-news/2026-guideline-for-the-evaluation-and-management-of-acute-pulmonary-embolism/top-things-to-know','pe'],
 ['2026-01','Stroke','AHA/ASA acute ischaemic stroke','Tenecteplase 0.25 mg/kg (max 25 mg) or alteplase within 4.5 hours. Do not chase glucose of 80–130. After lysis, pushing systolic below 140 gives no benefit. First paediatric advice.',KB.U.stroke,'stroke'],
 ['2025-10','Cardiac arrest','AHA CPR and emergency care','Try IV before IO. First shock for AF or flutter 200 J or more. Double sequential and vector-change defibrillation remain unproven.',KB.U.arrest,'arrest'],
 ['2025-07','Trauma','ATLS 11th edition','xABCDE: stop life-threatening external bleeding before the airway. Resuscitate shock before intubating. Permissive hypotension and early blood.','https://thesgem.com/2026/03/sgem-xtra-this-one-goes-to-11-atls-11th-edition/','trauma'],
 ['2025-02','Heart attack','ACC/AHA acute coronary syndromes','One document for STEMI and NSTEMI. Critics note millimetre criteria miss many occlusions, so check the equivalents in the ECG tool.',KB.U.acs,'acs'],
 ['2024-06','DKA and HHS','Joint ADA/EASD consensus','Ketones 3 mmol/L or more confirm DKA. Hold insulin until K is above 3.5. HHS insulin 0.05 U/kg/h.',KB.U.dka,'dka'],
 ['2023-03','Trauma bleeding','European guideline, 6th edition','Structured bleeding control, early tranexamic acid and coagulation support.',KB.U.trauma,'trauma'],
 ['2021-05','Anaphylaxis','Resuscitation Council UK','Repeat IM adrenaline at 5 minutes; infusion after two doses. Antihistamines and steroids are not first line.',KB.U.ana,'ana'],
 ['2021-05','GI bleed','ACG upper GI bleeding','Transfuse at haemoglobin 7. Endoscopy within 24 hours.',KB.U.gi,'gibleed'],
 ['2017-08','Snake bite','India, Ministry of Health','10 vials ASV to start, no test dose. Atropine–neostigmine for neurotoxic bites, not in confirmed krait.',KB.U.snake,'snake']];
globalThis.Agents={abg,ecg,ddx,tox,safety,scores,team,gasIn,LEADS,EP,RH,GL,DX};
}
