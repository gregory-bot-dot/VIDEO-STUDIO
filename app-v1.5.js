const DB_NAME="video-studio-local",STORE="scene-images";
let scenes=[],selectedIndex=0,imageUrls=new Map(),editingIndex=-1,projectSource=null,renderGeneration=0;
const $=id=>document.getElementById(id);
function openDb(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open(DB_NAME,1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};
    r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();resolve(db);};
    r.onerror=()=>reject(r.error||Error("Stockage média indisponible."));
    r.onblocked=()=>reject(Error("Stockage média bloqué : ferme les autres onglets Video Studio et réessaie."));
  });
}
// Keep media as plain bytes in IndexedDB. Safari can abort a transaction when a Blob
// read from another database is copied into this store. Materialize before opening a tx.
const MEDIA_ENCODING="video-studio.media-bytes.v1",HANDOFF_ENCODING="angus.media-bytes.v1";
function packedHandoffMedia(value,kind){return !!(value&&value.encoding===HANDOFF_ENCODING&&value.bytes instanceof ArrayBuffer&&value.bytes.byteLength>0&&typeof value.type==="string"&&(!kind||value.type.startsWith(kind+"/")));}
async function encodeMedia(blob){
  if(packedHandoffMedia(blob))return {encoding:MEDIA_ENCODING,type:blob.type,bytes:blob.bytes};
  if(!(blob instanceof Blob)||!blob.size)throw Error("Média vide ou illisible.");
  let bytes;
  if(typeof blob.arrayBuffer==="function")bytes=await blob.arrayBuffer();
  else bytes=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error("Lecture média impossible."));reader.readAsArrayBuffer(blob);});
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==blob.size)throw Error("Lecture média incomplète.");
  return {encoding:MEDIA_ENCODING,type:blob.type||"application/octet-stream",bytes};
}
function decodeMedia(value){
  if(value instanceof Blob)return value; // legacy projects
  if(value?.encoding===MEDIA_ENCODING&&value.bytes instanceof ArrayBuffer&&value.bytes.byteLength>0)return new Blob([value.bytes],{type:value.type||"application/octet-stream"});
  return null;
}
function storageFailure(error){
  if(error?.name==="QuotaExceededError")return Error("Espace de stockage local insuffisant. Libère de la place sans effacer les données Storylab, puis réessaie.");
  if(error?.name==="DataCloneError")return Error("Format média non accepté par le stockage local.");
  if(error?.name==="AbortError")return Error("Le navigateur a annulé l’enregistrement média. Garde Video Studio ouvert et réessaie.");
  return Error(error?.message||"Stockage média interrompu par le navigateur.");
}
async function mediaTransaction(action,id,value){
  const db=await openDb();
  return new Promise((resolve,reject)=>{
    let tx,req,requestError=null,result=null,finished=false;
    const finish=(error)=>{if(finished)return;finished=true;db.close();if(error)reject(storageFailure(error));else resolve(result);};
    try{
      tx=db.transaction(STORE,action==="get"?"readonly":"readwrite");
      tx.oncomplete=()=>finish();
      tx.onabort=()=>finish(tx.error||requestError||Object.assign(Error("Transaction annulée."),{name:"AbortError"}));
      tx.onerror=e=>{requestError=requestError||e.target?.error||tx.error;};
      const store=tx.objectStore(STORE);
      req=action==="put"?store.put(value,id):action==="delete"?store.delete(id):store.get(id);
      req.onerror=()=>{requestError=req.error;};
      req.onsuccess=()=>{result=req.result;};
    }catch(error){try{tx?.abort();}catch{}finish(error);}
  });
}
async function imageDb(action,id,blob){
  if(action==="put")return mediaTransaction("put",id,await encodeMedia(blob));
  if(action==="delete")return mediaTransaction("delete",id);
  return decodeMedia(await mediaTransaction("get",id));
}
// Keep the active record and the library in one localStorage value, so moving or
// deleting projects cannot partially overwrite the previous draft.
let projectId="",archivedProjects=[],trashedProjects=[],libraryUnreadable=false,projectWorking=false,loadedLibraryRaw=null,projectUpdatedAt="",titleAuto=true,projectCaptions=null,projectFormat="9:16",projectReference=null,projectScenario=null,projectPlanCount=6;
function normalizeProjectReference(value){return value&&["style","object","character"].includes(value.mode)&&typeof value.key==="string"&&/^project-ref:[a-f0-9-]{36}$/i.test(value.key)?{key:value.key,mode:value.mode,name:String(value.name||"Photo de référence").slice(0,100)}:null;}
function normalizeProjectScenario(value,topic){
  if(!value||typeof value!=="object"||typeof value.idea!=="string"||value.idea!==String(topic||"").trim())return null;
  const text=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
  const result={idea:value.idea,title:text(value.title,90),approach:text(value.approach,70),synopsis:text(value.synopsis,1200),visualStyle:text(value.visualStyle,300)};
  return result.title&&result.approach&&result.synopsis&&result.visualStyle?result:null;
}
function normalizePlanCount(value){const n=Number(value);return Number.isInteger(n)&&n>=1&&n<=10?n:6;}
function blankProject(){return {id:crypto.randomUUID(),title:"",topic:"",autoTitle:true,planCount:6,scenes:[{id:"s"+crypto.randomUUID(),title:"Scène 1",narration:"",duration:6}],source:null,updatedAt:new Date().toISOString()};}
function validProject(p){return !!(p&&typeof p.title==="string"&&typeof p.topic==="string"&&Array.isArray(p.scenes)&&p.scenes.length);}
function withProjectId(p){const {archivedProjects,trashedProjects,libraryVersion,...data}=p;return {...data,id:typeof p.id==="string"&&p.id?p.id:crypto.randomUUID()};}
function loadProject(){
  let current=blankProject(),archives=[],trash=[],needsMigration=false;
  try{
    const raw=localStorage.getItem(PROJECT_KEY),saved=raw?JSON.parse(raw):null;loadedLibraryRaw=raw;needsMigration=saved?.libraryVersion!==1;
    if(saved&&!validProject(saved))throw Error("Projet local illisible.");
    if(saved)current=withProjectId(saved);
    if(saved?.libraryVersion===1){
      if(!Array.isArray(saved.archivedProjects)||saved.archivedProjects.some(p=>!validProject(p)||!p.id))throw Error("Liste des projets illisible.");
      archives=saved.archivedProjects.map(withProjectId);
      if(saved.trashedProjects!==undefined){
        if(!Array.isArray(saved.trashedProjects)||saved.trashedProjects.some(p=>!validProject(p)||!p.id))throw Error("Corbeille illisible.");
        trash=saved.trashedProjects.map(withProjectId);
      }
    }else{
      const rawBackup=localStorage.getItem(BACKUP_KEY);
      if(rawBackup){try{const old=JSON.parse(rawBackup);if(validProject(old))archives.push(withProjectId(old));}catch{/* Keep the original legacy backup untouched. */}}
    }
    const ids=new Set([current.id]);archivedProjects=archives.filter(p=>{if(ids.has(p.id))return false;ids.add(p.id);return true;});trashedProjects=trash.filter(p=>{if(ids.has(p.id))return false;ids.add(p.id);return true;});
  }catch(e){libraryUnreadable=true;$("save-state").textContent="Stockage local illisible : ne pas effacer les données.";}
  projectId=current.id;projectUpdatedAt=current.updatedAt||new Date().toISOString();titleAuto=current.autoTitle??!current.title.trim();$("project-title").value=current.title;$("project-topic").value=current.topic;scenes=current.scenes;projectSource=current.source||null;projectReference=normalizeProjectReference(current.reference);projectScenario=normalizeProjectScenario(current.scenario,current.topic);projectPlanCount=normalizePlanCount(current.planCount);projectCaptions=window.StudioProduction?.captionSettings(current.captions)||current.captions||null;projectFormat=window.StudioProduction?.format(current.format)||"9:16";
  if(needsMigration&&!libraryUnreadable){try{writeLibrary(current,archivedProjects);}catch(e){$("save-state").textContent="Sauvegarde locale indisponible : "+e.message;}}
}
function writeLibrary(next,archives,trash=trashedProjects){
  if(libraryUnreadable)throw Error("Stockage local illisible. Les anciennes données sont protégées.");
  if(localStorage.getItem(PROJECT_KEY)!==loadedLibraryRaw)throw Error("Projet modifié dans un autre onglet. Actualise Video Studio.");
  const serialized=JSON.stringify({...next,libraryVersion:1,archivedProjects:archives,trashedProjects:trash});
  localStorage.setItem(PROJECT_KEY,serialized);loadedLibraryRaw=serialized;
  // Only remove a readable legacy backup after the atomic record is saved.
  try{const raw=localStorage.getItem(BACKUP_KEY);if(raw&&validProject(JSON.parse(raw)))localStorage.removeItem(BACKUP_KEY);}catch{}
  archivedProjects=archives;trashedProjects=trash;projectId=next.id;projectUpdatedAt=next.updatedAt||projectUpdatedAt;
}
function isBlankProject(p){const s=p.scenes[0];return !p.title.trim()&&!p.topic.trim()&&!p.source&&!p.reference&&p.scenes.length===1&&s.title==="Scène 1"&&!s.narration&&!s.subtitle&&s.duration===6&&!s.imageKey&&!s.imageUrl&&!s.clipKey&&!s.clipUrl&&!s.hasClip&&!s.hasVoice&&!s.voiceKey;}
function commitProjectPointer(next,previous){
  const destination=withProjectId(next),others=archivedProjects.filter(p=>p.id!==destination.id&&p.id!==previous.id);
  if(previous.id!==destination.id&&!isBlankProject(previous))others.unshift(previous);
  writeLibrary(destination,others);return destination;
}
function projectSnapshot(){return {id:projectId,title:$("project-title").value,topic:$("project-topic").value,autoTitle:titleAuto,scenes,source:projectSource,reference:projectReference,scenario:normalizeProjectScenario(projectScenario,$("project-topic").value),planCount:projectPlanCount,captions:projectCaptions,format:projectFormat,updatedAt:projectUpdatedAt};}
async function saveStudioStoryInput(value,count){
  const idea=String(value||"").trim(),n=normalizePlanCount(count);
  if(!idea)throw Error("Écris ou colle ton histoire.");
  if(!projectChangeAllowed())throw Error("Un traitement est en cours.");
  const p=projectSnapshot(),reusable=!p.source&&p.scenes.length===1&&window.StudioProduction?.blankScene(p.scenes[0]);
  if(!reusable){
    const next={...blankProject(),topic:idea,title:deriveTitle(idea),autoTitle:true,planCount:n,format:p.format};
    if(!await changeProject(next,"Nouvelle histoire enregistrée. L’ancien projet reste dans Mes projets."))throw Error("Impossible de créer le nouveau projet.");
    return projectSnapshot();
  }
  const old={topic:p.topic,title:p.title,scenario:projectScenario,count:projectPlanCount};
  $("project-topic").value=idea;if(titleAuto)$("project-title").value=deriveTitle(idea);
  projectScenario=normalizeProjectScenario(projectScenario,idea);projectPlanCount=n;
  try{persist();}catch(e){$("project-topic").value=old.topic;$("project-title").value=old.title;projectScenario=old.scenario;projectPlanCount=old.count;updateMeta();throw e;}
  return projectSnapshot();
}
function saveStudioPlanCount(count){
  if(editorBusy())return false;
  const previous=projectPlanCount;projectPlanCount=normalizePlanCount(count);
  try{persist();return true;}catch(e){projectPlanCount=previous;updateMeta();throw e;}
}
function saveStudioScenario(value){
  if(editorBusy()||!window.StudioProduction?.canPropose(projectSnapshot()))throw Error("Le storyboard existe déjà ou un traitement est en cours.");
  const next=normalizeProjectScenario(value,$("project-topic").value);if(!next)throw Error("Cette proposition ne correspond plus à ton idée.");
  const previous=projectScenario;
  projectScenario=next;
  try{persist();}catch(e){projectScenario=previous;updateMeta();throw e;}
  return next;
}
function persist(){const next={...projectSnapshot(),updatedAt:new Date().toISOString()};writeLibrary(next,archivedProjects);window.resetStudioExport?.();$("save-state").textContent="Sauvegardé sur cet appareil";updateMeta();refreshProjectLibrary();}
function projectMessage(message){$("project-list-status").textContent=message;const n=$("library-notice");if(n)n.textContent=message;}
function projectChangeAllowed(){if(editorBusy()||window.videoAIWorking?.()||window.studioMediaWorking?.()){projectMessage("Termine le traitement en cours avant de changer de projet.");return false;}return true;}
function recentProjects(projects){return [...projects].sort((a,b)=>(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0));}
function deriveTitle(topic){const clean=topic.trim().replace(/\s+/g," ");const first=clean.match(/^.+?[.!?](?=\s|$)/)?.[0]||clean;return first.length<=90?first:first.slice(0,87).trimEnd()+"…";}
const libraryThumbs=new Map(),libraryThumbQueue=[];let libraryThumbRunning=0;
function pumpLibraryThumbs(){while(libraryThumbRunning<2&&libraryThumbQueue.length){
 const job=libraryThumbQueue.shift();libraryThumbRunning++;Promise.resolve().then(job).finally(()=>{libraryThumbRunning--;pumpLibraryThumbs();});
}}
function queueLibraryThumb(job){return new Promise(resolve=>{libraryThumbQueue.push(async()=>{try{resolve(await job());}catch{resolve("");}});pumpLibraryThumbs();});}
function projectThumbnail(p){
  const el=document.createElement("div");el.className="project-thumb";el.textContent=p.scenes.some(s=>s.hasClip||s.clipUrl)?"▶":"▧";el.setAttribute("aria-hidden","true");
  if(window.studioActiveStep!=="project"||window.studioLibraryPage!=="projects")return el;
  const scene=p.scenes.find(s=>s.imageKey||s.imageUrl)||p.scenes[0];
  const key=scene&&(mediaKey(scene,"image")+"|"+(scene.imageUrl||""));
  if(!key)return el;
  let entry=libraryThumbs.get(p.id);
  if(entry?.key!==key){if(entry?.url?.startsWith("blob:"))URL.revokeObjectURL(entry.url);entry={key,url:""};libraryThumbs.set(p.id,entry);
    entry.task=queueLibraryThumb(async()=>{if(libraryThumbs.get(p.id)!==entry)return "";const blob=await readSceneMedia(scene,"image").catch(()=>null);if(libraryThumbs.get(p.id)!==entry)return "";entry.url=blob?URL.createObjectURL(blob):safeHttps(scene.imageUrl);return entry.url;});
  }
  entry.task.then(url=>{if(url&&el.isConnected){const img=document.createElement("img");img.src=url;img.alt="";img.loading="lazy";el.textContent="";el.append(img);}});
  return el;
}
function disposeLibraryThumbs(){for(const entry of libraryThumbs.values())if(entry.url?.startsWith("blob:"))URL.revokeObjectURL(entry.url);libraryThumbs.clear();}
function refreshProjectLibrary(){
  const list=$("project-list");if(!list)return;
  list.replaceChildren();const bin=$("trash-list");bin.replaceChildren();
  const projects=recentProjects([projectSnapshot(),...archivedProjects]);
  const ids=new Set(projects.map(p=>p.id));for(const [id,entry] of libraryThumbs)if(!ids.has(id)){if(entry.url?.startsWith("blob:"))URL.revokeObjectURL(entry.url);libraryThumbs.delete(id);}
  function rowFor(p,trash=false){
    const row=document.createElement("div");row.className="project-list-item";
    const copy=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");
    copy.className="project-list-copy";title.textContent=p.title.trim()||p.topic.trim().slice(0,70)||"Projet sans titre";
    meta.textContent=(p.id===projectId?"En cours · ":"")+p.scenes.length+" scène"+(p.scenes.length>1?"s":"");copy.append(title,meta);
    const actions=document.createElement("div");actions.className="project-list-actions";
    function button(label,style,fn){const b=document.createElement("button");b.type="button";b.className="button "+style;b.textContent=label;b.setAttribute("aria-label",label+" "+title.textContent);b.addEventListener("click",()=>void fn(p.id));actions.append(b);}
    if(trash){button("Restaurer","button-secondary",restoreTrashedProject);button("Supprimer définitivement","button-danger",purgeTrashedProject);}
    else{if(p.id!==projectId)button("Ouvrir","button-secondary",async id=>{if(await openSavedProject(id))window.goStudioStep?.("project");});else button("Continuer","button-secondary",()=>window.goStudioStep?.("project"));button("Corbeille","button-danger",deleteSavedProject);}
    if(!trash)row.append(projectThumbnail(p));row.append(copy,actions);return row;
  }
  for(const p of projects)list.append(rowFor(p));
  for(const p of recentProjects(trashedProjects))bin.append(rowFor(p,true));
  $("trash-count").textContent=String(trashedProjects.length);
  $("trash-empty").hidden=trashedProjects.length!==0;
  $("restore-storylab-backup").hidden=archivedProjects.length===0;
}
async function changeProject(next,notice){
  if(!projectChangeAllowed())return false;
  projectWorking=true;controls();stopPlayback();
  try{
    const destination=commitProjectPointer(next,projectSnapshot());
    await applyProject(destination);refreshProjectLibrary();projectMessage(notice);return true;
  }catch(e){projectMessage("Changement impossible : "+e.message);return false;}
  finally{projectWorking=false;controls();}
}
async function openSavedProject(id){const p=archivedProjects.find(p=>p.id===id);return p?changeProject(p,"Projet ouvert."):false;}
function newProject(){return changeProject(blankProject(),"Nouveau projet : saisis ton titre et ton sujet.");}
function keysFor(p){const ref=normalizeProjectReference(p.reference);return [...p.scenes.flatMap(s=>mediaKinds.map(k=>mediaKey(s,k))),...(ref?[ref.key]:[])];}
async function deleteSavedProject(id){
  if(!projectChangeAllowed())return false;
  const current=projectSnapshot(),deleted=id===projectId?current:archivedProjects.find(p=>p.id===id);
  if(!deleted)return false;
  if(!confirm("Mettre « "+(deleted.title.trim()||deleted.topic.trim()||"Projet sans titre")+" » à la corbeille ? Tu pourras le restaurer."))return false;
  projectWorking=true;controls();stopPlayback();
  try{
    let remaining=recentProjects(archivedProjects.filter(p=>p.id!==id)),next=current;
    if(id===projectId)next=remaining.shift()||blankProject();
    writeLibrary(next,remaining,[...trashedProjects,{...deleted,deletedAt:new Date().toISOString()}]);
    if(id===current.id)await applyProject(next);
    refreshProjectLibrary();projectMessage("Projet placé dans la corbeille. Ses médias sont conservés.");return true;
  }catch(e){projectMessage("Déplacement impossible : "+e.message);return false;}
  finally{projectWorking=false;controls();}
}
async function restoreTrashedProject(id){
  if(!projectChangeAllowed())return false;const p=trashedProjects.find(p=>p.id===id);if(!p)return false;
  projectWorking=true;controls();stopPlayback();
  try{
    const {deletedAt,...restored}=p,current=projectSnapshot(),remaining=[...archivedProjects];
    if(!isBlankProject(current))remaining.push(current);
    writeLibrary(restored,remaining,trashedProjects.filter(p=>p.id!==id));
    await applyProject(restored);refreshProjectLibrary();projectMessage("Projet restauré.");return true;
  }catch(e){projectMessage("Restauration impossible : "+e.message);return false;}
  finally{projectWorking=false;controls();}
}
async function purgeTrashedProject(id){
  if(!projectChangeAllowed())return false;const deleted=trashedProjects.find(p=>p.id===id);if(!deleted)return false;
  if(!confirm("Supprimer définitivement ce projet et ses médias non partagés ? Cette opération ne peut pas être annulée."))return false;
  projectWorking=true;controls();
  try{
    const current=projectSnapshot(),trash=trashedProjects.filter(p=>p.id!==id),retained=[current,...archivedProjects,...trash],keys=new Set(retained.flatMap(keysFor));
    writeLibrary(current,archivedProjects,trash);refreshProjectLibrary();
    const results=await Promise.allSettled([...new Set(keysFor(deleted))].filter(k=>!keys.has(k)).map(k=>imageDb("delete",k)));
    window.discardDeletedVideoJobs?.(deleted,retained);
    projectMessage("Projet supprimé définitivement."+(results.some(r=>r.status==="rejected")?" Certains anciens médias restent dans le stockage.":""));return true;
  }catch(e){projectMessage("Suppression impossible ou incomplète : "+e.message);return false;}
  finally{projectWorking=false;controls();}
}
$("new-project").addEventListener("click",async()=>{if(await newProject())window.goStudioStep?.("project");});
function updateMeta(){const total=Math.round(scenes.reduce((n,s)=>n+(Number(s.duration)||0),0)*1000)/1000;$("scene-count").textContent=scenes.length+" scène"+(scenes.length>1?"s":"");$("total-duration").textContent=total+" secondes";window.onStudioProjectChanged?.();window.refreshStudioScenarios?.();}
let thumbObserver=null;
function disposeThumbs(){thumbObserver?.disconnect();thumbObserver=null;imageUrls.forEach(url=>{if(url.startsWith("blob:"))URL.revokeObjectURL(url)});imageUrls.clear();}
function highlightSceneCards(){for(const [i,card] of [...$("scene-list").children].entries())card.dataset.selected=String(i===selectedIndex);}
async function renderScenes(){
 const generation=++renderGeneration,list=$("scene-list");disposeThumbs();list.replaceChildren();
 const step=window.studioActiveStep;
 // Do not decode every media on startup or on a hidden step.
 if(step&&step!=="storyboard"){updateMeta();return step==="edit"?renderPreview():true;}
 let queue=[],running=0;
 const loadThumb=async(scene,thumb)=>{
   const blob=await readSceneMedia(scene,"image").catch(()=>null);
   if(generation!==renderGeneration)return;
   const url=blob?URL.createObjectURL(blob):safeHttps(scene.imageUrl);
   if(url){imageUrls.set(scene.id,url);const img=document.createElement("img");img.src=url;img.alt="Illustration de "+scene.title;img.loading="lazy";img.decoding="async";thumb.append(img);}
 };
 function pump(){while(generation===renderGeneration&&running<2&&queue.length){const [s,t]=queue.shift();running++;loadThumb(s,t).finally(()=>{running--;pump();});}}
 const entries=new Map();
 if(typeof IntersectionObserver==="function"&&step==="storyboard")thumbObserver=new IntersectionObserver(items=>{for(const entry of items){if(!entry.isIntersecting)continue;thumbObserver?.unobserve(entry.target);const data=entries.get(entry.target);if(data){queue.push(data);entries.delete(entry.target);}}pump();},{rootMargin:"160px"});
 for(let i=0;i<scenes.length;i++){
   const s=scenes[i],card=document.createElement("article");card.className="scene-card";card.dataset.selected=String(i===selectedIndex);
   const thumb=document.createElement("div");thumb.className="scene-thumb";thumb.setAttribute("role","button");thumb.setAttribute("aria-label","Sélectionner la scène "+(i+1));thumb.tabIndex=0;
   thumb.addEventListener("click",()=>{if(!editorBusy())void selectScene(i)});thumb.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!editorBusy())void selectScene(i);}});
   const num=document.createElement("span");num.textContent=String(i+1).padStart(2,"0");thumb.append(num);
   const info=document.createElement("div");info.className="scene-info";const title=document.createElement("strong");title.textContent=s.title;const desc=document.createElement("p");desc.textContent=s.narration;
   const duration=document.createElement("small");duration.textContent=s.duration+" s";const media=document.createElement("small");media.textContent=[s.hasClip||s.clipUrl?"Vidéo":s.imageKey||s.imageUrl?"Image":"Sans média",s.hasVoice?"Voix":""].filter(Boolean).join(" · ");info.append(title,desc,duration,media);if(s.visual){const detail=document.createElement("details"),summary=document.createElement("summary"),visual=document.createElement("p");detail.className="scene-visual-details";summary.textContent="Description visuelle";visual.textContent=s.visual;detail.append(summary,visual);if(s.camera||s.movement){const direction=document.createElement("p");direction.textContent=[s.camera,s.movement].filter(Boolean).join(" · ");detail.append(direction);}info.append(detail);}
   const flow=window.StudioProduction?.currentFlowPlan(s);if(flow){const cuts=document.createElement("details"),sum=document.createElement("summary");cuts.className="scene-visual-details";sum.textContent=flow.shots.length+" plan"+(flow.shots.length>1?"s":"")+" · clip de 8 s";cuts.append(sum);const step=8/flow.shots.length;for(const [j,shot] of flow.shots.entries()){const line=document.createElement("p");line.textContent=j*step+"–"+(j+1)*step+" s · "+shot.visual+" · "+shot.camera+" · "+shot.movement;cuts.append(line);}info.append(cuts);}
   const edit=document.createElement("button");edit.className="edit-scene";edit.type="button";edit.textContent="Modifier";edit.addEventListener("click",()=>openEditor(i));
   const ai=document.createElement("button");ai.className="edit-scene ai-scene";ai.type="button";ai.textContent="Créer image";ai.addEventListener("click",()=>window.openStudioPlanImage?.(s.id));const videoBtn=document.createElement("button");videoBtn.className="edit-scene ai-scene";videoBtn.type="button";videoBtn.textContent="Créer vidéo";videoBtn.addEventListener("click",()=>window.openStudioPlanVideo?.(s.id));
   const variants=document.createElement("button");variants.className="edit-scene";variants.type="button";variants.textContent="3 variantes IA";variants.addEventListener("click",()=>window.openStudioSceneVariants?.(s.id));
   const actions=document.createElement("div");actions.className="scene-actions";actions.append(edit,ai,videoBtn,variants);card.append(thumb,info,actions);list.append(card);
   if(thumbObserver){entries.set(thumb,[s,thumb]);thumbObserver.observe(thumb);}else{queue.push([s,thumb]);}
 }
 if(!thumbObserver){if(step)pump();else for(const [s,t] of queue)await loadThumb(s,t);}
 updateMeta();return step?true:renderPreview();
}
// A new media key is allocated for an edited file, so an older draft can still
// reference its original bytes. The pointer changes only after storage succeeds.
const mediaKinds=["image","clip","voice"];
const kindPrefix={image:"image",clip:"video",voice:"audio"};
function mediaKey(scene,kind){return scene[kind+"Key"]||scene.id+(kind==="image"?"":":"+kind);}
function readSceneMedia(scene,kind){return imageDb("get",mediaKey(scene,kind));}
function selectedCard(){return scenes[selectedIndex];}
function selectScene(index){if(!Number.isInteger(index)||index<0||index>=scenes.length)return false;stopPlayback();selectedIndex=index;highlightSceneCards();window.onStudioSelection?.();return !window.studioActiveStep||window.studioActiveStep==="edit"?renderPreview():true;}
function editorBusy(){return importing||savingScene||backupWorking||restoring||projectWorking||!!window.studioExportWorking?.()||!!window.studioProductionWorking?.()||!!window.studioQualityWorking?.()||!!window.studioStorylabWorking?.()||!!window.studioImageWorking?.()||!!window.studioReferenceWorking?.()||!!window.studioScenarioWorking?.();}

