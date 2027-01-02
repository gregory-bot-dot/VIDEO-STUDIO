/* Reuse Storylab's existing local transfer. No auto-generation or extra quota. */
(function(root,factory){
 const H=factory();if(typeof module==="object"&&module.exports){module.exports=H;return;}
 const $=id=>document.getElementById(id);
 if(!$("storylab-image-card"))return;
 const KEY="video-studio.storylab-image-target.v1",URL_STORYLAB="https://gregory-bot-dot.github.io/mon-site/";
 let request=null,record=null,choices=[],blob=null,previewUrl="",working=false,epoch=0;
 try{request=H.request(JSON.parse(localStorage.getItem(KEY)||"null"));}catch{}
 const current=()=>root.videoStudioMediaScene?.()||selectedCard();
 const status=m=>$("storylab-image-status").textContent=m;
 const busy=()=>working||editorBusy()||root.videoAIWorking?.()||root.studioMediaWorking?.()||root.videoStudioMediaBlocked?.();
 const target=()=>H.target(request,projectSnapshot());
 const launchStatus=m=>$("storylab-image-launch-status").textContent=m;
 root.studioStorylabWorking=()=>working;
 function clearPreview(){
  epoch++;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl="";blob=null;$("storylab-image-preview").hidden=true;$("storylab-image-preview").removeAttribute("src");$("storylab-image-use").disabled=true;
 }
 function refresh(){
  const s=current(),p=projectSnapshot(),prompt=H.prompt(s,p.topic,p.format);
  if($("storylab-image-prompt").value!==prompt)$("storylab-image-prompt").value=prompt;
  const blocked=!!busy();
  $("storylab-image-open").disabled=blocked||!s;$("storylab-image-existing").disabled=blocked||!s;
  $("storylab-image-return").hidden=!request;
  if(request){
   const t=target();$("storylab-target").textContent=t?"Destination : "+(p.title||"Projet sans titre")+" · "+t.title:"Le projet de destination n’est pas ouvert. Rouvre-le dans Mes projets ou annule.";
   $("storylab-image-select").disabled=blocked||!t||!choices.length;$("storylab-image-use").disabled=blocked||!t||!blob;
   $("storylab-image-cancel").disabled=working;
  }
 }
 root.refreshStorylabImage=refresh;
 function setWorking(v){working=v;controls();root.refreshVideoAIControls?.();root.refreshStudioProduction?.();refresh();}
 function saveTarget(s){
  if(!s||busy())throw Error("Termine le traitement en cours.");
  // A transfer never replaces a different project or an implicitly selected scene.
  const next={projectId,sceneId:s.id};localStorage.setItem(KEY,JSON.stringify(next));request=next;clearPreview();record=null;choices=[];refresh();
 }
 function removeTarget(){
  request=null;record=null;choices=[];clearPreview();try{localStorage.removeItem(KEY);}catch{}refresh();
 }
 async function pick(){
  clearPreview();const ticket=epoch,choice=choices.find(x=>x.index===Number($("storylab-image-select").value));
  if(!choice||!target())return;
  try{
   const candidate=H.image(choice.scene.image);if(!candidate)throw Error("Format image indisponible.");
   const u=URL.createObjectURL(candidate);previewUrl=u;
   const img=new Image();
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(Error("Image illisible.")),5000);
    function finish(e){clearTimeout(timer);img.onload=img.onerror=null;e?reject(e):resolve();}
    img.onload=()=>finish();img.onerror=()=>finish(Error("Image illisible."));img.src=u;
   });
   if(ticket!==epoch)return;
   blob=candidate;const preview=$("storylab-image-preview");preview.src=u;preview.hidden=false;status("Vérifie l’image avant de l’associer à la scène. Les autres médias restent inchangés.");
  }catch(e){if(ticket===epoch){clearPreview();status(e.message);}}
  finally{refresh();}
 }
 async function inspect(){
  if(!request||working)return;clearPreview();record=null;choices=[];$("storylab-image-select").replaceChildren();
  try{
   if(!target())throw Error("Ouvre d’abord le projet de destination.");
   const destination=request;
   const received=verifyTransfer(await handoff("get"),readHandoffId());
   if(request!==destination||!target())return;
   record=received;choices=received.scenes.map((scene,index)=>({scene,index})).filter(x=>H.canUse(x.scene.image));
   if(!choices.length)throw Error("Aucune image locale lisible dans ce dossier. Dans Storylab, vérifie les images puis renvoie le dossier.");
   for(const c of choices){const option=document.createElement("option");option.value=String(c.index);option.textContent=(c.index+1)+". "+String(c.scene.title||"Plan").slice(0,100);$("storylab-image-select").append(option);}
   $("storylab-image-select").value=String(choices[0].index);await pick();
  }catch(e){status(e.message);}
  finally{refresh();}
 }
 $("storylab-image-select").onchange=()=>void pick();
 $("storylab-image-cancel").onclick=()=>{if(!working){removeTarget();status("Import individuel annulé. Le dossier Storylab reste disponible.");}};
 $("storylab-image-existing").onclick=()=>{try{saveTarget(current());root.openStudioLibrary?.("import");void inspect();}catch(e){launchStatus(e.message);}};
 $("storylab-image-open").onclick=async()=>{
  if(busy())return;
  try{
   const s=current();saveTarget(s);const destination=request;
   const prompt=$("storylab-image-prompt").value;
   try{await navigator.clipboard.writeText(prompt);}
   catch{
    const textarea=$("storylab-image-prompt");textarea.focus();textarea.select();
    if(!document.execCommand?.("copy")){launchStatus("Copie manuellement la description sélectionnée, puis ouvre Storylab avec le lien.");return;}
   }
   if(request!==destination||!target()){launchStatus("La scène de destination a changé. Recommence.");return;}
   location.assign(URL_STORYLAB);
  }catch(e){launchStatus("Impossible de préparer le transfert : "+e.message);}
 };
 $("storylab-image-link").onclick=e=>{try{saveTarget(current());}catch(err){e.preventDefault();launchStatus(err.message);}};
 $("storylab-image-use").onclick=async()=>{
  if(busy()||!target()||!blob||!record)return;
  const t=target(),destination=request,file=blob,recordId=record.id;
  if(!confirm("Associer cette illustration à « "+t.title+" » ? "+(t.hasImage||t.imageKey||t.imageUrl?"Elle remplacera l’illustration actuelle. ":"")+"Le clip et la voix resteront intacts."))return;
  const key=crypto.randomUUID()+":image";let staged=false,committed=false;
  setWorking(true);stopPlayback();
  try{
   // Verify the exact transfer before using its materialized image; never consume the dossier.
   if((await handoff("get"))?.id!==recordId)throw Error("Le dossier a changé. Actualise les images.");
   if(request!==destination||target()!==t)throw Error("La scène de destination a changé.");
   await imageDb("put",key,file);staged=true;
   const index=scenes.findIndex(s=>s===t);if(request!==destination||target()!==t||index<0)throw Error("La scène de destination a changé.");
   scenes[index]={...t,imageKey:key,imageUrl:"",hasImage:true};
   try{persist();committed=true;}catch(e){scenes[index]=t;throw e;}
   removeTarget();if(readHandoffId())history.replaceState(null,"",location.pathname+location.search);
   await renderScenes();root.goStudioStep?.("edit");void selectScene(index);
   status("Illustration ajoutée. Le dossier Storylab et les autres scènes restent intacts.");
  }catch(e){if(staged&&!committed)await removeStagedMedia([key]);status(committed?"Illustration enregistrée. Actualise Video Studio.":"Import impossible : "+e.message+" Les médias précédents sont conservés.");}
  finally{setWorking(false);}
 };
 $("refresh-storylab").addEventListener("click",()=>void inspect());
 root.addEventListener("pagehide",clearPreview);
 root.addEventListener("pageshow",e=>{if(e.persisted&&request)void inspect();});
 refresh();if(request)void inspect();
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 const MAX=25*1024*1024,TYPE=/^image\/(png|jpeg|webp|gif|avif|bmp|heic|heif)$/i;
 function request(v){return typeof v?.projectId==="string"&&v.projectId&&typeof v.sceneId==="string"&&v.sceneId?{projectId:v.projectId,sceneId:v.sceneId}:null;}
 function target(r,p){return r&&p.id===r.projectId?p.scenes.find(s=>s.id===r.sceneId)||null:null;}
 function canUse(v){return !!(v&&TYPE.test(v.type)&&((v instanceof Blob&&v.size>0&&v.size<=MAX)||(v.encoding==="angus.media-bytes.v1"&&v.bytes instanceof ArrayBuffer&&v.bytes.byteLength>0&&v.bytes.byteLength<=MAX)));}
 function image(v){return canUse(v)?v instanceof Blob?v:new Blob([v.bytes],{type:v.type}):null;}
 function prompt(s,topic,format){
  if(!s)return "";
  return ["Illustration de scène : "+String(s.visual||s.title||topic||"").trim(),s.camera?"Cadrage : "+s.camera:"",s.location?"Lieu : "+s.location:"","Format "+(["9:16","16:9","1:1"].includes(format)?format:"9:16")+", sans texte incrusté."].filter(Boolean).join(" ").slice(0,1600);
 }
 return {request,target,canUse,image,prompt};
});

