(()=>{"use strict";
 const P=window.StudioProduction,A=window.StudioAssist,$=id=>document.getElementById(id);
 if(!$("production-list"))return;
 let working=false,proposal=null,renderKey="",appearanceKey="",lastProject="";
 const topic=()=>projectSnapshot().topic;
 const snapshotKey=()=>JSON.stringify([projectId,topic(),projectSnapshot().scenario||null,$("production-count").value,$("production-duration").value,scenes.map(s=>[s.id,P.basis(s,topic()),s.duration,s.imageKey,s.imageUrl,s.hasImage,s.clipKey,s.clipUrl,s.hasClip,s.voiceKey,s.hasVoice])]);
 const blocked=()=>working||editorBusy()||window.videoAIWorking?.()||window.studioMediaWorking?.()||window.videoStudioMediaBlocked?.();
 const sourceNames={keep:"Clip existant",stock:"Vidéos libres",ai:"Clip IA",image:"Image animée"};
 const setStatus=m=>$("production-status").textContent=m;
 function work(value){working=value;controls();window.refreshVideoAIControls?.();render(true);}
 window.studioProductionWorking=()=>working;
 function commitScenes(next){const old=scenes,oldIndex=selectedIndex;scenes=next;selectedIndex=Math.min(oldIndex,scenes.length-1);try{persist();}catch(e){scenes=old;selectedIndex=oldIndex;throw e;}void renderScenes();}
 function updateScene(id,fn){const i=scenes.findIndex(s=>s.id===id);if(i<0)throw Error("La scène n’existe plus.");commitScenes(scenes.map((s,j)=>j===i?fn(s):s));}
 function withPlan(s,choice,force=false){const prior=P.currentPlan(s,topic());if(prior&&!force)return s;const plan=P.localPlan(s,topic(),choice);const same=prior&&P.planToken(prior)===P.planToken(plan);return {...s,productionPlan:plan,...(!same?{planApproved:null,reviewApproved:null}:{})};}
 function statusFor(s){const p=P.currentPlan(s,topic()),accepted=P.planApproved(s,topic()),reviewed=P.reviewed(s,topic(),projectCaptions,projectSnapshot().format);return {p,accepted,reviewed,label:reviewed?"Scène validée":accepted?"Plan validé · médias à vérifier":p?"Plan proposé":"À préparer"};}
 const node=(type,cls,value)=>{const d=document.createElement(type);if(cls)d.className=cls;if(value!==undefined)d.textContent=value;return d;};
 function button(label,fn,primary=false,disabled=false){const b=node("button","button "+(primary?"button-primary":"button-secondary"),label);b.type="button";b.disabled=!!disabled;b.onclick=fn;return b;}
 function flowDetails(s){
  const plan=P.currentFlowPlan(s);if(!plan)return null;
  const d=node("details","scene-visual-details"),summary=node("summary","",plan.shots.length+" plan"+(plan.shots.length>1?"s":"")+" dans le clip · "+plan.reason);
  d.append(summary);const step=8/plan.shots.length;
  plan.shots.forEach((shot,i)=>d.append(node("p","helper",i*step+"–"+(i+1)*step+" s · "+shot.visual+" · "+shot.camera+" · "+shot.movement)));
  return d;
 }
 let variantDraft=null;
 const variantDialog=$("scene-variants-dialog"),variantStatus=m=>$("scene-variants-status").textContent=m;
 $("scene-variants-close").onclick=()=>variantDialog.close();
 function variantSceneKey(){return JSON.stringify([snapshotKey(),projectSnapshot().reference?.mode,scenes.map(s=>[s.camera,s.movement,s.subtitle,s.flowPlan,s.voiceUrl])]);}
 async function applyVariant(draft,v){
  if(blocked()||variantDraft!==draft)return;
  if(draft.key!==variantSceneKey()){variantStatus("Le projet a changé. Relance les variantes.");return;}
  const s=scenes.find(x=>x.id===draft.id);if(!s)return;
  work(true);
  try{
   if(P.sceneHasMedia(s))throw Error("La scène contient déjà des médias. Tu peux copier la variante sans les remplacer.");
   for(const kind of ["image","clip","voice"])if(await readSceneMedia(s,kind))throw Error("La scène contient déjà des médias. Tu peux copier la variante sans les remplacer.");
   if(draft.key!==variantSceneKey())throw Error("Le projet a changé. Relance les variantes.");
   updateScene(s.id,x=>withPlan(P.applySceneVariant(x,v)));variantDraft=null;variantDialog.close();setStatus("Variante enregistrée. Relis et valide le nouveau plan.");
  }catch(e){variantStatus(e.message);}
  finally{work(false);}
 }
 window.openStudioSceneVariants=async id=>{
  if(blocked())return;
  const i=scenes.findIndex(s=>s.id===id);if(i<0)return;
  const s=scenes[i],draft={id,key:variantSceneKey()},list=$("scene-variants-list");variantDraft=draft;
  $("scene-variants-title").textContent="Scène "+(i+1)+" · 3 variantes";
  list.replaceChildren();variantStatus("ANGUS prépare trois mises en scène…");if(!variantDialog.open)variantDialog.showModal();
  work(true);
  try{
   const options=P.parseSceneVariants(await window.videoStudioPlanRequest(P.sceneVariantMessages(s,projectSnapshot(),i)),s);
   if(draft.key!==variantSceneKey())throw Error("Le projet a changé. Relance les variantes.");
   let hasMedia=P.sceneHasMedia(s);
   if(!hasMedia)for(const kind of ["image","clip","voice"])if(await readSceneMedia(s,kind)){hasMedia=true;break;}
   if(draft.key!==variantSceneKey())throw Error("Le projet a changé. Relance les variantes.");
   variantStatus(hasMedia?"Les médias existants restent intacts. Tu peux copier une variante.":"Choisis une variante ou conserve ta scène actuelle.");
   list.replaceChildren(...options.map(v=>{
    const item=node("article","production-item");item.append(node("strong","",v.label),node("p","helper",v.visual),node("p","helper",v.camera+" · "+v.movement));
    if(v.flow){const detail=flowDetails(P.applySceneVariant({title:s.title,narration:s.narration,duration:s.duration},v));if(detail)item.append(detail);}
    const actions=node("div","production-actions");
    actions.append(button("Copier description",async()=>{try{await navigator.clipboard.writeText(v.visual);variantStatus("Description copiée.");}catch{variantStatus("Copie automatique indisponible : sélectionne le texte de la description.");}}));
    if(!hasMedia)actions.append(button("Utiliser cette variante",()=>void applyVariant(draft,v),true));
    item.append(actions);return item;
   }));
  }catch(e){variantStatus("Variantes indisponibles. "+e.message+" Scène conservée.");}
  finally{work(false);}
 };
 function renderProposal(){
  const visible=!!proposal&&proposal.key===snapshotKey()&&P.canPropose(projectSnapshot());$("production-proposal").hidden=!visible;
  if(!visible){if(proposal)proposal=null;return;}
  $("production-proposal-list").replaceChildren(...proposal.scenes.map((s,i)=>{const e=node("div","production-item");e.append(node("strong","",String(i+1)+". "+s.title+" · "+s.duration+" s"),node("p","helper",s.narration),node("p","helper",s.visual),node("p","helper",[s.camera,s.movement].filter(Boolean).join(" · ")));const cuts=flowDetails(s);if(cuts)e.append(cuts);return e;}));
  $("production-apply").disabled=blocked();$("production-discard").disabled=working;
 }
 function render(force=false){
  const p=projectSnapshot(),statuses=scenes.map(statusFor),empty=scenes.length===1&&P.blankScene(scenes[0])&&!p.source,isBlank=P.canPropose(p),anyPlan=scenes.some(s=>s.productionPlan),count=statuses.filter(s=>s.reviewed).length,accepted=statuses.filter(s=>s.accepted).length;
  if(lastProject!==projectId){lastProject=projectId;proposal=null;setStatus("Prêt.");$("production-connect").hidden=true;}
  const disabled=!!blocked(),index=selectedIndex,ai=window.videoStudioMediaScene?.(),aiIndex=scenes.findIndex(s=>s.id===ai?.id);
  const key=JSON.stringify([projectId,topic(),p.scenario||null,statuses,scenes.map(s=>[s.id,s.title,s.duration,s.visual,s.hasImage,s.imageKey,s.imageUrl,s.hasClip,s.clipKey,s.clipUrl,s.hasVoice,s.voiceKey]),projectCaptions,projectSnapshot().format,index,aiIndex,isBlank,working,disabled,window.studioActiveStep,!!proposal]);
  if(!force&&renderKey===key)return;renderKey=key;
  $("production-scenario-title").hidden=!p.scenario;$("production-scenario-title").textContent=p.scenario?p.scenario.approach+" · "+p.scenario.title:"";
  $("production-duration-summary").textContent=String(P.planCount($("production-count").value,30)*8)+" secondes maximum · 8 s par scène";$("production-create").hidden=!empty;$("production-count").disabled=disabled;$("production-duration").disabled=disabled;$("production-story").disabled=disabled||!isBlank;
  $("production-plan-controls").hidden=empty;$("production-validation").hidden=empty;
  $("production-prepare").disabled=disabled||!scenes.length;$("production-refine").disabled=disabled||!scenes.length||scenes.length>12;
  $("production-progress").max=Math.max(1,scenes.length);$("production-progress").value=count;
  $("production-progress-text").textContent=accepted+" / "+scenes.length+" plans validés · "+count+" / "+scenes.length+" scènes vérifiées";
  $("production-list").replaceChildren();
  if(!empty||anyPlan)scenes.forEach((s,i)=>{
   const {p,accepted,reviewed,label}=statuses[i],e=node("article","production-item");
   e.dataset.state=reviewed?"done":accepted?"ready":p?"proposed":"empty";
   const h=node("div","production-row");h.append(node("strong","",String(i+1)+". "+s.title),node("span","production-state",label));e.append(h);
   e.append(node("p","helper",s.duration+" s · "+(A.hasClip(s)?"Clip présent":A.hasImage(s)?"Illustration présente":"Sans média visuel")+" · "+(s.hasVoice||s.voiceKey?"Voix présente":s.narration?"Voix à préparer":"Sans narration")));
   if(p)e.append(node("p","helper",sourceNames[p.source]+" · Débit "+P.profiles[p.voice].label.toLowerCase()+(p.query?" · "+p.query:"")));
   const actions=node("div","production-actions");
   actions.append(button("Modifier",()=>openEditor(i),false,disabled));
   actions.append(button(accepted?"Revoir le plan":p?"Valider ce plan":"Préparer ce plan",()=>{
    if(blocked())return;
    try{
     if(accepted){updateScene(s.id,x=>({...x,planApproved:null,reviewApproved:null}));setStatus("Plan à revoir.");}
     else if(!p){updateScene(s.id,x=>withPlan(x));setStatus("Plan proposé, relis-le puis valide.");}
     else {updateScene(s.id,x=>({...x,planApproved:P.planToken(p),reviewApproved:null}));setStatus("Plan de la scène "+(i+1)+" validé.");}
    }catch(e){setStatus(e.message);}
   },!accepted,disabled));
   if(accepted)actions.append(button(reviewed?"Voir le montage":"Produire les médias",()=>{if(blocked())return;reviewed?goReview(i):window.openVideoAI?.(s.id);},true,disabled));
   e.append(actions);$("production-list").append(e);
  });
  renderProposal();
  const st=aiIndex>=0?statuses[aiIndex]:null;$("production-ai-guide").hidden=!st||!anyPlan;$("production-ai-label").textContent=st?"Scène "+(aiIndex+1)+" · "+st.label:"";
  $("production-ai-next").textContent=st?.accepted?"Vérifier cette scène au montage":"Voir et valider le plan";
  $("production-ai-next").disabled=disabled;
  const selected=statuses[index];$("production-review-status").textContent=selected?selected.reviewed?"Scène validée. Toute modification du média, du texte, de la durée, du format ou du style demande une nouvelle vérification.":selected.accepted?"Relis le montage, écoute la voix et valide cette scène.":"Prépare puis valide le plan dans Storyboard.":"Aucune scène.";
  $("production-review-button").textContent=selected?.reviewed?"Annuler la validation":selected?.accepted?"Valider cette scène":"Ouvrir le plan";
  $("production-review-button").disabled=disabled||!selected;
  $("production-next-review").disabled=disabled||count===scenes.length;
  $("production-export-status").textContent=anyPlan?count===scenes.length?"Toutes les scènes ont été validées.":"Montage : "+count+" / "+scenes.length+" scènes validées. Vérifie les scènes restantes avant le rendu final.":"Tu peux exporter directement ou préparer le film avec l’assistant du storyboard.";
  $("production-export-review").hidden=!anyPlan||count===scenes.length;$("production-export-review").disabled=disabled;
  const settings=P.captionSettings(projectCaptions);
  for(const name of ["style","size","color","position"]){$("caption-"+name).value=settings[name];$("caption-"+name).disabled=disabled;}
  window.applyStudioCaptionPreview?.();
 }
 window.refreshStudioProduction=()=>render();
 async function prepare(useAI){
  if(blocked()||!scenes.length)return;
  const key=snapshotKey();work(true);setStatus("Préparation des "+scenes.length+" scènes…");$("production-connect").hidden=true;
  try{
   // Old imported projects did not mark local illustrations. Read one at a time,
   // never decode them, and preserve the original media keys.
   const prepared=[];
   for(const s of scenes){let hasImage=A.hasImage(s);if(!hasImage){try{hasImage=!!(await readSceneMedia(s,"image"));}catch{}}
    prepared.push(hasImage&&!A.hasImage(s)?{...s,hasImage:true}:s);}
   if(key!==snapshotKey())throw Error("Le projet a changé. Aucun plan enregistré.");
   let overrides=null,error="";
   if(useAI){try{overrides=P.parseBatch(await window.videoStudioPlanRequest(P.batchMessages(prepared,topic())),prepared.length);}
    catch(e){error=e.message;$("production-connect").hidden=!/connecte/i.test(error);}}
   if(key!==snapshotKey())throw Error("Le projet a changé. Aucun plan enregistré.");
   commitScenes(prepared.map((s,i)=>withPlan(s,overrides?.[i],!!overrides)));
   setStatus(overrides?"Toutes les propositions IA sont prêtes à valider.":error?"Plans locaux prêts (IA momentanément indisponible : "+error+").":"Toutes les propositions locales sont prêtes. Aucun quota utilisé.");
  }catch(e){setStatus(e.message+" Projet précédent conservé.");}
  finally{work(false);}
 }
 $("production-prepare").onclick=()=>void prepare(false);$("production-refine").onclick=()=>void prepare(true);
 $("production-count").onchange=()=>{const before=String(projectSnapshot().planCount||6);try{if(!saveStudioPlanCount($("production-count").value))throw Error("Traitement en cours.");$("creative-plan-count").value=$("production-count").value;proposal=null;}catch(e){$("production-count").value=before;setStatus("Nombre de scènes non enregistré : "+e.message);}render(true);};
 $("production-duration").onchange=()=>{proposal=null;render(true);};
 $("production-story").onclick=async()=>{
  if(blocked()||!P.canPropose(projectSnapshot()))return;
  const key=snapshotKey(),target=P.durationChoice($("production-duration").value),count=$("production-count").value,clipMode=Number.isInteger(Number(count))&&Number(count)>=1&&Number(count)<=10;work(true);setStatus("ANGUS développe l’histoire en "+P.planCount(count,target)+" plans…");$("production-connect").hidden=true;
  try{const p=projectSnapshot(),subject=[p.title,topic()].filter(Boolean).join(" — ");
   const suggested=clipMode?P.parseClipStoryboard(await window.videoStudioPlanRequest(P.clipStoryboardMessages(subject,count,p.reference?.mode,p.scenario)),count):P.parseStoryboard(await window.videoStudioPlanRequest(P.storyboardMessages([projectSnapshot().title,topic()].filter(Boolean).join(" — "),target,projectSnapshot().reference?.mode,count,projectSnapshot().scenario)),target,count);
   if(key!==snapshotKey())throw Error("Le sujet ou les scènes ont changé. Aucun projet modifié.");
   proposal={key,scenes:suggested};setStatus(suggested.length+" scènes prêtes"+(clipMode?" · "+(suggested.length*8)+" secondes · découpage par ANGUS":"")+". Relis l’histoire, puis valide-la.");
  }catch(e){window.studioAngusText?.reportOutputError?.();setStatus(/plan|storyboard|scène/i.test(e.message)&&!/^ANGUS/.test(e.message)?e.message+" Réessaie.":"ANGUS n’a pas pu développer l’histoire. Réessaie, ton projet est conservé.");$("production-connect").hidden=!/connecte/i.test(e.message);}
  finally{work(false);}
 };
 $("production-apply").onclick=async()=>{
  if(blocked()||!proposal||proposal.key!==snapshotKey()||!P.canPropose(projectSnapshot()))return;
  if(!confirm("Utiliser ces "+proposal.scenes.length+" scènes à la place de la scène vide ? Vérifie les faits du scénario."))return;
  const key=snapshotKey(),draft=proposal;work(true);
  try{
   // Even legacy media without metadata must never be replaced by a new storyboard.
   for(const kind of ["image","clip","voice"])if(await readSceneMedia(scenes[0],kind))throw Error("La scène vierge contient déjà un média. Utilise la préparation des scènes existantes.");
   if(key!==snapshotKey())throw Error("Le projet a changé.");
   const next=draft.scenes.map(s=>withPlan({id:"s"+crypto.randomUUID(),...s}));commitScenes(next);proposal=null;setStatus("Storyboard créé. Valide les plans individuellement.");
  }catch(e){setStatus("Enregistrement impossible : "+e.message);}
  finally{work(false);}
 };
 $("production-discard").onclick=()=>{if(working)return;proposal=null;setStatus("Proposition refusée. Le projet reste intact.");render(true);};
 $("production-connect").onclick=()=>window.studioAngusText?.openConnection();
 function goReview(i){window.goStudioStep?.("edit");void selectScene(i);}
 function nextReview(){
  if(blocked())return;const i=scenes.findIndex((s,j)=>j>selectedIndex&&!P.reviewed(s,topic(),projectCaptions,projectSnapshot().format));const first=i>=0?i:scenes.findIndex(s=>!P.reviewed(s,topic(),projectCaptions,projectSnapshot().format));if(first>=0)goReview(first);
 }
 $("production-ai-next").onclick=()=>{const s=window.videoStudioMediaScene?.(),i=scenes.findIndex(a=>a.id===s?.id);if(i>=0&&P.planApproved(s,topic()))goReview(i);else window.goStudioStep?.("storyboard");};
 $("production-review-button").onclick=()=>{
  if(blocked())return;const s=selectedCard();if(!s)return;
  if(!P.planApproved(s,topic())){window.goStudioStep?.("storyboard");return;}
  try{
   if(P.reviewed(s,topic(),projectCaptions,projectSnapshot().format)){updateScene(s.id,x=>({...x,reviewApproved:null}));return;}
   const warnings=[];if(!A.hasClip(s)&&!A.hasImage(s)&&!previewHasImage)warnings.push("pas de média visuel (titre seul)");
   if(s.narration&&!s.hasVoice&&!s.voiceKey)warnings.push("narration sans voix off");
   if(!prepared){$("production-review-status").textContent="Attends que l’aperçu soit chargé.";return;}
   if((A.hasClip(s)&&!video.hasAttribute("src"))||(!A.hasClip(s)&&A.hasImage(s)&&!previewHasImage)||((s.hasVoice||s.voiceKey)&&!voice.hasAttribute("src"))){$("production-review-status").textContent="Un média annoncé est indisponible. Réimporte-le avant de valider la scène.";return;}
   if(!confirm("Valider cette scène après avoir vérifié son aperçu ?"+(warnings.length?" Attention : "+warnings.join(" ; ")+".":"")))return;
   updateScene(s.id,x=>({...x,reviewApproved:P.reviewBasis(x,topic(),projectCaptions,projectSnapshot().format)}));
  }catch(e){$("production-review-status").textContent=e.message;}
 };
 $("production-next-review").onclick=nextReview;$("production-export-review").onclick=nextReview;
 // Never silently block legacy manual projects, but require an explicit draft
 // confirmation for a guided project that still has unreviewed scenes.
 window.confirmStudioExport=()=>{if(!scenes.some(s=>s.productionPlan))return true;const n=scenes.filter(s=>!P.reviewed(s,topic(),projectCaptions,projectSnapshot().format)).length;return !n||confirm(n+" scène(s) ne sont pas validées. Exporter un brouillon non validé ?");};
 window.applyStudioCaptionPreview=()=>{
  const d=P.captionDesign(projectCaptions),key=JSON.stringify(d);if(key===appearanceKey)return;appearanceKey=key;
  const sub=$("preview-subtitle");sub.dataset.captionStyle=d.style;sub.dataset.captionPosition=d.position;sub.style.fontSize=(d.font/3)+"px";sub.style.fontWeight=String(d.weight);sub.style.color=d.ink;sub.style.background=d.background;sub.style.textShadow=d.outline?"0 1px 3px #000,0 0 4px #000":"none";
 };
 for(const name of ["style","size","color","position"])$("caption-"+name).onchange=()=>{
  if(blocked())return;const before=projectCaptions;
  projectCaptions=P.captionSettings({...P.captionSettings(before),[name]:$("caption-"+name).value});
  try{persist();$("caption-status").textContent="Style sauvegardé. Il s’appliquera à l’aperçu et au MP4.";window.applyStudioCaptionPreview();}
  catch(e){projectCaptions=before;$("caption-status").textContent=e.message;render(true);}
 };
 render(true);
})();

