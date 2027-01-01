(function(root,factory){
 const helpers=factory();
 if(typeof module==="object"&&module.exports){module.exports=helpers;return;}
 const $=id=>document.getElementById(id);
 if(!$("stock-panel"))return;
 const {wavDuration,mp4Header}=helpers;
 let working=false,currentKey="",stockItems=[],voiceBlob=null,voiceUrl="",voiceSeconds=0,voiceRecord=null,activeTab="ai",planAdvice=null,recommendedSource="stock";
 const keys=new Map();
 const USER_CACHE="video-studio.stock-cache.v1",VOICE_PENDING="video-studio.voice-pending.v1.";
 const scene=()=>window.videoStudioMediaScene?.();
 const owner=()=>window.videoStudioMediaOwner?.()||"";
 const context=()=>({projectId,sceneId:scene()?.id,owner:owner()});
 const matches=c=>c&&c.projectId===projectId&&c.sceneId===scene()?.id&&c.owner===owner();
 const keyFor=c=>VOICE_PENDING+JSON.stringify([c.owner,c.projectId,c.sceneId]);
 function pending(){const c=context();if(!c.owner||!c.sceneId)return null;try{const p=JSON.parse(localStorage.getItem(keyFor(c))||"null");return matches(p)?p:null;}catch{return null;}}
 function writePending(p,c=context()){if(!c.owner||!c.sceneId)throw Error("Session ou scène absente.");if(p)localStorage.setItem(keyFor(c),JSON.stringify(p));else localStorage.removeItem(keyFor(c));}
 const stockStatus=s=>{$("stock-status").textContent=s;};
 const voiceStatus=s=>{$("voice-status").textContent=s;};
 const request=(route,body)=>window.videoStudioMediaRequest(route,body);
 const blocked=()=>working||window.videoStudioMediaBlocked?.()||editorBusy()||!window.videoStudioMediaReady?.()||!scene();
 const update=()=>window.refreshVideoAIControls?.();
 window.studioMediaWorking=()=>working;
 function work(v){working=v;update();}
 function closeVoice(){if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl="";voiceBlob=null;voiceRecord=null;voiceSeconds=0;$("voice-result").pause();$("voice-result").removeAttribute("src");$("voice-result-panel").hidden=true;}
 function selectTab(tab){
  activeTab=tab;$("ai-form").hidden=tab!=="ai";$("stock-panel").hidden=tab!=="stock";
  $("media-tab-ai").setAttribute("aria-pressed",String(tab==="ai"));$("media-tab-stock").setAttribute("aria-pressed",String(tab==="stock"));
 }
 $("media-tab-ai").onclick=()=>selectTab("ai");$("media-tab-stock").onclick=()=>selectTab("stock");
 function cacheRows(){try{const v=JSON.parse(localStorage.getItem(USER_CACHE)||"[]");return Array.isArray(v)?v.filter(x=>x&&Date.now()-x.at<86400000):[];}catch{return [];}}
 function cacheID(p,q,orientation){return JSON.stringify([owner(),p,q.toLowerCase(),orientation]);}
 function cached(k){return cacheRows().find(x=>x.key===k)?.result;}
 function cachePut(k,data){try{localStorage.setItem(USER_CACHE,JSON.stringify([{key:k,at:Date.now(),result:data},...cacheRows().filter(x=>x.key!==k)].slice(0,30)));}catch{}}
 function safeURL(value,hosts,type){
  try{const u=new URL(value);return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&hosts.includes(u.hostname)&&(!type||u.pathname.toLowerCase().endsWith(type))?u.href:null;}catch{return null;}
 }
 const providerName=p=>p==="pexels"?"Pexels":"Pixabay";
 function renderStock(){
  const target=$("stock-results");target.replaceChildren();
  for(const item of stockItems){
   if(!["pexels","pixabay"].includes(item.provider))continue;
   const page=safeURL(item.page,item.provider==="pexels"?["www.pexels.com"]:["pixabay.com"]);
   const video=safeURL(item.video,item.provider==="pexels"?["videos.pexels.com","static-videos.pexels.com"]:["cdn.pixabay.com"],".mp4");
   if(!page||!video)continue;
   const box=document.createElement("article");box.className="stock-card";
   const thumb=safeURL(item.thumbnail,item.provider==="pexels"?["images.pexels.com","static-videos.pexels.com"]:["cdn.pixabay.com"]);
   if(thumb){const img=document.createElement("img");img.src=thumb;img.alt="Aperçu de la vidéo";img.loading="lazy";img.referrerPolicy="no-referrer";box.append(img);}
   const title=document.createElement("strong");title.textContent=item.title||"Vidéo";box.append(title);
   const detail=document.createElement("p");detail.className="helper";detail.textContent=[providerName(item.provider)+" · "+(item.author||"Auteur non renseigné"),item.duration?item.duration+" s":"",item.width&&item.height?item.width+" × "+item.height:""].filter(Boolean).join(" · ");box.append(detail);
   const actions=document.createElement("div");actions.className="stock-actions";
   const link=document.createElement("a");link.href=page;link.target="_blank";link.rel="noopener noreferrer";link.className="button button-secondary";link.textContent="Voir la source";actions.append(link);
   const use=document.createElement("button");use.type="button";use.className="button button-primary stock-use";use.textContent="Utiliser";use.disabled=blocked();use.onclick=()=>void importStock(item);actions.append(use);box.append(actions);target.append(box);
  }
 }
 $("stock-provider").onchange=()=>{
  const p=$("stock-provider").value;$("stock-key").value=keys.get(p)||"";stockItems=[];renderStock();stockStatus("Recherche "+providerName(p)+".");
 };
 $("stock-key").oninput=()=>keys.set($("stock-provider").value,$("stock-key").value.trim());
 async function searchBank(p,q,orientation){
  const k=cacheID(p,q,orientation),prior=cached(k);
  const data=prior?{...prior,cached:true}:await(await request("stock/search",{provider:p,query:q,orientation,key:keys.get(p)||""})).json();
  if(!Array.isArray(data.items))throw Error("Résultat de recherche invalide.");
  if(!prior)cachePut(k,data);return data;
 }
 const P=window.StudioProduction;
 const chosenVoice=()=>{if(!window.videoStudioVoiceProfilesReady?.())return "neutral";const p=$("voice-profile").value;return p==="auto"?P.voiceProfile(scene(),projectSnapshot().topic):Object.hasOwn(P.profiles,p)?p:"neutral";};
 const sourceNames={stock:"Vidéos libres",ai:"Clip IA",image:"Illustration animée",keep:"Clip existant"};
 function renderAdvice(s){
  const a=window.StudioAssist.recommendation(s),saved=s?P.currentPlan(s,projectSnapshot().topic):null,validPlan=planAdvice&&planAdvice.signature===JSON.stringify([s?.title,s?.visual,s?.narration]);
  const preferred=a.source==="keep"?"keep":validPlan&&(planAdvice.source!=="image"||window.StudioAssist.hasImage(s))?planAdvice.source:saved&&saved.source!=="keep"&&(saved.source!=="image"||window.StudioAssist.hasImage(s))?saved.source:a.source;
  recommendedSource=preferred;
  $("scene-advice-label").textContent="Source conseillée : "+sourceNames[preferred];
  $("scene-advice-action").textContent={stock:"Rechercher les plans adaptés",ai:"Préparer un clip IA",image:"Voir l’animation locale",keep:"Voir le clip existant"}[preferred];
  $("scene-search").hidden=preferred==="stock";
  $("scene-advice-text").textContent=preferred===a.source?a.reason:"Proposition de l’IA selon le contenu. Aucun changement de média sans ta validation.";
 }
 $("scene-advice-action").onclick=()=>{
  if(working||editorBusy()||window.videoStudioMediaBlocked?.()||!scene())return;
  if(recommendedSource==="stock"){void $("scene-search").onclick();return;}
  if(recommendedSource==="ai"){selectTab("ai");$("ai-form").scrollIntoView?.({block:"start"});return;}
  const index=scenes.findIndex(s=>s.id===scene()?.id);if(index>=0){window.goStudioStep?.("edit");void selectScene(index);}
 };
 $("scene-search").onclick=async()=>{
  if(blocked())return;
  const c=context(),s=scene(),signature=JSON.stringify([s.title,s.visual,s.narration]),unchanged=()=>matches(c)&&JSON.stringify([scene()?.title,scene()?.visual,scene()?.narration])===signature;
  selectTab("stock");work(true);stockStatus("Préparation des mots-clés de la scène…");
  try{
   const prepared=P.currentPlan(s,projectSnapshot().topic);let q=prepared?.query||window.StudioAssist.localQuery(s),local=true;
   try{if(prepared?.query){local=false;}else{const plan=window.StudioAssist.parsePlan(await window.videoStudioPlanRequest(window.StudioAssist.planMessages(s,projectSnapshot().topic)));if(!unchanged())return;q=plan.query;planAdvice={...plan,signature};local=false;renderAdvice(s);}}catch{}
   if(!unchanged())return;
   if(!q){stockStatus("Ajoute une description de la scène ou des mots-clés.");return;}
   $("stock-query").value=q;const orientation=$("stock-portrait").checked?"portrait":"all";
   stockStatus("Recherche Pexels et Pixabay : "+q+"…");
   const providers=["pexels","pixabay"],results=await Promise.allSettled(providers.map(p=>searchBank(p,q,orientation)));
   if(!unchanged())return;
   const items=[],messages=[];let needsKey=false;
   for(const [i,r] of results.entries()){
    if(r.status==="fulfilled"){items.push(...r.value.items);messages.push(providerName(providers[i])+" : "+r.value.items.length+" résultat(s)"+(r.value.cached?" (cache)":r.value.quota?.remaining!=null?" ("+r.value.quota.remaining+" requêtes restantes)":""));}
    else{if(r.reason?.code==="KEY_REQUIRED")needsKey=true;messages.push(providerName(providers[i])+" : "+(r.reason?.message||"indisponible"));}
   }
   if(results.some(r=>r.status==="fulfilled")){stockItems=items;renderStock();}
   if(needsKey)$("stock-credentials").open=true;
   stockStatus((local?"Mots-clés locaux (IA texte indisponible). ":prepared?.query?"Mots-clés du plan préparé. ":"Mots-clés proposés par l’IA. ")+messages.join(" · ")+". Choisis un clip ou modifie les mots-clés.");
  }catch(e){if(unchanged())stockStatus(e.message);}
  finally{work(false);}
 };
 $("stock-form").addEventListener("submit",async e=>{
  e.preventDefault();if(blocked())return;
  const c=context(),p=$("stock-provider").value,q=$("stock-query").value.trim(),orientation=$("stock-portrait").checked?"portrait":"all";
  if(!q){stockStatus("Indique des mots-clés.");return;}
  work(true);stockStatus("Recherche "+providerName(p)+"…");
  try{
   const data=await searchBank(p,q,orientation);
   if(!matches(c))return;stockItems=data.items;renderStock();
   const q=data.quota;
   stockStatus(stockItems.length+" vidéo(s) compatible(s)"+(data.cached?" · résultats en cache (24 h)":q?.remaining!=null?" · "+q.remaining+" requêtes restantes":"")+(stockItems.length?"":" · essaie d'autres mots-clés ou désactive le filtre vertical")+".");
  }catch(e){if(matches(c)){stockStatus(e.message);if(e.code==="KEY_REQUIRED")$("stock-credentials").open=true;}}
  finally{work(false);}
 });
 async function importStock(item){
  if(blocked())return;const c=context(),s=scene(),oldClip=s.clipKey??null,oldURL=s.clipUrl??null;
  if((s.hasClip||s.clipUrl||s.clipKey)&&!confirm("Remplacer le clip de cette scène seulement après l’import réussi ?"))return;
  work(true);stockStatus("Téléchargement de la vidéo sélectionnée…");
  try{
   const r=await request("stock/download",{provider:item.provider,url:item.video});
   if(Number(r.headers.get("content-length"))>25*1024*1024)throw Error("Clip trop volumineux.");
   const b=await r.blob();if(!b.size||b.size>25*1024*1024||!mp4Header(await b.slice(0,12).arrayBuffer()))throw Error("Fichier MP4 incompatible ou trop volumineux.");
   const now=scene();if(!matches(c)||(now.clipKey??null)!==oldClip||(now.clipUrl??null)!==oldURL||editorBusy())throw Error("La scène a changé. Aucun remplacement.");
   await attachGeneratedClip(now.id,new Blob([b],{type:"video/mp4"}),{preserveSelection:window.studioActiveStep!=="ai",source:item});
   stockStatus("Clip "+providerName(item.provider)+" enregistré dans cette scène. Son original coupé ; crédits conservés.");
   refreshCredits();
  }catch(e){stockStatus(e.message+" Le clip précédent reste intact.");}finally{work(false);}
 }
 function showVoice(b,p,seconds){
  closeVoice();voiceBlob=b;voiceRecord=p;voiceSeconds=seconds;voiceUrl=URL.createObjectURL(b);$("voice-result").src=voiceUrl;$("voice-result-panel").hidden=false;$("voice-fit").checked=true;
  voiceStatus("Voix "+(P.profiles[p.profile]||P.profiles.neutral).label.toLowerCase()+" prête · "+seconds.toFixed(1)+" s. Écoute puis valide : la durée sera adaptée à la voix si l’option reste cochée.");
 }
 async function retrieveVoice(p,c){
  if(!p.url){if(!p.event_id)throw Error("Aucun identifiant de suivi reçu. Abandonne le suivi seulement si nécessaire.");voiceStatus("Synthèse vocale gratuite en cours…");const result=await(await request("voice/result",{event_id:p.event_id})).json();if(!matches(c))throw Error("Scène modifiée.");p={...p,url:result.url};writePending(p,c);}
  voiceStatus("Récupération du WAV…");const r=await request("voice/download",{url:p.url});const b=await r.blob();
  if(!b.size||b.size>8*1024*1024)throw Error("Fichier vocal trop volumineux ou vide.");
  const wav=new Blob([b],{type:"audio/wav"}),seconds=wavDuration(await wav.arrayBuffer());if(!matches(c)||String(scene()?.narration||"").trim()!==p.text)throw Error("La narration a changé. Abandonne le suivi pour préparer la nouvelle voix.");
  showVoice(wav,p,seconds);
 }
 async function synthesize(resume){
  if(blocked())return;
  const c=context(),s=scene(),n=String(s?.narration||"").trim();let p=pending();
  if(!n||n.length>600){voiceStatus("Prépare une narration de 1 à 600 caractères dans le storyboard.");return;}
  if(!resume){if(p){voiceStatus("Une voix est déjà en attente. Récupère-la ou abandonne son suivi.");return;}if(!confirm("Envoyer le texte de cette scène au moteur public Piper-Plus ?"))return;}
  work(true);
  try{
   if(!resume){
    closeVoice();p={...c,text:n,profile:chosenVoice(),oldVoice:s.voiceKey??null,uncertain:true};writePending(p,c);voiceStatus("Envoi du texte au moteur CPU gratuit…");
    try{const result=await(await request("voice/start",{text:n,profile:p.profile})).json();if(!/^[a-f0-9]{32}$/i.test(result.event_id||""))throw Error("Identifiant voix absent.");p={...p,event_id:result.event_id,uncertain:false};writePending(p,c);}
    catch(e){if([400,401,403,413,429].includes(e.httpStatus))writePending(null,c);throw e;}
   }
   if(!p||p.text!==n)throw Error("La narration d’origine a changé. Abandonne ce suivi.");
   await retrieveVoice(p,c);
  }catch(e){if(matches(c)){if(e.httpStatus===422)writePending(null,c);voiceStatus(e.message+" La voix précédente reste intacte.");}}
  finally{work(false);}
 }
 $("voice-generate").onclick=()=>void synthesize(false);
 $("voice-resume").onclick=()=>void synthesize(true);
 $("voice-forget").onclick=()=>{if(!working&&confirm("Abandonner ce suivi (la voix déjà associée à la scène reste intacte) ?")){writePending(null);closeVoice();voiceStatus("Suivi abandonné.");update();}};
 $("voice-attach").onclick=async()=>{
  if(blocked()||!voiceBlob||!voiceRecord||!matches(voiceRecord))return;
  const s=scene(),p=voiceRecord;
  if(String(s.narration||"").trim()!==p.text||(s.voiceKey??null)!==p.oldVoice){voiceStatus("La narration ou la voix précédente a changé. Aucun remplacement.");return;}
  if((s.hasVoice||s.voiceKey)&&!confirm("Remplacer la voix de cette scène ?"))return;
  const duration=$("voice-fit").checked?window.StudioAssist.voiceFit(voiceSeconds):null;
  work(true);try{
   await attachGeneratedVoice(s.id,voiceBlob,{preserveSelection:window.studioActiveStep!=="ai",duration});writePending(null);closeVoice();voiceStatus("Voix off enregistrée dans la scène"+(duration?" · durée adaptée à "+duration+" s.":"."));
  }catch(e){voiceStatus(e.message+" La voix précédente reste intacte.");}finally{work(false);}
 };
 function refreshCredits(){
  const container=$("stock-credits"),panel=$("stock-credits-panel");if(!container||!panel)return;
  const credits=scenes.map((s,i)=>({s,i,source:normalizedClipSource(s.clipSource)})).filter(x=>x.source&&(x.s.hasClip||x.s.clipUrl||x.s.clipKey));
  panel.hidden=!credits.length;container.replaceChildren();
  for(const {i,source} of credits){const li=document.createElement("li"),a=document.createElement("a");a.href=source.page;a.target="_blank";a.rel="noopener noreferrer";a.textContent=providerName(source.provider)+" — "+(source.author||"Auteur non renseigné");li.append(document.createTextNode("Scène "+(i+1)+" : "),a);container.append(li);}
  $("stock-copy-credits").onclick=async()=>{
   try{await navigator.clipboard.writeText(credits.map(({i,source})=>"Scène "+(i+1)+" : "+providerName(source.provider)+" — "+source.author+" — "+source.page).join("\n"));$("stock-credit-status").textContent="Crédits copiés.";}catch{$("stock-credit-status").textContent="Copie les liens manuellement.";}
  };
 }
 $("voice-profile").onchange=()=>window.refreshStudioMedia?.();
 window.refreshStockCredits=refreshCredits;
 window.refreshStudioMedia=()=>{
  const c=context(),s=scene(),key=JSON.stringify(c);
  if(currentKey!==key&&!working){currentKey=key;planAdvice=null;stockItems=[];$("voice-profile").value="auto";renderStock();closeVoice();$("stock-query").value=(s&&P.currentPlan(s,projectSnapshot().topic)?.query)||String(s?.visual||s?.title||"").slice(0,100);stockStatus("Recherche par mots-clés, puis choisis un clip.");voiceStatus("Aucune voix générée pour cette sélection.");}
  const p=pending(),disabled=blocked();renderAdvice(s);$("scene-search").disabled=disabled;$("scene-advice-action").disabled=working||editorBusy()||!!window.videoStudioMediaBlocked?.()||!s||(recommendedSource==="stock"&&disabled);$("voice-scene-text").textContent=s?.narration||"Ajoute une narration dans le storyboard.";
  $("stock-search").disabled=disabled;$("stock-provider").disabled=working;$("stock-query").disabled=working;$("stock-key").disabled=working;$("stock-portrait").disabled=working;
  for(const button of $("stock-results").querySelectorAll(".stock-use"))button.disabled=disabled;
  $("voice-profile").disabled=working||!!p||!window.videoStudioVoiceProfilesReady?.();$("voice-profile-note").textContent=window.videoStudioVoiceProfilesReady?.()?"Débit proposé : "+P.profiles[chosenVoice()].label+" (même voix française).":"Débit standard tant que le nouveau moteur vocal n’est pas confirmé." ;
  $("voice-generate").disabled=disabled||!!p||!String(s?.narration||"").trim();
  $("voice-resume").hidden=!p?.event_id||!!voiceBlob;$("voice-resume").disabled=disabled;
  $("voice-forget").textContent=voiceBlob?"Refuser cette voix":"Abandonner le suivi voix";$("voice-forget").hidden=!p;$("voice-forget").disabled=working;
  $("voice-attach").disabled=disabled||!voiceBlob;
  refreshCredits();
 };
 // Delete individual job markers with the permanently deleted project.
 const discard=root.discardDeletedVideoJobs;
 root.discardDeletedVideoJobs=(removed,retained)=>{discard?.(removed,retained);try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(VOICE_PENDING)){const p=JSON.parse(localStorage.getItem(k)||"null");if(p?.projectId===removed.id)localStorage.removeItem(k);}}}catch{}};
 root.refreshStudioMedia();
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 function mp4Header(buffer){const a=new Uint8Array(buffer);return a.length>=12&&String.fromCharCode(...a.slice(4,8))==="ftyp";}
 function wavDuration(buffer){
  const d=new DataView(buffer);if(d.byteLength<44||d.getUint32(0)!==0x52494646||d.getUint32(8)!==0x57415645)throw Error("Fichier WAV non reconnu.");
  let byteRate=0,bytes=0;
  for(let i=12;i+8<=d.byteLength;){const id=d.getUint32(i),size=d.getUint32(i+4,true),end=i+8+size;
   if(end>d.byteLength)throw Error("Fichier WAV incomplet.");
   if(id===0x666d7420&&size>=16){const pcm=d.getUint16(i+8,true);if(pcm!==1&&pcm!==3)throw Error("Encodage WAV incompatible.");byteRate=d.getUint32(i+16,true);}
   if(id===0x64617461)bytes=size;i=end+(size%2);
  }
  const seconds=bytes/byteRate;if(!Number.isFinite(seconds)||seconds<=0||seconds>600)throw Error("Durée WAV invalide.");return seconds;
 }
 return {mp4Header,wavDuration};
});
