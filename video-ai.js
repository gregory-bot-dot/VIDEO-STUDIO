// Video Studio owns the scene workflow. AI Hub provides only authenticated generation.
(()=>{"use strict";
const API="https://ai-hub-proxy.pasquet-gregory.workers.dev/api/v1/video";
const HOSTS={ltx:"https://lightricks-ltx-2-5.hf.space",wan:"https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space","wan-preview":"https://r3gm-wan2-2-fp8da-aoti-preview.hf.space","ltx-distilled":"https://lightricks-ltx-video-distilled.hf.space","wan-fast":"https://multimodalart-wan2-1-fast.hf.space","ltx-optimized":"https://deeprat-ltx-video-zerogpu-optimized.hf.space"};
const connectionConfig = {
  apiKey: "AIzaSyBoQx6QYbwOY6flVMEdPx4fp_7hWb40NDg",
  authDomain: "ai-hub-security-5c5a2.firebaseapp.com",
  projectId: "ai-hub-security-5c5a2",
  storageBucket: "ai-hub-security-5c5a2.firebasestorage.app",
  messagingSenderId: "1009066593944",
  appId: "1:1009066593944:web:01df0dd204fe5a2c0acaed"
};
const names={ltx:"LTX 2.5",wan:"Wan 2.2","wan-preview":"Wan 2.2 Preview (bêta)","ltx-distilled":"LTX 0.9.8 Distilled (bêta)","wan-fast":"Wan 2.1 Fast (bêta)","ltx-optimized":"LTX 0.9.8 Optimisé (bêta)"};
const {duration:clipDuration,maxDuration,imageModel,buildMessages,accept,addMotion}=window.VideoPrompt;
const $id=id=>document.getElementById(id);
const dialog=$id("video-ai-dialog"),form=$id("ai-form");
if(!dialog||!form)return;
let studioReference=null;
let target=null,busy=false,completed=false,authClient=null,authSetup=null,protocolReady=false,mediaDownload=false,diagnostics=false,diagnosticBusy=false,quotaExhausted=false,imageBlob=null,imageUrl="",resultUrl="",imageEpoch=0,openEpoch=0,quotaEpoch=0,optimizing=false,promptEpoch=0,availableModels=new Set(["ltx","wan"]),studioMediaSupported=false,voiceProfilesSupported=false;
const draftStore="video-studio.ai-drafts.v1";
const drafts=new Map();
try{const saved=JSON.parse(localStorage.getItem(draftStore)||"[]");if(Array.isArray(saved))for(const [key,value] of saved.slice(-100)){if(typeof key==="string"&&typeof value?.prompt==="string")drafts.set(key,value);}}catch{}
function saveDrafts(){try{localStorage.setItem(draftStore,JSON.stringify([...drafts].slice(-100)));}catch{}}
const draftKey=()=>JSON.stringify([projectId,target?.id,$id("ai-model").value]);
function rememberDraft(){if(target&&target.projectId===projectId){const key=draftKey();drafts.delete(key);drafts.set(key,{prompt:$id("ai-prompt").value,motion:$id("ai-motion").value,duration:$id("ai-duration").value});if(drafts.size>100)drafts.delete(drafts.keys().next().value);saveDrafts();}}
function restoreDraft(scene){const draft=drafts.get(draftKey());$id("ai-prompt").value=draft?.prompt??String(scene.visual||scene.title||"").slice(0,2000);$id("ai-motion").value=draft?.motion??"auto";$id("ai-duration").value=String(clipDuration(draft?.duration??scene.duration,$id("ai-model").value));}
function durationNote(){const scene=currentScene(),d=Number(scene?.duration),model=$id("ai-model").value,max=maxDuration(model),clip=clipDuration($id("ai-duration").value,model);for(const option of $id("ai-duration").options)option.disabled=Number(option.value)>max;$id("ai-duration").value=String(clip);$id("ai-duration-note").textContent=Number.isFinite(d)&&d>0?"Scène : "+d+" s · clip : "+clip+" s"+(d>max?" (moteur limité à "+max+" s).":"."):"Le clip est limité à "+max+" s."; }
const status=message=>{$id("ai-status").textContent=message;updateGlobal();};
function updateGlobal(){
 const pending=getPending(),banner=$id("ai-global-banner");
 if(!banner)return;
 const visible=!!(busy||pending||completed)&&window.studioActiveStep!=="ai";
 banner.hidden=!visible;
 $id("nav-ai-dot").hidden=!(busy||pending);
 $id("ai-global-label").textContent=busy?"Génération IA en cours":pending?"Génération à récupérer":"Clip IA enregistré";
 $id("ai-global-status").textContent=$id("ai-status").textContent;
}
window.refreshVideoAIStatus=updateGlobal;
window.videoAIWorking=()=>busy;
window.resetVideoAIProject=()=>{
 studioReference=null;
  if(busy)return;
  ++openEpoch;++imageEpoch;target=null;completed=false;clearImage();resetResult();
  status("Sélectionne une scène du projet.");
  if(window.studioActiveStep==="ai")window.selectVideoAIScene?.();else updateGlobal();
};
window.discardDeletedVideoJobs=(removed,retained)=>{
  // Never clear a pending request belonging to a remaining project.
  const sceneIds=new Set(removed.scenes.map(s=>s.id)),keep=new Set(retained.flatMap(p=>p.scenes.map(s=>s.id)));
  for(const key of drafts.keys()){try{if(JSON.parse(key)[0]===removed.id)drafts.delete(key);}catch{}}saveDrafts();
  try{for(let i=localStorage.length-1;i>=0;i--){
    const key=localStorage.key(i);if(!key?.startsWith("video-studio.ai-job.v1."))continue;
    const job=JSON.parse(localStorage.getItem(key)||"null");
    if(job&&(job.projectId===removed.id||!job.projectId&&sceneIds.has(job.sceneId)&&!keep.has(job.sceneId)))localStorage.removeItem(key);
  }}catch{}updateGlobal();
};
const currentScene=()=>scenes.find(s=>s.id===target?.id);
function pendingKey(){return "video-studio.ai-job.v1."+authClient?.currentUser?.uid;}
function getPending(){if(!authClient?.currentUser)return null;try{return JSON.parse(localStorage.getItem(pendingKey())||"null");}catch{return null;}}
function putPending(p){if(!authClient?.currentUser)throw Error("Session expirée.");if(p)localStorage.setItem(pendingKey(),JSON.stringify(p));else localStorage.removeItem(pendingKey());}
function allowedMP4(value,model){
 try{const u=new URL(value);return u.origin===HOSTS[model]&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/gradio_api\/file=\/tmp\/gradio\/[a-f0-9]{64}\/[a-zA-Z0-9_.-]+\.mp4$/.test(u.pathname)?u.href:null;}catch{return null;}
}
function script(src){return new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=()=>reject(Error("Connexion Firebase indisponible."));document.head.append(s);});}
async function initAuth(){
 if(authSetup)return authSetup;
 authSetup=(async()=>{
   if(!window.firebase)await script("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
   if(!window.firebase.auth)await script("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js");
   if(!firebase.apps.length)firebase.initializeApp(connectionConfig);
   authClient=firebase.auth();
   await new Promise(resolve=>{let settled=false;authClient.onAuthStateChanged(user=>{
     quotaExhausted=false;
     if(!settled){settled=true;resolve();}
     $id("ai-login").hidden=!!user;$id("ai-auth-status").textContent=user?"Compte AI Hub connecté.":"Connecte ton compte AI Hub directement ici.";
     $id("ai-password").value="";
     if(window.studioActiveStep==="ai"&&!busy){sync();void refreshQuota();}
   });});
 })().catch(e=>{authSetup=null;throw e;});
 return authSetup;
}
async function checkProtocol(){
 protocolReady=false;mediaDownload=false;diagnostics=false;studioMediaSupported=false;voiceProfilesSupported=false;availableModels=new Set(["ltx","wan"]);
 try{const r=await fetch(API+"/capabilities",{cache:"no-store"});const data=await r.json();protocolReady=r.ok&&data.protocol===2&&data.paid===false&&data.models?.includes("wan")&&data.models?.includes("ltx");mediaDownload=protocolReady&&data.mediaDownload===true;diagnostics=protocolReady&&data.diagnostics===true;if(protocolReady)availableModels=new Set(data.models);studioMediaSupported=protocolReady&&data.studioMedia===true;voiceProfilesSupported=studioMediaSupported&&data.studioVoiceProfiles===true;}catch{}
 for(const option of $id("ai-model").options)option.disabled=!availableModels.has(option.value);
 if(!protocolReady)throw Error("Le moteur vidéo Cloudflare n’est pas encore à jour ou ne répond pas.");
}
async function call(route,body){
 const user=authClient?.currentUser;if(!user)throw Error("Connecte ton compte AI Hub.");
 const r=await fetch(API+"/"+route,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+await user.getIdToken()},body:JSON.stringify(body)});
 if(!r.ok){const data=await r.json().catch(()=>({}));const err=Error(data.error||"HTTP "+r.status);err.httpStatus=r.status;err.providerStatus=data.provider_status;throw err;}
 return r;
}
window.videoStudioMediaScene=()=>currentScene();
window.videoStudioVoiceProfilesReady=()=>voiceProfilesSupported;
window.videoStudioMediaReady=()=>!!authClient?.currentUser&&studioMediaSupported;
window.videoStudioMediaBlocked=()=>busy||optimizing||!!getPending();
window.videoStudioMediaOwner=()=>authClient?.currentUser?.uid||"";
window.videoStudioMediaRequest=async(route,body)=>{
 if(!/^(?:stock\/(?:search|download)|voice\/(?:start|result|download))$/.test(route))throw Error("Route média inconnue.");
 await initAuth();const user=authClient?.currentUser;if(!user)throw Error("Connecte ton compte AI Hub dans cet onglet.");
 const r=await fetch(API.replace(/\/video$/,"/studio")+"/"+route,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+await user.getIdToken()},body:JSON.stringify(body)});
 if(!r.ok){const d=await r.json().catch(()=>({}));const error=Error(d.error||"HTTP "+r.status);error.httpStatus=r.status;error.code=d.code;throw error;}return r;
};
// Text-only suggestions use the existing confirmed Free Workers AI path, never a paid fallback.
window.videoStudioPlanRequest=async messages=>{
 await initAuth();const user=authClient?.currentUser;if(!user)throw Error("Connecte ton compte AI Hub.");
 const response=await fetch(API.replace(/\/api\/v1\/video$/,"/"),{
  method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+await user.getIdToken()},
  body:JSON.stringify({provider:"cloudflare",model:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",mode:"auto",stream:false,systemPrompt:messages[0].content,messages:[messages[1]]}),
  signal:AbortSignal.timeout?.(25000)
 });
 if(!response.ok||response.headers.get("X-AI-HUB-Provider")!=="cloudflare"||response.headers.get("X-AI-HUB-Fallback")!=="false")throw Error("Fournisseur texte gratuit non confirmé.");
 const data=await response.json();return data?.choices?.[0]?.message?.content;
};
window.refreshVideoAIControls=sync;
function showQuota(q){
 quotaExhausted=q.remaining===0;
 $id("ai-quota").textContent=q.remaining===null?"Sans compte Hugging Face : jusqu’à 120 s GPU/jour dans le pool partagé. Restant inconnu.":q.remaining+" / "+q.base+" secondes GPU restantes"+(q.resets_at?" · Renouvellement : "+new Date(q.resets_at).toLocaleString("fr-FR"):"")+".";
}
async function refreshQuota(){
 const epoch=++quotaEpoch;
 if(!authClient?.currentUser){$id("ai-quota").textContent="Connecte AI Hub pour actualiser le quota.";return;}
 try{if(!protocolReady)await checkProtocol();const q=await(await call("quota",{token:$id("ai-hf-token").value.trim()})).json();if(epoch===quotaEpoch)showQuota(q);}
 catch(e){if(epoch===quotaEpoch){quotaExhausted=false;$id("ai-quota").textContent="Quota non vérifié : "+e.message;}}
 finally{sync();}
}
function clearImage(){
 if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl="";imageBlob=null;$id("ai-image-preview").removeAttribute("src");$id("ai-image-preview").hidden=true;
}
function previewImage(blob){
 clearImage();imageBlob=blob;imageUrl=URL.createObjectURL(blob);$id("ai-image-preview").src=imageUrl;$id("ai-image-preview").hidden=false;
 $id("ai-image-status").textContent="Image sélectionnée. "+Math.round(blob.size/1024)+" Ko.";
}
async function chooseImage(){
 const epoch=++imageEpoch;clearImage();if(!imageModel($id("ai-model").value)){sync();return;}
 const scene=currentScene(),source=$id("ai-image-source").value;
 $id("ai-image-status").textContent="Chargement de l’image…";
 try{
   if(source==="reference"){
     if(!studioReference||studioReference.projectId!==projectId||studioReference.sceneId!==scene?.id)throw Error("Choisis une référence dans le module Google Flow.");
     if(epoch===imageEpoch)previewImage(studioReference.blob);
   }else if(source==="file"){
     const file=$id("ai-image").files[0];
     if(!file)throw Error("Choisis une image dans Photos ou Fichiers.");
     if(!file.size||file.size>30*1024*1024)throw Error("Image vide ou supérieure à 30 Mo.");
     if(epoch===imageEpoch)previewImage(file);
   }else{
     let blob=scene&&await readSceneMedia(scene,"image");
     if(!blob&&scene?.imageUrl){
       const url=safeHttps(scene.imageUrl);
       if(url){const r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"});if(r.ok)blob=await r.blob();}
     }
     if(!blob?.size)throw Error("Aucune illustration accessible. Choisis une image dans Photos ou Fichiers.");
     if(epoch===imageEpoch)previewImage(blob);
   }
 }catch(e){if(epoch===imageEpoch){$id("ai-image-status").textContent=e.message;if(source==="scene"){$id("ai-image-source").value="file";$id("ai-file-wrap").hidden=false;}}}
 finally{if(epoch===imageEpoch)sync();}
}
async function encodeImage(blob,details=false){
 if(!blob?.size||blob.size>30*1024*1024)throw Error("Choisis une image de moins de 30 Mo.");
 const url=URL.createObjectURL(blob);
 try{const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=()=>rej(Error("Cette image ne peut pas être décodée sur cet appareil. Essaie un JPEG ou PNG."));img.src=url;});
 const scale=Math.min(1,960/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=canvas.getContext("2d");ctx.fillStyle="#000";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 for(const quality of [.86,.7,.5]){const data=canvas.toDataURL("image/jpeg",quality).split(",")[1];if(data&&data.length<=800000)return details?{image:data,imageWidth:canvas.width,imageHeight:canvas.height}:data;}
 throw Error("Image trop volumineuse après compression.");
 }finally{URL.revokeObjectURL(url);}
}
function sync(){
 window.refreshCreativeFlowReference?.();
 const model=$id("ai-model").value,wan=imageModel(model),p=getPending(),connected=!!authClient?.currentUser;
 $id("ai-image-section").hidden=!wan;$id("ai-file-wrap").hidden=$id("ai-image-source").value!=="file";
 for(const id of ["ai-model","ai-image-source","ai-image","ai-prompt","ai-duration","ai-motion","ai-hf-token","ai-free"])$id(id).disabled=busy||!!p;
 $id("ai-hf-token").disabled=busy;$id("ai-free").disabled=busy;
 $id("ai-generate").disabled=busy||optimizing||window.studioProductionWorking?.()||window.studioQualityWorking?.()||window.studioStorylabWorking?.()||window.studioMediaWorking?.()||!!p||!connected||!protocolReady||quotaExhausted||!availableModels.has(model)||(wan&&!imageBlob);
 $id("ai-optimize").disabled=busy||optimizing||window.studioProductionWorking?.()||window.studioQualityWorking?.()||window.studioStorylabWorking?.()||window.studioMediaWorking?.()||!!p||!connected||!currentScene();
 $id("ai-optimize").textContent=optimizing?"Préparation en cours…":"Préparer la description avec l’IA";
 $id("ai-model-note").textContent=!["ltx","wan"].includes(model)?"Bêta : Space public, même quota GPU. Premier clip à valider."+(model==="ltx-distilled"?" Réservation GPU annoncée : 60 s.":model==="wan-fast"?" Réservation GPU annoncée : 60 à 75 s.":model==="ltx-optimized"?" Variante 384 × 672, réservation GPU estimée : 30 à 86 s.":"")+" Aucun basculement automatique.":"";
 durationNote();
 $id("ai-scene-select").disabled=busy||!!window.studioMediaWorking?.();$id("ai-quota-refresh").disabled=busy;$id("ai-diagnostic").disabled=busy||diagnosticBusy||!connected||!protocolReady||!diagnostics;renderLastAttempt();
 $id("ai-resume").textContent=p?.url?"Récupérer le MP4 (sans recalcul)":"Reprendre le suivi (sans recalcul)";$id("ai-resume").hidden=!p||busy;$id("ai-resume").disabled=!connected||!protocolReady||p?.sceneId!==target?.id||p?.sceneTitle!==target?.title||!!(p?.projectId&&p.projectId!==projectId);
 $id("ai-abandon").hidden=!p||busy;
 if(p&&!busy&&(p.sceneId!==target?.id||(p.projectId&&p.projectId!==projectId)))status("Une génération est en attente pour « "+p.sceneTitle+" ». Rouvre le projet et la scène d’origine pour la récupérer.");
 updateGlobal();window.refreshStudioMedia?.();window.refreshStudioProduction?.();window.refreshStudioMontage?.();window.refreshStorylabImage?.();
}
function diagnosticKey(){return "video-studio.ai-attempts.v1."+authClient?.currentUser?.uid;}
function attempts(){if(!authClient?.currentUser)return [];try{const a=JSON.parse(localStorage.getItem(diagnosticKey())||"[]");return Array.isArray(a)?a:[];}catch{return [];}}
function recordAttempt(record){
 if(!authClient?.currentUser)return;
 try{const entry={projectId,model:record.model,stage:record.stage,outcome:record.outcome,code:record.code||"",providerStatus:Number.isInteger(record.providerStatus)?record.providerStatus:null,at:new Date().toISOString()};
   localStorage.setItem(diagnosticKey(),JSON.stringify([entry,...attempts()].slice(0,20)));
 }catch{}renderLastAttempt();
}
const reasons={quota:"Quota GPU insuffisant",queue:"File saturée",rate:"Limitation de demandes",compute:"Erreur de calcul",unavailable:"Moteur indisponible",access:"Refus d’accès",input:"Entrée invalide",content:"Contenu refusé",unknown:"Cause non communiquée"};
const stages={connection:"Connexion",preparation:"Préparation",submit:"Envoi au générateur",result:"Calcul / résultat",download:"Récupération du MP4",done:"Enregistrement"};
function renderLastAttempt(){
 const row=attempts().find(a=>a&&a.projectId===projectId&&Object.hasOwn(names,a.model)&&Object.hasOwn(stages,a.stage)&&["Échec","Enregistré"].includes(a.outcome));
 $id("ai-last-attempt").textContent=row?"Dernier essai · "+names[row.model]+" · "+stages[row.stage]+" · "+row.outcome+(Object.hasOwn(reasons,row.code)?" · "+reasons[row.code]:"")+(row.providerStatus?" (HTTP "+row.providerStatus+")":"")+" · "+new Date(row.at).toLocaleString("fr-FR"):"Aucun essai enregistré par cette version pour ce projet.";
}
async function testEngine(){
 if(diagnosticBusy||busy||!authClient?.currentUser)return;
 diagnosticBusy=true;sync();const model=$id("ai-model").value;
 $id("ai-health").textContent=names[model]+" : contrôle de l’interface…";
 try{await checkProtocol();if(!diagnostics)throw Error("La route de diagnostic attend la mise à jour AI Hub.");
   const result=await(await call("diagnostic",{model,token:$id("ai-hf-token").value.trim()})).json();
   $id("ai-health").textContent=names[model]+" · "+window.VideoStatus.interfaceStatus(result);
 }catch(e){$id("ai-health").textContent="Contrôle impossible : "+e.message;}
 finally{diagnosticBusy=false;sync();}
}
function resetResult(){
 if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl="";const v=$id("ai-result");v.pause();v.removeAttribute("src");v.hidden=true;
 $id("ai-download").hidden=true;$id("ai-download").removeAttribute("href");$id("ai-download").removeAttribute("download");
}
async function receive(p,secret){
 const r=await call("result",{model:p.model,event_id:p.eventId,token:secret});
 if(!r.body)throw Error("Flux vidéo indisponible.");
 const reader=r.body.getReader(),decoder=new TextDecoder();let buffer="";
 const processBlock=block=>{
   const {event,data}=window.VideoStatus.parseBlock(block);
   if(event==="error"){
     if(authClient?.currentUser?.uid===p.owner)putPending(null);
     const failure=window.VideoStatus.classify(data),err=Error(failure.message+" Aucun nouveau calcul lancé.");
     err.failureCode=failure.code;throw err;
   }
   if(event==="complete"){
     const output=JSON.parse(data),url=allowedMP4((p.model==="wan-preview"?output?.[1]?.url:["ltx-distilled","wan-fast","ltx-optimized"].includes(p.model)?output?.[0]?.video?.url:output?.[0]?.url),p.model);
     if(!url)throw Error("Résultat reçu, mais aucun lien MP4 reconnu. Le suivi est conservé.");
     return url;
   }
   return null;
 };
 try{
   while(true){
     const {value,done}=await reader.read();
     buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
     if(buffer.length>500000)throw Error("Réponse trop grande.");
     let match;
     while((match=/\r?\n\r?\n/.exec(buffer))){
       const block=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);
       const url=processBlock(block);if(url)return url;
     }
     if(done){if(buffer.trim()){const url=processBlock(buffer);if(url)return url;}break;}
   }
   throw Error("Connexion interrompue. Récupère le résultat précédent sans relancer le calcul.");
 }finally{await reader.cancel().catch(()=>{});}
}
async function downloadAndAttach(p,url,secret){
 const safe=allowedMP4(url,p.model);if(!safe)throw Error("Lien vidéo non reconnu.");
 $id("ai-download").href=safe;$id("ai-download").hidden=false;
 status("Téléchargement et enregistrement dans la scène…");
 // The worker uses the same optional HF account as the original request.
 // Older deployments can still use the public direct link; no retry on 403.
 let r;
 if(mediaDownload)r=await call("download",{model:p.model,url:safe,token:secret});
 else{
   if(p.authenticated)throw Error("La récupération authentifiée attend la mise à jour AI Hub. Aucun calcul relancé.");
   r=await fetch(safe,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
   if(!r.ok){const error=Error((r.status===403?"Le générateur refuse l’accès au MP4 (HTTP 403).":r.status===404||r.status===410?"Le MP4 n’est plus disponible chez le générateur.":"Téléchargement impossible (HTTP "+r.status+").")+" Aucun nouveau calcul lancé.");error.httpStatus=r.status;throw error;}
 }
 const length=Number(r.headers.get("content-length"));if(length>25*1024*1024)throw Error("Clip trop volumineux.");
 const data=await r.blob();if(!data.size||data.size>25*1024*1024||!data.type.startsWith("video/mp4"))throw Error("Le fichier reçu n’est pas un MP4 valide.");
 const head=new Uint8Array(await data.slice(0,12).arrayBuffer());if(head.length<12||String.fromCharCode(...head.slice(4,8))!=="ftyp")throw Error("Le fournisseur n’a pas renvoyé un fichier MP4 valide.");
 const blob=new Blob([data],{type:"video/mp4"});
 const scene=currentScene();
 if(!scene||(p.projectId&&p.projectId!==projectId)||scene.id!==p.sceneId||scene.title!==p.sceneTitle||authClient?.currentUser?.uid!==p.owner)throw Error("La scène ou le compte a changé. Télécharge le clip manuellement.");
 if((scene.clipKey??null)!==p.oldClipKey||(scene.clipUrl??null)!==p.oldClipUrl)throw Error("Le clip de cette scène a changé. Télécharge le nouveau clip manuellement.");
 if(editorBusy()||playing)throw Error("Clip prêt à l’enregistrement. Termine l’édition ou arrête la lecture, puis récupère le résultat.");
 await attachGeneratedClip(scene.id,blob,{preserveSelection:window.studioActiveStep!=="ai"});putPending(null);completed=true;
 resetResult();resultUrl=URL.createObjectURL(blob);$id("ai-result").src=resultUrl;$id("ai-result").hidden=false;$id("ai-download").href=resultUrl;$id("ai-download").download="scene-"+scene.id+".mp4";$id("ai-download").hidden=false;
 status("Clip ajouté à la scène et enregistré localement. Durée de la scène et voix conservées.");
}
async function generate(resume){
 if(busy||optimizing||window.studioMediaWorking?.()||editorBusy()||!authClient?.currentUser)return;
 busy=true;completed=false;sync();const secret=$id("ai-hf-token").value.trim(),owner=authClient.currentUser.uid;let stage="connection",attemptModel=$id("ai-model").value;
 try{
  await checkProtocol();let p=getPending();
  if(resume){
    if(p?.model)attemptModel=p.model;
    if(!p||(p.projectId&&p.projectId!==projectId)||p.sceneId!==target?.id||p.sceneTitle!==target?.title||p.owner!==owner)throw Error("Ouvre la scène d’origine.");
    if(p.authenticated!==!!secret)throw Error("Utilise le même mode de connexion Hugging Face.");
  }else{
    stage="preparation";if(quotaExhausted)throw Error("Quota GPU confirmé à zéro : actualise le quota après renouvellement.");
    if(p)throw Error("Une génération est déjà en attente.");
    const scene=currentScene();if(!scene)throw Error("La scène n’existe plus.");
    if((scene.hasClip||scene.clipUrl)&&!confirm("Remplacer le clip de cette scène après réussite ?"))return;
    if(secret&&!$id("ai-free").checked)throw Error("Confirme ton compte Hugging Face gratuit.");
    const model=$id("ai-model").value,prompt=addMotion($id("ai-prompt").value,$id("ai-motion").value);if(!availableModels.has(model))throw Error("Le moteur bêta n’est pas encore disponible.");if(!prompt)throw Error("Décris la vidéo.");
    status("Préparation du clip…");const imageData=imageModel(model)?await encodeImage(imageBlob,model==="wan-fast"):undefined;const image=model==="wan-fast"?imageData?.image:imageData;
    p={owner,projectId,sceneId:scene.id,sceneTitle:scene.title,model,authenticated:!!secret,oldClipKey:scene.clipKey??null,oldClipUrl:scene.clipUrl??null};
    // Save a pending marker BEFORE submission. A lost response must not trigger another GPU job.
    putPending({...p,uncertain:true});stage="submit";status("Envoi au générateur "+names[model]+"…");
    let started;
    try{started=await(await call("start",{model,prompt,image,...(model==="wan-fast"?{imageWidth:imageData?.imageWidth,imageHeight:imageData?.imageHeight}:{}),duration:Number($id("ai-duration").value),format:"portrait",token:secret,freeConfirmed:$id("ai-free").checked})).json();}
    catch(error){if([400,401,403,413,429].includes(error.httpStatus)&&authClient.currentUser?.uid===owner)putPending(null);throw error;}
    if(started.model!==model||! /^[a-f0-9]{32}$/i.test(started.event_id||""))throw Error("Identifiant ou moteur non confirmé. Ne relance pas immédiatement.");
    if(authClient?.currentUser?.uid!==owner)throw Error("Session modifiée.");p={...p,eventId:started.event_id};putPending(p);showQuota(started.quota);
  }
  stage="result";if(!p.url){if(!p.eventId)throw Error("La demande précédente n’a pas renvoyé d’identifiant. Abandonne le suivi seulement après avoir vérifié le quota.");status(names[p.model]+" : génération en cours. Tu peux changer d’étape en laissant Video Studio ouvert.");p.url=await receive(p,secret);if(authClient?.currentUser?.uid!==owner)throw Error("Session modifiée.");putPending(p);}
  stage="download";await downloadAndAttach(p,p.url,secret);
  recordAttempt({model:attemptModel,stage:"done",outcome:"Enregistré"});
 }catch(e){
  if(e.providerStatus===403||e.httpStatus===403||e.httpStatus===410||e.httpStatus===404)$id("ai-download").hidden=true;
  const provider=Number.isInteger(e.providerStatus)?e.providerStatus:null;
  if(authClient?.currentUser?.uid===owner)recordAttempt({model:attemptModel,stage,outcome:"Échec",code:e.failureCode,providerStatus:provider});
  status((names[attemptModel]||"Moteur")+" · "+stages[stage]+" : "+e.message+(provider?" (HTTP fournisseur "+provider+")":"")+(getPending()?.url?" Le suivi et le clip précédent restent conservés.":" Le clip précédent reste intact."));
 }
 finally{busy=false;sync();void refreshQuota();}
}
async function optimizePrompt(){
 const scene=currentScene(),user=authClient?.currentUser;
 if(!scene||!user||busy||optimizing||window.studioProductionWorking?.()||window.studioQualityWorking?.()||window.studioStorylabWorking?.()||window.studioMediaWorking?.()||getPending())return;
 const key=draftKey(),epoch=++promptEpoch,initial=$id("ai-prompt").value,model=$id("ai-model").value;
 const unchanged=()=>epoch===promptEpoch&&target?.projectId===projectId&&key===draftKey()&&authClient?.currentUser?.uid===user.uid&&$id("ai-prompt").value===initial;
 optimizing=true;sync();$id("ai-prompt-status").textContent="Préparation de la description en français…";
 try{
   const messages=buildMessages({topic:projectSnapshot().topic,scene,prompt:initial,seconds:$id("ai-duration").value,movement:$id("ai-motion").value,model});
   // This explicit provider can only run when AI Hub's Free confirmation flag is set.
   // No automatic fallback or GPU generation; never transmit the image.
   const response=await fetch(API.replace(/\/api\/v1\/video$/,"/"),{
     method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+await user.getIdToken()},
     body:JSON.stringify({provider:"cloudflare",model:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",mode:"auto",stream:false,systemPrompt:messages[0].content,messages:[messages[1]]}),
     signal:AbortSignal.timeout?.(25000)
   });
   if(!response.ok)throw Error("Le fournisseur texte gratuit est momentanément indisponible.");
   const data=await response.json();
   if(response.headers.get("X-AI-HUB-Provider")!=="cloudflare"||response.headers.get("X-AI-HUB-Fallback")!=="false")throw Error("Fournisseur gratuit non confirmé.");
   const suggestion=accept(data?.choices?.[0]?.message?.content);
   if(unchanged()){$id("ai-prompt").value=suggestion;rememberDraft();$id("ai-prompt-status").textContent="Description proposée par l’IA gratuite. Relis-la ou modifie-la avant de générer.";}
 }catch(e){if(unchanged())$id("ai-prompt-status").textContent="Description précédente conservée. "+(e.name==="TimeoutError"?"Délai dépassé.":e.message)+" Tu peux continuer manuellement.";}
 finally{optimizing=false;sync();}
}
$id("ai-optimize").onclick=()=>void optimizePrompt();
$id("ai-prompt").oninput=()=>{++promptEpoch;rememberDraft();$id("ai-prompt-status").textContent="Description modifiable. Aucun calcul vidéo lancé.";};
$id("ai-motion").onchange=()=>{++promptEpoch;rememberDraft();$id("ai-prompt-status").textContent="Mouvement sélectionné. Prépare la description si nécessaire.";};
$id("ai-duration").onchange=()=>{++promptEpoch;rememberDraft();durationNote();};
form.addEventListener("submit",e=>{e.preventDefault();void generate(false);});
$id("ai-resume").onclick=()=>generate(true);
$id("ai-abandon").onclick=()=>{if(confirm("Abandonner le suivi local ? Cela n’annule pas une génération déjà lancée.")){putPending(null);status("Suivi abandonné.");sync();}};
$id("ai-model").onchange=()=>{++promptEpoch;const saved=drafts.get(draftKey());if(saved&&currentScene())restoreDraft(currentScene());else rememberDraft();$id("ai-prompt-status").textContent="Description modifiable. Aucun calcul vidéo lancé.";sync();void chooseImage();};
$id("ai-image-source").onchange=()=>chooseImage();
$id("ai-image").onchange=()=>chooseImage();
$id("ai-hf-token").oninput=()=>{quotaEpoch++;quotaExhausted=false;sync();$id("ai-quota").textContent="Actualise le quota après avoir saisi le jeton.";};
$id("ai-quota-refresh").onclick=refreshQuota;
$id("ai-diagnostic").onclick=testEngine;
$id("ai-login").addEventListener("submit",async e=>{e.preventDefault();try{await initAuth();await authClient.signInWithEmailAndPassword($id("ai-email").value.trim(),$id("ai-password").value);}catch{$id("ai-auth-status").textContent="Connexion impossible. Vérifie ton adresse et ton mot de passe AI Hub.";}finally{$id("ai-password").value="";}});
function refreshScenes(){
 const select=$id("ai-scene-select"),old=select.value;
 select.replaceChildren(...scenes.map((scene,i)=>{const option=document.createElement("option");option.value=scene.id;option.textContent=(i+1)+". "+scene.title+(scene.hasClip||scene.clipUrl?" (clip présent)":"");return option;}));
 if(scenes.some(s=>s.id===old))select.value=old;
}
async function selectTarget(id,{force=false}={}){
 refreshScenes();
 if(busy||window.studioMediaWorking?.()){if(target)$id("ai-scene-select").value=target.id;sync();return;}
 const scene=scenes.find(s=>s.id===id)||selectedCard();if(!scene)return;
 $id("ai-scene-select").value=scene.id;
 if(target?.projectId===projectId&&target?.id===scene.id&&target.title===scene.title&&!force){sync();if(!authClient||!protocolReady){try{await initAuth();await checkProtocol();void refreshQuota();}catch(e){status(e.message);}}return;}
 target={id:scene.id,title:scene.title,projectId};window.updateNativePlanPrompt?.(scene);++promptEpoch;
 const epoch=++openEpoch;completed=false;resetResult();clearImage();$id("ai-scene-title").textContent=scene.title;
 $id("ai-model").value=scene.imageUrl||scene.imageKey?"wan":"ltx";restoreDraft(scene);$id("ai-prompt-status").textContent="Une description modifiable, sans lancer de vidéo. Le texte de la scène est transmis à AI Hub.";$id("ai-image-source").value="scene";$id("ai-image").value="";status("Prêt.");sync();
 try{if($id("ai-model").value==="ltx"&&await readSceneMedia(scene,"image")&&epoch===openEpoch&&$id("ai-model").value==="ltx"&&!drafts.has(draftKey())){$id("ai-model").value="wan";restoreDraft(scene);}}catch{}
 if(epoch!==openEpoch)return;sync();void chooseImage();
 try{
   await initAuth();if(!protocolReady)await checkProtocol();
   if(epoch!==openEpoch)return;
   const pending=getPending();
   if(pending?.sceneId===scene.id&&(!pending.projectId||pending.projectId===projectId)){$id("ai-model").value=pending.model;status(pending.url?"Clip prêt à enregistrer. Récupère le résultat précédent.":"Une génération précédente est en attente. Récupère-la sans relancer le GPU.");sync();}
   else if(pending){status("Une génération est en attente pour la scène « "+pending.sceneTitle+" ». Rouvre le projet et sélectionne-la pour récupérer le clip.");}
   sync();void refreshQuota();
 }catch(e){if(epoch===openEpoch){status(e.message);sync();}}
}
window.prepareStudioWanImage=(blob,destination)=>{
 const s=currentScene();if(busy||optimizing||getPending()||editorBusy()||window.studioMediaWorking?.())throw Error("Termine le traitement en cours.");
 if(!s||destination?.projectId!==projectId||destination?.sceneId!==s.id||!(blob instanceof Blob)||!blob.size||blob.size>8*1024*1024)throw Error("Référence ou scène non valide.");
 studioReference={projectId,sceneId:s.id,blob};++imageEpoch;++promptEpoch;
 $id("media-tab-ai").click();$id("ai-model").value="wan";$id("ai-image-source").value="reference";$id("ai-image").value="";
 restoreDraft(s);if(!$id("ai-prompt").value.trim()||/^scène \d+$/i.test($id("ai-prompt").value.trim()))$id("ai-prompt").value="Animer naturellement le sujet et le décor visibles dans l’image.";
 previewImage(blob);rememberDraft();sync();$id("ai-form").scrollIntoView?.({block:"start"});status("Référence chargée dans Wan. Vérifie le quota et lance la génération manuellement.");
};
window.selectVideoAIScene=function(id){if(busy||window.studioMediaWorking?.()){updateGlobal();return;}const pending=getPending();const choice=id||target?.id||pending?.sceneId||selectedCard()?.id;void selectTarget(choice);};
window.openVideoAI=function(id){if(editorBusy())return;window.goStudioStep?.("ai",{sceneId:id});window.showStudioGeneration?.("video");if(busy)status("Une génération est déjà en cours. Tu peux suivre son résultat ici.");};
$id("ai-scene-select").onchange=()=>selectTarget($id("ai-scene-select").value);
window.addEventListener("online",()=>{if(window.studioActiveStep==="ai"&&!busy)void refreshQuota();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){updateGlobal();if(window.studioActiveStep==="ai"&&!busy)sync();}});
if(window.studioActiveStep==="ai")window.selectVideoAIScene();
})();

