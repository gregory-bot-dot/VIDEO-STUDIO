/* Studio créatif: local ideas and assisted Google Flow; never calls a Flow API. */
(function(root,factory){
 const H=factory();if(typeof module==="object"&&module.exports){module.exports=H;return;}
 const $=id=>document.getElementById(id);
 if(!$("creative-title"))return;
 let recentIdeas=[],ideaBusy=false,scenarioBusy=false,scenarioDraft=null,scenarioAnchor=null,flowBusy=false,flowTarget=null,reference=null,referenceUrl="",refBusy=false,refEpoch=0;
 const referenceKey="video-studio.flow-reference.v1";
 const flowKey="video-studio.flow-draft.v1";
 const ideaStatus=t=>{$("creative-ideas-status").textContent=t;};
 const flowStatus=t=>{$("creative-flow-status").textContent=t;};
 const blocked=()=>editorBusy()||root.videoAIWorking?.()||root.studioMediaWorking?.()||root.videoStudioMediaBlocked?.()||root.studioStorylabWorking?.();
 function showIdeas(){const panel=$("creative-ideas");panel.hidden=false;$("creative-ideas-open").setAttribute("aria-expanded","true");}
 function renderIdeas(rows){
  const list=$("creative-ideas-list");list.replaceChildren();
  for(const item of rows){
   const card=document.createElement("article");card.className="creative-idea";
   const title=document.createElement("strong");title.textContent=(item.category?item.category+" · ":"")+item.title;
   const desc=document.createElement("p");desc.textContent=item.description;
   const use=document.createElement("button");use.type="button";use.className="button button-secondary";use.textContent="Choisir cette idée";
   use.onclick=async()=>{if(blocked()){ideaStatus("Termine le traitement en cours.");return;}
    use.disabled=true;
    try{const p={...blankProject(),title:item.title,topic:(item.category?item.category+" : ":"")+item.description,autoTitle:false};
     if(await changeProject(p,"Projet créé depuis l’atelier d’idées.")){root.goStudioStep?.("storyboard");$("creative-ideas").hidden=true;$("creative-ideas-open").setAttribute("aria-expanded","false");ideaStatus("Idée sélectionnée.");const b=$("production-story");$("production-count").value=$("creative-plan-count").value;if(!b.disabled)b.click();}
     else ideaStatus("Le projet n’a pas été créé. Vérifie le message de la bibliothèque.");
    }finally{use.disabled=false;}
   };
   card.append(title,desc,use);list.append(card);
  }
 }
 $("creative-ideas-open").onclick=()=>{const p=$("creative-ideas");if(!p.hidden){p.hidden=true;$("creative-ideas-open").setAttribute("aria-expanded","false");}else{showIdeas();if(!$("creative-ideas-list").children.length&&!ideaBusy)void $("creative-ai").onclick();}};
 $("creative-local").onclick=()=>{renderIdeas(H.localIdeas("mixed",recentIdeas.length));recentIdeas.push("local");ideaStatus("Suggestions locales, sans appel IA.");};
 $("creative-theme").onchange=()=>{};
 $("creative-plan-count").onchange=()=>{$("production-count").value=$("creative-plan-count").value;};
 $("creative-ai").onclick=async()=>{
  if(ideaBusy||scenarioBusy||blocked())return;
  ideaBusy=true;refreshScenarios();$("creative-connect").hidden=true;$("creative-ai").disabled=$("creative-local").disabled=true;
  ideaStatus("Recherche de cinq idées variées…");
  try{const raw=await root.videoStudioPlanRequest(H.ideaMessages("mixed",recentIdeas));const rows=H.parseIdeas(raw,5);renderIdeas(rows);recentIdeas.push(...rows.map(x=>x.title));ideaStatus("Choisis une idée pour commencer.");}
  catch(e){$("creative-connect").hidden=!/connecte/i.test(e.message);renderIdeas(H.localIdeas("mixed",recentIdeas.length));recentIdeas.push("local");root.studioAngusText?.reportOutputError?.();ideaStatus("ANGUS n’a pas pu générer de nouvelles idées. Voici cinq idées de secours. Tu peux réessayer.");}
  finally{ideaBusy=false;refreshScenarios();$("creative-ai").disabled=$("creative-local").disabled=false;$("creative-ai").textContent="Générer d’autres propositions";}
 };
 $("creative-connect").onclick=()=>root.studioAngusText?.openConnection();
 const scenarioStatus=t=>{$("creative-scenario-status").textContent=t;};
 const scenarioInput=()=>({id:projectId,idea:$("project-topic").value.trim()});
 function sameScenarioInput(input){const current=scenarioInput();return !!input&&input.id===current.id&&input.idea===current.idea;}
 function startStoryboard(){
  root.goStudioStep?.("storyboard");
  $("production-count").value=$("creative-plan-count").value;
  const b=$("production-story");if($("project-topic").value.trim()&&!b.disabled)b.click();
 }
 function refreshScenarios(){
  const p=projectSnapshot(),eligible=root.StudioProduction?.canPropose(p);
  if(scenarioAnchor&&!sameScenarioInput(scenarioAnchor)){
    scenarioDraft=null;scenarioAnchor=null;$("creative-scenario-list").replaceChildren();$("creative-scenario-panel").hidden=true;scenarioStatus("");
  }
  $("creative-board").textContent=eligible?(scenarioDraft||p.scenario?"Proposer d’autres scénarios":"Proposer 3 scénarios"):p.topic.trim()?"Continuer le storyboard":"Proposer 3 scénarios";
  $("creative-board").disabled=scenarioBusy||ideaBusy||(!p.topic.trim());
  $("creative-scenario-selected").hidden=!p.scenario;
  $("creative-scenario-selected-title").textContent=p.scenario?p.scenario.approach+" · "+p.scenario.title:"";
  $("creative-scenario-selected-synopsis").textContent=p.scenario?.synopsis||"";
  $("creative-scenario-continue").hidden=!p.scenario||!eligible;
  $("creative-scenario-continue").disabled=scenarioBusy;
  $("creative-scenario-direct").hidden=!eligible||!!p.scenario;
 }
 root.refreshStudioScenarios=refreshScenarios;
 root.studioScenarioWorking=()=>scenarioBusy;
 function renderScenarios(rows,input){
  const list=$("creative-scenario-list");list.replaceChildren();
  for(const item of rows){
   const card=document.createElement("article");card.className="creative-idea scenario-card";
   const h=document.createElement("strong");h.textContent=item.approach+" · "+item.title;
   const body=document.createElement("p");body.textContent=item.synopsis;
   const style=document.createElement("p");style.className="scenario-style";style.textContent="Direction visuelle : "+item.visualStyle;
   const choose=document.createElement("button");choose.type="button";choose.className="button button-secondary";choose.textContent="Choisir ce scénario";
   choose.onclick=()=>{
    if(blocked()||!sameScenarioInput(input)||!root.StudioProduction.canPropose(projectSnapshot())){scenarioStatus("Le projet a changé. Propose de nouveaux scénarios.");return;}
    try{saveStudioScenario({...item,idea:input.idea});$("creative-scenario-panel").hidden=true;scenarioDraft=null;list.replaceChildren();refreshScenarios();startStoryboard();}
    catch(e){scenarioStatus(e.message);}
   };
   card.append(h,body,style,choose);list.append(card);
  }
 }
 $("creative-board").onclick=async()=>{
  if(ideaBusy||scenarioBusy||blocked())return;
  const input=scenarioInput();if(!input.idea)return;
  if(!root.StudioProduction.canPropose(projectSnapshot())){root.goStudioStep?.("storyboard");return;}
  scenarioBusy=true;scenarioAnchor=input;controls();refreshScenarios();
  $("creative-scenario-panel").hidden=false;$("creative-scenario-list").replaceChildren();scenarioStatus("ANGUS prépare trois versions de ton histoire…");
  try{
   const rows=H.parseScenarios(await root.videoStudioPlanRequest(H.scenarioMessages(input.idea,scenarioDraft?.rows||(projectSnapshot().scenario?[projectSnapshot().scenario]:[]))));
   if(!sameScenarioInput(input)||!root.StudioProduction.canPropose(projectSnapshot())){scenarioDraft=null;scenarioStatus("Le projet a changé. Aucun scénario enregistré.");return;}
   scenarioDraft={...input,rows};renderScenarios(rows,input);scenarioStatus("Choisis la version qui te plaît.");
  }catch(e){root.studioAngusText?.reportOutputError?.();scenarioStatus("ANGUS n’a pas pu proposer de scénarios. Réessaie ou développe directement ton idée.");}
  finally{scenarioBusy=false;controls();refreshScenarios();}
 };
 $("creative-scenario-direct").onclick=()=>{if(!blocked()&&root.StudioProduction.canPropose(projectSnapshot()))startStoryboard();};
 $("creative-scenario-continue").onclick=()=>{if(!blocked()&&projectSnapshot().scenario&&root.StudioProduction.canPropose(projectSnapshot()))startStoryboard();};
 $("project-topic").addEventListener("input",refreshScenarios);refreshScenarios();
 root.openStudioPlanImage=id=>{if(blocked())return;root.goStudioStep?.("ai",{sceneId:id});root.showStudioGeneration?.("image");$("native-image-panel").open=true;$("native-image-count").value="1";$("native-image-count").onchange?.();$("native-image-prepare").click();};
 root.openStudioPlanVideo=id=>{if(blocked())return;root.goStudioStep?.("ai",{sceneId:id});root.showStudioGeneration?.("video");$("creative-flow-panel").open=true;$("creative-flow-mode").value="text";$("creative-flow-mode").onchange();$("creative-flow-prepare").click();};
 function currentScene(){return root.videoStudioMediaScene?.()||selectedCard();}
 function matched(){return H.matchTarget(flowTarget,projectId,currentScene()?.id);}
 const refMatches=()=>H.matchTarget(reference?.target,projectId,currentScene()?.id);
 function refStatus(t){$("creative-flow-ref-status").textContent=t;}
 function updateReference(){
  const show=$("creative-flow-mode").value==="image";
  $("creative-flow-reference").hidden=!show;
  const valid=!!reference?.blob&&refMatches();
  $("creative-flow-ref-preview").hidden=!valid;
  $("creative-flow-ref-download").hidden=!valid;
  $("creative-flow-ref-clear").hidden=!reference;
  $("creative-flow-wan").disabled=!valid||refBusy||flowBusy;
  for(const id of ["creative-flow-ref-scene","creative-flow-ref-last","creative-flow-ref-project","creative-flow-ref-file"])$(id).disabled=refBusy||flowBusy;
  if(reference&&!valid)refStatus("Cette référence appartient à une autre scène. Sélectionne-la ou choisis une nouvelle image.");
 }
 function presentReference(record){
  if(referenceUrl)URL.revokeObjectURL(referenceUrl);
  reference=record;referenceUrl=record?.blob?URL.createObjectURL(record.blob):"";
  const image=$("creative-flow-ref-preview"),download=$("creative-flow-ref-download");
  if(referenceUrl){image.src=referenceUrl;download.href=referenceUrl;download.download="flow-reference."+H.imageExtension(record.blob.type);}
  else{image.removeAttribute("src");download.removeAttribute("href");}
  updateReference();
 }
 async function setReference(item){
  if(refBusy||flowBusy||blocked())return refStatus("Termine le traitement en cours.");
  const s=currentScene();if(!s)return refStatus("Sélectionne une scène.");
  const target={projectId,sceneId:s.id},epoch=++refEpoch;
  refBusy=true;updateReference();
  try{
   const blob=await H.referenceFile(item.blob);
   if(epoch!==refEpoch||!H.matchTarget(target,projectId,currentScene()?.id))throw Error("La scène a changé.");
   const record={target,blob,label:String(item.label||"Image choisie").slice(0,200),description:String(item.description||"").slice(0,1600)};
   let persisted=false,newKey="flow-reference:"+crypto.randomUUID(),oldKey=null,staged=false;
   try{
    const old=JSON.parse(localStorage.getItem(referenceKey)||"null");oldKey=H.validRefKey(old?.key)?old.key:null;
    await imageDb("put",newKey,blob);staged=true;
    if(epoch!==refEpoch||!H.matchTarget(target,projectId,currentScene()?.id))throw Error("La scène a changé.");
    localStorage.setItem(referenceKey,JSON.stringify({target,key:newKey,label:record.label,description:record.description}));
    persisted=true;
    if(oldKey&&oldKey!==newKey)try{await imageDb("delete",oldKey);}catch{}
   }catch{if(staged&&!persisted)try{await imageDb("delete",newKey);}catch{}}
   if(epoch!==refEpoch||!H.matchTarget(target,projectId,currentScene()?.id))throw Error("La scène a changé.");
   invalidate();$("creative-flow-prompt").value="";presentReference(record);
   refStatus(record.label+(persisted?" · image conservée sur cet appareil.":" · image disponible dans cette page uniquement."));
   flowStatus("Image choisie. Prépare le prompt puis télécharge l’image pour l’importer dans Flow.");
  }catch(e){refStatus("Image non sélectionnée : "+e.message);}
  finally{refBusy=false;updateReference();}
 }
 async function restoreReference(){
  const epoch=refEpoch;
  try{
   const saved=JSON.parse(localStorage.getItem(referenceKey)||"null");if(!H.validRefKey(saved?.key)||saved.target?.projectId!==projectId||!scenes.some(s=>s.id===saved.target.sceneId))return;
   const blob=await imageDb("get",saved.key);if(!blob||epoch!==refEpoch||refBusy)return;
   const validBlob=await H.referenceFile(blob);if(epoch!==refEpoch||refBusy)return;
   presentReference({target:saved.target,blob:validBlob,label:String(saved.label||"Image enregistrée"),description:String(saved.description||"")});
   if(refMatches())refStatus("Image de référence récupérée.");
  }catch{}
 }
 $("creative-flow-ref-scene").onclick=async()=>{
  if(refBusy||flowBusy||blocked())return;
  const s=currentScene(),p=projectId;if(!s)return refStatus("Sélectionne une scène.");
  try{const blob=await readSceneMedia(s,"image");if(!blob)throw Error("Cette scène n’a pas d’image locale. Choisis une image générée ou un fichier.");if(p!==projectId||s.id!==currentScene()?.id)throw Error("La scène a changé.");await setReference({blob,label:"Illustration de "+s.title,description:s.visual||""});}catch(e){refStatus(e.message);}
 };
 $("creative-flow-ref-project").onclick=async()=>{try{const ref=await root.readStudioProjectReference?.({ignoreSelection:true});if(!ref)return refStatus("Ajoute d’abord une photo de référence au projet.");await setReference({blob:ref.blob,label:"Photo du projet — image de départ",description:"Animer le sujet visible sur la photo de départ."});}catch(e){refStatus(e.message);}};
 $("creative-flow-ref-last").onclick=()=>{const item=root.getStudioImageReference?.();if(!item)return refStatus("Aucune image générée disponible en aperçu. Génère ou importe une image.");void setReference(item);};
 $("creative-flow-ref-file").onchange=()=>{const file=$("creative-flow-ref-file").files[0];$("creative-flow-ref-file").value="";if(file)void setReference({blob:file,label:file.name||"Image importée"});};
 $("creative-flow-ref-clear").onclick=async()=>{
  if(refBusy||flowBusy)return;++refEpoch;refBusy=true;updateReference();presentReference(null);invalidate();$("creative-flow-prompt").value="";
  try{const saved=JSON.parse(localStorage.getItem(referenceKey)||"null");localStorage.removeItem(referenceKey);if(H.validRefKey(saved?.key))await imageDb("delete",saved.key);}catch{}
  finally{refBusy=false;updateReference();refStatus("Référence retirée.");}
 };
 root.useStudioImageInFlow=async item=>{
  if(refBusy||flowBusy||blocked())return;
  root.showStudioGeneration?.("video");$("creative-flow-mode").value="image";$("creative-flow-panel").open=true;updateReference();
  await setReference(item);$("creative-flow-panel").scrollIntoView?.({block:"start"});
 };
 $("creative-flow-wan").onclick=()=>{if(!refMatches()||!reference?.blob)return refStatus("Choisis d’abord une image pour cette scène.");try{root.prepareStudioWanImage(reference.blob,reference.target);flowStatus("Image transmise à Wan. Vérifie le prompt, la connexion et le quota gratuit avant de générer.");}catch(e){flowStatus(e.message);}};
 $("ai-scene-select").addEventListener("change",()=>{updateReference();});
 root.refreshCreativeFlowReference=updateReference;
 root.addEventListener("pageshow",()=>{updateReference();});
 void restoreReference();
 function saveFlowDraft(){if(!flowTarget)return;try{localStorage.setItem(flowKey,JSON.stringify({target:flowTarget,mode:$("creative-flow-mode").value,seconds:$("creative-flow-seconds").value,prompt:$("creative-flow-prompt").value.slice(0,2000),label:$("creative-flow-target").textContent.slice(0,300)}));}catch{}}
 function invalidate(){flowTarget=null;try{localStorage.removeItem(flowKey);}catch{}$("creative-flow-file").value="";$("creative-flow-file").disabled=true;$("creative-flow-import").disabled=true;$("creative-flow-target").textContent="Aucune scène préparée.";}
 $("creative-flow-mode").onchange=$("creative-flow-seconds").onchange=()=>{invalidate();$("creative-flow-prompt").value="";updateReference();flowStatus("Prépare à nouveau le prompt avec les nouveaux réglages.");};
 $("creative-flow-prepare").onclick=()=>{
  if(flowBusy||blocked()){flowStatus("Termine le traitement en cours.");return;}
  const s=currentScene(),p=projectSnapshot();
  if(!s){flowStatus("Sélectionne une scène.");return;}
  try{
   const mode=$("creative-flow-mode").value;if(mode==="image"&&!refMatches())throw Error("Choisis l’image de référence pour cette scène avant de préparer le prompt.");
   const prompt=H.flowPrompt(s,p,mode,$("creative-flow-seconds").value,reference?.description);
   flowTarget={projectId:p.id,sceneId:s.id};$("creative-flow-file").value="";$("creative-flow-file").disabled=false;$("creative-flow-import").disabled=true;
   $("creative-flow-prompt").value=prompt;$("creative-flow-target").textContent="Destination : "+(p.title||"Projet sans titre")+" · "+s.title;
   saveFlowDraft();flowStatus("Prompt prêt. Génère dans Flow puis télécharge le MP4 sur cet appareil.");
  }catch(e){invalidate();flowStatus(e.message);}
 };
 $("creative-flow-prompt").oninput=saveFlowDraft;
 try{const saved=JSON.parse(localStorage.getItem(flowKey)||"null");
  if(saved&&saved.target?.projectId===projectId&&scenes.some(s=>s.id===saved.target.sceneId)&&["text","image"].includes(saved.mode)&&["4","6","8"].includes(saved.seconds)&&typeof saved.prompt==="string"){
   flowTarget=saved.target;$("creative-flow-mode").value=saved.mode;$("creative-flow-seconds").value=saved.seconds;$("creative-flow-prompt").value=saved.prompt.slice(0,2000);
   $("creative-flow-target").textContent=String(saved.label||"Scène préparée").slice(0,300);$("creative-flow-file").disabled=false;
   flowStatus("Prompt récupéré. Sélectionne la scène de destination avant l’import.");
  }
 }catch{}
 updateReference();
 $("creative-flow-copy").onclick=async()=>{const prompt=$("creative-flow-prompt").value.trim();if(!prompt||!matched()){flowStatus("Prépare le prompt pour la scène actuelle.");return;}
  try{await navigator.clipboard.writeText(prompt);flowStatus("Prompt copié.");}catch{$("creative-flow-prompt").focus();$("creative-flow-prompt").select();flowStatus("Sélectionne et copie le texte manuellement.");}
 };
 $("creative-flow-file").onchange=()=>{$("creative-flow-import").disabled=!$("creative-flow-file").files[0]||flowBusy;};
 $("creative-flow-import").onclick=async()=>{
  if(flowBusy||blocked())return flowStatus("Termine le traitement en cours.");
  if(!matched())return flowStatus("Projet ou scène modifié : reviens à la destination préparée ou prépare un nouveau prompt.");
  const file=$("creative-flow-file").files[0],target={...flowTarget},scene=currentScene();
  if(!file)return flowStatus("Choisis un fichier MP4.");
  if((scene.hasClip||scene.clipKey||scene.clipUrl)&&!confirm("Remplacer le clip actuel de cette scène ? La narration et l’illustration restent intactes."))return;
  flowBusy=true;$("creative-flow-import").disabled=true;$("creative-flow-file").disabled=true;$("creative-flow-prepare").disabled=true;
  try{
   H.checkFile(file);
   const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
   if(!H.mp4Header(header))throw Error("Le fichier ne semble pas être un MP4 valide.");
   if(!H.matchTarget(target,projectId,currentScene()?.id)||blocked())throw Error("La destination a changé ou un traitement est en cours.");
   await attachGeneratedClip(target.sceneId,new Blob([file],{type:"video/mp4"}),{preserveSelection:true});
   $("creative-flow-file").value="";flowStatus("Clip importé. Vérifie le cadrage et la durée dans Montage ; la narration reste intacte.");
  }catch(e){flowStatus("Import impossible : "+e.message);}
  finally{flowBusy=false;$("creative-flow-prepare").disabled=false;$("creative-flow-file").disabled=!matched();$("creative-flow-import").disabled=!matched()||!$("creative-flow-file").files[0];}
 };
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 const themes={science:"Sciences et espace",history:"Histoire et civilisations",nature:"Nature et animaux",fiction:"Fiction et univers imaginaires"};
 const seed={
  science:[["Pourquoi la Lune s’éloigne-t-elle ?","Explorer l’évolution de la distance Terre-Lune, les marées et les mesures scientifiques."],["Une journée sur Vénus","Comparer la rotation, l’atmosphère et la durée du jour sur Vénus avec des sources scientifiques."],["Et si la Terre tournait plus lentement ?","Distinguer les mécanismes physiques connus des conséquences hypothétiques d’une rotation plus lente."]],
  history:[["Une journée dans une ville romaine","Explorer les activités quotidiennes, les infrastructures et les sources archéologiques."],["Comment construisait-on les ports antiques ?","Présenter les techniques, les matériaux et les traces archéologiques à vérifier."],["Et si les pyramides avaient été des sphères ?","Imaginer une architecture alternative en distinguant clairement la fiction de l’histoire attestée."]],
  nature:[["Comment les chiens perçoivent-ils le monde ?","Explorer les sens du chien avec des sources vétérinaires ou scientifiques."],["Le voyage d’une goutte d’eau","Suivre le cycle de l’eau des nuages à l’océan avec des visuels documentaires."],["Une forêt avant et après une tempête","Explorer la résilience des écosystèmes et les mécanismes de régénération à vérifier."]],
  fiction:[["La ville au-dessus des nuages","Inventer une cité suspendue et raconter la découverte d’un secret par un personnage."],["Le jardin qui change de saison chaque nuit","Imaginer un monde où chaque lever du soleil transforme les paysages."],["Le dernier phare des étoiles","Créer une histoire originale autour d’un gardien et d’un signal inconnu."]]
 };
 const clean=(v,max)=>typeof v==="string"?v.replace(/\s+/g," ").trim().slice(0,max):"";
 function localIdeas(theme,offset=0){
 if(theme==="mixed"){const groups=[["Documentaire",seed.science],["Histoire",seed.history],["Nature",seed.nature],["Animation",seed.fiction],["Fiction",[["La bibliothèque des rêves","Une bibliothécaire découvre que les livres contiennent les rêves oubliés des habitants."],["Le train des saisons","Un voyageur traverse quatre paysages en une seule journée."],["La lettre venue du futur","Un personnage reçoit un message énigmatique qui change son quotidien."]]]];return groups.map(([category,items])=>{const [title,description]=items[Math.abs(offset)%items.length];return {category,title,description};});}
 return (seed[theme]||seed.science).map(([title,description])=>({title,description}));}
 function ideaMessages(theme,previous=[]){if(theme==="mixed")return [{role:"system",content:'Propose exactement cinq idées de vidéos courtes, distinctes et concrètes, en français. Une de chaque genre : documentaire scientifique, histoire, nature, animation originale, fiction ou humour. Varie aussi les lieux, les époques et les sujets; évite les idées répétitives ou uniquement centrées sur une même région. Pour chaque idée, donne un titre bref et un contexte narratif de quelques lignes utilisable pour créer des images ou vidéos. Distingue faits à vérifier et fiction; ne fabrique pas de sources. Réponds uniquement en JSON : [{"category":"genre","title":"titre","description":"contexte"}].'},{role:"user",content:"Propose cinq idées nouvelles. Évite les titres déjà proposés : "+previous.slice(-30).join(" ; ")}];return [{role:"system",content:"Propose exactement trois idées originales de vidéos courtes, concrètes et réalisables. Réponds uniquement en JSON : [{\"title\":\"titre (90 caractères max)\",\"description\":\"angle (400 caractères max)\"}]. Ne présente pas une hypothèse comme un fait. Pour le documentaire, ne donne pas de sources inventées ; indique les aspects à vérifier. Pour la fiction, annonce son caractère imaginaire. Réponds en français."},{role:"user",content:"Univers : "+(themes[theme]||themes.science)}];}
 function parseIdeas(raw,count=3){const rows=JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));if(!Array.isArray(rows)||rows.length!==count)throw Error("Réponse IA invalide.");return rows.map(r=>{const title=clean(r?.title,90),description=clean(r?.description,400);if(!title||!description)throw Error("Idée incomplète.");const category=clean(r?.category,45);return count===5?{title,description,category}: {title,description};});}
 function flowPrompt(s,p,mode,seconds,referenceDescription=""){
  let visual=clean(s?.visual,800)||clean(s?.title,180);
  if(!visual||/^scène \d+$/i.test(visual)){if(mode==="image")visual=clean(referenceDescription,800)||"Animer naturellement le sujet et le décor visibles dans l’image fournie";else {visual=clean(p?.topic,800);if(!visual)throw Error("Ajoute une description visuelle ou un titre précis à cette scène.");}}
  if(!["text","image"].includes(mode)||![4,6,8].includes(Number(seconds)))throw Error("Réglages Flow invalides.");
  const format=["9:16","16:9","1:1"].includes(p?.format)?p.format:"9:16";
  return ["Créer un clip vidéo de "+Number(seconds)+" secondes, format "+format+".",clean(p?.topic,250)?"Contexte du projet : "+clean(p.topic,250)+".":"", "Plan : "+visual+".",mode==="image"?"Utiliser l’image de référence fournie comme point de départ ; conserver le sujet, les proportions et la composition.":"Créer une seule prise continue à partir de la description.",clean(s?.camera,180)?"Caméra : "+clean(s.camera,180)+".":"Caméra fluide, mouvement cohérent avec l’action.",clean(s?.movement,180)?"Mouvement : "+clean(s.movement,180)+".":"", "Sans texte incrusté, logos, voix ni musique."].filter(Boolean).join(" ").slice(0,2000);
 }
 function scenarioMessages(idea,previous=[]){
  const text=String(idea||"").trim();if(!text)throw Error("Écris d’abord ton idée.");
  return [{role:"system",content:"À partir de l’idée fournie, propose exactement trois scénarios de vidéo en français, qui conservent le même sujet et les contraintes de l'auteur. Donne trois angles narratifs réellement différents, avec un début, un développement et une fin. Par exemple : documentaire immersif, récit à travers un personnage, narration cinématographique. Adapte les angles au sujet au lieu d'imposer un genre inadapté. Ne transforme pas une fiction en fait ni un documentaire en fiction sans le signaler. Ne fabrique aucune source ni affirmation chiffrée. Pour chaque version : titre court, approche claire, synopsis concret de 3 à 5 phrases, style visuel. Ne génère pas encore les plans, les images ou les vidéos. Réponds uniquement en JSON : [ {\"title\":\"titre\",\"approach\":\"approche\",\"synopsis\":\"histoire\",\"visualStyle\":\"direction visuelle\"} ]."},{role:"user",content:JSON.stringify({idee:text.slice(0,6000),eviter:previous.map(x=>x.title).slice(0,3)})}];
 }
 function parseScenarios(raw){
  const list=JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
  if(!Array.isArray(list)||list.length!==3)throw Error("Trois scénarios sont attendus.");
  const rows=list.map(x=>({title:clean(x?.title,90),approach:clean(x?.approach,70),synopsis:clean(x?.synopsis,1200),visualStyle:clean(x?.visualStyle,300)}));
  if(rows.some(x=>!x.title||!x.approach||x.synopsis.length<35||!x.visualStyle))throw Error("Un scénario est incomplet.");
  for(const k of ["title","synopsis","approach"])if(new Set(rows.map(x=>x[k].toLowerCase())).size!==3)throw Error("Les trois scénarios doivent être différents.");
  return rows;
 }
 function imageExtension(t){return t==="image/jpeg"?"jpg":t==="image/webp"?"webp":"png";}
 function validRefKey(k){return typeof k==="string"&&/^flow-reference:[a-f0-9-]{36}$/i.test(k);}
 async function referenceFile(blob){if(!(blob instanceof Blob)||!blob.size||blob.size>8*1024*1024)throw Error("Image vide ou supérieure à 8 Mio.");const a=new Uint8Array(await blob.slice(0,12).arrayBuffer());let type;if(a.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v))type="image/png";else if(a.length>=3&&a[0]===255&&a[1]===216&&a[2]===255)type="image/jpeg";else if(a.length>=12&&String.fromCharCode(...a.slice(0,4))==="RIFF"&&String.fromCharCode(...a.slice(8,12))==="WEBP")type="image/webp";else throw Error("Image PNG, JPEG ou WebP requise.");return new Blob([blob],{type});}
 function matchTarget(t,p,s){return !!(t&&typeof t.projectId==="string"&&typeof t.sceneId==="string"&&t.projectId===p&&t.sceneId===s);}
 function checkFile(f){if(!f||!Number.isFinite(f.size)||f.size<=0||f.size>25*1024*1024)throw Error("Fichier vide ou supérieur à 25 Mio.");if(f.type!=="video/mp4"&&!/\.mp4$/i.test(f.name||""))throw Error("Choisis un fichier MP4.");}
 function mp4Header(a){return !!(a&&a.length>=12&&a[4]===102&&a[5]===116&&a[6]===121&&a[7]===112);}
 return {localIdeas,ideaMessages,parseIdeas,scenarioMessages,parseScenarios,flowPrompt,matchTarget,checkFile,mp4Header,referenceFile,validRefKey,imageExtension};
});

