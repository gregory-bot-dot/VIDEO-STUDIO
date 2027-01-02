const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const original=fs.readFileSync(path.join(__dirname,"../app-v1.5.js"),"utf8");
const code=original.replace("loadProject();void renderScenes();initStorylabImport();","");
function harness({fresh=false,legacyBackup=null}={}){
  const nodes=new Map(),storage=new Map(),media=new Map(),frames=new Map();let seq=0,now=0,transfer=null,writes=0,reads=0,fail=null,failProjectWrite=false;
  if(!fresh)storage.set("video-studio-project",JSON.stringify({title:"Ancien projet",topic:"Sujet conservé",scenes:Array.from({length:5},(_,i)=>({id:"s"+(i+1),title:"Scène "+(i+1),narration:"Narration",duration:6}))}));
  if(legacyBackup)storage.set("video-studio-previous-project",JSON.stringify(legacyBackup));
  function element(id){
    if(nodes.has(id))return nodes.get(id);
    const attrs=new Map(),handlers={};
    const node={style:{},dataset:{},children:[],textContent:"",value:"",files:[],disabled:false,hidden:false,ended:false,currentTime:0,paused:true,muted:false,
      addEventListener(name,fn){handlers[name]=fn},emit(name,event={}){return handlers[name]?.(event)},setAttribute(k,v){attrs.set(k,v)},hasAttribute(k){return attrs.has(k)},removeAttribute(k){attrs.delete(k)},get src(){return attrs.get("src")||""},set src(v){attrs.set("src",v)},pause(){this.paused=true},play(){this.paused=false;return this.blocked?Promise.reject(Error("gesture required")):Promise.resolve()},load(){this.paused=true},showModal(){this.open=true},close(){this.open=false},append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},click(){}};
    nodes.set(id,node);return node;
  }
  const doc={hidden:false,getElementById:element,createElement:n=>element("created"+(++seq)),addEventListener(){}};
  const globals={confirm:()=>true,document:doc,window:{addEventListener(){}},location:{hash:"",pathname:"/",search:""},history:{replaceState(){}},URL,URLSearchParams,crypto:global.crypto,Blob,ArrayBuffer,structuredClone,TextEncoder,TextDecoder,console,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq},cancelAnimationFrame:i=>frames.delete(i),
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>{if(failProjectWrite&&k==="video-studio-project")throw Error("Quota localStorage");storage.set(k,v)},removeItem:k=>storage.delete(k)},getTransfer:()=>structuredClone(transfer),consume:id=>{if(transfer?.id===id)transfer=null},
    mediaTx:async (op,id,v)=>{if(op==="get"){reads++;return structuredClone(media.get(id));}if(op==="delete")return media.delete(id);if(++writes===fail)throw Error("Interruption simulée");media.set(id,structuredClone(v));}};
  const ctx=vm.createContext(globals);
  vm.runInContext(code+"\nmediaTransaction=mediaTx;handoff=async (op,id)=>op==='get'?getTransfer():consume(id);loadProject();persist();",ctx);
  const evalx=x=>vm.runInContext(x,ctx);
  return {ctx,evalx,element,storage,media,frames,transfer(v){transfer=v},getTransfer:()=>transfer,failAt:n=>{fail=n;writes=0},getReads:()=>reads,failPointer:value=>{failProjectWrite=value},step(ms){now+=ms;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(f=>f(now));}};
}
const image=new Blob([Uint8Array.of(1,2,3)],{type:"image/png"}),clip=new Blob([Uint8Array.of(4,5,6)],{type:"video/mp4"}),voice=new Blob([Uint8Array.of(7,8,9)],{type:"audio/wav"});
function same(actual,expected){return Promise.all([actual.arrayBuffer(),expected.arrayBuffer()]).then(([a,b])=>assert.deepEqual(Buffer.from(a),Buffer.from(b)))}
async function transfer(h,version){const pack=async b=>version===1?b:{encoding:"angus.media-bytes.v1",bytes:await b.arrayBuffer(),type:b.type};const record={schema:"angus.storylab.video-studio",version,id:"handoff",title:"Test vidéo",scenes:[{title:"Plan A",duration:2,image:await pack(image),clip:await pack(clip),voice:await pack(voice)},{title:"Plan B",duration:3,image:await pack(image)}]};h.transfer(record);return record;}
const settle=()=>new Promise(r=>setImmediate(r));
test("transferts legacy et v2 lisibles, clips et voix récupérés, brouillon restaurable",async()=>{
  for(const version of [1,2]){
    const h=harness();await transfer(h,version);await h.ctx.importStorylab();
    assert.equal(h.getTransfer(),null);assert.equal(h.evalx("scenes.length"),2);assert.equal(h.evalx("prepared"),true);assert.equal(h.element("preview-video").muted,true);assert.match(h.element("preview-voice").src,/^blob:/);
    for(const [kind,b] of [["image",image],["clip",clip],["voice",voice]])await same(await h.evalx("readSceneMedia(scenes[0],"+JSON.stringify(kind)+")"),b);
    await h.ctx.restorePreviousProject();assert.equal(h.evalx("scenes.length"),5);
  }
});
test("interruption du transfert : projet, transfert et médias précédents intacts",async()=>{
  const h=harness();const before=h.storage.get("video-studio-project");await transfer(h,2);h.failAt(2);await h.ctx.importStorylab();
  assert.equal(h.storage.get("video-studio-project"),before);assert.ok(h.getTransfer());assert.equal(h.media.size,0);
});
test("lecture clip + voix, pause, reprise et enchaînement automatique",async()=>{
  const h=harness();await transfer(h,2);await h.ctx.importStorylab();await h.ctx.startPlayback();
  assert.equal(h.element("preview-video").paused,false);assert.equal(h.element("preview-voice").paused,false);h.step(700);h.ctx.pausePlayback();assert.equal(h.evalx("elapsed"),700);assert.equal(h.element("preview-video").paused,true);assert.equal(h.element("preview-voice").paused,true);
  await h.ctx.startPlayback();h.step(1301);await settle();await settle();assert.equal(h.evalx("selectedIndex"),1);assert.equal(h.evalx("playing"),true);h.step(3100);assert.equal(h.evalx("playing"),false);assert.match(h.element("playback-status").textContent,/terminée/);
});
test("blocage autoplay : pause lisible et reprise manuelle",async()=>{
  const h=harness();await transfer(h,2);await h.ctx.importStorylab();h.element("preview-voice").blocked=true;assert.equal(await h.ctx.startPlayback(),false);assert.match(h.element("playback-status").textContent,/bloquée/);assert.equal(h.element("preview-video").paused,true);h.element("preview-voice").blocked=false;assert.equal(await h.ctx.startPlayback(),true);
});
test("sauvegarde portable : mêmes octets, nouvelles clés, vérification des données endommagées",async()=>{
  const h=harness();await transfer(h,2);await h.ctx.importStorylab();
  const result=await h.evalx("buildBackup(projectSnapshot(),readSceneMedia)");assert.equal(result.count,4);
  const decoded=await h.ctx.parseBackup(result.blob);assert.equal(decoded.project.scenes.length,2);assert.notEqual(decoded.project.scenes[0].id,h.evalx("scenes[0].id"));
  for(const [i,b] of [image,clip,voice,image].entries())await same(decoded.items[i][1],b);
  assert.equal(decoded.project.scenes[0].hasClip,true);assert.equal(decoded.project.scenes[0].hasVoice,true);
  await assert.rejects(h.ctx.parseBackup(result.blob.slice(0,result.blob.size-1)),/invalide|taille/);
  await assert.rejects(h.ctx.parseBackup(new Blob(["not a video studio backup"])),/non reconnu/);
});
test("restauration sauvegarde et retour au projet précédent",async()=>{
  const h=harness();await transfer(h,2);await h.ctx.importStorylab();const saved=await h.evalx("buildBackup(projectSnapshot(),readSceneMedia)");
  await h.ctx.restorePreviousProject();assert.equal(h.evalx("scenes.length"),5);h.element("backup-file").files=[saved.blob];await h.element("backup-file").emit("change");
  assert.equal(h.evalx("scenes.length"),2);await same(await h.evalx("readSceneMedia(scenes[0],'voice')"),voice);
  await h.ctx.restorePreviousProject();assert.equal(h.evalx("scenes.length"),5);
});
test("édition de scène : les nouveaux fichiers sont isolés et une erreur annule la sauvegarde",async()=>{
  const h=harness();await transfer(h,2);await h.ctx.importStorylab();const oldKey=h.evalx("mediaKey(scenes[0],'clip')");h.ctx.openEditor(0);const replacement=new Blob(["new clip"],{type:"video/mp4"});h.element("scene-clip").files=[replacement];h.element("scene-voice").files=[new Blob(["new voice"],{type:"audio/wav"})];
  const event={submitter:{id:"save-scene"},preventDefault(){}};h.failAt(2);await h.element("scene-form").emit("submit",event);assert.equal(h.evalx("mediaKey(scenes[0],'clip')"),oldKey);assert.match(h.element("scene-media-status").textContent,/impossible/);
  h.failAt(-1);await h.element("scene-form").emit("submit",event);assert.notEqual(h.evalx("mediaKey(scenes[0],'clip')"),oldKey);await same(await h.evalx("readSceneMedia(scenes[0],'clip')"),replacement);await same(await h.ctx.imageDb("get",oldKey),clip);
});

