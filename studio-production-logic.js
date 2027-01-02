// Pure, bounded helpers for the guided production. No calls, no media downloads.
(function(root,factory){const helpers=factory(typeof module==="object"&&module.exports?require("./studio-assist.js"):root.StudioAssist);if(typeof module==="object"&&module.exports)module.exports=helpers;else root.StudioProduction=helpers;})(typeof globalThis!=="undefined"?globalThis:this,A=>{
 "use strict";
 const clean=(v,max=600)=>String(v??"").replace(/\s+/g," ").trim().slice(0,max);
 const fold=s=>clean(s,3000).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const profiles=Object.freeze({calm:{label:"Posée",scale:1.12},neutral:{label:"Équilibrée",scale:1},dynamic:{label:"Dynamique",scale:.92}});
 const styles=Object.freeze({documentary:{label:"Documentaire",font:35,line:45,weight:600,background:"rgba(0,0,0,.76)",outline:false},social:{label:"Réseaux sociaux",font:46,line:56,weight:800,background:"rgba(15,18,24,.82)",outline:false},minimal:{label:"Minimaliste",font:34,line:44,weight:600,background:"transparent",outline:true}});
 const formats=Object.freeze({"9:16":{width:720,height:1280},"16:9":{width:1280,height:720},"1:1":{width:720,height:720}});
 function format(v){return Object.hasOwn(formats,v)?v:"9:16";}
 function transitionBetween(a,b){
  if(!a||!b)return "cut";
  const text=fold([a.transition,a.title,a.visual,a.movement,b.title,b.visual,b.movement].join(" "));
  if(/\b(cut|coupe franche|action|course|rapide|sport|dynamique|choc|surprise)\b/.test(text))return "cut";
  return "fade";
 }
 function boundaryDuration(a,b){return transitionBetween(a,b)==="fade"?Math.min(.32,Math.max(0,Number(a.duration)||0)/5,Math.max(0,Number(b.duration)||0)/5):0;}
 function transitionOpacity(s,prev,next,time){
  const d=Number(s?.duration)||0;if(!d)return 0;
  const t=Math.max(0,Math.min(d,time)),enter=boundaryDuration(prev,s),exit=boundaryDuration(s,next);
  return Math.max(0,Math.min(1,Math.max(enter?1-t/enter:0,exit?1-(d-t)/exit:0)));
 }
 const pick=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
 function captionSettings(v){return {style:pick(v?.style,Object.keys(styles),"documentary"),size:pick(v?.size,["small","normal","large"],"normal"),color:pick(v?.color,["white","yellow"],"white"),position:pick(v?.position,["bottom","center"],"bottom")};}
 function captionDesign(v){const c=captionSettings(v),s=styles[c.style],factor={small:.86,normal:1,large:1.16}[c.size];return {...s,...c,font:Math.round(s.font*factor),line:Math.round(s.line*factor),ink:c.color==="yellow"?"#ffe05c":"#ffffff"};}
 function voiceProfile(s,topic=""){
  const words=fold([topic,s?.title,s?.narration,s?.visual].filter(Boolean).join(" "));
  if(/\b(hommage|triste|deuil|calme|paisible|meditation|relax|solennel|documentaire|science|scientifique|historique|histoire|astronomie|espace|lune|planete)\b/.test(words))return "calm";
  if(/\b(sport|action|course|aventure|humour|drole|rigolo|comique|dynamique|rapide|energie|suspense|surprise|challenge)\b/.test(words))return "dynamic";
  return "neutral";
 }
 // Non-security fingerprint, only for detecting edits; media keys change on replacement.
 function fingerprint(values){let a=2166136261,b=0x9e3779b9;const s=JSON.stringify(values);for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),2246822519);}return (a>>>0).toString(16)+":"+(b>>>0).toString(16);}
 const basis=(s,topic)=>fingerprint([topic,s.title,s.visual,s.narration,s.subtitle,s.camera,s.movement]);
 const reviewBasis=(s,topic,captions,ratio)=>fingerprint([basis(s,topic),format(ratio),s.duration,s.imageKey,s.imageUrl,s.hasImage,s.clipKey,s.clipUrl,s.hasClip,s.clipMuted,s.voiceKey,s.hasVoice,captionSettings(captions),s.productionPlan?.source,s.productionPlan?.query,s.productionPlan?.voice]);
 function localPlan(s,topic,override){
  const recommended=A.recommendation(s).source;
  const source=recommended==="keep"?"keep":override?.source==="image"&&!A.hasImage(s)?recommended:pick(override?.source,["stock","ai","image"],recommended);
  return {basis:basis(s,topic),source,query:clean(override?.query||A.localQuery(s),100),voice:voiceProfile(s,topic)};
 }
 function currentPlan(s,topic){const p=s?.productionPlan;return p?.basis===basis(s,topic)&&["keep","stock","ai","image"].includes(p.source)&&Object.hasOwn(profiles,p.voice)?p:null;}
 function planApproved(s,topic){const p=currentPlan(s,topic);return !!p&&s.planApproved===fingerprint([p.basis,p.source,p.query,p.voice]);}
 const planToken=p=>fingerprint([p.basis,p.source,p.query,p.voice]);
 function reviewed(s,topic,captions,ratio){return planApproved(s,topic)&&s.reviewApproved===reviewBasis(s,topic,captions,ratio); }
 function blankScene(s){return !!s&&s.title==="Scène 1"&&!clean(s.narration)&&!clean(s.subtitle)&&!clean(s.visual)&&!s.hasImage&&!A.hasImage(s)&&!A.hasClip(s)&&!s.hasVoice&&!s.voiceKey&&Number(s.duration)===6;}
 function canPropose(p){return !!clean(p?.topic)&&p?.scenes?.length===1&&blankScene(p.scenes[0])&&!p.source;}
 const durationChoice=v=>[15,30,60,90].includes(Number(v))?Number(v):60;
 function sceneCount(target){return Math.max(3,Math.min(12,Math.round(durationChoice(target)/7)));}
 const planCount=(value,target)=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=10?Number(value):sceneCount(target);
 function storyboardMessages(topic,target,referenceMode,requestedCount,scenario){
  const d=durationChoice(target),count=planCount(requestedCount,d);
  return [{role:"system",content:"Tu prépares un storyboard vidéo vertical français. Retourne UNIQUEMENT un JSON valide avec une clé scenes, tableau de exactement "+count+" objets {title, narration, visual, camera, movement}. Titres courts, narration française adaptée à environ "+Math.round(d/count)+" secondes (environ "+Math.round(d/count*2.2)+" mots), description visuelle française concrète de 2 à 3 phrases : sujet précis, action, décor, lumière et composition, utilisable comme prompt d’image indépendant. Camera : cadrage ; movement : mouvement de caméra et action pour vidéo. Si un scénario choisi est fourni, respecte son titre, son déroulé, son approche et sa direction visuelle : ne propose pas une autre histoire. Chaque objet représente UNE image ou UN plan vidéo différent (et non une variante du même prompt). Décris chaque moment avec un sujet, un geste ou événement, un lieu, une ambiance et un cadrage spécifiques. Si un personnage revient, répète ses traits distinctifs et les éléments de continuité dans chaque description. Les plans forment une histoire continue, avec une accroche, un développement et une conclusion, même si un seul plan est demandé. Garde des éléments récurrents cohérents et ne décris jamais une photo que tu n’as pas reçue. N'invente pas de chiffres, citations ou faits spécifiques non établis; signale les hypothèses, laisse les vérifications à l'utilisateur. Aucun média, URL, musique, instructions techniques ni markdown."},{role:"user",content:JSON.stringify({sujet:clean(topic,6000),duree_secondes:d,nombre_plans:count,reference:referenceMode||null,scenario:scenario?{title:clean(scenario.title,90),approach:clean(scenario.approach,70),synopsis:clean(scenario.synopsis,1200),visualStyle:clean(scenario.visualStyle,300)}:null})}];
 }
 function json(raw){return JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));}
 function parseStoryboard(raw,target,requestedCount){
  const d=durationChoice(target),count=planCount(requestedCount,d),r=json(raw);
  if(!Array.isArray(r?.scenes)||r.scenes.length!==count)throw Error("Le storyboard proposé est incomplet. Aucun projet modifié.");
  const parts=r.scenes.map(x=>{if(typeof x?.title!=="string"||typeof x?.narration!=="string"||typeof x?.visual!=="string")throw Error("Scène IA invalide.");const title=clean(x.title,80),narration=clean(x.narration,600),visual=clean(x.visual,850);if(!title||!narration||!visual)throw Error("Une scène proposée est vide.");return {title,narration,visual,subtitle:"",camera:clean(x.camera,180),movement:clean(x.movement,180)};});
  if(Number(requestedCount)>=1&&Number(requestedCount)<=10){
   if(parts.some(p=>p.visual.length<25||!p.camera||!p.movement))throw Error("Chaque plan doit comporter une description visuelle, un cadrage et un mouvement.");
   if(new Set(parts.map(p=>p.visual.toLowerCase())).size!==count||new Set(parts.map(p=>p.title.toLowerCase())).size!==count)throw Error("Les plans doivent être différents.");
  }
  let used=0;return parts.map((p,i)=>{const duration=i===count-1?Math.round((d-used)*10)/10:Math.round(d/count*10)/10;used+=duration;return {...p,duration};});
 }
 const flowBasis=s=>fingerprint([s.title,s.narration,s.visual,s.camera,s.movement,s.duration]);
 function normalizeFlowPlan(value){
  if(!value||!Array.isArray(value.shots)||![1,2,4].includes(value.shots.length)||typeof value.reason!=="string"||!value.reason.trim())return null;
  const shots=value.shots.map(x=>({visual:clean(typeof x?.visual==="string"?x.visual:"",235),camera:clean(typeof x?.camera==="string"?x.camera:"",75),movement:clean(typeof x?.movement==="string"?x.movement:"",75)}));
  if(shots.some(x=>!x.visual||!x.camera||!x.movement)||new Set(shots.map(x=>[x.visual,x.camera,x.movement].join("|").toLowerCase())).size!==shots.length)return null;
  return {reason:clean(value.reason,180),shots};
 }
 function currentFlowPlan(s){const plan=s?.flowPlan;return s&&plan&&plan.basis===flowBasis(s)?normalizeFlowPlan(plan):null;}
 function clipStoryboardMessages(topic,count,referenceMode,scenario){
  if(!Number.isInteger(Number(count))||Number(count)<1||Number(count)>10)throw Error("Choisis de 1 à 10 scènes.");
  const n=Number(count),messages=storyboardMessages(topic,30,referenceMode,n,scenario);
  messages[0].content="STORYBOARD VIDÉO COURTE — exactement "+n+" scènes de 8 secondes chacune, soit "+(n*8)+" secondes. Une scène est UN clip Flow et UNE image contextuelle de début ; elle peut contenir 1, 2 ou 4 plans internes, pas plusieurs images à générer. Pour chaque scène, choisis le découpage selon le scénario : 1 plan continu de 8 s, 2 plans de 4 s, ou 4 plans de 2 s. Les plans internes appartiennent à cette scène uniquement, continuité du même sujet et du décor. Le champ visual décrit précisément UNE image de départ (premier plan) : personnage/objet, action initiale, décor, lumière, composition. Chaque plan interne indique action, cadrage et mouvement propres. Le champ narration contient environ 12 à 18 mots pour 8 s. Respecte le scénario choisi, ses personnages et son style ; ne décris jamais une photo non reçue, conserve la référence demandée, ne fabrique pas de faits ni sources. Pour rester compact, limite les titres à 60 caractères, descriptions visuelles à 200 caractères, chaque visual de plan interne à 100 caractères, camera et movement à 45 caractères, reason à 60 caractères. Toutes les scènes sont distinctes et forment une histoire complète. Aucun média, lien, musique ni markdown. JSON strict : {\"scenes\":[{\"title\":\"titre\",\"narration\":\"narration\",\"visual\":\"image de départ\",\"camera\":\"cadrage initial\",\"movement\":\"action\",\"flow\":{\"reason\":\"raison du choix\",\"shots\":[{\"visual\":\"action du plan\",\"camera\":\"cadrage\",\"movement\":\"mouvement\"}]}}]}.";
  const data=JSON.parse(messages[1].content);data.duree_secondes=n*8;data.duree_max_scene=8;data.nombre_scenes=n;messages[1].content=JSON.stringify(data);return messages;
 }
 function parseClipStoryboard(raw,count){
  const n=Number(count);if(!Number.isInteger(n)||n<1||n>10)throw Error("Nombre de scènes invalide.");
  const parsed=json(raw),parts=parseStoryboard(raw,30,n);
  return parts.map((p,i)=>{
   const flow=normalizeFlowPlan(parsed.scenes[i].flow);
   if(!flow)throw Error("Le découpage interne d’une scène est incomplet. Réessaie.");
   const scene={...p,duration:8};return {...scene,flowPlan:{...flow,basis:flowBasis(scene)}};
  });
 }
 function sceneVariantMessages(s,p,index){
  const describe=x=>x?{title:clean(x.title,80),narration:clean(x.narration,220),visual:clean(x.visual,300),camera:clean(x.camera,90),movement:clean(x.movement,90)}:null;
  return [{role:"system",content:`Propose exactement trois variantes visuelles distinctes pour UNE scène du scénario sélectionné. Ne change ni le rôle narratif, ni les personnages, ni la narration, ni la durée, ni la continuité avec les scènes voisines. Change la mise en scène, l’action visuelle compatible avec le récit, le cadrage ou l’ambiance. Chaque visual est un prompt d’image contextuelle autonome (personnages, action initiale, décor, lumière, composition). Ne prétends pas avoir vu une photo non fournie. Respecte le mode de référence et le style du scénario. Pour une durée de 8 s, chaque flow contient 1, 2 ou 4 plans internes de durée égale, avec raison, action, cadrage et mouvement ; pour une autre durée flow peut être null. Reste concis : visual de scène 200 caractères, plans internes visual 100 caractères, camera et movement 45 caractères. JSON uniquement : {"variants":[{"label":"direction","visual":"image initiale","camera":"cadrage","movement":"action et caméra","flow":{"reason":"raison","shots":[{"visual":"action","camera":"cadrage","movement":"mouvement"}]}}]}. Aucun média, lien ni musique.`},{role:"user",content:JSON.stringify({sujet:clean(p.topic,1000),scenario:p.scenario||null,reference:p.reference?.mode||null,duree:s.duration,scene:describe(s),precedente:describe(p.scenes?.[index-1]),suivante:describe(p.scenes?.[index+1])})}];
 }
 function parseSceneVariants(raw,s){
  const r=json(raw);if(!Array.isArray(r?.variants)||r.variants.length!==3)throw Error("ANGUS doit proposer exactement trois variantes.");
  const parts=r.variants.map(x=>{
   const part={label:clean(typeof x?.label==="string"?x.label:"",80),visual:clean(typeof x?.visual==="string"?x.visual:"",850),camera:clean(typeof x?.camera==="string"?x.camera:"",180),movement:clean(typeof x?.movement==="string"?x.movement:"",180),flow:Number(s.duration)===8?normalizeFlowPlan(x?.flow):null};
   if(!part.label||part.visual.length<25||!part.camera||!part.movement||(Number(s.duration)===8&&!part.flow))throw Error("Une variante est incomplète. Réessaie.");
   return part;
  });
  if(new Set(parts.map(x=>fold(x.visual))).size!==3||parts.some(x=>fold(x.visual)===fold(s.visual)))throw Error("Les trois variantes doivent être distinctes de la scène initiale.");
  return parts;
 }
 function applySceneVariant(s,v){
  if(sceneHasMedia(s))throw Error("Cette scène contient déjà des médias.");
  const next={...s,visual:v.visual,camera:v.camera,movement:v.movement,productionPlan:null,planApproved:null,reviewApproved:null,flowPlan:null};
  if(Number(s.duration)===8){const flow=normalizeFlowPlan(v.flow);if(!flow)throw Error("Découpage vidéo incomplet.");next.flowPlan={...flow,basis:flowBasis(next)};}
  return next;
 }
 const sceneHasMedia=s=>!!(A.hasImage(s)||A.hasClip(s)||s?.hasVoice||s?.voiceKey||s?.voiceUrl);
 function batchMessages(scenes,topic){
  if(!scenes.length||scenes.length>12)throw Error("L’IA prépare jusqu’à 12 scènes à la fois.");
  return [{role:"system",content:"Propose pour CHAQUE scène une source stock (plans réels), ai (événement fictif/spécifique), image (illustration disponible), et 3 à 5 mots-clés concrets en anglais pour les banques vidéo. Si clip existant, utilise keep. JSON strict {plans:[{index,source,query}]}, avec un index par scène, aucun markdown, aucune donnée privée ni URL."},{role:"user",content:JSON.stringify({topic:clean(topic,300),scenes:scenes.map((s,i)=>({index:i,title:clean(s.title,100),visual:clean(s.visual,260),narration:clean(s.narration,220),image:A.hasImage(s),clip:A.hasClip(s)}))})}];
 }
 function parseBatch(raw,count){
  const r=json(raw);if(!Array.isArray(r?.plans)||r.plans.length!==count)throw Error("Propositions IA incomplètes.");
  const map=new Map();for(const p of r.plans){const query=clean(p?.query,100);if(!Number.isInteger(p?.index)||p.index<0||p.index>=count||map.has(p.index)||!["stock","ai","image","keep"].includes(p.source)||typeof p.query!=="string")throw Error("Proposition IA invalide.");map.set(p.index,{source:p.source,query});}return Array.from({length:count},(_,i)=>map.get(i));
 }
 function tailProgress(sceneSeconds,clipSeconds,elapsedSeconds){
  if(!Number.isFinite(clipSeconds)||clipSeconds<=0||!Number.isFinite(sceneSeconds)||sceneSeconds-clipSeconds<.15||elapsedSeconds<clipSeconds)return null;
  return Math.max(0,Math.min(1,(elapsedSeconds-clipSeconds)/(sceneSeconds-clipSeconds)));
 }
 return {formats,format,transitionBetween,boundaryDuration,transitionOpacity,profiles,styles,captionSettings,captionDesign,voiceProfile,basis,reviewBasis,localPlan,currentPlan,planApproved,planToken,reviewed,canPropose,blankScene,durationChoice,sceneCount,planCount,storyboardMessages,parseStoryboard,clipStoryboardMessages,parseClipStoryboard,currentFlowPlan,sceneVariantMessages,parseSceneVariants,applySceneVariant,sceneHasMedia,batchMessages,parseBatch,tailProgress};
});

