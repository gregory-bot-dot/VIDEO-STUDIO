const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"../studio-export.js"),"utf8");
function harness({supported=true,valid=true,format="9:16",scenes=[{id:"s1",title:"Test",narration:"Une scène",duration:.1}]}={}){
 const nodes=new Map();let now=0,stops=0,starts=0,pauses=0,resumes=0;
 const draw={fillRect(){},fillText(){},drawImage(){},measureText:t=>({width:t.length*10})};
 const track={stop(){stops++}},stream={getTracks:()=>[track],addTrack(){}};
 function element(id){if(nodes.has(id))return nodes.get(id);const handlers={};
  const e={value:id==="export-fit"?"contain":0,checked:true,hidden:false,disabled:false,textContent:"",addEventListener(n,f){(handlers[n]??=[]).push(f)},removeEventListener(n,f){handlers[n]=(handlers[n]||[]).filter(x=>x!==f)},emit(n){for(const f of handlers[n]||[])f()},removeAttribute(n){delete this[n]},pause(){},load(){},getContext:()=>draw,captureStream:()=>stream,play:()=>Promise.resolve()};
  nodes.set(id,e);return e;
 }
 class Recorder{
  static isTypeSupported(){return supported;}
  constructor(){this.state="inactive";this.events={}}
  addEventListener(n,f){this.events[n]=f}
  removeEventListener(n){delete this.events[n]}
  start(){starts++;this.state="recording";}
  pause(){pauses++;this.state="paused";this.events.pause?.();}
  resume(){resumes++;this.state="recording";}
  stop(){this.state="inactive";this.ondataavailable?.({data:new Blob([valid?Uint8Array.of(0,0,0,24,102,116,121,112,0,0,0,0):"not mp4"],{type:"video/mp4"})});this.onstop?.();}
 }
 const document={hidden:false,getElementById:element,createElement:n=>element(n),addEventListener(){}};
 const context={document,window:{addEventListener(){},StudioProduction:require("../studio-production-logic.js")},MediaRecorder:Recorder,Blob,URL,AbortSignal,Uint8Array,structuredClone,performance:{now:()=>now},requestAnimationFrame:cb=>setImmediate(()=>{now+=50;cb(now)}),setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);t.unref();return t;},clearTimeout,editorBusy:()=>false,controls(){},stopPlayback(){},projectSnapshot:()=>({title:"Projet",scenes,format}),readSceneMedia:async()=>null,safeHttps:()=>""};
 vm.createContext(context);vm.runInContext(code,context);
 const settled=async()=>{for(let i=0;i<100&&context.window.studioExportWorking();i++)await new Promise(r=>setImmediate(r));};
 return {element,context,settled,counts:()=>({starts,pauses,resumes,stops})};
}
test("MP4 direct : deux scènes, un seul enregistrement, téléchargement et nettoyage",async()=>{
 const h=harness({scenes:[{id:"a",title:"A",narration:"Un",duration:.1},{id:"b",title:"B",narration:"Deux",duration:.1}]});
 h.element("export-mp4").emit("click");await h.settled();
 assert.equal(h.element("export-file").hidden,false);assert.equal(h.element("export-file").download,"Projet.mp4");assert.match(h.element("export-status").textContent,/MP4 prêt/);assert.deepEqual(h.counts(),{starts:1,pauses:1,resumes:1,stops:1});
 h.context.window.resetStudioExport();assert.equal(h.element("export-file").hidden,true);
});
test("Un navigateur sans MP4 ne simule pas un export",()=>{
 const h=harness({supported:false});assert.equal(h.element("export-mp4").disabled,true);assert.match(h.element("export-status").textContent,/non pris en charge/);
});
test("Un fichier invalide n’est pas présenté comme MP4",async()=>{
 const h=harness({valid:false});h.element("export-mp4").emit("click");await h.settled();assert.equal(h.element("export-file").hidden,true);assert.match(h.element("export-status").textContent,/MP4 valide/);
});
test("Un clip annoncé mais manquant empêche un export incomplet",async()=>{
 const h=harness({scenes:[{id:"a",title:"A",duration:.1,hasClip:true,clipMuted:true}]});h.element("export-mp4").emit("click");await h.settled();assert.equal(h.element("export-file").hidden,true);assert.match(h.element("export-status").textContent,/Média local manquant/);
});
test("animation locale optionnelle : zoom et panoramique ne modifient que le cadrage de l’image",()=>{
 const source=code.slice(code.indexOf("function fitRect"),code.indexOf("function wrap"));
 const ctx=vm.createContext({});vm.runInContext("const W=720,H=1280;"+source,ctx);
 const rect=(motion,t)=>Array.from(vm.runInContext("imageMotionRect(720,1280,true,"+JSON.stringify(motion)+","+t+")",ctx));
 assert.deepEqual(rect("none",1),[0,0,720,1280]);
 assert.deepEqual(rect("zoom",0),rect("none",0));
 assert.ok(rect("zoom",1)[2]>720);assert.ok(rect("pan",0)[0]<rect("pan",1)[0]);
});
test("rendu hybride : le clip reste natif, puis illustration animée ou image finale",()=>{
 const source=code.slice(code.indexOf("function fitRect"),code.indexOf("async function prepareScene"));
 const A=require("../studio-assist.js"),P=require("../studio-production-logic.js"),calls=[];
 const context=vm.createContext({window:{StudioAssist:A,StudioProduction:P},cueCache:new WeakMap(),ctx:{fillRect(){},fillText(){},drawImage(src,...rect){calls.push([src.id,...rect])},measureText:t=>({width:t.length*10})},scene:{title:"Océan",duration:8},clip:{id:"clip",readyState:2,duration:3,videoWidth:720,videoHeight:1280},img:{id:"image",naturalWidth:720,naturalHeight:1280},frame:{id:"last-frame",width:720,height:1280}});
 vm.runInContext("const W=720,H=1280;"+source,context);
 vm.runInContext('draw(ctx,scene,img,clip,2000,8000,false,true,"auto")',context);
 assert.equal(calls.at(-1)[0],"clip");assert.equal(calls.at(-1)[3],720);
 vm.runInContext('draw(ctx,scene,img,clip,6000,8000,false,true,"auto")',context);
 assert.equal(calls.at(-1)[0],"image");assert.ok(calls.at(-1)[3]>720);
 vm.runInContext('draw(ctx,scene,null,clip,6000,8000,false,true,"auto",null,frame)',context);
 assert.equal(calls.at(-1)[0],"last-frame");assert.ok(calls.at(-1)[3]>720);
});
test("les trois formats déterminent réellement la taille du canvas utilisé pour créer le MP4",async()=>{
 for(const [format,w,h] of [["9:16",720,1280],["16:9",1280,720],["1:1",720,720]]){
  const t=harness({format});t.element("export-mp4").emit("click");await t.settled();
  assert.equal(t.element("export-canvas").width,w);assert.equal(t.element("export-canvas").height,h);assert.equal(t.element("export-file").hidden,false);
 }
});