test("échec de sauvegarde du pointeur : le brouillon de secours antérieur est conservé",async()=>{const h=harness();h.storage.set("video-studio-previous-project",'ancien brouillon');const original=h.storage.get("video-studio-project");await transfer(h,2);h.failPointer(true);await h.ctx.importStorylab();assert.equal(h.storage.get("video-studio-previous-project"),"ancien brouillon");assert.equal(h.storage.get("video-studio-project"),original);assert.equal(h.media.size,0);assert.ok(h.getTransfer());});

test("clip IA : ajout à la scène ciblée, voix et durée conservées, son du clip coupé",async()=>{
 const h=harness();const clip=new Blob([Uint8Array.of(0,0,0,24,102,116,121,112)],{type:"video/mp4"});
 const sceneId=h.evalx("scenes[1].id"),duration=h.evalx("scenes[1].duration");
 h.evalx("scenes[1].hasVoice=true");h.evalx("scenes[1].voiceKey='old-voice'");
 await h.ctx.imageDb("put","old-voice",voice);
 await h.ctx.attachGeneratedClip(sceneId,clip);
 assert.equal(h.evalx("selectedIndex"),1);assert.equal(h.evalx("scenes[1].duration"),duration);assert.equal(h.evalx("scenes[1].voiceKey"),"old-voice");
 assert.equal(h.evalx("scenes[1].clipMuted"),true);assert.equal(h.evalx("scenes[0].hasClip"),undefined);
 await same(await h.evalx("readSceneMedia(scenes[1],'clip')"),clip);
 assert.equal(h.element("preview-video").muted,true);
});
test("clip IA : échec du stockage préserve l'ancien clip et la scène",async()=>{
 const h=harness();const old=new Blob(["old"],{type:"video/mp4"}),next=new Blob(["next"],{type:"video/mp4"});
 const id=h.evalx("scenes[0].id");await h.ctx.imageDb("put","old-clip",old);h.evalx("scenes[0].clipKey='old-clip';scenes[0].hasClip=true;persist()");
 const original=h.storage.get("video-studio-project");h.failPointer(true);
 await assert.rejects(h.ctx.attachGeneratedClip(id,next),/Quota localStorage/);
 assert.equal(h.storage.get("video-studio-project"),original);assert.equal(h.evalx("scenes[0].clipKey"),"old-clip");assert.equal(h.media.size,1);
 await same(await h.ctx.imageDb("get","old-clip"),old);
});

