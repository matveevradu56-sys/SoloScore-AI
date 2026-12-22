"use strict";
const $ = (id) => document.getElementById(id);
const make = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const fmt = (n, digits=2) => Number(n).toLocaleString("ro-RO", { maximumFractionDigits:digits });
const figures = {trill:"tril",upper_mordent:"mordent superior",lower_mordent:"mordent inferior",turn:"grupet",inverted_turn:"grupet inversat",grace:"forșlag",appoggiatura:"apogiatură",melisma:"melismă",accent:"accent",staccato:"staccato",tenuto:"tenuto"};
let endpoint="", token="", file=null, sourceURL="", sourceIdentity="", result=null, entry=null;
let selection=0, watch=0, playTimer=0, context=null, generation=0, noticeTimer=0;
const audio = $("audio");
function warn(message) { $("notice").textContent=message; $("notice").hidden=false; clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>{ $("notice").hidden=true; },6500); }
function handle(fn) { return async (...args)=>{try {await fn(...args);} catch(e){warn(e.message || String(e));}}; }
function serverDialog() { $("endpoint").value=endpoint || (location.protocol==="https:" && !location.hostname.endsWith(".chatgpt.site") ? location.origin : ""); $("connectError").textContent=""; $("cloudDialog").showModal(); }
async function api(path, init={}) {
  if (!token) throw Error("Conectează motorul cloud pentru această operație.");
  const r = await fetch(endpoint+path,{...init,redirect:"error",headers:{...init.headers,Authorization:"Bearer "+token}});
  if (!r.ok) { let msg="Serverul a răspuns cu "+r.status; try{msg=(await r.json()).error || msg;}catch{} throw Error(msg); }
  return r;
}
$("connection").onclick=serverDialog; $("closeDialog").onclick=()=>$("cloudDialog").close();
$("cloudForm").onsubmit=async e=>{
  e.preventDefault(); const old=[endpoint,token];
  try {
    const dest=new URL($("endpoint").value);
    if(dest.protocol!=="https:" || dest.username || dest.password || dest.pathname!=="/" || dest.search || dest.hash) throw Error("Folosește originea HTTPS a serverului, fără cale sau parametri.");
    endpoint=dest.origin; token=$("token").value.trim();
    const data=await (await api("/api/jobs")).json(); if(!Array.isArray(data.jobs)) throw Error("Serverul nu a returnat o listă Lăutar validă.");
    if(old[0] && old[0]!==endpoint){++watch; if(entry?.id){entry=null; result=null; $("results").hidden=true;}}
    $("token").value=""; $("connectionLabel").textContent="Cloud conectat"; $("connection").classList.add("connected"); $("cloudDialog").close(); await historyList();
  } catch(err){[endpoint,token]=old; $("connectError").textContent=err.message;}
};
function stop() { ++generation; clearInterval(playTimer); audio.pause(); if(context){const c=context;context=null;c.close().catch(()=>{});} $("playState").textContent=""; }
function setAudio(blob,identity) {
  stop(); if(sourceURL)URL.revokeObjectURL(sourceURL); sourceURL=URL.createObjectURL(blob); sourceIdentity=identity;
  audio.src=sourceURL; audio.load();
}
function choose(f) {
  if(!f) return;
  if(!/\.mp3$/i.test(f.name) || f.size>80*1024*1024 || !f.size) throw Error("Alege un MP3 între 1 octet și 80 MiB.");
  file=f; setAudio(f,"file"); $("fileName").textContent=f.name; $("fileInfo").textContent=fmt(f.size/1048576,1)+" MiB · gata pentru audiție sau transcriere";
  $("listen").value="source"; $("playState").textContent=result ? "Pentru audiția comparată se verifică identitatea MP3-ului." : "";
}
$("audioFile").onchange=handle(e=>choose(e.target.files[0]));
for(const event of ["dragenter","dragover"]){$("drop").addEventListener(event,e=>{e.preventDefault();$("drop").classList.add("drag");});}
$("drop").ondragleave=()=>$("drop").classList.remove("drag");
$("drop").ondrop=handle(e=>{e.preventDefault();$("drop").classList.remove("drag");choose(e.dataTransfer.files[0]);});
document.querySelectorAll("label[tabindex]").forEach(l=>l.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$(l.htmlFor).click();}});
async function loadJob(state) {
  const id=++selection;
  const r=await (await api("/api/jobs/"+state.id+"/files/json")).json();
  if(id!==selection) return; showResult(r,state); if(state.warnings?.length)warn(state.warnings.join(" · "));
}
async function monitor(state) {
  const id=++watch; $("jobProgress").hidden=false; $("run").disabled=true;
  try {
    while(id===watch){
      $("jobState").textContent=state.message+" · "+state.progress+"%"; $("jobProgress").value=state.progress;
      if(state.status==="error") throw Error(state.message);
      if(state.status==="done"){await loadJob(state);return;}
      await new Promise(resolve=>setTimeout(resolve,1600));
      if(id!==watch) return;
      state=await (await api("/api/jobs/"+state.id)).json();
    }
  } finally { if(id===watch){$("run").disabled=false; $("jobProgress").hidden=true;} }
}
$("run").onclick=handle(async()=>{
  if(!file){$("audioFile").click();return;} if(!token){serverDialog();return;}
  if(!["start","length","tempo"].every(key=>$(key).reportValidity()))return;
  const q=new URLSearchParams({title:file.name.replace(/\.mp3$/i,""),start:$("start").value||"0"});
  for(const key of ["length","model","tempo","meter"])if($(key).value)q.set(key,$(key).value);
  $("run").disabled=true; $("jobState").textContent="Transfer către server…";
  try{const r=await api("/api/jobs?"+q,{method:"POST",headers:{"Content-Type":"audio/mpeg","X-Audio-Size":String(file.size)},body:file});await monitor(await r.json());}
  catch(e){$("jobState").textContent=e.message;throw e;} finally{$("run").disabled=false;}
});
function nav() { const ids=["atelier","biblioteca","masuratori"]; const id=ids.includes(location.hash.slice(1))?location.hash.slice(1):ids[0]; ids.forEach(key=>$(key).hidden=key!==id); document.querySelectorAll("nav a").forEach(a=>{if(a.hash==="#"+id)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");}); if(id==="biblioteca")handle(historyList)(); if(id==="masuratori")handle(benchmark)(); if(id==="atelier")draw(); }
window.addEventListener("hashchange",nav);
async function bundled(name) { const r=await fetch(name); if(!r.ok) throw Error("Fișierul de verificare nu este disponibil."); return r.json(); }
function historyButton(title,subtitle,fn) { const b=make("button","","entry"); b.append(make("b",title),make("span",subtitle)); b.onclick=handle(fn);return b; }
async function historyList() {
  const box=$("history"); box.replaceChildren();
  if(!token){box.append(make("p","Conectează motorul cloud pentru istoricul personal.","muted"));return;}
  const list=(await (await api("/api/jobs")).json()).jobs;
  for(const s of list)box.append(historyButton(s.title,s.message,async()=>{location.hash="atelier";if(s.status==="done")await loadJob(s);else await monitor(s);}));
}
$("refresh").onclick=handle(historyList);
$("jsonFile").onchange=handle(async e=>{const f=e.target.files[0];if(!f)return;if(f.size>20*1048576)throw Error("Raportul este prea mare.");++selection;showResult(JSON.parse(await f.text()),null);});
function checkResult(r){
  if(!r || !Array.isArray(r.notes) || !r.notes.every(n=>Number.isFinite(n.start)&&Number.isFinite(n.end)&&n.start>=0&&n.end>n.start&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127))throw Error("Raportul nu conține note și timpi valizi.");
  if(r.source && (!Number.isFinite(r.source.offset_seconds)||r.source.offset_seconds<0))throw Error("Intervalul sursei este invalid.");
}
function showResult(r,state){
  checkResult(r); stop(); result=r;entry=state;location.hash="atelier";$("results").hidden=false;
  $("reviewTitle").textContent=r.title||"Transcriere";$("listen").value="score";$("from").value="0";$("to").value=fmtInput(duration());
  const values=[[r.notes.length,"note"],[r.key||"—","tonalitate estimată"],[Number.isFinite(r.tempo)?fmt(r.tempo,1):"—","BPM estimat"],[r.meter||"—","măsură estimată"],[(r.ornaments||[]).length,"ornamente propuse"]];
  $("stats").replaceChildren(...values.map(([v,k])=>{const d=make("div","");d.append(make("b",v),make("span",k));return d;}));
  const offset=r.source?.offset_seconds||0;
  $("uncertain").replaceChildren(...(r.uncertain||[]).map(p=>{
    const b=make("button","","passage");b.append(make("time",fmt(offset+p.start)+"–"+fmt(offset+p.end)+" s"),make("span",p.reason));
    b.onclick=()=>{stop();$("from").value=fmtInput(p.start);$("to").value=fmtInput(p.end);$("play").focus();};return b;
  }));
  if(!$("uncertain").childNodes.length)$("uncertain").textContent="Motorul nu a marcat pasaje. Rezultatul poate conține erori.";
  const ornament=new Map(); for(const o of r.ornaments||[])ornament.set(o.anchor,figures[o.type]||o.type);
  const names=["Do","Do♯","Re","Mi♭","Mi","Fa","Fa♯","Sol","La♭","La","Si♭","Si"];
  $("notes").replaceChildren(...r.notes.map((n,i)=>{const tr=make("tr","");[names[n.midi%12]+(Math.floor(n.midi/12)-1),fmt(offset+n.start,3),fmt(n.end-n.start,3),[ornament.get(i),figures[n.articulation]||n.articulation].filter(Boolean).join(" · ")||"—",Number.isFinite(n.confidence)?fmt(n.confidence,2):"—"].forEach(t=>tr.append(make("td",t)));return tr;}));
  const it=r.metadata?.iterations||[];
  const rhythm=r.metadata?.rhythm;
  const rhythmNotice=rhythm?.meter_source==="fallback"?"Măsură implicită. ":
    rhythm?.meter_source==="estimated"&&rhythm.meter_margin<.08?"Mai multe măsuri au scoruri apropiate. ":"";
  $("iterationSummary").textContent=it.map(x=>"Iterația "+x.iteration+" · "+x.changes+" ajustări · eroare acustică "+fmt(x.loss_before,4)+" → "+fmt(x.loss_after,4)).join(" / ")+
    (it.length?" • ":"")+rhythmNotice+"Încrederea este un scor intern. Timpii din tabel sunt absoluți în MP3. Controalele de audiție sunt relative la fragment.";
  updateDownloads();nav();requestAnimationFrame(()=>{$("review").scrollIntoView({block:"start"});draw();});
}
function duration(){return result?.source?.duration_seconds || result?.duration || (result?.notes.length?result.notes[result.notes.length-1].end:0) || (Number.isFinite(audio.duration)?audio.duration:0);}
function fmtInput(n){return Number(n.toFixed(3)).toString();}
function draw(){
  if(!result||$("atelier").hidden)return;
  const c=$("timeline"),dpr=window.devicePixelRatio||1;
  c.width=Math.max(1,Math.round(c.clientWidth*dpr));c.height=Math.max(1,Math.round(c.clientHeight*dpr));
  const ctx=c.getContext("2d"),ns=result.notes;ctx.clearRect(0,0,c.width,c.height);$("timelineEmpty").hidden=!!ns.length;if(!ns.length)return;
  let low=127,high=0;for(const n of ns){low=Math.min(low,n.midi);high=Math.max(high,n.midi);}
  const unit=(c.height-16*dpr)/Math.max(2,high-low+1),x=c.width/Math.max(.01,duration());
  for(const n of ns){ctx.fillStyle=n.confidence<.58?"#b27626":"#23735a";ctx.fillRect(n.start*x,8*dpr+(high-n.midi)*unit,Math.max(1,(n.end-n.start)*x-1),Math.min(7*dpr,unit));}
}
window.addEventListener("resize",draw);
function updateDownloads(){document.querySelectorAll("[data-download]").forEach(b=>b.disabled=!(entry?.sample || entry?.files?.[$("instrument").value+"."+b.dataset.download]));$("pdfView").disabled=!(entry?.sample || entry?.files?.[$("instrument").value+".pdf"]);}
$("instrument").onchange=updateDownloads;
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function download(kind){
  const ins=$("instrument").value,ext=kind==="midi"?"mid":kind;
  const url="hora/"+ins+"/"+kind+"."+ext;
  const r=entry.sample?await fetch(url):await api("/api/jobs/"+entry.id+"/files/"+ins+"."+kind);
  if(!r.ok)throw Error("Fișierul de export lipsește.");
  return {blob:await r.blob(),name:(result.title||"Partitura")+" - "+ins+"."+ext};
}
document.querySelectorAll("[data-download]").forEach(b=>b.onclick=handle(async()=>{
  const output=await download(b.dataset.download);saveBlob(output.blob,output.name);
}));
let pdfURL="";
$("pdfView").onclick=handle(async()=>{const {blob}=await download("pdf");pdfURL=URL.createObjectURL(new Blob([blob],{type:"application/pdf"}));$("pdfFrame").src=pdfURL;$("scoreDialog").showModal();});
$("closeScore").onclick=()=>$("scoreDialog").close();
$("scoreDialog").onclose=()=>{$("pdfFrame").removeAttribute("src");if(pdfURL)URL.revokeObjectURL(pdfURL);pdfURL="";};
$("jsonDownload").onclick=()=>saveBlob(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}),"analiza.json");
async function original(){
  if(!result){if(!file)throw Error("Selectează fișierul MP3 pentru audiție.");if(sourceIdentity!=="file")setAudio(file,"file");return;}
  const expected=result.source?.sha256;
  if(sourceIdentity===expected && expected)return;
  if(file && expected){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
    if(hash===expected){setAudio(file,hash);return;}
  }
  if(entry?.id){const r=await api("/api/jobs/"+entry.id+"/files/source");setAudio(await r.blob(),expected||entry.id);return;}
  throw Error("Alege MP3-ul original al acestei analize pentru a compara sunetul.");
}
async function play(){
  stop();const mode=$("listen").value;
  if(mode==="score" && !result)throw Error("Deschide o analiză pentru a asculta partitura.");
  if(mode==="source"){await original();if(audio.readyState<1){await new Promise((resolve,reject)=>{const done=()=>{audio.onloadedmetadata=audio.onerror=null;};audio.onloadedmetadata=()=>{done();resolve();};audio.onerror=()=>{done();reject(Error("Decodarea audio a eșuat."));};});}}
  const clock=++generation, rate=Number($("speed").value),begin=Number($("from").value),end=Math.min(duration(),$("to").value?Number($("to").value):duration());
  if(!(begin>=0&&end>begin))throw Error("Alege un interval aflat în interiorul fragmentului.");
  const offset=result?.source?.offset_seconds||0;
  $("playState").textContent=(mode==="source"?"Original":"Partitură")+" · "+fmt(begin+offset)+"–"+fmt(end+offset)+" s în înregistrare";
  if(mode==="source"){
    audio.preservesPitch=true;audio.playbackRate=rate;audio.currentTime=offset+begin;await audio.play();
    playTimer=setInterval(()=>{if(clock!==generation)return;if(audio.ended||audio.currentTime>=offset+end){if($("loop").checked){audio.currentTime=offset+begin;audio.play().catch(e=>warn(e.message));}else stop();}},16);return;
  }
  context=new AudioContext();await context.resume();if(clock!==generation)return;
  const ctx=context, notes=result.notes.filter(n=>n.end>begin&&n.start<end);let idx=0,origin=ctx.currentTime+.04;
  function schedule(){
    if(clock!==generation)return;
    const now=ctx.currentTime;
    if(now>=origin+(end-begin)/rate){if(!$("loop").checked){stop();return;}origin=now+.015;idx=0;}
    while(idx<notes.length && origin+(Math.max(notes[idx].start,begin)-begin)/rate<=now+.2){
      const n=notes[idx++],a=Math.max(now,origin+(Math.max(begin,n.start)-begin)/rate),b=origin+(Math.min(end,n.end)-begin)/rate;
      if(b-a<=.002)continue;
      const osc=ctx.createOscillator(),amp=ctx.createGain(),fade=Math.min(.008,(b-a)/3);osc.type="triangle";osc.frequency.value=440*2**((n.midi-69+(n.cents||0)/100)/12);
      const volume=.06+.1*(n.velocity||75)/127;
      amp.gain.setValueAtTime(.0001,a);amp.gain.linearRampToValueAtTime(volume,a+fade);amp.gain.setValueAtTime(volume,b-fade);amp.gain.linearRampToValueAtTime(.0001,b);osc.connect(amp).connect(ctx.destination);osc.start(a);osc.stop(b);osc.onended=()=>{osc.disconnect();amp.disconnect();};
    }
  }
  schedule();playTimer=setInterval(schedule,30);
}
$("play").onclick=handle(play);$("stop").onclick=stop;$("listen").onchange=stop;$("speed").onchange=stop;
async function benchmark(){
  try{const b=await bundled("bench.json");$("benchmarkInfo").textContent=b.description;const t=$("benchTable");t.replaceChildren();const thead=t.createTHead(),h=thead.insertRow();["Probă","Model","F1 note + atac","F1 + final","F1 ornamente"].forEach(v=>h.append(make("th",v)));const body=t.createTBody();for(const row of b.rows){const tr=body.insertRow();[row.group,row.mode,...[row.onset,row.offset,row.ornament].map(x=>x==null?"—":fmt(x*100,1)+"%")].forEach(v=>tr.append(make("td",v)));}}
  catch{$("benchmarkInfo").textContent="Raportul măsurătorilor nu este disponibil."; }
}
nav();
