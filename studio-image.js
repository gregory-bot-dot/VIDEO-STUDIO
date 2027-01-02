/* Native image workshop: direct Agnes by default, optional explicit Storylab proxy. */
(function(root,factory){
 const H=factory();if(typeof module==="object"&&module.exports){module.exports=H;return;}
 const $=id=>document.getElementById(id);if(!$("native-image-panel"))return;
 const API="https://storylab-api.pasquet-gregory.workers.dev/agnes/images/generations";
 const DIRECT="https://apihub.agnes-ai.com/v1/images/generations";
 const AUTH="https://gregory-bot-dot.github.io/mon-site/firebase-auth.js";
 const PAUSE="storylab_agnes_retry_at_v1",STUDIO_KEY="studio_creatif_agnes_key_v1";
 let gallery=[],galleryUrls=[],busy=false,committing=false,loading=false,result=null,previewUrl="",memoryPause=0;
 const status=t=>{$("native-image-status").textContent=t;};
 const user=()=>root.storylabAuth?.getCurrentUser?.()||null;
 const direct=()=>$("native-image-transport").value!=="worker";
 const localStudioKey=()=>{try{const k=localStorage.getItem(STUDIO_KEY);return H.validKey(k)?k:"";}catch{return "";}};
 const directKey=()=>{const entered=$("native-image-key").value.trim();if(entered)return H.validKey(entered)?entered:"";const own=localStudioKey();if(own)return own;try{return H.savedKey(localStorage.getItem("storylab_keys"));}catch{return "";}};
 const selected=()=>root.videoStudioMediaScene?.()||selectedCard();
 const blocked=()=>editorBusy()||root.videoAIWorking?.()||root.studioMediaWorking?.()||root.videoStudioMediaBlocked?.()||root.studioStorylabWorking?.();
 const pauseUntil=()=>{try{return Math.max(memoryPause,H.validTime(localStorage.getItem(PAUSE)));}catch{return memoryPause;}};
 function pause(seconds){memoryPause=Math.max(pauseUntil(),Date.now()+seconds*1000);try{localStorage.setItem(PAUSE,String(memoryPause));}catch{}}
 function cooldownText(){const seconds=Math.ceil((pauseUntil()-Date.now())/1000);return seconds>0?"Agnes en pause : "+Math.ceil(seconds/60)+" min environ. Aucun essai automatique.":"";}
 function refresh(){
  const u=user(),cooldown=cooldownText(),isDirect=direct(),key=isDirect?directKey():"";
  $("native-image-direct").hidden=!isDirect;$("native-image-worker").hidden=isDirect;
  $("native-image-key-status").textContent=key?($("native-image-key").value.trim()?"Clé saisie pour cette session.":localStudioKey()?"Clé Studio enregistrée sur cet appareil.":"Clé Storylab trouvée sur cet appareil."):"Aucune clé valide : saisis ta clé Agnes ou configure-la dans Storylab.";
  $("native-image-auth-status").textContent=loading?"Chargement de la connexion Storylab…":u?"Compte Storylab connecté.":root.storylabAuth?"Compte Storylab non connecté.":"Connexion Storylab non chargée.";
  const connect=$("native-image-connect");connect.disabled=isDirect||loading||busy||committing||!!u;
  connect.textContent=u?"Google Storylab connecté":root.storylabAuth?"Se connecter avec Google":"Charger la connexion Google";
  $("native-image-generate").disabled=busy||committing||(isDirect?!key:!u)||!$("native-image-free").checked||!!cooldown;
  for(const id of ["native-project-ref-use","native-project-ref-edit","native-image-count","native-image-transport","native-image-key","native-image-mode","native-image-style","native-image-ratio","native-image-prompt","native-image-prepare","native-image-file","native-image-free"])$(id).disabled=busy||committing;
  $("native-image-key-save").disabled=busy||committing||!H.validKey($("native-image-key").value.trim());
  $("native-image-key-forget").disabled=busy||committing||!localStudioKey();
  $("native-image-flow").disabled=busy||committing||!result?.blob;
  $("native-image-fetch").disabled=busy||committing;
  $("native-image-use").disabled=busy||committing||!result?.blob||!result?.target;
  if(cooldown&&!busy&&!committing&&!result)status(cooldown);
  if(!busy&&!committing&&(isDirect?!key:!u))$("native-image-settings").open=true;
  const count=H.imageCount($("native-image-count").value);$("native-image-generate").textContent=count===1?"Générer une image":"Générer "+count+" images";
  if(document.createElement)for(const button of $("native-image-gallery").querySelectorAll?.("button")||[])button.disabled=busy||committing;
 }
 root.studioImageWorking=()=>busy||committing;
 function syncCommit(v){committing=v;controls();root.refreshVideoAIControls?.();root.refreshStudioProduction?.();refresh();}
 function clear(){
  result=null;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl="";
  $("native-image-preview").removeAttribute("src");$("native-image-preview").hidden=true;
  $("native-image-download").removeAttribute("href");$("native-image-download").hidden=true;
  $("native-image-remote").removeAttribute("href");$("native-image-remote").hidden=true;
  $("native-image-fetch").hidden=true;$("native-image-output").hidden=true;refresh();
 }
 function renderGallery(){
  const host=$("native-image-gallery");if(!host?.replaceChildren||!document.createElement)return;
  for(const url of galleryUrls)URL.revokeObjectURL(url);galleryUrls=[];host.replaceChildren();host.hidden=gallery.length<2;
  gallery.forEach((record,index)=>{const b=document.createElement("button");b.type="button";b.className="image-choice";b.disabled=busy||committing;b.setAttribute("aria-label","Choisir image "+(index+1));b.setAttribute("aria-pressed",String(record===result));
   if(record.blob){const url=URL.createObjectURL(record.blob);galleryUrls.push(url);const img=document.createElement("img");img.src=url;img.alt="";b.append(img);}
   const label=document.createElement("span");label.textContent="Image "+(index+1);b.append(label);b.onclick=()=>{if(busy||committing)return;present(record);renderGallery();};host.append(b);
  });
 }
 function clearGallery(){gallery=[];renderGallery();clear();}
 root.validateStudioReferenceImage=async file=>readable(await H.file(file));
 function capture(){
  if($("native-image-mode").value==="standalone")return {target:null,label:"Image indépendante"};
  const s=selected(),p=projectSnapshot();if(!s)throw Error("Sélectionne d'abord une scène.");
  return {target:{projectId:p.id,sceneId:s.id},label:(p.title||"Projet sans titre")+" · "+s.title};
 }
 function same(t){return H.sameTarget(t,projectId,selected()?.id);}
 async function readable(blob){
  const u=URL.createObjectURL(blob);
  try{await new Promise((resolve,reject)=>{
   const image=new Image();let done=false;const timer=setTimeout(()=>finish(Error("Image illisible.")),10000);
   function finish(error){if(done)return;done=true;clearTimeout(timer);image.onload=image.onerror=null;error?reject(error):resolve();}
   image.onload=()=>{const w=image.naturalWidth,h=image.naturalHeight;finish(w>0&&h>0&&w*h<=40000000?null:Error("Dimensions image incompatibles."));};
   image.onerror=()=>finish(Error("Image illisible."));image.src=u;
  });return blob;}finally{URL.revokeObjectURL(u);}
 }
 function present(record){
  clear();result=record;
  $("native-image-output").hidden=false;$("native-image-target").textContent="Destination : "+record.label;
  if(record.blob){
   previewUrl=URL.createObjectURL(record.blob);$("native-image-preview").src=previewUrl;$("native-image-preview").hidden=false;
   const d=$("native-image-download");d.href=previewUrl;d.download="studio-image."+H.extension(record.blob.type);d.hidden=false;
  }else if(record.url){
   $("native-image-remote").href=record.url;$("native-image-remote").hidden=false;$("native-image-fetch").hidden=false;
  }
  refresh();
 }
 async function loadConnection(){
  if(direct()||loading||busy||committing)return;
  if(root.storylabAuth){try{await root.storylabAuth.signIn();status("Connexion Storylab vérifiée. Confirme ton forfait gratuit.");}catch{status("Connexion Google non terminée. Réessaie manuellement.");}finally{refresh();}return;}
  loading=true;refresh();
  try{await import(AUTH);if(!root.storylabAuth)throw Error("Connexion indisponible");status("Connexion chargée. Si nécessaire, clique à nouveau pour te connecter avec Google.");}
  catch{status("Impossible de charger la connexion Storylab. Ouvre Storylab pour vérifier ton compte.");}
  finally{loading=false;refresh();}
 }
 $("native-image-connect").onclick=()=>void loadConnection();
 root.addEventListener("storylab-auth-state",()=>{if((result?.owner&&result.owner!==user()?.uid)||gallery.some(r=>r.owner&&r.owner!==user()?.uid)){clearGallery();status("Le compte Storylab a changé. L’aperçu précédent a été retiré.");}refresh();});
 root.addEventListener("storage",e=>{if(e.key==="storylab_keys"||e.key===STUDIO_KEY)$("native-image-free").checked=false;if(e.key===PAUSE||e.key==="storylab_keys"||e.key===STUDIO_KEY)refresh();});
 $("native-image-free").onchange=refresh;
 $("native-image-count").onchange=refresh;
 $("native-image-key").oninput=()=>{$("native-image-free").checked=false;refresh();};
 $("native-image-key-save").onclick=()=>{
  const key=$("native-image-key").value.trim();if(busy||committing||!H.validKey(key))return;
  try{localStorage.setItem(STUDIO_KEY,key);if(localStudioKey()!==key)throw Error();$("native-image-key").value="";status("Clé enregistrée sur cet appareil.");}
  catch{status("Le navigateur n’a pas autorisé l’enregistrement de la clé. Elle reste disponible dans cette page.");}refresh();
 };
 $("native-image-key-forget").onclick=()=>{if(busy||committing)return;try{localStorage.removeItem(STUDIO_KEY);$("native-image-key").value="";$("native-image-free").checked=false;status("Clé Studio oubliée. La clé Storylab reste inchangée.");}catch{status("Impossible d’effacer la clé enregistrée.");}refresh();};
 root.getStudioImageReference=()=>{if(!result?.blob||(result.owner&&user()?.uid!==result.owner))return null;return {blob:result.blob,label:result.label,description:result.description||""};};
 $("native-image-flow").onclick=()=>{const item=root.getStudioImageReference();if(item)void root.useStudioImageInFlow?.(item);};
 $("native-image-transport").onchange=()=>{$("native-image-free").checked=false;status(direct()?"Connexion directe sélectionnée.":"Mode serveur choisi manuellement.");refresh();};
 $("native-image-mode").onchange=()=>{const independent=$("native-image-mode").value==="standalone";status(independent?"Image indépendante : écris une description, puis télécharge le résultat.":"La prochaine génération sera liée à la scène sélectionnée.");};
 root.updateNativePlanPrompt=s=>{if(busy||committing)return;try{$("native-image-prompt").value=H.scenePrompt(s,projectSnapshot(),root.StudioProduction?.currentFlowPlan(s)?.shots[0]);$("native-image-ratio").value=H.ratio(projectSnapshot().format);$("native-image-mode").value="scene";}catch{$("native-image-prompt").value="";}};
 $("native-image-prepare").onclick=()=>{
  if(busy||committing)return;
  const s=selected(),p=projectSnapshot();if(!s)return status("Sélectionne d'abord une scène.");
  try{$("native-image-prompt").value=H.scenePrompt(s,p,root.StudioProduction?.currentFlowPlan(s)?.shots[0]);$("native-image-ratio").value=H.ratio(p.format);$("native-image-mode").value="scene";status("Description prête. Modifie-la si nécessaire.");}
  catch(e){status(e.message);}
 };
 $("native-image-generate").onclick=async()=>{
  if(busy||committing||blocked())return status("Termine le traitement en cours.");
  if(cooldownText())return status(cooldownText());
  if(!$("native-image-free").checked)return status("Confirme que tes clés Agnes ne peuvent entraîner aucune facturation.");
  const isDirect=direct(),u=isDirect?null:user(),key=isDirect?directKey():"";if(isDirect&&!key)return status("Configure ta clé Agnes.");if(!isDirect&&!u)return status("Connecte ton compte Storylab.");
  let target,payload;
  try{target=capture();payload=H.payload($("native-image-prompt").value,$("native-image-style").value,$("native-image-ratio").value);}
  catch(e){return status(e.message);}
  const count=H.imageCount($("native-image-count").value);let completed=0;
  busy=true;refresh();
  try{
   const ref=await root.readStudioProjectReference?.();
   if(ref){if(!isDirect)throw Error("Pour utiliser une photo de référence, choisis la connexion directe Agnes dans les réglages.");const raw=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("Photo illisible."));reader.readAsDataURL(ref.blob);});payload=H.payload($("native-image-prompt").value,$("native-image-style").value,$("native-image-ratio").value,{mode:ref.mode,data:raw});}
   const token=isDirect?key:await u.getIdToken(true);
   for(let i=0;i<count;i++){
   if(!isDirect&&user()?.uid!==u.uid)throw Error("Compte modifié.");
   status("Génération "+(i+1)+" / "+count+" avec Agnes…");
   if(cooldownText())throw Error(cooldownText());
   if(!$("native-image-free").checked)throw Error("Forfait gratuit non confirmé.");
   const response=await fetch(isDirect?DIRECT:API,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(payload),mode:"cors",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:"no-store"});
   const kind=response.headers.get("X-Storylab-Agnes-Kind")||"";
   if(response.status===429||kind==="cloudflare_1015"||kind==="agnes_quota_reported"){
    let data={};try{data=await response.json();}catch{}
    pause(H.retrySecondsFor(isDirect,response.headers.get("Retry-After"),data.retryAfter??data.retry_after));throw Error(cooldownText());
   }
   if(!response.ok){
    if(isDirect){let raw="";try{raw=await response.text();}catch{}if(/\b1015\b|rate.limit|quota.{0,30}(?:exceeded|exhausted)/i.test(raw)){pause(H.retrySecondsFor(true,response.headers.get("Retry-After")));throw Error(cooldownText());}}
    throw Error(!isDirect&&response.status===404?"Aucune clé serveur disponible. Configure Agnes dans Storylab.":"Agnes indisponible (HTTP "+response.status+"). Aucun nouvel essai automatique.");
   }
   const raw=await response.text();if(raw.length>H.MAX_ENCODED+10000)throw Error("Réponse image trop volumineuse.");
   let data;try{data=JSON.parse(raw);}catch{throw Error("Réponse Agnes non exploitable.");}const item=data?.data?.[0];
   if(!isDirect&&user()?.uid!==u.uid)throw Error("Compte modifié : résultat non conservé.");
   if(item?.b64_json){
    const blob=await readable(H.decode(item.b64_json));if(!isDirect&&user()?.uid!==u.uid)throw Error("Compte modifié.");const record={...target,owner:u?.uid||null,description:payload.prompt,blob};if(!completed)gallery=[];gallery.push(record);present(record);completed++;renderGallery();
   }else if(item?.url){
    const url=H.safeURL(item.url);const record={...target,owner:u?.uid||null,description:payload.prompt,url};if(!completed)gallery=[];gallery.push(record);present(record);completed++;renderGallery();
   }else throw Error("Aucune image exploitable dans la réponse.");
   }
   status(completed+" / "+count+" image(s) prête(s). Choisis, télécharge ou associe une image.");
  }catch(e){status(completed+" / "+count+" image(s) générée(s). "+e.message+" Aucun nouvel essai automatique. Les aperçus disponibles sont conservés.");}
  finally{busy=false;refresh();renderGallery();}
 };
 $("native-image-fetch").onclick=async()=>{
  if(busy||committing||!result?.url)return;
  const record=result;if(record.owner&&user()?.uid!==record.owner)return clear();
  busy=true;refresh();status("Récupération du fichier existant, sans génération…");
  try{
   const r=await fetch(record.url,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store"});
   if(!r.ok||Number(r.headers.get("Content-Length"))>H.MAX_BYTES)throw Error("Téléchargement indisponible ou trop volumineux.");
   const blob=await readable(await H.file(await r.blob()));if(result!==record||(record.owner&&user()?.uid!==record.owner))throw Error("Résultat modifié.");
   const recovered={...record,blob};gallery=gallery.map(r=>r===record?recovered:r);present(recovered);renderGallery();status("Image récupérée.");
  }catch{status("Récupération directe impossible. Ouvre le lien, télécharge l’image puis importe-la depuis Fichiers. Aucun nouvel essai IA.");}
  finally{busy=false;refresh();}
 };
 $("native-image-file").onchange=async()=>{
  if(busy||committing)return;
  const file=$("native-image-file").files[0];$("native-image-file").value="";if(!file)return;
  let dest;try{dest=capture();}catch(e){return status(e.message);}
  busy=true;refresh();try{const blob=await readable(await H.file(file));gallery=[];present({...dest,blob});renderGallery();status("Image locale prête, sans appel IA.");}
  catch(e){status("Image non importée : "+e.message);}finally{busy=false;refresh();}
 };
 $("native-image-use").onclick=async()=>{
  const record=result;if(busy||committing||blocked()||!record?.blob||!record.target)return;
  if(record.owner&&user()?.uid!==record.owner){clear();return status("Compte modifié.");}
  if(!same(record.target))return status("Reviens au projet et à la scène d’origine pour associer cette image.");
  const old=selected();
  if((old.hasImage||old.imageKey||old.imageUrl)&&!confirm("Remplacer l’illustration actuelle ? Le clip et la narration restent intacts."))return;
  const key=crypto.randomUUID()+":image";let staged=false,committed=false;
  syncCommit(true);stopPlayback();
  try{
   await imageDb("put",key,record.blob);staged=true;
   const i=scenes.findIndex(s=>s===old);
   if(i<0||!same(record.target)||result!==record||(record.owner&&user()?.uid!==record.owner))throw Error("Destination modifiée.");
   scenes[i]={...old,imageKey:key,imageUrl:"",hasImage:true};
   try{persist();committed=true;}catch(e){scenes[i]=old;throw e;}
   try{await renderScenes();}catch{}
   status("Illustration associée à la scène. Les autres médias restent intacts.");
  }catch(e){if(staged&&!committed)await removeStagedMedia([key]);status("Association impossible : "+e.message);}
  finally{syncCommit(false);}
 };
 root.addEventListener("pageshow",refresh);
 setInterval(()=>{if($("native-image-panel").open)refresh();},15000);
 refresh();
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 const MAX_BYTES=8*1024*1024,MAX_ENCODED=Math.ceil(MAX_BYTES/3)*4;
 const RATIOS=["9:16","16:9","1:1"];
 const STYLES={realistic:"Rendu cinématographique réaliste, éclairage naturel.",documentary:"Style documentaire, éléments visuels précis et lisibles.",animation:"Illustration originale, animation stylisée, formes et couleurs cohérentes.",fantasy:"Univers fantastique original, ambiance immersive.",free:""};
 const clean=(v,n)=>typeof v==="string"?v.replace(/\s+/g," ").trim().slice(0,n):"";
 function imageCount(v){const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=10?n:1;}
 function ratio(v){return RATIOS.includes(v)?v:"9:16";}
 function scenePrompt(s,p,firstShot){const visual=clean(s?.visual,950)||clean(s?.title,180);if(!visual||/^scène \d+$/i.test(visual))throw Error("Ajoute une description à la scène ou saisis un prompt libre.");return [firstShot?.visual?"Image unique, première image du clip : "+clean(firstShot.visual,235)+". Cadrage : "+clean(firstShot.camera,75):"Sujet : "+visual,firstShot?.visual?"Contexte de la scène : "+visual:"",clean(p?.topic,220)?"Contexte : "+clean(p.topic,220):"",!firstShot?.visual&&clean(s?.camera,150)?"Cadrage : "+clean(s.camera,150):""].filter(Boolean).join(". ").slice(0,1600);}
 const referenceDirections={style:"Reproduire uniquement la direction artistique de l’image de référence (technique, couleurs, textures et lumière), pas son sujet ni sa composition.",object:"Si l’objet de référence intervient dans le plan, conserver précisément sa forme, ses proportions, ses couleurs et ses détails distinctifs. Modifier seulement le contexte et le cadrage.",character:"Si la personne ou l’animal de référence apparaît dans le plan, conserver son apparence reconnaissable, ses traits, ses proportions et ses marques distinctives. Adapter la pose, l’expression, le décor et l’éclairage au scénario."};
 function payload(prompt,style,format,reference){const text=clean(prompt,1600);if(!text||!Object.hasOwn(STYLES,style)||!RATIOS.includes(format))throw Error("Description ou paramètres invalides.");
  if(reference&&(!Object.hasOwn(referenceDirections,reference.mode)||typeof reference.data!=="string"||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(reference.data)||reference.data.length>MAX_ENCODED+100))throw Error("Photo de référence invalide.");
  return {model:"agnes-image-2.5-flash",prompt:[text,reference?.mode==="style"?"":STYLES[style],reference&&referenceDirections[reference.mode],"Sans texte incrusté ni logo."].filter(Boolean).join(" "),size:"1K",ratio:format,extra_body:{response_format:"b64_json"},...(reference?{image:reference.data}:{})};}

 function validTime(v){const x=Number(v);return Number.isFinite(x)&&x>0?x:0;}
 function retrySeconds(...hints){const now=Date.now();return Math.max(30,...hints.map(v=>{if(v===null||v===undefined||v==="")return 0;const n=Number(v);if(Number.isFinite(n))return Math.max(0,Math.ceil(n));const d=Date.parse(v);return Number.isFinite(d)?Math.max(0,Math.ceil((d-now)/1000)):0;}));}
 function validKey(k){return typeof k==="string"&&/^sk-[A-Za-z0-9._~+\/=:-]{1,497}$/.test(k);}
 function savedKey(raw){try{const keys=JSON.parse(raw||"[]");return Array.isArray(keys)&&validKey(keys[0])?keys[0]:"";}catch{return "";}}
 function retrySecondsFor(isDirect,...hints){const hasHint=hints.some(v=>v!=null&&v!==""&&(Number(v)>0||(!Number.isFinite(Number(v))&&Date.parse(v)>Date.now())));return isDirect&&!hasHint?900:retrySeconds(...hints);}
 function sameTarget(t,p,s){return !!(t&&typeof t.projectId==="string"&&typeof t.sceneId==="string"&&t.projectId===p&&t.sceneId===s);}
 function mime(a){if(a.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v))return"image/png";if(a.length>=3&&a[0]===255&&a[1]===216&&a[2]===255)return"image/jpeg";if(a.length>=12&&String.fromCharCode(...a.slice(0,4))==="RIFF"&&String.fromCharCode(...a.slice(8,12))==="WEBP")return"image/webp";throw Error("Format image non reconnu (PNG, JPEG ou WebP requis).");}
 function decode(value){if(typeof value!=="string"||!value.length||value.length>MAX_ENCODED||!(/^[A-Za-z0-9+/]+={0,2}$/).test(value))throw Error("Données image invalides.");const raw=atob(value);if(!raw.length||raw.length>MAX_BYTES)throw Error("Image trop volumineuse.");const a=Uint8Array.from(raw,c=>c.charCodeAt(0));return new Blob([a],{type:mime(a)});}
 async function file(blob){if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_BYTES)throw Error("Fichier vide ou supérieur à 8 Mio.");const a=new Uint8Array(await blob.slice(0,12).arrayBuffer());return new Blob([blob],{type:mime(a)});}
 function safeURL(value){const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||/^[\d.]+$/.test(u.hostname)||/\.(?:local|localhost|internal|test|invalid)$/i.test(u.hostname))throw Error("Lien image non autorisé.");return u.href;}
 function extension(t){return t==="image/jpeg"?"jpg":t==="image/webp"?"webp":"png";}
 return {imageCount,MAX_BYTES,MAX_ENCODED,ratio,scenePrompt,payload,validTime,retrySeconds,retrySecondsFor,validKey,savedKey,sameTarget,mime,decode,file,safeURL,extension};
});