let previewEpoch=0,playEpoch=0,prepared=false,playing=false,elapsed=0,startedAt=0,tickId=0,previewUrls=[],savingScene=false,backupWorking=false,restoring=false,clockRunning=false,pendingAuto=false;
const video=$("preview-video"),voice=$("preview-voice"),playButton=$("play-project"),stopButton=$("stop-project");
function playbackMessage(message){$("playback-status").textContent=message;}
function stopMedia(){video.pause();voice.pause();}
function controls(){
  const busy=editorBusy();playButton.disabled=!prepared||busy;
  playButton.textContent=playing?"Ⅱ Pause":elapsed>0?"▶ Reprendre":"▶ Lire le projet";stopButton.disabled=!playing&&!pendingAuto&&elapsed===0;
  for(const id of ["project-title","project-topic","voice-script","previous-scene","next-scene","add-scene","new-project"])$(id).disabled=busy;
}
let previewCueKey="",previewCues=[],previewImageSize=[0,0],previewHasImage=false;
function refreshPreviewFrame(){
 const assist=window.StudioAssist,s=selectedCard();if(!assist||!s)return;
 const key=JSON.stringify([s.id,s.duration,s.subtitle,s.narration]);
 if(key!==previewCueKey){previewCueKey=key;previewCues=assist.cues(s);}
 const caption=assist.captionAt(previewCues,elapsed/1000),subtitle=$("preview-subtitle");
 if(subtitle.textContent!==caption)subtitle.textContent=caption;
 const image=$("preview-image"),hasVideo=video.hasAttribute("src"),tail=hasVideo?window.StudioProduction?.tailProgress(Number(s.duration),Number(video.duration),elapsed/1000):null;
 const extending=tail!=null,showImage=!hasVideo||extending&&previewHasImage;
 video.hidden=showImage;const t=extending?tail:Math.max(0,Math.min(1,elapsed/(Number(s.duration)*1000||1))),ease=t*t*(3-2*t);
 const autoMotion=showImage?assist.motionFor(s,...previewImageSize):extending?assist.motionFor(s,video.videoWidth,video.videoHeight):"none";
 const setting=$("export-motion")?.value||"auto",motion=showImage||extending?(["zoom","pan","none"].includes(setting)?setting:autoMotion):"none";
 const transform=motion==="zoom"?"scale("+(1+.12*ease)+")":motion==="pan"?"translateX("+((2*ease-1)*3)+"%) scale(1.10)":"";
 image.style.transform=showImage?transform:"";video.style.transform=extending&&!showImage?transform:"";
 const overlay=$("preview-transition");if(overlay)overlay.style.opacity=String(playing||elapsed>0?window.StudioProduction?.transitionOpacity(s,scenes[selectedIndex-1],scenes[selectedIndex+1],elapsed/1000)||0:0);
 window.applyStudioCaptionPreview?.();
}
function setPreviewProgress(){const total=scenes.reduce((n,x)=>n+Number(x.duration),0);const passed=scenes.slice(0,selectedIndex).reduce((n,x)=>n+Number(x.duration),0)+elapsed/1000;$("preview-progress").style.width=(total?Math.min(100,passed/total*100):0)+"%";window.onStudioPlayback?.(passed,total);refreshPreviewFrame();}
function pausePlayback(){if(playing&&clockRunning)elapsed=Math.min(Number(selectedCard()?.duration||0)*1000,Math.max(0,performance.now()-startedAt));playing=false;clockRunning=false;pendingAuto=false;playEpoch++;cancelAnimationFrame(tickId);stopMedia();setPreviewProgress();controls();}
function stopPlayback(){pausePlayback();elapsed=0;for(const m of [video,voice]){try{m.currentTime=0;}catch{}}setPreviewProgress();controls();}
function clearPreviewMedia(){stopPlayback();prepared=false;for(const m of [video,voice]){m.onerror=null;m.removeAttribute("src");m.load();}video.hidden=true;previewUrls.forEach(u=>URL.revokeObjectURL(u));previewUrls=[];}
function localUrl(blob){const url=URL.createObjectURL(blob);previewUrls.push(url);return url;}
async function renderPreview(continuePlaying=false){
  const scene=selectedCard(),token=++previewEpoch;previewImageSize=[0,0];previewHasImage=false;clearPreviewMedia();pendingAuto=continuePlaying;controls();
  if(!scene){pendingAuto=false;controls();return false;}
  $("preview-scene-label").textContent="SCÈNE "+String(selectedIndex+1).padStart(2,"0");
  $("preview-caption").textContent=scene.title;$("preview-subtitle").textContent=scene.subtitle||scene.narration;
  $("preview-index").textContent=(selectedIndex+1)+" / "+scenes.length;$("voice-script").value=scene.narration;
  highlightSceneCards();window.onStudioSelection?.();
  let img=imageUrls.get(scene.id);$("preview-image").style.backgroundImage=img?'url('+JSON.stringify(img)+')':"";
  playbackMessage("Chargement de la scène…");
  const results=await Promise.allSettled([readSceneMedia(scene,"clip"),readSceneMedia(scene,"voice"),readSceneMedia(scene,"image")]);
  if(token!==previewEpoch||scene!==selectedCard())return false;
  const [clip,audio,image]=results.map(r=>r.status==="fulfilled"?r.value:null);const warnings=[];
  if(results.some(r=>r.status==="rejected"))warnings.push("stockage média indisponible");
  if(image&&!img){img=localUrl(image);$("preview-image").style.backgroundImage='url('+JSON.stringify(img)+')';}
  if(!img&&safeHttps(scene.imageUrl)){img=safeHttps(scene.imageUrl);$("preview-image").style.backgroundImage='url('+JSON.stringify(img)+')';}
  previewHasImage=!!img;
  if(img&&typeof Image==="function"){const probe=new Image();probe.onload=()=>{if(token===previewEpoch){previewImageSize=[probe.naturalWidth,probe.naturalHeight];refreshPreviewFrame();}};probe.src=img;}
  const clipUrl=clip?localUrl(clip):safeHttps(scene.clipUrl),voiceUrl=audio?localUrl(audio):"";
  if(clipUrl){video.src=clipUrl;video.hidden=false;video.muted=!!voiceUrl||scene.clipMuted===true;}
  else if(scene.hasClip)warnings.push("clip manquant");
  if(voiceUrl)voice.src=voiceUrl;else if(scene.hasVoice)warnings.push("voix manquante");
  const reportFailure=(medium)=>{
    if(token!==previewEpoch)return;
    const label=medium===video?"clip":"voix";
    pausePlayback();medium.onerror=null;medium.removeAttribute("src");medium.load();if(medium===video)video.hidden=true;else video.muted=false;
    playbackMessage("Le "+label+" ne peut pas être lu sur cet appareil. Tu peux reprendre avec les médias disponibles.");
  };
  video.onerror=()=>reportFailure(video);voice.onerror=()=>reportFailure(voice);
  prepared=true;controls();setPreviewProgress();
  playbackMessage((clipUrl?"Clip vidéo":img?"Illustration":"Scène sans média visuel")+(voiceUrl?" · Voix off":clipUrl?" · Son du clip":" · Sans piste audio")+(warnings.length?" · "+warnings.join(" · "):""));
  // User gesture may be required again on Safari when starting a new audio source.
  const auto=pendingAuto;pendingAuto=false;controls();if(auto&&!editorBusy()&&!document.hidden)return startPlayback();
  return true;
}
async function startPlayback(){
  if(!prepared||playing||editorBusy())return false;
  const scene=selectedCard();if(!scene)return false;
  const token=++playEpoch;
  const media=[video,voice].filter(m=>m.hasAttribute("src"));
  playing=true;clockRunning=false;startedAt=performance.now()-elapsed;controls();
  try{
    // Invoke play synchronously in the gesture, before awaiting either promise.
    const starts=media.map(m=>{if(m.ended)return Promise.resolve();return m.play();});
    await Promise.all(starts);
    if(token!==playEpoch)return false;
    startedAt=performance.now()-elapsed;clockRunning=true;
    playbackMessage("Lecture · scène "+(selectedIndex+1)+" / "+scenes.length);
    const tick=()=>{
      if(!playing||token!==playEpoch)return;
      elapsed=Math.min(scene.duration*1000,performance.now()-startedAt);setPreviewProgress();
      if(elapsed>=scene.duration*1000){
        playing=false;clockRunning=false;stopMedia();elapsed=0;controls();
        if(selectedIndex+1<scenes.length){selectedIndex++;void renderPreview(true);}
        else{elapsed=scene.duration*1000;setPreviewProgress();controls();playbackMessage("Lecture terminée.");playButton.textContent="▶ Relire le projet";}
      }else tickId=requestAnimationFrame(tick);
    };tickId=requestAnimationFrame(tick);return true;
  }catch(e){if(token!==playEpoch)return false;pausePlayback();playbackMessage("Lecture automatique bloquée ou média incompatible. Appuie sur le bouton de lecture pour continuer.");return false;}
}
playButton.addEventListener("click",()=>{if(playing){pausePlayback();playbackMessage("Lecture en pause.");return;}if(elapsed>=selectedCard()?.duration*1000){selectedIndex=0;void renderPreview(true);return;}void startPlayback();});
stopButton.addEventListener("click",()=>{stopPlayback();playbackMessage("Lecture arrêtée.");});
window.addEventListener("pagehide",()=>{previewEpoch++;clearPreviewMedia();clearBackupDownload();});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&(playing||pendingAuto)){pausePlayback();playbackMessage("Lecture en pause · reviens dans Video Studio pour reprendre.");}});
window.addEventListener("pageshow",e=>{if(e.persisted&&(!window.studioActiveStep||window.studioActiveStep==="edit"))void renderPreview();});
function openEditor(i){
  if(editorBusy())return;stopPlayback();editingIndex=i;const s=scenes[i];
  $("dialog-title").textContent="Scène "+(i+1);$("scene-heading").value=s.title;$("scene-narration").value=s.narration;$("scene-visual").value=s.visual||"";$("scene-subtitle").value=s.subtitle||"";$("scene-duration").value=s.duration;
  for(const kind of mediaKinds)$("scene-"+kind).value="";
  $("scene-media-status").textContent=[s.hasClip||s.clipUrl?"Clip présent":"",s.hasVoice?"Voix présente":""].filter(Boolean).join(" · ")||"Les fichiers restent locaux. Une voix off remplace le son du clip.";
  $("scene-dialog").showModal();
}
const extensionMime={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm",m4a:"audio/mp4",aac:"audio/aac",mp3:"audio/mpeg",wav:"audio/wav",ogg:"audio/ogg",flac:"audio/flac"};
function compatibleFile(file,kind){
  if(!file||!file.size)throw Error("Fichier vide.");
  let type=file.type;if(!type||type==="application/octet-stream")type=extensionMime[String(file.name||"").split(".").pop().toLowerCase()];
  if(!type||!type.startsWith(kindPrefix[kind]+"/"))throw Error("Format "+kindPrefix[kind]+" non reconnu.");
  return type===file.type?file:new Blob([file],{type});
}
$("scene-form").addEventListener("submit",async e=>{
  if(e.submitter?.id!=="save-scene"){if(savingScene)e.preventDefault();return;}
  e.preventDefault();if(editorBusy())return;const old=scenes[editingIndex];if(!old)return;
  savingScene=true;$("save-scene").disabled=true;controls();stopPlayback();
  const index=editingIndex,next={...old,title:$("scene-heading").value.trim()||"Scène sans titre",narration:$("scene-narration").value.trim(),visual:$("scene-visual").value.trim(),subtitle:$("scene-subtitle").value.trim(),duration:Math.min(600,Math.max(0.1,Number($("scene-duration").value)||6))};
  const staged=[];
  try{
    for(const kind of mediaKinds){const file=$("scene-"+kind).files[0];if(!file)continue;
      const blob=compatibleFile(file,kind),key=crypto.randomUUID()+":"+kind;
      $("scene-media-status").textContent="Enregistrement du média…";await imageDb("put",key,blob);staged.push(key);next[kind+"Key"]=key;
      if(kind==="image"){next.imageUrl="";next.hasImage=true;}if(kind==="clip"){next.hasClip=true;next.clipUrl="";next.clipMuted=false;delete next.clipSource;}if(kind==="voice")next.hasVoice=true;
    }
    scenes[index]=next;
    try{persist();}catch(error){scenes[index]=old;throw error;}
    $("scene-dialog").close();selectedIndex=index;
  }catch(error){await removeStagedMedia(staged);$("scene-media-status").textContent="Enregistrement impossible : "+error.message+". Les médias précédents sont conservés.";return;}
  finally{savingScene=false;$("save-scene").disabled=false;controls();}
  await renderScenes();
});
// A generated clip belongs to the confirmed scene, not to the current selection.
function normalizedClipSource(value){
  if(!value||!["pexels","pixabay"].includes(value.provider))return null;
  try{const u=new URL(value.page),expected=value.provider==="pexels"?"www.pexels.com":"pixabay.com";if(u.protocol!=="https:"||u.hostname!==expected||u.username||u.password||u.port||!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?videos?\//i.test(u.pathname))return null;
    return {provider:value.provider,page:u.href,author:String(value.author||"").slice(0,120),title:String(value.title||"").slice(0,150)};
  }catch{return null;}
}
async function attachGeneratedClip(sceneId,blob,{preserveSelection=false,source=null}={}){
  if(editorBusy())throw Error("Video Studio traite déjà un média.");
  const index=scenes.findIndex(s=>s.id===sceneId);
  if(index<0)throw Error("La scène d’origine n’existe plus.");
  if(!(blob instanceof Blob)||blob.type!=="video/mp4"||!blob.size||blob.size>25*1024*1024)throw Error("Clip MP4 vide, trop volumineux ou incompatible.");
  const old=scenes[index],key=crypto.randomUUID()+":clip";
  savingScene=true;controls();stopPlayback();
  let staged=false,committed=false;
  try{
    await imageDb("put",key,blob);staged=true;
    scenes[index]={...old,clipKey:key,clipUrl:"",hasClip:true,clipMuted:true,clipSource:normalizedClipSource(source)};
    try{persist();committed=true;}catch(error){scenes[index]=old;throw error;}
    if(!preserveSelection)selectedIndex=index;
  }catch(error){if(staged&&!committed)await removeStagedMedia([key]);throw error;}
  finally{savingScene=false;controls();}
  try{await renderScenes();}catch{} // media pointer is already committed
}
async function attachGeneratedVoice(sceneId,blob,{preserveSelection=false,duration=null}={}){
  if(editorBusy())throw Error("Video Studio traite déjà un média.");
  const index=scenes.findIndex(s=>s.id===sceneId);
  if(index<0)throw Error("La scène d’origine n’existe plus.");
  if(!(blob instanceof Blob)||blob.type!=="audio/wav"||!blob.size||blob.size>8*1024*1024)throw Error("Voix WAV vide, trop volumineuse ou incompatible.");
  const old=scenes[index],key=crypto.randomUUID()+":voice";
  savingScene=true;controls();stopPlayback();
  let staged=false,committed=false;
  try{
    await imageDb("put",key,blob);staged=true;
    scenes[index]={...old,voiceKey:key,hasVoice:true,...(Number.isFinite(duration)&&duration>=0.1&&duration<=600?{duration}: {})};
    try{persist();committed=true;}catch(error){scenes[index]=old;throw error;}
    if(!preserveSelection)selectedIndex=index;
  }catch(error){if(staged&&!committed)await removeStagedMedia([key]);throw error;}
  finally{savingScene=false;controls();}
  try{await renderScenes();}catch{}
}
async function moveSelectedScene(delta){
 if(editorBusy()||![1,-1].includes(delta))return false;
 const from=selectedIndex,to=from+delta;if(to<0||to>=scenes.length)return false;
 stopPlayback();const old=scenes,updated=[...scenes];[updated[from],updated[to]]=[updated[to],updated[from]];
 scenes=updated;selectedIndex=to;
 try{persist();}catch(e){scenes=old;selectedIndex=from;window.onStudioSelection?.();throw e;}
 await renderScenes();return true;
}
$("add-scene").addEventListener("click",async()=>{if(editorBusy())return;stopPlayback();const oldIndex=selectedIndex;scenes.push({id:"s"+crypto.randomUUID(),title:"Nouvelle scène",narration:"Ajoute ici le texte de narration.",duration:6});selectedIndex=scenes.length-1;try{persist();}catch(e){scenes.pop();selectedIndex=oldIndex;$("save-state").textContent=e.message;return;}await renderScenes();openEditor(selectedIndex);});
$("previous-scene").addEventListener("click",()=>{if(!editorBusy())void selectScene((selectedIndex-1+scenes.length)%scenes.length);});
$("next-scene").addEventListener("click",()=>{if(!editorBusy())void selectScene((selectedIndex+1)%scenes.length);});
for(const id of ["project-title","project-topic"])$(id).addEventListener("input",()=>{if(editorBusy())return;if(id==="project-title")titleAuto=!$("project-title").value.trim();else {projectScenario=normalizeProjectScenario(projectScenario,$("project-topic").value);if(titleAuto)$("project-title").value=deriveTitle($("project-topic").value);}try{persist();}catch(e){$("save-state").textContent="Sauvegarde impossible : "+e.message;}});
$("voice-script").addEventListener("change",()=>{if(editorBusy()||!selectedCard())return;const s=selectedCard(),old=s.narration;s.narration=$("voice-script").value;try{persist();}catch(e){s.narration=old;$("save-state").textContent=e.message;return;}void renderScenes();});
window.addEventListener("beforeunload",()=>imageUrls.forEach(url=>{if(url.startsWith("blob:"))URL.revokeObjectURL(url)}));
/* Storylab → Video Studio, local-only handoff. No new AI calls or external keys. */
const PROJECT_KEY="video-studio-project",BACKUP_KEY="video-studio-previous-project";
const HANDOFF_DB="angus-media-handoff-v1",HANDOFF_STORE="transfers",HANDOFF_KEY="latest-storylab";
function safeHttps(value){try{const u=new URL(String(value||""));return u.protocol==="https:"?u.href:"";}catch{return "";}}
function validMedia(blob,kind){return packedHandoffMedia(blob,kind)||blob instanceof Blob&&blob.size>0&&blob.type.startsWith(kind+"/");}
function handoff(action,expectedId){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(HANDOFF_DB,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(HANDOFF_STORE);
    req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Stockage de transfert bloqué."));
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction(HANDOFF_STORE,action==="consume"?"readwrite":"readonly"),store=tx.objectStore(HANDOFF_STORE),get=store.get(HANDOFF_KEY);
        let value=null;
        get.onsuccess=()=>{value=get.result||null;if(action==="consume"&&value?.id===expectedId)store.delete(HANDOFF_KEY);};
        tx.oncomplete=()=>{db.close();resolve(value);};
        tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error("Stockage indisponible."));};
      }catch(e){db.close();reject(e);}
    };
  });
}
function readHandoffId(){return new URLSearchParams(location.hash.slice(1)).get("storylab");}
function verifyTransfer(record,expectedId){
  if(!record||record.schema!=="angus.storylab.video-studio"||![1,2].includes(record.version)||typeof record.id!=="string"||!Array.isArray(record.scenes)||record.scenes.length<1||record.scenes.length>100)throw Error("Aucun dossier Storylab compatible.");
  if(expectedId&&record.id!==expectedId)throw Error("Ce dossier n'est plus disponible sur cet appareil. Renvoie-le depuis Storylab.");
  for(const s of record.scenes)if(!s||!Number.isFinite(s.duration)||s.duration<=0||s.duration>600)throw Error("Durée de plan invalide. Le dossier d'origine est conservé.");
  return record;
}
function prepareTransfer(record,localId){
  verifyTransfer(record);
  const items=[],mapped=record.scenes.map((p,i)=>{
    const id=localId+"-"+(i+1),image=validMedia(p.image,"image"),clip=validMedia(p.clip,"video"),voice=validMedia(p.voice,"audio");
    if(image)items.push([id,p.image]);
    if(clip)items.push([id+":clip",p.clip]);
    if(voice)items.push([id+":voice",p.voice]);
    return {id,title:String(p.title||"Plan "+(i+1)),narration:String(p.narration||""),subtitle:String(p.subtitle||""),duration:p.duration,plannedDuration:p.plannedDuration,visual:String(p.visual||""),dialogue:String(p.dialogue||""),location:String(p.location||""),camera:String(p.camera||""),movement:String(p.movement||""),sound:String(p.sound||""),transition:String(p.transition||""),hasImage:image,imageUrl:image?"":safeHttps(p.imageUrl),clipUrl:clip?"":safeHttps(p.clipUrl),hasClip:clip,hasVoice:voice};
  });
  return {items,project:{title:String(record.title||"Projet Storylab"),topic:String(record.topic||""),scenes:mapped,source:{app:"STORYLAB",transferId:record.id,format:record.format,style:record.style,dossier:record.source||null},updatedAt:new Date().toISOString()},images:record.scenes.filter(p=>validMedia(p.image,"image")).length,remote:record.scenes.filter(p=>!validMedia(p.image,"image")&&safeHttps(p.imageUrl)).length,clips:record.scenes.filter(p=>validMedia(p.clip,"video")).length,voices:record.scenes.filter(p=>validMedia(p.voice,"audio")).length};
}
// Use one short transaction per media; do not hold a transaction open while
// reading transferred blobs. The project pointer is committed only after all writes.
async function removeStagedMedia(ids){
  for(const id of ids){try{await imageDb("delete",id);}catch{/* Best effort: active draft and source stay intact. */}}
}
async function storeMediaBatch(items,notice=transferNotice){
  const staged=[];
  try{
    for(let i=0;i<items.length;i++){
      const [id,blob]=items[i];
      notice("Importation des médias · "+(i+1)+"/"+items.length+"…");
      let encoded;
      try{encoded=await encodeMedia(blob);}catch(error){throw Error("Lecture du média "+(i+1)+" impossible : "+(error.message||"fichier inaccessible")+". Renvoie le dossier depuis Storylab si nécessaire.");}
      await mediaTransaction("put",id,encoded);
      staged.push(id);
    }
    return staged;
  }catch(error){await removeStagedMedia(staged);throw error;}
}
function applyProject(project){
  $("project-title").value=project.title;$("project-topic").value=project.topic;
  scenes=project.scenes;projectId=project.id;projectUpdatedAt=project.updatedAt||projectUpdatedAt;titleAuto=project.autoTitle??!project.title.trim();projectSource=project.source||null;projectReference=normalizeProjectReference(project.reference);projectScenario=normalizeProjectScenario(project.scenario,project.topic);projectPlanCount=normalizePlanCount(project.planCount);projectCaptions=window.StudioProduction?.captionSettings(project.captions)||project.captions||null;projectFormat=window.StudioProduction?.format(project.format)||"9:16";selectedIndex=0;
  previewEpoch++;clearBackupDownload();window.resetVideoAIProject?.();window.resetStudioExport?.();
  updateMeta();$("save-state").textContent="Sauvegardé sur cet appareil";
  clearPreviewMedia();return renderScenes();
}
let importing=false;
function refreshBackupButton(){
  refreshProjectLibrary();
}
function transferNotice(message){const el=$("storylab-import-status");if(el)el.textContent=message;}
async function inspectStorylab(){
  const b=$("import-storylab");if(!b)return;
  try{
    const record=verifyTransfer(await handoff("get"),readHandoffId());
    const p=prepareTransfer(record,"preview");
    const count=p.project.scenes.length,total=Math.round(p.project.scenes.reduce((n,x)=>n+x.duration,0)*1000)/1000;
    transferNotice(p.project.title+" · "+count+" plans · "+total+" s · "+p.images+" image(s) locale(s)"+(p.remote?" · "+p.remote+" distante(s)":"")+". Le projet actuel sera conservé dans Mes projets.");
    b.disabled=false;
  }catch(e){transferNotice(readHandoffId()?e.message:projectSource?.app==="STORYLAB"?"Projet Storylab chargé sur cet appareil. Envoie un nouveau dossier pour en importer un autre.":"Envoie un projet depuis Storylab sur cet appareil pour l'importer.");b.disabled=true;}
}
async function importStorylab(){
  if(!projectChangeAllowed())return;stopPlayback();importing=true;controls();const b=$("import-storylab");b.disabled=true;
  let committed=false,staged=[];
  try{
    const record=verifyTransfer(await handoff("get"),readHandoffId()),p=prepareTransfer(record,crypto.randomUUID());
    transferNotice("Importation des plans et médias…");
    staged=await storeMediaBatch(p.items);
    // Keep the existing draft and its media; only replace the active pointer after saving succeeds.
    const destination=commitProjectPointer(p.project,projectSnapshot());
    committed=true;
    await applyProject(destination);refreshBackupButton();
    let consumed=true;try{await handoff("consume",record.id);}catch{consumed=false;}
    if(readHandoffId())history.replaceState(null,"",location.pathname+location.search);
    const missing=p.project.scenes.filter(s=>!p.items.some(([id])=>id===s.id||id===s.id+":clip")&&!s.imageUrl&&!s.clipUrl).length;
    transferNotice("Dossier importé : "+p.project.scenes.length+" plans, "+p.images+" images locales"+(p.remote?", "+p.remote+" images distantes":"")+(missing?", "+missing+" sans média visuel":"")+(p.clips?", "+p.clips+" clips conservés":"")+(p.voices?", "+p.voices+" voix conservées":"")+". "+(!consumed?"Le dossier de transfert n'a pas pu être retiré. ":"")+"Les autres projets restent dans Mes projets.");
  }catch(e){if(!committed)await removeStagedMedia(staged);transferNotice(committed?"Dossier sauvegardé ; actualise la page pour retrouver les plans.":"Import impossible : "+e.message+" Le brouillon actuel et le dossier Storylab sont conservés.");if(!committed)b.disabled=false;}
  finally{importing=false;controls();}
}
async function restorePreviousProject(){
  if(archivedProjects[0]){if(await openSavedProject(archivedProjects[0].id))transferNotice("Brouillon précédent restauré.");}
}
function initStorylabImport(){
  const b=$("import-storylab");if(!b)return;
  b.addEventListener("click",importStorylab);
  $("restore-storylab-backup").addEventListener("click",restorePreviousProject);
  $("refresh-storylab").addEventListener("click",inspectStorylab);
  refreshBackupButton();inspectStorylab();
}