test("2.0 : projet et onglet IA ne chargent pas les miniatures ni le lecteur",async()=>{
 const h=harness();const before=h.getReads();h.ctx.window.studioActiveStep="project";
 await h.ctx.renderScenes();assert.equal(h.getReads(),before);assert.equal(h.element("scene-list").children.length,0);
 h.ctx.window.studioActiveStep="ai";await h.ctx.renderScenes();assert.equal(h.getReads(),before);
 h.ctx.window.studioActiveStep="edit";await h.ctx.renderScenes();assert.equal(h.getReads()-before,3);
});
test("2.0 : la timeline déplace la scène entière et conserve les médias",async()=>{
 const h=harness();await transfer(h,2);await h.ctx.importStorylab();
 const id=h.evalx("scenes[0].id"),key=h.evalx("mediaKey(scenes[0],'clip')");
 assert.equal(await h.ctx.moveSelectedScene(1),true);
 assert.equal(h.evalx("selectedIndex"),1);assert.equal(h.evalx("scenes[1].id"),id);assert.equal(h.evalx("mediaKey(scenes[1],'clip')"),key);
 await same(await h.evalx("readSceneMedia(scenes[1],'clip')"),clip);
 assert.equal(JSON.parse(h.storage.get("video-studio-project")).scenes[1].id,id);
 h.failPointer(true);await assert.rejects(h.ctx.moveSelectedScene(-1),/Quota localStorage/);assert.equal(h.evalx("selectedIndex"),1);assert.equal(h.evalx("scenes[1].id"),id);
});
test("2.0 : un résultat IA reçu dans une autre étape ne change pas la sélection",async()=>{
 const h=harness();h.ctx.window.studioActiveStep="project";
 await h.ctx.attachGeneratedClip(h.evalx("scenes[2].id"),clip,{preserveSelection:true});
 assert.equal(h.evalx("selectedIndex"),0);assert.equal(h.evalx("scenes[2].hasClip"),true);
});

