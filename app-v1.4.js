const DEFAULT_SCENES=[
{id:"s1",title:"Une force mystérieuse",narration:"Depuis toujours, l'électricité fascine l'humanité. Mais pendant longtemps, cette force est restée mystérieuse.",duration:6},
{id:"s2",title:"Les premières expériences",narration:"Au XVIIIe siècle, les expériences scientifiques permettent de mieux comprendre cette énergie invisible.",duration:6},
{id:"s3",title:"Maîtriser la lumière",narration:"Les progrès techniques permettent finalement de maîtriser la lumière électrique.",duration:6},
{id:"s4",title:"Les villes s'illuminent",narration:"Les villes commencent à s'éclairer, transformant profondément la vie quotidienne.",duration:6},
{id:"s5",title:"Une énergie indispensable",narration:"Aujourd'hui, l'électricité est devenue indispensable. Une découverte qui a changé notre monde.",duration:6}];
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
function loadProject(){try{const saved=JSON.parse(localStorage.getItem("video-studio-project")||"null");$("project-title").value=saved?.title??"L'histoire de l'électricité";$("project-topic").value=saved?.topic??"Comment l'électricité est devenue indispensable à notre quotidien.";scenes=Array.isArray(saved?.scenes)&&saved.scenes.length?saved.scenes:structuredClone(DEFAULT_SCENES);projectSource=saved?.source||null;}catch{scenes=structuredClone(DEFAULT_SCENES);}}
function projectSnapshot(){return {title:$("project-title").value,topic:$("project-topic").value,scenes,source:projectSource,updatedAt:new Date().toISOString()};}
function persist(){localStorage.setItem("video-studio-project",JSON.stringify(projectSnapshot()));$("save-state").textContent="Sauvegardé sur cet appareil";updateMeta();}
function updateMeta(){const total=Math.round(scenes.reduce((n,s)=>n+(Number(s.duration)||0),0)*1000)/1000;$("scene-count").textContent=scenes.length+" scène"+(scenes.length>1?"s":"");$("total-duration").textContent=total+" secondes";}
async function renderScenes(){const generation=++renderGeneration,list=$("scene-list");imageUrls.forEach(url=>{if(url.startsWith("blob:"))URL.revokeObjectURL(url)});imageUrls.clear();list.replaceChildren();for(let i=0;i<scenes.length;i++){const s=scenes[i],card=document.createElement("article");card.className="scene-card";const thumb=document.createElement("div");thumb.className="scene-thumb";const blob=await imageDb("get",s.id).catch(()=>null);if(generation!==renderGeneration)return;const url=blob?URL.createObjectURL(blob):safeHttps(s.imageUrl);if(url){imageUrls.set(s.id,url);const img=document.createElement("img");img.src=url;img.alt="Illustration de "+s.title;thumb.append(img);}const num=document.createElement("span");num.textContent=String(i+1).padStart(2,"0");thumb.append(num);const info=document.createElement("div");info.className="scene-info";const title=document.createElement("strong");title.textContent=s.title;const desc=document.createElement("p");desc.textContent=s.narration;const duration=document.createElement("small");duration.textContent=s.duration+" secondes";info.append(title,desc,duration);if(s.hasClip||s.hasVoice||s.imageUrl){const media=document.createElement("small");media.textContent=[s.hasClip?"Clip conservé":"",s.hasVoice?"Voix enregistrée conservée":"",s.imageUrl?"Image distante (peut expirer)":" "].filter(x=>x.trim()).join(" · ");info.append(media);}const edit=document.createElement("button");edit.className="edit-scene";edit.type="button";edit.textContent="Modifier";edit.addEventListener("click",()=>openEditor(i));card.append(thumb,info,edit);list.append(card);}updateMeta();renderPreview();}
function renderPreview(){const s=scenes[selectedIndex];if(!s)return;$("preview-scene-label").textContent="SCÈNE "+String(selectedIndex+1).padStart(2,"0");$("preview-caption").textContent=s.title;$("preview-subtitle").textContent=s.subtitle||s.narration;$("preview-index").textContent=(selectedIndex+1)+" / "+scenes.length;$("preview-progress").style.width=((selectedIndex+1)/scenes.length*100)+"%";const url=imageUrls.get(s.id);$("preview-image").style.backgroundImage=url?'url("'+url+'")':"radial-gradient(circle at 70% 25%,#d4b8ff88,transparent 24%),linear-gradient(150deg,#526b9a,#151d34 70%)";$("voice-script").value=s.narration;}
function openEditor(i){editingIndex=i;const s=scenes[i];$("dialog-title").textContent="Scène "+(i+1);$("scene-heading").value=s.title;$("scene-narration").value=s.narration;if($("scene-subtitle"))$("scene-subtitle").value=s.subtitle||"";$("scene-duration").value=s.duration;$("scene-image").value="";$("scene-dialog").showModal();}
$("scene-form").addEventListener("submit",async e=>{if(e.submitter?.id!=="save-scene")return;e.preventDefault();const s=scenes[editingIndex];if(!s)return;s.title=$("scene-heading").value.trim()||"Scène sans titre";s.narration=$("scene-narration").value.trim();if($("scene-subtitle"))s.subtitle=$("scene-subtitle").value.trim();s.duration=Math.min(600,Math.max(0.1,Number($("scene-duration").value)||6));const file=$("scene-image").files[0];if(file&&file.type.startsWith("image/")){try{await imageDb("put",s.id,file);s.imageUrl="";const old=imageUrls.get(s.id);if(old?.startsWith("blob:"))URL.revokeObjectURL(old);imageUrls.delete(s.id);}catch{$("save-state").textContent="Image non sauvegardée : stockage indisponible";}}persist();$("scene-dialog").close();await renderScenes();});
$("add-scene").addEventListener("click",async()=>{scenes.push({id:"s"+Date.now(),title:"Nouvelle scène",narration:"Ajoute ici le texte de narration.",duration:6});selectedIndex=scenes.length-1;persist();await renderScenes();openEditor(selectedIndex);});
$("previous-scene").addEventListener("click",()=>{selectedIndex=(selectedIndex-1+scenes.length)%scenes.length;renderPreview();});
$("next-scene").addEventListener("click",()=>{selectedIndex=(selectedIndex+1)%scenes.length;renderPreview();});
$("project-title").addEventListener("input",persist);$("project-topic").addEventListener("input",persist);
$("voice-script").addEventListener("change",()=>{if(scenes[selectedIndex]){scenes[selectedIndex].narration=$("voice-script").value;persist();renderScenes();}});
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
    req.onerror=()=>reject(req.error);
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
    return {id,title:String(p.title||"Plan "+(i+1)),narration:String(p.narration||""),subtitle:String(p.subtitle||""),duration:p.duration,plannedDuration:p.plannedDuration,visual:String(p.visual||""),dialogue:String(p.dialogue||""),location:String(p.location||""),camera:String(p.camera||""),movement:String(p.movement||""),sound:String(p.sound||""),transition:String(p.transition||""),imageUrl:image?"":safeHttps(p.imageUrl),clipUrl:clip?"":safeHttps(p.clipUrl),hasClip:clip,hasVoice:voice};
  });
  return {items,project:{title:String(record.title||"Projet Storylab"),topic:String(record.topic||""),scenes:mapped,source:{app:"STORYLAB",transferId:record.id,format:record.format,style:record.style,dossier:record.source||null},updatedAt:new Date().toISOString()},images:record.scenes.filter(p=>validMedia(p.image,"image")).length,remote:record.scenes.filter(p=>!validMedia(p.image,"image")&&safeHttps(p.imageUrl)).length,clips:record.scenes.filter(p=>validMedia(p.clip,"video")).length,voices:record.scenes.filter(p=>validMedia(p.voice,"audio")).length};
}
// Use one short transaction per media; do not hold a transaction open while
// reading transferred blobs. The project pointer is committed only after all writes.
async function removeStagedMedia(ids){
  for(const id of ids){try{await imageDb("delete",id);}catch{/* Best effort: active draft and source stay intact. */}}
}
async function storeMediaBatch(items){
  const staged=[];
  try{
    for(let i=0;i<items.length;i++){
      const [id,blob]=items[i];
      transferNotice("Importation des médias · "+(i+1)+"/"+items.length+"…");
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
  scenes=project.scenes;projectSource=project.source||null;selectedIndex=0;
  updateMeta();$("save-state").textContent="Sauvegardé sur cet appareil";
  return renderScenes();
}
let importing=false;
function refreshBackupButton(){
  const b=$("restore-storylab-backup");if(b){try{b.hidden=!localStorage.getItem(BACKUP_KEY);}catch{b.hidden=true;}}
}
function transferNotice(message){const el=$("storylab-import-status");if(el)el.textContent=message;}
async function inspectStorylab(){
  const b=$("import-storylab");if(!b)return;
  try{
    const record=verifyTransfer(await handoff("get"),readHandoffId());
    const p=prepareTransfer(record,"preview");
    const count=p.project.scenes.length,total=Math.round(p.project.scenes.reduce((n,x)=>n+x.duration,0)*1000)/1000;
    transferNotice(p.project.title+" · "+count+" plans · "+total+" s · "+p.images+" image(s) locale(s)"+(p.remote?" · "+p.remote+" distante(s)":"")+". Le projet actuel sera sauvegardé avant import.");
    b.disabled=false;
  }catch(e){transferNotice(readHandoffId()?e.message:projectSource?.app==="STORYLAB"?"Projet Storylab chargé sur cet appareil. Envoie un nouveau dossier pour en importer un autre.":"Envoie un projet depuis Storylab sur cet appareil pour l'importer.");b.disabled=true;}
}
async function importStorylab(){
  if(importing)return;importing=true;const b=$("import-storylab");b.disabled=true;
  let committed=false,staged=[];
  try{
    const record=verifyTransfer(await handoff("get"),readHandoffId()),p=prepareTransfer(record,crypto.randomUUID());
    transferNotice("Importation des plans et médias…");
    staged=await storeMediaBatch(p.items);
    // Keep the existing draft and its media; only replace the active pointer after saving succeeds.
    localStorage.setItem(BACKUP_KEY,JSON.stringify(projectSnapshot()));
    localStorage.setItem(PROJECT_KEY,JSON.stringify(p.project));
    committed=true;
    await applyProject(p.project);refreshBackupButton();
    let consumed=true;try{await handoff("consume",record.id);}catch{consumed=false;}
    if(readHandoffId())history.replaceState(null,"",location.pathname+location.search);
    const missing=p.project.scenes.length-p.images-p.remote;
    transferNotice("Dossier importé : "+p.project.scenes.length+" plans, "+p.images+" images locales"+(p.remote?", "+p.remote+" images distantes":"")+(missing?", "+missing+" sans illustration":"")+(p.clips?", "+p.clips+" clips conservés":"")+(p.voices?", "+p.voices+" voix conservées":"")+". "+(!consumed?"Le dossier de transfert n'a pas pu être retiré. ":"")+"Le brouillon précédent reste récupérable.");
  }catch(e){if(!committed)await removeStagedMedia(staged);transferNotice(committed?"Dossier sauvegardé ; actualise la page pour retrouver les plans.":"Import impossible (moteur 1.4) : "+e.message+" Le brouillon actuel et le dossier Storylab sont conservés.");if(!committed)b.disabled=false;}
  finally{importing=false;}
}
async function restorePreviousProject(){
  if(importing)return;
  try{
    const raw=localStorage.getItem(BACKUP_KEY);if(!raw)return;
    const previous=JSON.parse(raw);
    if(!Array.isArray(previous.scenes)||!previous.scenes.length)throw Error("Brouillon invalide.");
    const current=JSON.stringify(projectSnapshot());
    localStorage.setItem(PROJECT_KEY,raw);
    try{localStorage.setItem(BACKUP_KEY,current);}catch{ /* Active project was restored; backup stays available. */ }
    await applyProject(previous);refreshBackupButton();transferNotice("Brouillon précédent restauré.");
  }catch(e){transferNotice("Restauration impossible : "+e.message);}
}
function initStorylabImport(){
  const marker=$('runtime-version');if(marker)marker.textContent='Moteur 1.4 chargé';
  const b=$("import-storylab");if(!b)return;
  b.addEventListener("click",importStorylab);
  $("restore-storylab-backup").addEventListener("click",restorePreviousProject);
  $("refresh-storylab").addEventListener("click",inspectStorylab);
  refreshBackupButton();inspectStorylab();
}

loadProject();renderScenes();initStorylabImport();