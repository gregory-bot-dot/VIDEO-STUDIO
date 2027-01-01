/* Studio créatif: local ideas and assisted Google Flow; never calls a Flow API. */
(function(root,factory){
 const H=factory();if(typeof module==="object"&&module.exports){module.exports=H;return;}
 const $=id=>document.getElementById(id);
 if(!$("creative-title"))return;
 let ideaBusy=false,flowBusy=false,flowTarget=null;
 const flowKey="video-studio.flow-draft.v1";
 const ideaStatus=t=>{$("creative-ideas-status").textContent=t;};
 const flowStatus=t=>{$("creative-flow-status").textContent=t;};
 const blocked=()=>editorBusy()||root.videoAIWorking?.()||root.studioMediaWorking?.()||root.videoStudioMediaBlocked?.()||root.studioStorylabWorking?.();
 function showIdeas(){const panel=$("creative-ideas");panel.hidden=false;$("creative-ideas-open").setAttribute("aria-expanded","true");}
 function renderIdeas(rows){
  const list=$("creative-ideas-list");list.replaceChildren();
  for(const item of rows){
   const card=document.createElement("article");card.className="creative-idea";
   const title=document.createElement("strong");title.textContent=item.title;
   const desc=document.createElement("p");desc.textContent=item.description;
   const use=document.createElement("button");use.type="button";use.className="button button-secondary";use.textContent="Créer un nouveau projet";
   use.onclick=async()=>{if(blocked()){ideaStatus("Termine le traitement en cours.");return;}
    use.disabled=true;
    try{const p={...blankProject(),title:item.title,topic:item.description,autoTitle:false};
     if(await changeProject(p,"Projet créé depuis l’atelier d’idées.")){root.goStudioStep?.("storyboard");ideaStatus("Projet créé. Prépare son storyboard.");}
     else ideaStatus("Le projet n’a pas été créé. Vérifie le message de la bibliothèque.");
    }finally{use.disabled=false;}
   };
   card.append(title,desc,use);list.append(card);
  }
 }
 $("creative-ideas-open").onclick=()=>{const p=$("creative-ideas");if(!p.hidden){p.hidden=true;$("creative-ideas-open").setAttribute("aria-expanded","false");}else{showIdeas();if(!$("creative-ideas-list").children.length){renderIdeas(H.localIdeas($("creative-theme").value));ideaStatus("Suggestions locales, sans appel IA.");}}};
 $("creative-local").onclick=()=>{renderIdeas(H.localIdeas($("creative-theme").value));ideaStatus("Suggestions locales, sans appel IA.");};
 $("creative-theme").onchange=()=>{if(!ideaBusy){renderIdeas(H.localIdeas($("creative-theme").value));ideaStatus("Suggestions locales, sans appel IA.");}};
 $("creative-ai").onclick=async()=>{
  if(ideaBusy||blocked())return;
  const theme=$("creative-theme").value;ideaBusy=true;
  $("creative-ai").disabled=$("creative-local").disabled=$("creative-theme").disabled=true;
  ideaStatus("Une demande texte à AI Hub…");
  try{const raw=await root.videoStudioPlanRequest(H.ideaMessages(theme));renderIdeas(H.parseIdeas(raw));ideaStatus("Suggestions IA : pistes à vérifier avant toute production documentaire.");}
  catch(e){renderIdeas(H.localIdeas(theme));ideaStatus("IA indisponible : "+e.message+" Suggestions locales disponibles, aucune relance automatique.");}
  finally{ideaBusy=false;$("creative-ai").disabled=$("creative-local").disabled=$("creative-theme").disabled=false;}
 };
 $("creative-board").onclick=()=>root.goStudioStep?.("storyboard");
 $("creative-images").onclick=()=>{root.goStudioStep?.("ai");$("storylab-image-card").open=true;$("storylab-image-card").scrollIntoView?.({block:"start"});};
 $("creative-flow").onclick=()=>{root.goStudioStep?.("ai");$("creative-flow-panel").open=true;$("creative-flow-panel").scrollIntoView?.({block:"start"});};
 function currentScene(){return root.videoStudioMediaScene?.()||selectedCard();}
 function matched(){return H.matchTarget(flowTarget,projectId,currentScene()?.id);}
 function saveFlowDraft(){if(!flowTarget)return;try{localStorage.setItem(flowKey,JSON.stringify({target:flowTarget,mode:$("creative-flow-mode").value,seconds:$("creative-flow-seconds").value,prompt:$("creative-flow-prompt").value.slice(0,2000),label:$("creative-flow-target").textContent.slice(0,300)}));}catch{}}
 function invalidate(){flowTarget=null;try{localStorage.removeItem(flowKey);}catch{}$("creative-flow-file").value="";$("creative-flow-file").disabled=true;$("creative-flow-import").disabled=true;$("creative-flow-target").textContent="Aucune scène préparée.";}
 $("creative-flow-mode").onchange=$("creative-flow-seconds").onchange=()=>{invalidate();$("creative-flow-prompt").value="";flowStatus("Prépare à nouveau le prompt avec les nouveaux réglages.");};
 $("creative-flow-prepare").onclick=()=>{
  if(flowBusy||blocked()){flowStatus("Termine le traitement en cours.");return;}
  const s=currentScene(),p=projectSnapshot();
  if(!s){flowStatus("Sélectionne une scène.");return;}
  try{
   const prompt=H.flowPrompt(s,p,$("creative-flow-mode").value,$("creative-flow-seconds").value);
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
 function localIdeas(theme){return (seed[theme]||seed.science).map(([title,description])=>({title,description}));}
 function ideaMessages(theme){return [{role:"system",content:"Propose exactement trois idées originales de vidéos courtes, concrètes et réalisables. Réponds uniquement en JSON : [{\"title\":\"titre (90 caractères max)\",\"description\":\"angle (400 caractères max)\"}]. Ne présente pas une hypothèse comme un fait. Pour le documentaire, ne donne pas de sources inventées ; indique les aspects à vérifier. Pour la fiction, annonce son caractère imaginaire. Réponds en français."},{role:"user",content:"Univers : "+(themes[theme]||themes.science)}];}
 function parseIdeas(raw){const rows=JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));if(!Array.isArray(rows)||rows.length!==3)throw Error("Réponse IA invalide.");return rows.map(r=>{const title=clean(r?.title,90),description=clean(r?.description,400);if(!title||!description)throw Error("Idée incomplète.");return {title,description};});}
 function flowPrompt(s,p,mode,seconds){
  const visual=clean(s?.visual,800)||clean(s?.title,180);
  if(!visual||/^scène \d+$/i.test(visual))throw Error("Ajoute une description visuelle ou un titre précis à cette scène.");
  if(!["text","image"].includes(mode)||![4,6,8].includes(Number(seconds)))throw Error("Réglages Flow invalides.");
  const format=["9:16","16:9","1:1"].includes(p?.format)?p.format:"9:16";
  return ["Créer un clip vidéo de "+Number(seconds)+" secondes, format "+format+".",clean(p?.topic,250)?"Contexte du projet : "+clean(p.topic,250)+".":"", "Plan : "+visual+".",mode==="image"?"Utiliser l’image de référence fournie comme point de départ ; conserver le sujet, les proportions et la composition.":"Créer une seule prise continue à partir de la description.",clean(s?.camera,180)?"Caméra : "+clean(s.camera,180)+".":"Caméra fluide, mouvement cohérent avec l’action.",clean(s?.movement,180)?"Mouvement : "+clean(s.movement,180)+".":"", "Sans texte incrusté, logos, voix ni musique."].filter(Boolean).join(" ").slice(0,2000);
 }
 function matchTarget(t,p,s){return !!(t&&typeof t.projectId==="string"&&typeof t.sceneId==="string"&&t.projectId===p&&t.sceneId===s);}
 function checkFile(f){if(!f||!Number.isFinite(f.size)||f.size<=0||f.size>25*1024*1024)throw Error("Fichier vide ou supérieur à 25 Mio.");if(f.type!=="video/mp4"&&!/\.mp4$/i.test(f.name||""))throw Error("Choisis un fichier MP4.");}
 function mp4Header(a){return !!(a&&a.length>=12&&a[4]===102&&a[5]===116&&a[6]===121&&a[7]===112);}
 return {localIdeas,ideaMessages,parseIdeas,flowPrompt,matchTarget,checkFile,mp4Header};
});