test("2.1 : nouveau projet réellement vide, sujet et titre sans texte prérempli",async()=>{
 const h=harness({fresh:true});
 assert.equal(h.element("project-topic").value,"");assert.equal(h.element("project-title").value,"");assert.equal(h.evalx("scenes.length"),1);
 h.element("project-topic").value="Ma première idée";h.evalx("persist()");
 await h.ctx.newProject();assert.equal(h.element("project-topic").value,"");assert.equal(h.evalx("archivedProjects.length"),1);
 await h.ctx.openSavedProject(h.evalx("archivedProjects[0].id"));assert.equal(h.element("project-topic").value,"Ma première idée");
});
test("2.1 : plusieurs projets importés conservés après rechargement et suppression ciblée",async()=>{
 const h=harness();
 await transfer(h,2);await h.ctx.importStorylab();const first=h.evalx("projectId"),firstKey=h.evalx("mediaKey(scenes[0],'clip')");
 await h.ctx.newProject();h.element("project-title").value="Autre";h.evalx("persist()");
 await transfer(h,2);await h.ctx.importStorylab();const active=h.evalx("projectId"),activeKey=h.evalx("mediaKey(scenes[0],'clip')");
 h.evalx("loadProject()");assert.equal(h.evalx("archivedProjects.length"),3);
 await h.ctx.deleteSavedProject(first);assert.equal(h.evalx("projectId"),active);assert.equal(h.media.has(firstKey),true);await h.ctx.purgeTrashedProject(first);assert.equal(h.media.has(firstKey),false);assert.equal(h.media.has(activeKey),true);
 await h.ctx.deleteSavedProject(active);assert.equal(h.element("project-title").value,"Autre");assert.equal(h.media.has(activeKey),true);await h.ctx.purgeTrashedProject(active);assert.equal(h.media.has(activeKey),false);
 h.evalx("loadProject()");assert.equal(h.evalx("archivedProjects.length"),1);
});
test("2.1 : migration de l’ancien brouillon, annulation et refus de suppression pendant une génération",async()=>{
 const h=harness({legacyBackup:{title:"Brouillon",topic:"Sauvegarde",scenes:[{id:"s1",title:"Scène partagée",narration:"",duration:6}]}});
 assert.equal(h.evalx("archivedProjects.length"),1);const id=h.evalx("archivedProjects[0].id");
 await h.ctx.imageDb("put","s1",image);
 h.ctx.confirm=()=>false;assert.equal(await h.ctx.deleteSavedProject(id),false);
 h.ctx.confirm=()=>true;h.ctx.window.videoAIWorking=()=>true;assert.equal(await h.ctx.deleteSavedProject(id),false);
 h.ctx.window.videoAIWorking=()=>false;await h.ctx.deleteSavedProject(id);await h.ctx.purgeTrashedProject(id);
 assert.equal(h.evalx("archivedProjects.length"),0);assert.equal(h.media.has("s1"),true);
});
test("2.1 : refus de stockage préserve les projets, suppression du dernier revient à un projet vierge",async()=>{
 const h=harness();const id=h.evalx("projectId"),before=h.storage.get("video-studio-project");
 h.failPointer(true);assert.equal(await h.ctx.deleteSavedProject(id),false);assert.equal(h.storage.get("video-studio-project"),before);
 h.failPointer(false);assert.equal(await h.ctx.deleteSavedProject(id),true);
 assert.equal(h.element("project-topic").value,"");assert.notEqual(h.evalx("projectId"),id);h.evalx("loadProject()");assert.equal(h.element("project-topic").value,"");assert.equal(h.evalx("trashedProjects.length"),1);
});

