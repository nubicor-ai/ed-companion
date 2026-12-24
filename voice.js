/* Offline ear (Vosk, on this device) and offline voice (the phone's own speech engine). */
{
const V={on:false,state:'off',cb:{},speaking:false,hold:0,quiet:false};
let model,rec,ctx,src,node,stream,wake,lastSaid='';
const vocabOK=new Set();
const emit=(k,...a)=>V.cb[k]&&V.cb[k](...a);
V.supported=()=>!!(globalThis.Vosk||document.querySelector('script[data-vosk]'))&&!!navigator.mediaDevices?.getUserMedia;
async function getModel(){
  const url=new URL('model.tar.gz',location.href).href;
  // first run: fetch with progress and keep it in the cache; later runs come from the cache with no internet
  let hit=await caches.match(url);
  if(!hit){
    const r=await fetch(url);if(!r.ok)throw Error('The voice pack did not download. Connect to the internet once and try again.');
    const total=37561269,rd=r.body.getReader(),parts=[];let n=0;
    for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;emit('progress',Math.min(1,n/total))}
    if(n<total*.98)throw Error('The voice pack download was cut short. Try again.');
    hit=new Response(new Blob(parts,{type:'application/gzip'}),{headers:{'Content-Type':'application/gzip'}});
    const c=await caches.open('ed-voice-1');await c.put(url,hit.clone());
  }
  return url;
}
V.load=async()=>{
  if(model)return;
  V.state='loading';emit('state');
  const url=await getModel();emit('progress',1);
  model=await Vosk.createModel(url,-1);
  model.on('error',e=>emit('error','Voice engine: '+(e.error||'stopped')));
};
V.start=async()=>{
  if(V.on)return;
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}});
  try{ctx=ctx||new (window.AudioContext||webkitAudioContext)();await ctx.resume();await V.load()}catch(e){stream.getTracks().forEach(t=>t.stop());V.state='off';emit('state');throw e}
  rec=new model.KaldiRecognizer(ctx.sampleRate,JSON.stringify([...GRAMMAR_OK(),'[unk]']));rec.setWords(true);
  rec.on('result',m=>{const w=m.result.result||[];if(performance.now()<V.hold||V.speaking)return;
    const text=w.map(x=>x.word).join(' ').trim()||m.result.text;if(text&&text.replace(/\[unk\]/g,'').trim())emit('final',text,w)});
  rec.on('partialresult',m=>{if(!V.speaking&&performance.now()>V.hold)emit('partial',m.result.partial.replace(/\[unk\]/g,'…'))});
  src=ctx.createMediaStreamSource(stream);node=ctx.createScriptProcessor(4096,1,1);
  node.onaudioprocess=e=>{const b=e.inputBuffer;const d=b.getChannelData(0);let s=0;for(let i=0;i<d.length;i+=8)s+=d[i]*d[i];emit('level',Math.sqrt(s/(d.length/8)));
    // while the app itself is talking, feed silence so it never records its own voice
    if(V.speaking||performance.now()<V.hold)d.fill(0);try{rec.acceptWaveform(b)}catch{}};
  src.connect(node);node.connect(ctx.destination);
  stream.getAudioTracks()[0].onended=()=>{V.stop();emit('error','The microphone was taken by another app. Tap the mic to resume.')};
  V.on=true;V.state='on';emit('state');lock();
};
V.stop=()=>{if(!V.on)return;V.on=false;V.state='off';try{node.disconnect();src.disconnect();stream.getTracks().forEach(t=>{t.onended=null;t.stop()});rec.remove()}catch{}wake?.release?.().catch(()=>{});wake=null;emit('state')};
const lock=async()=>{try{wake=await navigator.wakeLock?.request('screen')}catch{}};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&V.on){lock();ctx?.resume()}});
/* talking back */
const Q=[];
const pickVoice=()=>{const v=speechSynthesis.getVoices().filter(x=>x.localService&&/^en/i.test(x.lang));return v.find(x=>/en[-_]IN/i.test(x.lang))||v.find(x=>/en[-_]GB/i.test(x.lang))||v[0]};
V.say=(t,{urgent=false,repeat=false}={})=>{
  if(!t)return;if(!repeat)lastSaid=t;
  if(!globalThis.speechSynthesis||V.quiet)return;
  if(urgent){Q.length=0;speechSynthesis.cancel();V.speaking=false}
  const v=pickVoice();
  if(!v){if(speechSynthesis.getVoices().length)emit('novoice');return} // never use a cloud voice
  Q.push(t);pump(v);
};
function pump(v){if(V.speaking||!Q.length)return;const u=new SpeechSynthesisUtterance(Q.shift());u.voice=v;u.lang=v.lang;u.rate=1.08;V.speaking=true;
  const guard=setTimeout(()=>{speechSynthesis.cancel();end()},4000+u.text.length*110);let ended=false;
  const end=()=>{if(ended)return;ended=true;clearTimeout(guard);V.speaking=false;V.hold=performance.now()+350;pump(v)};u.onend=u.onerror=end;speechSynthesis.speak(u)}
V.again=()=>V.say(lastSaid||'Nothing to repeat',{repeat:true});
V.hush=()=>{Q.length=0;globalThis.speechSynthesis?.cancel();V.speaking=false};
const OOV=new Set('amide bolus clacks clo clop dex dextrose diazepam doxy endoscopy ep fenny finny glycerine ick kinase madurai neb octo oxime pleural pra pralid pred rone tas tazo thinners trope tropi unmute vaso zole'.split(' '));
const GRAMMAR_OK=()=>GRAMMAR.filter(p=>!p.split(' ').some(w=>OOV.has(w)));
globalThis.Voice=V;
}