/* Portable local backup. A small versioned JSON header followed by the raw files
   avoids base64 expansion, external dependencies and network calls. */
const BACKUP_MAGIC="VSLOCAL1",MAX_HEADER_BYTES=2*1024*1024;
let backupUrl="";
const backupStatus=message=>{$("backup-status").textContent=message;};
function setBackupWorking(value){backupWorking=value;$("backup-create").disabled=value;$("backup-import").disabled=value;controls();}
function clearBackupDownload(){if(backupUrl)URL.revokeObjectURL(backupUrl);backupUrl="";$("backup-download").hidden=true;$("backup-download").removeAttribute("href");}
function backupHeaderBytes(manifest){
  const header=new TextEncoder().encode(JSON.stringify(manifest));if(!header.length||header.length>MAX_HEADER_BYTES)throw Error("Le descriptif du projet est trop volumineux.");
  const prefix=new Uint8Array(12);prefix.set(new TextEncoder().encode(BACKUP_MAGIC));new DataView(prefix.buffer).setUint32(8,header.length,false);
  return [prefix,header];
}
async function buildBackup(project,readMedia,onProgress=()=>{}){
  const files=[],parts=[],missing=[];
  for(const [index,s] of project.scenes.entries()){
    onProgress("Sauvegarde · scène "+(index+1)+"/"+project.scenes.length+"…");
    for(const kind of mediaKinds){
      const blob=await readMedia(s,kind);
      if(!blob){if(s[kind+"Key"]||kind==="image"&&s.hasImage||kind==="clip"&&s.hasClip||kind==="voice"&&s.hasVoice)missing.push((index+1)+" "+kind);continue;}
      if(!blob.size||!blob.type.startsWith(kindPrefix[kind]+"/"))throw Error("Média illisible : scène "+(index+1)+" ("+kind+").");
      files.push({index,kind,type:blob.type,size:blob.size});parts.push(blob);
    }
  }
  const ref=normalizeProjectReference(project.reference);let savedProject=project;
  if(ref){const blob=await imageDb("get",ref.key);if(blob&&blob.size>0&&blob.size<=8*1024*1024&&["image/png","image/jpeg","image/webp"].includes(blob.type)){files.push({index:-1,kind:"reference",type:blob.type,size:blob.size});parts.push(blob);}else{missing.push("photo de référence");savedProject={...project,reference:null};}}
  const manifest={schema:"video-studio.backup",version:ref&&savedProject.reference?2:1,project:savedProject,files};
  return {blob:new Blob([...backupHeaderBytes(manifest),...parts],{type:"application/octet-stream"}),count:files.length,missing};
}
async function parseBackup(file){
  if(!(file instanceof Blob)||file.size<13)throw Error("Sauvegarde incomplète.");
  const prefix=await file.slice(0,12).arrayBuffer(),magic=new TextDecoder().decode(prefix.slice(0,8)),length=new DataView(prefix).getUint32(8,false);
  if(magic!==BACKUP_MAGIC||!length||length>MAX_HEADER_BYTES||12+length>file.size)throw Error("Format de sauvegarde non reconnu.");
  let manifest;try{manifest=JSON.parse(await file.slice(12,12+length).text());}catch{throw Error("Descriptif de sauvegarde illisible.");}
  const project=manifest?.project;
  if(manifest?.schema!=="video-studio.backup"||![1,2].includes(manifest.version)||!project||typeof project.title!=="string"||typeof project.topic!=="string"||!Array.isArray(project.scenes)||!project.scenes.length||!Array.isArray(manifest.files))throw Error("Sauvegarde incompatible.");
  const localId=crypto.randomUUID();
  const mapped=project.scenes.map((s,i)=>{
    if(!s||typeof s.title!=="string"||!Number.isFinite(s.duration)||s.duration<=0||s.duration>600)throw Error("Scène invalide dans cette sauvegarde.");
    const result={id:localId+"-"+(i+1),title:s.title,narration:String(s.narration||""),subtitle:String(s.subtitle||""),duration:s.duration,imageUrl:safeHttps(s.imageUrl),clipUrl:safeHttps(s.clipUrl),clipMuted:s.clipMuted===true,hasClip:false,hasVoice:false};if(window.StudioProduction?.currentFlowPlan(s))result.flowPlan=s.flowPlan;
    for(const prop of ["visual","dialogue","location","camera","movement","sound","transition"])if(typeof s[prop]==="string")result[prop]=s[prop];
    if(Number.isFinite(s.plannedDuration))result.plannedDuration=s.plannedDuration;
    const source=normalizedClipSource(s.clipSource);if(source)result.clipSource=source;
    return result;
  });
  const seen=new Set(),items=[];let offset=12+length,restoredRef=null;
  for(const item of manifest.files){
    if(item?.kind==="reference"){
      const ref=normalizeProjectReference(project.reference);
      if(manifest.version!==2||!ref||restoredRef||item.index!==-1||!["image/png","image/jpeg","image/webp"].includes(item.type)||!Number.isSafeInteger(item.size)||item.size<=0||item.size>8*1024*1024||item.size>file.size-offset)throw Error("Référence de sauvegarde invalide.");
      restoredRef={...ref,key:"project-ref:"+crypto.randomUUID()};items.push([restoredRef.key,file.slice(offset,offset+item.size,item.type)]);offset+=item.size;continue;
    }
    if(!item||!Number.isInteger(item.index)||item.index<0||item.index>=mapped.length||!mediaKinds.includes(item.kind)||typeof item.type!=="string"||!item.type.startsWith(kindPrefix[item.kind]+"/")||!Number.isSafeInteger(item.size)||item.size<=0||item.size>file.size-offset)throw Error("Média de sauvegarde invalide.");
    const pair=item.index+":"+item.kind;if(seen.has(pair))throw Error("Média dupliqué dans la sauvegarde.");seen.add(pair);
    const s=mapped[item.index],blob=file.slice(offset,offset+item.size,item.type);offset+=item.size;
    items.push([mediaKey(s,item.kind),blob]);
    if(item.kind==="image"){s.imageUrl="";s.hasImage=true;}if(item.kind==="clip"){s.hasClip=true;s.clipUrl="";}if(item.kind==="voice")s.hasVoice=true;
  }
  if(offset!==file.size)throw Error("La taille du dossier ne correspond pas à son descriptif.");
  if(manifest.version===2&&!restoredRef)throw Error("Photo de référence manquante dans la sauvegarde.");
  return {project:{title:project.title,topic:project.topic,scenes:mapped,captions:window.StudioProduction?.captionSettings(project.captions)||null,format:window.StudioProduction?.format(project.format)||"9:16",source:project.source&&typeof project.source==="object"?project.source:null,reference:restoredRef,scenario:normalizeProjectScenario(project.scenario,project.topic),updatedAt:new Date().toISOString()},items};
}
$("backup-create").addEventListener("click",async()=>{
  if(editorBusy())return;stopPlayback();setBackupWorking(true);clearBackupDownload();
  try{
    const snapshot=JSON.parse(JSON.stringify(projectSnapshot())),result=await buildBackup(snapshot,readSceneMedia,backupStatus);
    backupUrl=URL.createObjectURL(result.blob);const anchor=$("backup-download");anchor.href=backupUrl;anchor.download=(snapshot.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,"").trim().slice(0,80)||"Video Studio")+".vsproject";anchor.hidden=false;
    const remote=snapshot.scenes.some(s=>s.imageUrl||s.clipUrl);backupStatus("Sauvegarde prête · "+snapshot.scenes.length+" scènes · "+result.count+" médias locaux"+(remote?" · Les médias distants restent des liens.":"")+(result.missing.length?" · "+result.missing.length+" média(s) local(aux) introuvable(s).":" · Télécharge-la dans Fichiers."));
  }catch(e){backupStatus("Sauvegarde impossible : "+e.message);}
  finally{setBackupWorking(false);}
});
$("backup-import").addEventListener("click",()=>{if(!editorBusy())$("backup-file").click();});
$("backup-file").addEventListener("change",async()=>{
  const file=$("backup-file").files[0];$("backup-file").value="";if(!file||!projectChangeAllowed())return;
  stopPlayback();setBackupWorking(true);let staged=[],committed=false;
  try{
    const decoded=await parseBackup(file);
    backupStatus("Restauration des médias…");
    staged=await storeMediaBatch(decoded.items,backupStatus);
    const destination=commitProjectPointer(decoded.project,projectSnapshot());committed=true;
    await applyProject(destination);refreshBackupButton();clearBackupDownload();
    backupStatus("Sauvegarde ouverte · "+decoded.project.scenes.length+" scènes · "+decoded.items.length+" médias. Les autres projets restent dans Mes projets.");
  }catch(e){if(!committed)await removeStagedMedia(staged);backupStatus(committed?"Sauvegarde ouverte. Actualise Video Studio.":"Import impossible : "+e.message+". Le projet actuel est conservé.");}
  finally{setBackupWorking(false);}
});

loadProject();void renderScenes();initStorylabImport();