test("2.2 : titre automatique, modification manuelle et classement par date",()=>{
 const h=harness({fresh:true});
 h.element("project-topic").value="L’histoire des planètes. Une vidéo courte.";h.element("project-topic").emit("input");
 assert.equal(h.element("project-title").value,"L’histoire des planètes.");
 h.element("project-title").value="Mon titre";h.element("project-title").emit("input");h.element("project-topic").value="Nouveau sujet";h.element("project-topic").emit("input");assert.equal(h.element("project-title").value,"Mon titre");
 assert.equal(h.evalx("recentProjects([{id:'ancien',updatedAt:'2026-01-01'},{id:'récent',updatedAt:'2027-01-01'}])[0].id"),"récent");
});
test("2.2 : corbeille persistante, restauration des octets et purge seule destructive",async()=>{
 const h=harness();await transfer(h,2);await h.ctx.importStorylab();
 const id=h.evalx("projectId"),key=h.evalx("mediaKey(scenes[0],'clip')");
 await h.ctx.deleteSavedProject(id);h.evalx("loadProject()");assert.equal(h.evalx("trashedProjects[0].id"),id);assert.equal(h.media.has(key),true);
 await h.ctx.restoreTrashedProject(id);assert.equal(h.evalx("projectId"),id);assert.equal(h.evalx("trashedProjects.length"),0);await same(await h.ctx.imageDb("get",key),clip);
 await h.ctx.deleteSavedProject(id);h.ctx.confirm=()=>false;assert.equal(await h.ctx.purgeTrashedProject(id),false);assert.equal(h.media.has(key),true);
 h.ctx.confirm=()=>true;assert.equal(await h.ctx.purgeTrashedProject(id),true);assert.equal(h.media.has(key),false);
});

