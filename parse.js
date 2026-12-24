/* Turns spoken or typed ED language into structured facts. No network, no AI model. */
{
const {DRUGS,COMPLAINTS,HISTORY,DONE,SPOKEN_LETTERS,SOUND}=KB;
const ONES={zero:0,oh:0,nought:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9};
const TEENS={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const TENS={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const alt=o=>Object.keys(o).sort((a,b)=>b.length-a.length).map(esc).join('|');
const LET=new RegExp('\\b('+alt(SPOKEN_LETTERS)+')\\b','g');
const SND=Object.entries(SOUND).map(([k,v])=>[new RegExp('\\b(?:'+k+')\\b','g'),v]);
const drugRules=[];
for(const [n,[typed,snd]] of Object.entries(DRUGS)) for(const a of [n,...typed.split('|'),...snd.split('|')]) if(a) drugRules.push([a,n]);
drugRules.sort((a,b)=>b[0].length-a[0].length);
const drugMap=new Map(drugRules);
const DRG=new RegExp('(?<![\\w-])('+drugRules.map(r=>esc(r[0])).join('|')+')(?![\\w-])','g');

function numbers(text){
  const t=text.split(/\s+/),out=[];let i=0;
  const small=()=>{ // 0-99
    const a=t[i];
    if(a in TENS){i++;let v=TENS[a];if(ONES[t[i]]>0){v+=ONES[t[i]];i++}return v}
    if(a in TEENS){i++;return TEENS[a]}
    if(a in ONES){i++;return ONES[a]}
    return null};
  while(i<t.length){
    const a=t[i];
    if(!(a in ONES||a in TENS||a in TEENS)||(a==='oh'&&!(t[i-1] in ONES))){
      if(a==='hundred'){out.push('100');i++;continue}
      if((a==='half')&&t[i+1]==='litre'){out.push('500 ml');i+=2;continue}
      out.push(a);i++;continue}
    // run of single digits: "one one zero", "nine eight"
    let j=i,d='';while(t[j] in ONES&&t[j+1]!=='hundred'&&t[j+1]!=='thousand'){d+=ONES[t[j]];j++}
    let v;
    if(d.length>=2&&!(t[j] in TENS||t[j] in TEENS)){v=+d;i=j}
    else{
      const one=a in ONES;v=small();
      if(t[i]==='hundred'){v*=100;i++;if(t[i]==='and')i++;const s=(t[i] in ONES||t[i] in TENS||t[i] in TEENS)?small():0;v+=s}
      else if(one&&v>0&&(t[i] in TENS||t[i] in TEENS)){v=v*100+small()}
      if(t[i]==='thousand'){v*=1000;i++;if(t[i] in ONES||t[i] in TENS||t[i] in TEENS){let s=small();if(t[i]==='hundred'){s*=100;i++}v+=s}}
    }
    if(t[i]==='point'&&!(t[i+1] in ONES)){i++;out.push('unclear');continue}
    if(t[i]==='point'&&t[i+1] in ONES){i++;let f='';while(t[i] in ONES){f+=ONES[t[i]];i++}v=v+'.'+f}
    out.push(String(v));
  }
  return out.join(' ');
}
const BEDNUM='one|won|two|to|too|three|tree|four|for|five|six|seven|[1-9]';
const BN={one:1,won:1,two:2,to:2,too:2,three:3,tree:3,four:4,for:4,five:5,six:6,seven:7};
const STRICT='one|two|three|four|five|six|seven|[1-9]';
const RED=new RegExp(`(?<!\\w)(?:(?:red|read) ?(?:zone|area)?(?: bed)?(?: number)? ?(${BEDNUM})|(?<!\\b[a-z] )r ?(${STRICT}))(?!\\w|[./]\\d| (?:hundred|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety) (?:by|over)\\b(?! ))`,'g');
const HDU=new RegExp(`(?<!\\w)(?:(?:h ?d ?u|h ?d|hdu)(?: bed)?(?: number)? ?(${BEDNUM})|(?<!\\b[a-z] )h ?(${STRICT}))(?: ?(alpha|bravo|a|b(?! ?p\\b)|(?:left|right)(?![ -](?:side|sided|weakness|arm|leg|hemi|facial|chest|lung|lower|upper))))?(?!\\w|[./]\\d)`,'g');
function clean(raw){
  let s=' '+raw.toLowerCase().replace(/\[unk\]/g,' ').replace(/[’']/g,"'")
   .replace(/([0-9])\s*°\s*([cf])?/g,'$1 $2').replace(/₂/g,'2')
   .replace(/[;,!?()\n]+/g,' , ').replace(/\.(?!\d)/g,' , ').replace(/\s+/g,' ')+' ';
  return s;
}
/* → [{bed:'R1', text}] ; bed null means "current patient" */
function split(raw){
  const s=clean(raw),hits=[];let m;
  RED.lastIndex=HDU.lastIndex=0;
  while(m=RED.exec(s)){const q=m[1]||m[2],n=BN[q]||+q;if(n<=6)hits.push([m.index,m.index+m[0].length,'R'+n])}
  while(m=HDU.exec(s)){const q=m[1]||m[2],n=BN[q]||+q;if(n<=7){const h=m[3];hits.push([m.index,m.index+m[0].length,'H'+n+(h?(/^(b|bravo|right)$/.test(h)?'B':'A'):'?')])}}
  hits.sort((a,b)=>a[0]-b[0]);
  const segs=[];let pos=0,bed=null;
  for(const h of hits){if(h[0]<pos)continue;const t=s.slice(pos,h[0]);if(t.trim())segs.push({bed,text:t});bed=h[2];pos=h[1]}
  segs.push({bed,text:s.slice(pos)});
  // words before the first bed name belong to that bed ("BP 80 by 50 in red one") only when nothing follows it
  if(segs.length===2&&segs[0].bed===null&&!segs[1].text.replace(/[ ,]/g,''))return [{bed:segs[1].bed,text:segs[0].text}];
  return segs.filter(x=>x.bed||x.text.replace(/[ ,]/g,''));
}
function norm(text){
  let s=' '+text+' ';
  for(const [r,v] of SND)s=s.replace(r,v);
  s=s.replace(LET,m=>SPOKEN_LETTERS[m]);
  s=s.replace(DRG,(m)=>drugMap.get(m).replace(/ /g,'_'));
  s=numbers(s.trim());
  s=s.replace(/(\d)\s*(mg|mcg|ug|ml|kg|gm|g|l|units?|iu|vials?|mmol|meq|min|mins|hrs?|yrs?|yo|litres?)\b/g,'$1 $2').replace(/\b(ug)\b/g,'mcg').replace(/\bgm\b/g,'g')
   .replace(/(\d) ?% (?!\w)/g,'$1 ').replace(/\s+/g,' ');
  return ' '+s+' ';
}
const NEG=/(?:\bno|\bnot|\bdenies|\bdenied|\bwithout|\bnil|\bnegative for|\bnever|\brule out|\bno history of|\bnot a|\bno known)\s+(?:\w+\s+(?:or|and)\s+)?(?:\w+\s+){0,1}$/;
const negated=(s,i)=>NEG.test(s.slice(Math.max(0,i-40),i).split(',').pop());
const rng=(v,a,b)=>v>=a&&v<=b?v:null;
function facts(raw,voice){
  const s=norm(clean(raw)),f={v:{},lab:{},us:[],cc:[],hx:[],alg:[],drugs:[],done:[],tasks:[],find:[],bad:[],norm:s.trim()};
  let m;const g=r=>{const x=s.match(r);return x};
  const put=(o,k,v,a,b,label)=>{v=+v;if(rng(v,a,b)===null){f.bad.push(`${label} ${v}`);return}o[k]=v};
  // BP
  if(/\b(?:bp|pressure) (?:is )?(?:not recordable|unrecordable|not recorded low)|no recordable bp/.test(s)){f.v.nobp=1}
  else if(m=g(/(?:\b(?:bp|blood pressure|pressure)\b(?: is| now| was| of)? ?)?(?<![\d.])(\d{2,3}) ?(?:\/|by|over|upon) ?(\d{2,3})(?![\d.])/)){
    const a=+m[1],b=+m[2];
    if(a>b&&rng(a,40,280)&&rng(b,15,180)){f.v.sbp=a;f.v.dbp=b}else if(/bp|pressure/.test(m[0]))f.bad.push(`BP ${a}/${b}`)}
  else if(m=g(/\b(?:bp|blood pressure|systolic)\b(?: is| now| of| bp)? ?(\d{2,3})\b/))put(f.v,'sbp',m[1],40,280,'BP');
  if(m=g(/\b(?:pulse(?: rate)?|heart ?rate|hr|pr)\b(?: is| now| of| \/| at)? ?(\d{2,3})\b/))put(f.v,'hr',m[1],20,300,'Pulse');
  if(m=g(/\b(?:respiratory rate|resp(?:iratory)? ?rate|rr|breathing rate|respirations?|breathing at)\b(?: is| now| of| at)? ?(\d{1,2})\b/))put(f.v,'rr',m[1],2,80,'Resp rate');
  if(m=g(/\b(?:spo2|sats?|sao2|oxygen saturation)\b(?: is| now| of| at| dropped to| down to| improved to| falling)? ?(\d{2,3})\b/))put(f.v,'spo2',m[1],30,100,'SpO₂');
  if(m=g(/\b(?:temperature|temp|fever of|\bt)\b(?: is| now| of)? ?(\d{2,3}(?:\.\d+)?)/)){let t=+m[1];if(t>45)t=(t-32)*5/9;put(f.v,'temp',Math.round(t*10)/10,24,45,'Temp')}
  if(m=g(/\be ?(\d) ?v ?(\d|t) ?m ?(\d)\b/)){f.v.gcs=+m[1]+(m[2]==='t'?1:+m[2])+ +m[3];f.gcsText=`E${m[1]}V${m[2].toUpperCase()}M${m[3]}`}
  else if(m=g(/\bgcs\b(?: is| now| of| dropped to| fell to)? ?(\d{1,2})\b/))put(f.v,'gcs',m[1],3,15,'GCS');
  else if(/\b(?:conscious and oriented|alert and oriented|fully conscious|alert)\b/.test(s)&&!/not alert/.test(s))f.v.gcs=15;
  if(m=g(/\b(?:grbs|sugar|cbg|rbs|glucose|blood sugar)\b(?: is| now| of| level)*? ?(\d{2,4})\b/))put(f.v,'sugar',m[1],10,1500,'Sugar');
  else if(/\b(?:sugar|grbs|cbg)(?: is)? (?:high|hi)\b/.test(s))f.v.sugar=600;
  else if(/\b(?:sugar|grbs|cbg)(?: is)? (?:low|lo)\b/.test(s))f.v.sugar=20;
  // oxygen
  if(/\b(?:room air|\bra\b|off oxygen|on air|without oxygen)\b/.test(s))f.o2={on:0,how:'room air'};
  else if(/\bintubated\b|\bon (?:the )?ventilator\b/.test(s)&&!/not intubated|to be intubated|needs? (?:to be )?intubat/.test(s))f.o2={on:1,how:'intubated'};
  else if(/\b(?:niv|bipap|cpap|hfnc|high flow)\b/.test(s)&&!/no need|not on|consider/.test(s))f.o2={on:1,how:(s.match(/\b(niv|bipap|cpap|hfnc|high flow)\b/)[1]).toUpperCase()};
  else if(m=g(/(\d{1,2}) (?:litre|l)\b(?: (?:of )?(?:oxygen|o2|per minute|by mask|mask|nasal|nrbm))/))f.o2={on:1,how:m[1]+' L/min'};
  else if(m=g(/(?:oxygen|o2|nrbm|mask|nasal prongs?)(?: at| on)? (\d{1,2}) (?:litre|l)\b/))f.o2={on:1,how:m[1]+' L/min'};
  else if(/\b(?:on (?:oxygen|o2|nrbm|mask)|oxygen (?:given|started)|started oxygen|nrbm)\b/.test(s))f.o2={on:1,how:'oxygen'};
  // labs
  const L=(k,re,a,b,l)=>{const x=s.match(re);if(x)put(f.lab,k,x[1],a,b,l)};
  L('k',/\b(?:potassium|k)\b(?: is| of| level)? ?\+? ?(\d(?:\.\d+)?)\b(?! (?:mmol|meq|ml|mg))/,1,10,'Potassium');
  L('na',/\b(?:sodium|na)\b(?: is| of| level)? ?(\d{2,3})\b/,90,200,'Sodium');
  L('ph',/\bph\b(?: is| of)? ?(\d(?:\.\d+)?)\b/,6.5,7.9,'pH');
  L('hco3',/\b(?:hco3|bicarbonate|sodium_bicarbonate|bicarb)\b(?: is| of)? ?(\d{1,2}(?:\.\d+)?)\b(?! (?:mmol|meq|ml|mg))/,1,60,'Bicarbonate');
  L('pco2',/\b(?:pco2|p c o two|carbon dioxide|co2)\b(?: is| of)? ?(\d{2,3})\b/,8,200,'pCO₂');
  L('cl',/\b(?:chloride|cl)\b(?: is| of)? ?(\d{2,3})\b/,60,150,'Chloride');
  L('alb',/\balbumin\b(?: is| of)? ?(\d(?:\.\d+)?)\b/,0.5,6.5,'Albumin');
  L('po2',/\b(?:po2|pao2)\b(?: is| of)? ?(\d{2,3})\b/,15,650,'pO₂');
  L('urea',/\b(?:urea|bun)\b(?: is| of)? ?(\d{1,3})\b/,3,400,'Urea');
  L('qrs',/\bqrs\b(?: is| of| width| duration)* ?(\d{2,3})\b/,40,300,'QRS');
  L('qt',/\bqt\b(?: is| of| interval)* ?(\d{3})\b/,200,800,'QT');
  if(m=s.match(/\bfio2\b(?: is| of)? ?(\d{1,3}(?:\.\d+)?)\b/)){let x=+m[1];if(x<=1)x*=100;put(f.lab,'fio2',x,21,100,'FiO₂')}
  L('lact',/\blactate\b(?: is| of)? ?(\d{1,2}(?:\.\d+)?)\b(?! (?:ml|litre))/,0.2,30,'Lactate');
  L('cr',/\bcreat(?:inine)?\b(?: is| of)? ?(\d{1,2}(?:\.\d+)?)\b/,0.1,30,'Creatinine');
  L('hb',/\b(?:hb|h(?:a)?emoglobin)\b(?: is| of)? ?(\d{1,2}(?:\.\d+)?)\b/,1,25,'Hb');
  L('inr',/\binr\b(?: is| of)? ?(\d{1,2}(?:\.\d+)?)\b/,0.5,20,'INR');
  L('plt',/\bplatelets?(?: count)?\b(?: is| of)? ?(\d{3,6})\b/,500,999999,'Platelets');
  if(m=g(/\btrop(?:onin)?s? (?:is )?(positive|negative|raised|normal|elevated)/)){f.lab.trop=/pos|rais|elev/.test(m[1])?'positive':'negative'}
  // ultrasound
  if(m=g(/\b(?:ef|ejection fraction)\b(?: is| of)? ?(\d{1,2})\b/)){put(f.lab,'ef',m[1],5,85,'EF')}
  const US=[['IVC collapsed','ivc (?:is )?(?:collaps\\w+|flat|kissing)|collaps\\w+ ivc'],['IVC plethoric','ivc (?:is )?(?:plethoric|dilated|full|distended)|(?:plethoric|dilated) ivc'],['B-lines both sides','(?:bilateral|both sides?|diffuse) b ?-?lines|b ?-?lines(?: both sides| bilateral)?'],['Lung sliding absent','(?:no|absent) (?:lung )?sliding|(?:lung )?sliding absent'],['Pericardial effusion','pericardial effusion|tamponade'],['Pleural effusion','pleural effusion'],['Free fluid','free fluid|fast positive'],['FAST negative','fast negative|no free fluid'],['RV dilated','(?:rv|right ventric\\w+) (?:is )?(?:dilated|strain|enlarged)|d ?-?shaped'],['Pneumothorax','pneumothorax']];
  for(const [l,r] of US){m=s.match(new RegExp('\\b(?:'+r+')'));if(m&&(l==='FAST negative'||/Lung sliding/.test(l)||!negated(s,m.index)))f.us.push(l)}
  if(f.us.includes('FAST negative'))f.us=f.us.filter(x=>x!=='Free fluid');
  // ECG / exam findings
  for(const [l,r,t] of [['ST elevation','\\bst (?:segment )?elevat\\w+|\\bst up','stemi acs'],['ST depression','\\bst depress\\w+','acs'],['Tall T waves','(?:tall|peaked) t(?: waves?)?','hyperk'],['Atrial fibrillation','atrial fib\\w+|\\baf\\b',''],['Heart block','(?:complete )?heart block',''],['VT','\\bvt\\b|ventricular tachycardia',''],['VF','\\bvf\\b|ventricular fibrillation','arrest'],['Crepitations','crepitations|crackles|\\bcreps\\b','resp'],['Dilated pupils','dilated pupils|pupils dilated','tox'],['Heavy secretions','(?:excess|heavy|copious|profuse) (?:secretions?|salivation)|frothing|drooling','op'],['Pinpoint pupils','(?:pin ?point|constricted) pupils','op'],['Unequal pupils','unequal pupils|anisocoria|(?:right|left) pupil (?:dilated|blown)','head'],['Ptosis','ptosis|drooping (?:eyes|eyelids?)','neuro'],['Bleed on CT','(?:bleed|hemorrhage|haemorrhage|sdh|edh|sah) (?:on|in) ct|ct (?:shows?|showed) (?:a |an )?(?:\\w+ )?(?:bleed\\w*|hemorrhage|haemorrhage|sdh|edh|sah)','icb'],['Clotting test: not clotted','(?:blood |clotting test )?(?:not clotted|non ?clotting|did not clot|incoagulable)|\\bwbct (?:prolonged|positive)','noclot'],['Active bleeding','(?:active|profuse|ongoing|heavy) bleed\\w*','bleed'],['Actively seizing','(?:still|actively|now) (?:seizing|convulsing)|ongoing (?:seizure|fits)','sznow']]){m=s.match(new RegExp('(?:'+r+')'));if(m&&!negated(s,m.index))f.find.push([l,t])}
  // identity
  const vit=f.v.gcs&&f.gcsText;
  if(m=g(/(?<![\d./])(\d{1,3}) ?-? ?(?:years?|yrs?|yo|y)(?: old)?(?:\s*\/?\s*(male|female|man|woman|lady|boy|girl|m|f)\b)?/))put(f,'age',m[1],0,115,'Age');
  else if(!vit&&(m=g(/(?<![\d./]|temp |temperature |v )(?<!\d)(\d{1,3}) ?\/? ?(male|female|man|woman|lady|boy|girl|m|f)\b(?! ?\d)/))&&!new RegExp('(?:temp|temperature|\\bt|fever of) ?'+m[1]).test(s))put(f,'age',m[1],0,115,'Age');
  else if(m=g(/\b(male|female|man|woman|lady|boy|girl) (?:aged |of )?(\d{1,3})\b(?! (?:by|\/|mg|ml))/)){put(f,'age',m[2],0,115,'Age')}
  else if(m=g(/\baged? (\d{1,3})\b/))put(f,'age',m[1],0,115,'Age');
  if(m&&m[2]&&!/^\d/.test(m[2]))f.sex=/^(female|woman|lady|girl|f)$/.test(m[2])?'F':'M';
  if(m=g(/(\d{1,2}) months? old\b/))f.age=Math.floor(m[1]/12*10)/10;
  if(!f.sex){if(/\b(female|woman|lady|girl|pregnant)\b/.test(s))f.sex='F';else if(/\b(male|man|boy|gentleman)\b/.test(s))f.sex='M'}
  if(voice&&f.age!==undefined&&!/\d ?(?:years?|months?)|\d (?:male|female)\b/.test(s)){delete f.age;delete f.sex}
  if(voice&&f.sex&&!/\b(?:fe)?male\b/.test(s))delete f.sex;
  if(m=g(/(?:weight|weighs|wt)?(?: is| of)? ?(\d{1,3}(?:\.\d)?) kg\b/)){if(!/(?:mg|mcg|ml|units?)(?: per| \/) $/.test(s.slice(0,m.index+1)))put(f,'wt',m[1],1,250,'Weight')}
  if(/\bscale (?:two|2)\b|target (?:spo2 )?88/.test(s))f.s2=1;
  // allergy
  if(/\bno (?:known |drug )*allerg/.test(s))f.nkda=1;
  else if(m=g(/\ballerg(?:ic|y|ies)(?: to| is|:)? (?!reaction)(?:is |to )?((?:\w+)(?: (?:and|,) \w+)*)/)){for(const a of m[1].split(/ and | , |,/)){const x=a.trim().replace(/_/g,' ');if(x&&!/^(history|unknown|noted|the|a|h)$/.test(x))f.alg.push(x)}}
  // complaints and history
  for(const [l,r,t] of COMPLAINTS){m=s.match(new RegExp('(?:'+r+')'));if(m&&!negated(s,m.index)&&!/(?:known|history of|(?<!years? |yrs? |yo )old|past|case of|k\/c\/o) $/.test(s.slice(0,m.index)))f.cc.push([l,t])}
  const has=l=>f.cc.some(c=>c[0]===l);
  if(has('Vomiting blood'))f.cc=f.cc.filter(c=>c[0]!=='Vomiting');
  if(has('Pesticide or OP poisoning'))f.cc=f.cc.filter(c=>c[0]!=='Poisoning or overdose');
  if(has('Heart attack')||has('Sepsis')){}
  for(const [l,r] of HISTORY){m=s.match(new RegExp('(?:'+r+')'));if(m&&!negated(s,m.index)&&!(l==='Heart failure'&&!/known/.test(m[0])))f.hx.push(l)}
  // drugs: recorded as GIVEN only with a dose or a giving word, and never when planned, asked or refused
  const seen=new Set();
  const cl=s.split(/ , | then | after that /);
  for(const c of cl){
    const re=/(?<![\w])([a-z0-9%-]+(?:_[a-z0-9%-]+)*)(?![\w])/g;let d;
    const names=[];while(d=re.exec(c)){const n=d[1].replace(/_/g,' ');if(DRUGS[n]&&(d[1].includes('_')||DRUGS[n]))names.push([d.index,d.index+d[1].length,n])}
    names.forEach(([a,b,n],i)=>{
      const prevEnd=i?names[i-1][1]:0,next=i+1<names.length?names[i+1][0]:c.length;
      const before=c.slice(prevEnd,a),after=c.slice(b,next),around=before+' '+after;
      if(/allerg/.test(c))return;
      if(DRUGS[n][2]==='steroid'&&0)return;
      const U='(mg|mcg|g|ml|units?|litre|l|vials?|mmol|meq|ampoules?|amps?|puffs?|iu)';
      let q=after.match(new RegExp('^ ?(?:of |at |bolus |injection |iv |im |sc |infusion |dose |stat |nebulised |loading )*?(\\d+(?:\\.\\d+)?) '+U+'\\b'))||before.match(new RegExp('(\\d+(?:\\.\\d+)?) '+U+'(?: of| iv| im| bolus)*(?: '+n.replace(/ /g,'_')+')? ?$'))||after.match(new RegExp('(\\d+(?:\\.\\d+)?) '+U+'\\b'));
      const plan=/\b(?:plan\w*|needs?|consider|due|hold|avoid|should|will|to give|to be given|start if|not|no|don't|remind|repeat .* in|withhold|on regular|takes|taking|usual|home)\b/.test(before)||/\b(?:not given|if needed|due|to be given|contraindicated|in \d+ (?:min|hour))/.test(after);
      const stop=/\b(?:stop|stopped|off|discontinued?)\b/.test(before)||/^ ?(?:stopped|off|discontinued)/.test(after);
      const verb=/\b(?:given|gave|started|start|pushed|loaded|loading|administered|received|running|infusion|bolus|hung|stat|repeated)\b/.test(c);
      const lab=(n==='sodium bicarbonate'||n==='calcium gluconate')&&!q&&!verb;
      if(plan||lab)return;
      const key=n+(stop?'x':'');if(seen.has(key))return;
      if(stop){seen.add(key);f.drugs.push({n,stop:1});return}
      if(q||verb){seen.add(key);let u=q?q[2].replace(/^units$/,'unit').replace(/^l$/,'litre').replace(/^vials$/,'vial'):'';let dose=q?+q[1]:null;if(u==='litre'){dose*=1000;u='ml'}
        const rt=(c.match(/\b(iv|im|sc|neb(?:ulised)?|oral|po|io)\b/)||[])[1];
        f.drugs.push({n,dose,u,rt:rt?rt.toUpperCase().replace('NEBULISED','NEB'):'',inf:/\binfusion|per hour|per minute|\/h|\/min\b/.test(c)?1:0})}
    });
  }
  if(!f.drugs.length&&(m=g(/\b(\d{1,2}) vials?\b/))&&/given|started|running/.test(s))f.drugs.push({n:'antivenom',dose:+m[1],u:'vial',rt:'',inf:0});
  if(/unclear/.test(s))f.bad.push('that decimal');
  // reminders: "repeat abg in 30 minutes", "review in one hour"
  const TR=/(?:remind (?:me )?(?:to )?|set (?:a )?reminder (?:to |for )?)?((?:repeat|recheck|re ?assess|review|check|see|send|do|give|call|follow up|stop|change|remove|ecg|abg|echo)\b[^,]*?|remind me|reminder|timer) ?(?:in|after|at|for) (?:the next )?(half an|an|a|\d{1,3}) ?(min\w*|hours?|hrs?|h)\b/g;
  while(m=TR.exec(s)){let n=m[2]==='half an'?30:m[2]==='an'||m[2]==='a'?1:+m[2];if(m[2]!=='half an'&&/^h/.test(m[3]))n*=60;
    let t=m[1].replace(/_/g,' ').replace(/\s+/g,' ').trim();if(/^(remind me|reminder|timer)$/.test(t))t='check patient';f.tasks.push({t:t[0].toUpperCase()+t.slice(1),min:n})}
  // done items
  const noTask=s.replace(TR,' ');
  for(const [k,[l,r]] of Object.entries(DONE)){m=noTask.match(new RegExp('(?:'+r+')'));if(!m)continue;
    const near=noTask.slice(Math.max(0,m.index-30),m.index+m[0].length+34);
    if(/\b(?:done|taken|sent|inserted|placed|completed|over|secured|started|connected|applied|put|drawn|passed|given|shows?|showed|normal|positive|negative)\b/.test(near)&&!/\bnot (?:done|taken|sent|inserted|placed|given)|\b(?:needs?|plan|pending|awaiting|to be|yet to|get|send|due)\b/.test(near))f.done.push(k)}
  if(/\bintubated\b/.test(s)&&f.o2?.how==='intubated'&&!f.done.includes('tube'))f.done.push('tube');
  if(f.lab.lact!==undefined&&!f.done.includes('lact'))f.done.push('lact');
  if(f.lab.ph!==undefined&&!f.done.includes('abg'))f.done.push('abg');
  if(f.lab.trop&&!f.done.includes('trop'))f.done.push('trop');
  if(f.find.some(x=>/^ST/.test(x[0]))&&!f.done.includes('ecg'))f.done.push('ecg');
  if(f.us.length&&!f.done.includes('echo')&&f.lab.ef)f.done.push('echo');
  if(f.us.some(x=>/FAST|Free fluid/.test(x))&&!f.done.includes('fast'))f.done.push('fast');
  // disposition
  if(m=s.match(/\b(?:shifted|transferred|moved|admitted) to (?:the )?(icu|ward|ot|theatre|cath lab|medicine|surgery|\w+ ward)/))f.dispo='Shifted to '+m[1].toUpperCase();
  else if(m=s.match(/\b(?:referred|refer) to (madurai|\w+)/))f.refer=m[1][0].toUpperCase()+m[1].slice(1);
  else if(/\b(?:discharged|sent home)\b/.test(s)&&!/not (?:be )?discharged/.test(s))f.dispo='Discharged';
  else if(/\b(?:left against|\blama\b|absconded)/.test(s))f.dispo='Left against advice';
  else if(/\b(?:death declared|declared dead|expired)\b/.test(s))f.dispo='Died';
  f.n=Object.keys(f.v).length+Object.keys(f.lab).length+f.us.length+f.cc.length+f.hx.length+f.alg.length+f.drugs.length+f.done.length+f.tasks.length+f.find.length+(f.age!==undefined)+(f.sex?1:0)+(f.wt?1:0)+(f.o2?1:0)+(f.dispo||f.refer?1:0)+(f.nkda||0)+(f.s2||0);
  return f;
}
/* app commands */
function command(raw){
  const s=' '+clean(raw).trim()+' ';
  if(/\b(?:who is|who's|which|whose) (?:the )?(?:sickest|sick|worst|critical|first|next|most)|\bwho (?:should i|do i|to) see|\bfocus list|\bsickest patient/.test(s))return{c:'sickest'};
  if(/\bwhat(?:'s| is| all)? (?:is )?(?:due|pending|overdue)|\bpending (?:tasks|work|list)/.test(s))return{c:'due'};
  if(/\b(?:interpret|read|analy[sz]e|check)\b.*\b(?:abg|a b g|blood gas|gas)\b/.test(s))return{c:'gas'};
  if(/\b(?:interpret|read|analy[sz]e)\b.*\b(?:ecg|e c g)\b/.test(s))return{c:'ecg'};
  if(/\bwhat (?:am i|are we|did i|have i) miss|\bsafety check|\bdouble check/.test(s))return{c:'miss'};
  if(/\bdifferential|what (?:else )?(?:could|can) (?:it|this) be/.test(s))return{c:'ddx'};
  if(/\bco ?-?pilot|full (?:analysis|review)/.test(s))return{c:'pilot'};
  if(/\bhand ?over\b(?! (?:\d|one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|\w+ty)\b)/.test(s)&&!/ (?:b p|bp|pressure) /.test(s))return{c:'handover'};
  if(/\b(?:undo|scratch that|cancel that|delete that|that is wrong|wrong entry)\b/.test(s))return{c:'undo'};
  if(/\b(?:stop listening|pause listening|go to sleep)\b/.test(s))return{c:'pause'};
  if(/\b(?:be quiet|stop talking|stop speaking|silent mode|mute)\b/.test(s)&&!/unmute/.test(s))return{c:'quiet'};
  if(/\b(?:unmute|speak again|start talking|voice on|talk to me)\b/.test(s))return{c:'speak'};
  if(/\b(?:repeat that|say again|say that again|pardon)\b/.test(s))return{c:'again'};
  if(/\b(?:stop code|end code|rosc|pulse is back|pulse back|return of (?:circulation|pulse))\b/.test(s))return{c:'rosc'};
  if(/\b(?:shock given|shock delivered|shocked)\b/.test(s))return{c:'shock'};
  if(/\b(?:summary|summarise|summarize|status of|status|tell me about|read out|report on|update on|how is)\b/.test(s)&&!/status epilepticus|mental status/.test(s))return{c:'summary'};
  if(/\bwhat (?:next|now|should i do|to do|do i do)|next step/.test(s))return{c:'next'};
  if(/\b(?:clear|empty|vacate) (?:the |this )?(?:bed|patient|slot)?/.test(s)&&/\b(?:clear|empty|vacate)\b/.test(s)&&!/chest|lungs?|airway/.test(s))return{c:'clear'};
  const mv=/\b(?:move|shift|swap|transfer)\b/.test(s)&&split(raw).filter(x=>x.bed);
  if(mv&&mv.length>=2)return{c:'move',a:mv[0].bed,b:mv[1].bed};
  return null;
}
globalThis.Parse={split,norm,facts,command,numbers,clean};
}
