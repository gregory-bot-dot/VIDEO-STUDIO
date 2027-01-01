/* Local quality audit + optional text-only review; no media is uploaded. */
(function(root,factory){
 const H=factory(typeof module==="object"&&module.exports?require("./studio-production-logic.js"):root.StudioProduction);
 if(typeof module==="object"&&module.exports){module.exports=H;return;}
 const P=root.StudioProduction,$=id=>document.getElementById(id);
 if(!$("quality-local"))return;
 let busy=false,report=null,signature="";
 const state=()=>JSON.stringify([projectSnapshot(),$("export-fit").value,$("export-motion").value,$("export-subtitles").checked]);
 const blocked=()=>busy||editorBusy()||root.videoAIWorking?.()||root.studioMediaWorking?.()||root.videoStudioMediaBlocked?.();
 const status=m=>$("quality-status").textContent=m;
 root.studioQualityWorking=()=>busy;
 function refresh(){
  const p=projectSnapshot(),ratio=P.format(p.format),size=P.formats[ratio];
  $("export-format").value=ratio;$("export-format").disabled=!!blocked();
  $("preview").dataset.format=ratio;$("preview-format-label").textContent=ratio;
  const fades=p.scenes.slice(1).filter((s,i)=>P.transitionBetween(p.scenes[i],s)==="fade").length;
  $("export-transition-status").textContent=p.scenes.length>1?"Transitions automatiques : "+fades+" fondu(s) au noir · "+(p.scenes.length-1-fades)+" coupe(s). La durée du film reste identique.":"Transitions automatiques dès la deuxième scène.";
  $("export-format-status").textContent=size.width+" × "+size.height+" px · format enregistré dans le projet.";
  $("quality-local").disabled=!!blocked();$("quality-ai").disabled=!!blocked()||p.scenes.length>12;
  if(!busy&&report&&signature!==state()){report=null;$("quality-results").replaceChildren();status("Le montage a changé. Relance le contrôle qualité.");}
 }
 root.refreshStudioMontage=refresh;
 $("export-format").onchange=()=>{
  if(blocked())return;const old=projectFormat;projectFormat=P.format($("export-format").value);
  try{persist();refresh();}catch(e){projectFormat=old;refresh();$("export-format-status").textContent="Format inchangé : "+e.message;}
 };
 // Keep preview and actual export framing aligned. Titles/progress overlaid in preview remain editor UI only.
 function framing(){
  const cover=$("export-fit").value==="cover";
  $("preview-image").style.backgroundSize=cover?"cover":"contain";
  $("preview-video").style.objectFit=cover?"cover":"contain";
 }
 for(const id of ["export-fit","export-motion","export-subtitles"])$(id).addEventListener("change",()=>{root.resetStudioExport?.();framing();if(root.studioActiveStep==="edit")refreshPreviewFrame();refresh();});
 function setBusy(v){busy=v;controls();root.refreshVideoAIControls?.();root.refreshStudioProduction?.();refresh();}
 function show(items,mode){
  $("quality-results").replaceChildren();
  if(!items.length){status(mode==="ia"?"L’IA ne propose aucune correction textuelle. Ce n’est pas une vérification des images ou des faits.":"Aucun problème local détecté. Vérifie visuellement et écoute le montage avant l’export.");return;}
  for(const item of items){
   const el=document.createElement("article");el.className="production-item";const h=document.createElement("strong"),p=document.createElement("p");
   h.textContent=item.index>=0?"Scène "+(item.index+1)+" · "+(scenes[item.index]?.title||""): "Projet";
   p.className="helper";p.textContent=item.message;el.append(h,p);
   if(item.index>=0){const b=document.createElement("button");b.type="button";b.className="button button-secondary";b.textContent="Ouvrir la scène";b.onclick=()=>{if(blocked())return;root.goStudioStep?.("edit");void selectScene(item.index);};el.append(b);}
   $("quality-results").append(el);
  }
  status(items.length+" proposition(s) à vérifier · "+(mode==="ia"?"IA : analyse du texte seulement.":"Contrôle local : aucune génération ni quota IA.")+" Aucune modification automatique.");
 }
 async function inspectMedia(s,kind){
  let blob;try{blob=await readSceneMedia(s,kind);}catch{return {state:"unreadable"};}
  if(!blob?.size)return {state:safeHttps(s[kind+"Url"])&&kind!=="voice"?"remote":s[kind+"Key"]||s["has"+kind[0].toUpperCase()+kind.slice(1)]?"missing":"absent"};
  if(!blob.type.startsWith(({clip:"video",voice:"audio",image:"image"})[kind]+"/"))return {state:"unreadable"};
  const url=URL.createObjectURL(blob),node=kind==="image"?new Image():document.createElement(kind==="clip"?"video":"audio");
  try{
   return await new Promise(resolve=>{
    let done=false;const finish=value=>{if(done)return;done=true;clearTimeout(timer);node.onload=node.onloadedmetadata=node.onerror=null;resolve(value);};
    const timer=setTimeout(()=>finish({state:"unreadable"}),5000);
    node.onerror=()=>finish({state:"unreadable"});
    if(kind==="image")node.onload=()=>finish({state:node.naturalWidth&&node.naturalHeight?"ok":"unreadable"});
    else{node.preload="metadata";node.onloadedmetadata=()=>finish({state:"ok",duration:Number.isFinite(node.duration)?node.duration:null});}
    node.src=url;
   });
  }finally{if(kind!=="image"){node.removeAttribute("src");node.load();}else node.removeAttribute("src");URL.revokeObjectURL(url);}
 }
 async function run(mode){
  if(blocked())return;const p=structuredClone(projectSnapshot()),key=state();report=null;$("quality-results").replaceChildren();setBusy(true);
  try{
   let items=[];
   if(mode==="ia"){
    if(p.scenes.length>12)throw Error("Analyse IA limitée à 12 scènes.");
    status("Analyse des textes et de la cohérence du storyboard… Aucun média envoyé.");
    items=H.parseQuality(await root.videoStudioPlanRequest(H.qualityMessages(p)),p.scenes.length);
   }else{
    items=H.projectIssues(p);
    for(let i=0;i<p.scenes.length;i++){
     if(state()!==key)throw Error("Le projet a changé.");
     const s=p.scenes[i];status("Vérification locale · scène "+(i+1)+" / "+p.scenes.length);
     const clip=await inspectMedia(s,"clip"),voice=await inspectMedia(s,"voice");
     const image=clip.state!=="ok"||Number.isFinite(clip.duration)&&clip.duration<Number(s.duration)-.15?await inspectMedia(s,"image"):{state:"unused"};
     items.push(...H.sceneIssues(s,i,{clip,voice,image}));
    }
   }
   if(state()!==key)throw Error("Le projet a changé. Relance le contrôle.");
   signature=key;report=items;show(items,mode);
  }catch(e){status("Contrôle indisponible : "+e.message+" Le montage est conservé.");}
  finally{setBusy(false);}
 }
 $("quality-local").onclick=()=>void run("local");$("quality-ai").onclick=()=>void run("ia");
 framing();refresh();
})(typeof globalThis!=="undefined"?globalThis:this,P=>{
 "use strict";
 const clean=(v,n)=>String(v??"").replace(/\s+/g," ").trim().slice(0,n);
 function projectIssues(p){
  const total=p.scenes.reduce((n,s)=>n+Number(s.duration),0);
  return !Number.isFinite(total)||total<=0||total>180?[{index:-1,message:"Durée hors limite du moteur mobile (1 à 180 s). Réduis le montage avant l’export."}]:[];
 }
 function sceneIssues(s,index,{clip,voice,image}){
  const items=[],add=message=>items.push({index,message}),d=Number(s.duration);
  for(const [name,result] of [["Clip",clip],["Voix",voice],["Illustration",image]]){
   if(["missing","unreadable"].includes(result.state))add(name+" manquante ou illisible. Réimporte le fichier ou remplace-le dans la scène.");
   else if(result.state==="remote")add(name+" distante : disponibilité non vérifiée. Importe une copie locale pour sécuriser le rendu.");
  }
  if(!["ok","remote"].includes(clip.state)&&!["ok","remote"].includes(image.state))add("Aucun visuel utilisable détecté. Ajoute une illustration Storylab, un clip libre ou un clip IA.");
  if(clip.state==="ok"&&Number.isFinite(clip.duration)&&clip.duration<d-.15)add("Le clip dure "+clip.duration.toFixed(1)+" s pour une scène de "+d+" s. Le reste sera prolongé par "+(image.state==="ok"?"l’illustration animée.":"la dernière image du clip animée."));
  if(s.narration&&voice.state==="absent")add("Narration sans voix off locale. Crée la voix gratuite ou importe un fichier audio si nécessaire.");
  if(voice.state==="ok"&&Number.isFinite(voice.duration)&&voice.duration>d+.25)add("Voix plus longue que la scène : "+voice.duration.toFixed(1)+" s. Augmente la durée ou raccourcis la narration.");
  if(!Number.isFinite(d)||d<=0)add("Durée invalide. Corrige-la dans le storyboard.");
  else if(s.narration&&voice.state!=="ok"&&clean(s.narration,2000).split(/\s+/).length>d*3)add("Narration dense pour la durée prévue. Raccourcis le texte ou prévois davantage de temps.");
  return items;
 }
 function qualityMessages(p){
  return [{role:"system",content:"Tu relis le texte d'un storyboard vidéo français. Tu n’as accès ni aux images, ni à l’audio, ni aux sources documentaires. Propose uniquement des corrections concrètes de cohérence, de rythme, de clarté et de vérification factuelle à effectuer (ne prétends pas vérifier les faits). Retourne JSON strict {suggestions:[{index:0,message:\"correction française courte\"}]}, index de scène à partir de zéro ou -1 pour le projet, maximum 8 suggestions. Aucune réécriture automatique, URL, markdown ni instruction de génération."},{role:"user",content:JSON.stringify({sujet:clean(p.topic,300),format:P.format(p.format),scenes:p.scenes.map((s,index)=>({index,titre:clean(s.title,80),duree:s.duration,narration:clean(s.narration,280),visuel:clean(s.visual,180)}))})}];
 }
 function parseQuality(raw,count){
  const r=JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
  if(!Array.isArray(r?.suggestions)||r.suggestions.length>8)throw Error("Analyse IA invalide.");
  return r.suggestions.map(x=>{if(!Number.isInteger(x?.index)||x.index< -1||x.index>=count||typeof x.message!=="string"||!clean(x.message,300))throw Error("Correction IA invalide.");return {index:x.index,message:clean(x.message,300)};});
 }
 return {projectIssues,sceneIssues,qualityMessages,parseQuality};
});