test("selected stock clip stores its source, preserves voice and duration, and backup retains credit",async()=>{
 const h=harness();const id=h.evalx("scenes[1].id");
 const source={provider:"pexels",page:"https://www.pexels.com/video/ocean-123/",author:"Auteur",title:"Océan"};
 await h.ctx.attachGeneratedClip(id,clip,{source});assert.equal(h.evalx("scenes[1].clipSource.author"),"Auteur");assert.equal(h.evalx("scenes[1].duration"),6);
 const saved=await h.ctx.buildBackup(h.evalx("projectSnapshot()"),h.ctx.readSceneMedia);const parsed=await h.ctx.parseBackup(saved.blob);assert.equal(parsed.project.scenes[1].clipSource.page,source.page);
 await h.ctx.attachGeneratedClip(id,clip);assert.equal(h.evalx("scenes[1].clipSource"),null);
});
test("voice WAV commits to intended scene, never touches clip, optional duration and rollback",async()=>{
 const h=harness(),id=h.evalx("scenes[1].id");
 await h.ctx.attachGeneratedClip(id,clip);const old=h.evalx("scenes[1].clipKey");
 await h.ctx.attachGeneratedVoice(id,voice,{duration:7.2});assert.equal(h.evalx("scenes[1].duration"),7.2);assert.equal(h.evalx("scenes[1].clipKey"),old);assert.equal(h.evalx("scenes[1].hasVoice"),true);
 const key=h.evalx("scenes[1].voiceKey");h.failPointer(true);await assert.rejects(h.ctx.attachGeneratedVoice(id,voice,{duration:8}),/Quota localStorage/);assert.equal(h.evalx("scenes[1].voiceKey"),key);assert.equal(h.evalx("scenes[1].duration"),7.2);
});

const storylabCode=fs.readFileSync(path.join(__dirname,"../studio-storylab.js"),"utf8");
async function imageFlow(h){
 // Browser fixture: Image load event simulated; storage and project code are real.
 h.ctx.Image=class{set src(v){this.url=v;queueMicrotask(()=>this.onload?.());}};
 h.ctx.setTimeout=setTimeout;h.ctx.clearTimeout=clearTimeout;
 h.ctx.window.goStudioStep=step=>{h.ctx.window.studioActiveStep=step;};
 h.ctx.window.videoStudioMediaScene=()=>h.evalx("scenes[1]");
 h.ctx.window.studioActiveStep="ai";
 vm.runInContext(storylabCode.replace('typeof globalThis!=="undefined"?globalThis:this','window'),h.ctx);
 h.element("storylab-image-existing").onclick();await settle();await settle();
 assert.equal(h.element("storylab-image-use").disabled,false);
}
test("2.7 import individuel Storylab : cible explicite, octets intacts, clip, voix et dossier conservés",async()=>{
 const h=harness();const id=h.evalx("projectId"),other=h.evalx("JSON.stringify(scenes[0])");
 await h.ctx.imageDb("put","keep-clip",clip);await h.ctx.imageDb("put","keep-voice",voice);
 h.evalx("scenes[1].clipKey='keep-clip';scenes[1].voiceKey='keep-voice';scenes[1].hasClip=true;scenes[1].hasVoice=true;persist()");
 await transfer(h,2);await imageFlow(h);
 await h.element("storylab-image-use").onclick();
 assert.equal(h.evalx("projectId"),id);assert.equal(h.evalx("scenes.length"),5);assert.equal(h.evalx("JSON.stringify(scenes[0])"),other);
 assert.equal(h.evalx("scenes[1].clipKey"),"keep-clip");assert.equal(h.evalx("scenes[1].voiceKey"),"keep-voice");assert.ok(h.getTransfer());
 await same(await h.evalx("readSceneMedia(scenes[1],'image')"),image);
});
test("2.7 import individuel Storylab : échec du pointeur annule l'écriture et préserve le projet",async()=>{
 const h=harness();await transfer(h,2);await imageFlow(h);
 const before=h.storage.get("video-studio-project");h.failPointer(true);
 await h.element("storylab-image-use").onclick();
 assert.equal(h.storage.get("video-studio-project"),before);assert.equal(h.media.size,0);assert.ok(h.getTransfer());assert.match(h.element("storylab-image-status").textContent,/conservés/);
});
test("2.7 format stocké avec le projet puis restauré dans sa sauvegarde",async()=>{
 const h=harness();h.ctx.window.StudioProduction=require("../studio-production-logic.js");
 h.evalx("projectFormat='16:9';persist()");
 assert.equal(JSON.parse(h.storage.get("video-studio-project")).format,"16:9");
 h.evalx("loadProject()");assert.equal(h.evalx("projectFormat"),"16:9");
 const saved=await h.evalx("buildBackup(projectSnapshot(),readSceneMedia)");const decoded=await h.ctx.parseBackup(saved.blob);
 assert.equal(decoded.project.format,"16:9");await h.ctx.newProject();assert.equal(h.evalx("projectFormat"),"9:16");
});


