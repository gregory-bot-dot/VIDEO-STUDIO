/* One optional project-wide visual reference, stored locally. No network calls. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
if(!$("project-reference-panel"))return;
let busy=false,lastSignature="",previewUrl="",epoch=0;
const labels={style:"Style artistique",object:"Objet",character:"Personnage ou animal"};
const status=t=>{$("project-ref-status").textContent=t;};
window.studioReferenceWorking=()=>busy;
function blocked(){return busy||editorBusy()||window.videoAIWorking?.()||window.studioMediaWorking?.();}
function clearPreview(){
 if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl="";
 for(const id of ["project-ref-preview","native-project-ref-preview"]){$(id).removeAttribute("src");$(id).hidden=true;}
}
async function refresh(force=false){
 const ref=projectSnapshot().reference,signature=JSON.stringify([projectId,ref]),same=signature===lastSignature;
 if(same&&!force)return;
 lastSignature=signature;const seq=++epoch;
 clearPreview();
 $("project-ref-remove").hidden=!ref;$("native-project-reference").hidden=!ref;$("creative-flow-ref-project").hidden=!ref;
 if(!ref){status("La photo reste sur cet appareil jusqu’à une génération avec Agnes.");return;}
 if(!same)$("native-project-ref-use").checked=true;
 $("project-ref-mode").value=ref.mode;$("project-reference-panel").open=true;
 $("native-project-ref-label").textContent=labels[ref.mode]+" · envoyée à Agnes seulement quand tu génères.";
 status(labels[ref.mode]+" · "+ref.name);
 try{
  const blob=await imageDb("get",ref.key);
  if(seq!==epoch)return;
  if(!blob)throw Error("La photo est introuvable. Importe-la de nouveau.");
  previewUrl=URL.createObjectURL(blob);
  for(const id of ["project-ref-preview","native-project-ref-preview"]){$(id).src=previewUrl;$(id).hidden=false;}
 }catch(e){if(seq===epoch)status(e.message);}
}
window.refreshStudioReference=refresh;
function setBusy(value){busy=value;for(const id of ["project-ref-file","project-ref-mode","project-ref-remove"])$(id).disabled=value;}
$("project-ref-file").onchange=async()=>{
 const file=$("project-ref-file").files[0];$("project-ref-file").value="";if(!file||blocked())return;
 const target=projectId,old=projectReference,mode=$("project-ref-mode").value;let key="",committed=false;
 setBusy(true);status("Enregistrement de la photo…");
 try{
  const blob=await window.validateStudioReferenceImage(file);
  key="project-ref:"+crypto.randomUUID();await imageDb("put",key,blob);
  if(target!==projectId)throw Error("Le projet a changé.");
  projectReference={key,mode,name:file.name||"Photo de référence"};
  try{persist();committed=true;}catch(e){projectReference=old;throw e;}
  if(old?.key&&old.key!==key)await imageDb("delete",old.key).catch(()=>{});
  await refresh(true);
 }catch(e){if(key&&!committed)await imageDb("delete",key).catch(()=>{});status("Photo non enregistrée : "+e.message);}
 finally{setBusy(false);}
};
$("project-ref-mode").onchange=()=>{
 if(blocked()||!projectReference)return;
 const old=projectReference;projectReference={...old,mode:$("project-ref-mode").value};
 try{persist();void refresh();}catch(e){projectReference=old;$("project-ref-mode").value=old.mode;status(e.message);}
};
$("project-ref-remove").onclick=async()=>{
 if(blocked()||!projectReference)return;
 const old=projectReference;setBusy(true);
 try{projectReference=null;try{persist();}catch(e){projectReference=old;throw e;}await imageDb("delete",old.key).catch(()=>{});await refresh(true);}
 catch(e){status(e.message);}finally{setBusy(false);}
};
$("native-project-ref-edit").onclick=()=>{window.goStudioStep?.("storyboard");$("project-reference-panel").open=true;$("project-reference-panel").scrollIntoView?.({block:"start"});};
window.readStudioProjectReference=async({ignoreSelection=false}={})=>{
 const ref=projectSnapshot().reference;if(!ref||(!ignoreSelection&&!$("native-project-ref-use").checked))return null;
 const target=projectId,blob=await imageDb("get",ref.key);
 if(projectId!==target||projectSnapshot().reference?.key!==ref.key)throw Error("La photo de référence a changé.");
 if(!blob)throw Error("Photo de référence introuvable. Réimporte-la ou désactive son utilisation.");
 return {mode:ref.mode,blob:await window.validateStudioReferenceImage(blob)};
};
void refresh();
})();
