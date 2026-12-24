/* Phrases the offline recogniser is tuned to. Anything else comes back as [unk] and is ignored. */
{
const O=['one','two','three','four','five','six','seven','eight','nine'],TE=['ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'],T=['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const n99=[...O,...TE,...T.flatMap(t=>[t,...O.map(o=>t+' '+o)])];
const say=v=>v<10?O[v-1]:v<20?TE[v-10]:v<100?T[Math.floor(v/10)-2]+(v%10?' '+O[v%10-1]:''):v%100===0?O[v/100-1]+' hundred':O[Math.floor(v/100)-1]+' '+(v%100<10?'oh ':'')+say(v%100);
const long=v=>v<100?say(v):O[Math.floor(v/100)-1]+' hundred'+(v%100?' and '+say(v%100):'');
const G=new Set();const add=(...a)=>a.forEach(x=>x&&G.add(x.trim()));
add(...n99,'zero','oh','point','hundred','thousand','and','by','over');
for(let i=100;i<=250;i++)add(say(i),long(i));for(let i=300;i<=900;i+=50)add(long(i));add('six hundred','one thousand','two thousand');
for(const o of O.slice(0,6))add('red '+o,'red zone '+o,'red bed '+o,'in red '+o);
for(const o of O.slice(0,7)){add('h d u '+o,'h '+o,'h d u bed '+o);for(const s of ['alpha','bravo','a','b'])add('h '+o+' '+s,'h d u '+o+' '+s)}
const some=[78,80,84,88,90,95,98,100,105,110,118,120,125,130,140,150,160,180,200];
for(const a of some)for(const b of [40,50,60,70,80,90,100,110])if(b<a)add(`b p ${say(a)} by ${say(b)}`,`pressure ${say(a)} over ${say(b)}`);
for(const v of some)add('pulse '+say(v),'heart rate '+say(v),'pulse rate '+say(v),'sugar '+say(v));
for(let v=70;v<=99;v++)add('saturation '+say(v),'oxygen saturation '+say(v));
for(let v=8;v<=44;v+=2)add('respiratory rate '+say(v),'r r '+say(v));
for(let v=3;v<=15;v++)add('g c s '+say(v));
for(const x of ['thirty six point five','thirty seven','thirty eight point two','thirty nine','ninety eight','one zero one','one zero two point five'])add('temperature '+x);
for(const x of ['two fifty','three hundred and forty','four hundred','sixty','forty five'])add('sugar '+x,'blood sugar '+x);
for(const [k,vs] of [['potassium',['three point one','five point five','six point eight','seven']],['sodium',['one twenty','one thirty five']],['p h',['seven point one','seven point two','seven point three five']],['lactate',['two','four point two','six']],['creatinine',['one point two','five']],['hemoglobin',['six point five','ten']],['ejection fraction',['thirty','sixty']],['bicarbonate',['ten','eighteen']]])for(const v of vs)add(k==='creatinine'?'creating nine '+v:k+' '+v);
for(const a of [18,25,34,45,50,56,62,70,78,85])for(const s of ['male','female'])add(`${say(a)} year old ${s}`,`${say(a)} years ${s}`,`${say(a)} ${s}`);
add('weight sixty kilos','weight seventy kilos','months old');
const cc=['chest pain','breathing difficulty','shortness of breath','wheezing','fever','fever with chills','cough','pneumonia','burning urine','sepsis','right side weakness','left side weakness','slurred speech','facial deviation','stroke','seizures','fits','still seizing','unconscious','drowsy','confused','not responding','fainted','dizziness','headache','head injury','road accident','bike accident','fall from height','trauma','assault','fracture','burns','abdominal pain','stomach pain','vomiting','loose stools','vomiting blood','blood vomiting','black stools','snake bite','scorpion','pesticide poisoning','consumed poison','overdose','allergic reaction','tongue swelling','face swelling','leg swelling','palpitations','heart failure','heart attack','cardiac arrest','no pulse','code blue','active bleeding'];
add(...cc,...cc.map(x=>'no '+x),...cc.slice(0,20).map(x=>x+' since two hours'));
add('known diabetic','known hypertensive','hypertension','diabetes','heart disease','kidney disease','on dialysis','known asthma','liver disease','on blood thinners','past brain bleeding','alcoholic','smoker','pregnant','tuberculosis','cancer','epilepsy','c o p d');
add('allergic to penicillin','allergic to aspirin','no known allergies','no allergies','room air','on oxygen','on ten liters oxygen','on fifteen liters oxygen','on mask','on ventilator','into baited','high flow','oxygen given');
add('e c g done','e c g normal','s t elevation','s t depression','c t done','c t normal','a b g sent','a b g done','x ray done','blood cultures sent','blood samples sent','catheter placed','chest tube inserted','central line inserted','i v line secured','clotting test done','not clotted','lung sliding absent','no lung sliding','free fluid','no free fluid','pleural fluid','i v c collapsed','i v c full','b lines both sides','unequal pupils','pinpoint pupils','drooping eyes','both sides','lactate sent','ten vials given','ten vials anti venom given','anti snake venom ten vials given','endoscopy done');
add('interpret a b g','read the e c g','what am i missing','safety check','differential','what else could it be','full review','chloride one hundred','chloride ninety eight','albumin two','albumin three point five','p c o two thirty','p c o two forty five','p c o two sixty','p o two sixty','p o two ninety','f i o two forty','f i o two sixty','h c o three ten','h c o three eighteen','q t four hundred','q t four fifty','q r s one twenty','q r s ninety','dilated pupils','heavy secretions','drooling','urea sixty','a b g');
add('what is due','what is due now','what is due','yes','correct','wrong','what is overdue','pending list','who is sickest','who is the sickest','who should i see','what is due','what is pending','hand over','give me the hand over','summary','what next','what should i do','undo','undo that','stop listening','be quiet','unmute','repeat that','clear bed','shock given','pulse is back','stop code','shifted to i c u','shifted to ward','discharged','referred to madurai','refer to madurai','move','to');
for(const t of ['ten','fifteen','twenty','thirty','forty five'])for(const a of ['remind me','repeat a b g','repeat e c g','recheck sugar','recheck b p','review','repeat lactate','repeat potassium','reassess'])add(`${a} in ${t} minutes`);
add('review in one hour','repeat lactate in two hours','remind me in half an hour');
for(const [n,[,snd]] of Object.entries(KB.DRUGS))for(const s of snd.split('|'))if(s)add(s,s+' given',s+' started','given '+s,s+' stopped');
for(const d of ['adrenaline','morphine','at row pin','magnesium','insulin','aspirin','heparin','normal saline','ringer lactate','a s v','t x a','chef try axe on','pan top','lay six','para set a mall','levy pill','hydro cortisone','sal beauty mall'])for(const q of ['one m g','two m g','three m g','five m g','ten m g','forty m g','hundred m g','three twenty five m g','zero point five m g','one gram','two grams','ten units','six units','five hundred m l','one litre','ten vials'])add(`${d} ${q} given`.replace('litre','liter'));
add('i v','i m','bolus','infusion','m g','m l','grams','units','vials','liters','given','started','stopped','done','sent','stat','then','with','of','since','for','days','hours','minutes','in','is','now');
globalThis.GRAMMAR=[...G];
}