test("photo projet: persistée, conservée entre projets, incluse dans une sauvegarde restaurée avec une nouvelle clé",async()=>{
 const h=harness();const key="project-ref:"+crypto.randomUUID();
 await h.ctx.imageDb("put",key,image);
 h.evalx("projectReference="+JSON.stringify({key,mode:"character",name:"Chien.png"})+";persist()");
 const originalId=h.evalx("projectId");
 const saved=await h.evalx("buildBackup(projectSnapshot(),readSceneMedia)");
 assert.equal(saved.count,1);
 const parsed=await h.ctx.parseBackup(saved.blob);
 assert.equal(parsed.project.reference.mode,"character");assert.notEqual(parsed.project.reference.key,key);await same(parsed.items[0][1],image);
 assert.equal(await h.ctx.newProject(),true);assert.equal(h.evalx("projectReference"),null);
 assert.equal(await h.ctx.openSavedProject(originalId),true);assert.equal(h.evalx("projectReference.key"),key);await same(await h.ctx.imageDb("get",key),image);
});

test("2.22 : valider un texte sur un storyboard existant crée un nouveau projet séparé, avec dix scènes demandées",async()=>{
 const h=harness();h.ctx.window.StudioProduction=require("../studio-production-logic.js");h.ctx.window.studioActiveStep="project";
 const old=h.evalx("projectId"),oldSubject=h.element("project-topic").value;
 await h.ctx.imageDb("put","s1",image);
 const next=await h.ctx.saveStudioStoryInput("Notre mariage avec Marion et les enfants.",10);
 assert.notEqual(next.id,old);assert.equal(next.topic,"Notre mariage avec Marion et les enfants.");assert.equal(next.planCount,10);assert.equal(next.scenes.length,1);assert.equal(next.scenes[0].narration,"");
 assert.equal(h.evalx("archivedProjects[0].id"),old);assert.equal(h.evalx("archivedProjects[0].topic"),oldSubject);assert.equal(h.evalx("archivedProjects[0].scenes.length"),5);assert.equal(h.media.has("s1"),true);
 h.evalx("loadProject()");assert.equal(h.evalx("projectSnapshot().planCount"),10);
});
test("2.22 : validation d’un brouillon vierge conserve son identité, et l’échec de sauvegarde restaure l’ancien état",async()=>{
 const h=harness({fresh:true});h.ctx.window.StudioProduction=require("../studio-production-logic.js");h.ctx.window.studioActiveStep="project";
 const old=h.evalx("projectId");await h.ctx.saveStudioStoryInput("Une histoire originale",10);assert.equal(h.evalx("projectId"),old);assert.equal(h.evalx("archivedProjects.length"),0);
 h.failPointer(true);await assert.rejects(h.ctx.saveStudioStoryInput("Nouveau texte",3),/Quota localStorage/);assert.equal(h.element("project-topic").value,"Une histoire originale");assert.equal(h.evalx("projectSnapshot().planCount"),10);
});
