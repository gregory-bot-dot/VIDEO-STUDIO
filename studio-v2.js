(() => {
"use strict";
const steps=[["project","Projet"],["storyboard","Storyboard"],["ai","Génération IA"],["edit","Montage"],["export","Export"]];
const el=id=>document.getElementById(id);
const buttons=[...document.querySelectorAll(".step-button")];
const storageKey="video-studio.active-step.v2";
let libraryPage="",active="project",timelineSignature="",lastClock="",lastSelected=-1;
const seconds=n=>String(Math.floor(Math.max(0,n)/60))+":"+String(Math.floor(Math.max(0,n)%60)).padStart(2,"0");
function libraryView(page=""){
 libraryPage=page;window.studioLibraryPage=page;
 el("creation-home").hidden=!!page;el("library-home").hidden=!page;
 for(const panel of document.querySelectorAll("[data-library-page]"))panel.hidden=panel.dataset.libraryPage!==page;
 for(const button of document.querySelectorAll("[data-library]"))button.setAttribute("aria-pressed",String(button.dataset.library===page));
 document.querySelector(".step-actions").hidden=!!page||active==="project";
 el("project-page-title").textContent=({projects:"Mes projets",trash:"Corbeille",import:"Importer",backup:"Sauvegardes"})[page]||"Ton projet";
}
function go(step,{sceneId=null,scroll=true,library=""}={}){
 const index=steps.findIndex(s=>s[0]===step);if(index<0||window.studioExportWorking?.())return;
 libraryView(step==="project"?library:"");if(active===step&&window.studioActiveStep===step){if(step==="project"&&library)refreshProjectLibrary();if(step==="project"&&scroll)window.scrollTo({top:0,behavior:"instant"});if(step==="ai"&&sceneId)window.selectVideoAIScene?.(sceneId);return;}
 if(active==="project")disposeLibraryThumbs();
 if(active==="edit"){previewEpoch++;clearPreviewMedia();}
 if(active==="storyboard"){renderGeneration++;disposeThumbs();el("scene-list").replaceChildren();}
 active=step;window.studioActiveStep=step;libraryView(step==="project"?library:"");
 for(const [id] of steps)el("step-"+id).hidden=id!==step;
 for(const [i,b] of buttons.entries()){if(i===index)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");b.dataset.passed=String(i<index);}
 el("workflow-progress-bar").style.width=((index+1)*20)+"%";
 el("step-position").textContent=(index+1)+" / 5";
 el("step-prev").disabled=index===0;el("step-prev").textContent=index?"← "+steps[index-1][1]:"← Retour";
 el("step-next").textContent=index<4?steps[index+1][1]+" →":"Revoir montage"; 
 try{localStorage.setItem(storageKey,step);}catch{}
 if(scroll)window.scrollTo({top:0,behavior:"instant"});
 updateSummary();
 if(step==="project")refreshProjectLibrary();
 if(step==="storyboard")void renderScenes();
 if(step==="edit"){renderTimeline(true);void renderPreview();}
 if(step==="ai")window.selectVideoAIScene?.(sceneId);
 window.refreshVideoAIStatus?.();
}
window.goStudioStep=go;
window.openStudioLibrary=page=>go("project",{library:page});
for(const button of document.querySelectorAll("[data-library]"))button.onclick=()=>window.openStudioLibrary(button.dataset.library);
el("library-return").onclick=()=>go("project");
window.showStudioGeneration=mode=>{
 const image=mode==="image";
 el("image-tools").hidden=!image;el("video-tools").hidden=image;el("video-side").hidden=image;
 for(const [id,on] of [["show-image",image],["show-video",!image]]){el(id).setAttribute("aria-pressed",String(on));el(id).classList.toggle("button-primary",on);el(id).classList.toggle("button-secondary",!on);}
 document.getElementById("video-ai-dialog").classList.toggle("image-only",image);
};
el("show-image").onclick=()=>window.showStudioGeneration("image");
el("show-video").onclick=()=>window.showStudioGeneration("video");
window.showStudioGeneration("image");
function countClips(){return scenes.filter(s=>s.hasClip||s.clipUrl).length;}
function updateSummary(){
 window.refreshStudioReference?.();window.refreshStockCredits?.();window.refreshStudioProduction?.();window.refreshStudioMontage?.();window.refreshStorylabImage?.();
 const total=scenes.reduce((n,s)=>n+(Number(s.duration)||0),0);
 el("project-clips").textContent=countClips();el("board-summary").textContent=scenes.length+" scènes · "+seconds(total);el("board-selected").textContent=selectedCard()?"Scène "+(selectedIndex+1)+" sélectionnée":"";
 if(active==="edit")renderTimeline();
 if(active==="export"){
 const units=[["Scènes",scenes.length],["Durée",seconds(total)],["Clips vidéo",countClips()],["Voix",scenes.filter(s=>s.hasVoice).length]];
 el("export-summary").replaceChildren(...units.map(([label,value])=>{const box=document.createElement("div"),v=document.createElement("strong");v.textContent=value;box.append(v,document.createTextNode(label));return box;}));
 }
}
function renderTimeline(force=false){
 const signature=JSON.stringify(scenes.map(s=>[s.id,s.title,s.duration,!!(s.hasClip||s.clipUrl)]));
 if(force||signature!==timelineSignature){
  const track=el("timeline-track");track.replaceChildren();let start=0;
  scenes.forEach((s,i)=>{
    const item=document.createElement("button");item.type="button";item.className="timeline-item";item.style.width=Math.max(86,Math.min(320,(Number(s.duration)||1)*23))+"px";item.dataset.media=s.hasClip||s.clipUrl?"clip":"still";item.setAttribute("aria-label","Scène "+(i+1)+" · "+s.title+" · "+s.duration+" secondes");
    const a=document.createElement("span");a.textContent=seconds(start)+" – "+seconds(start+Number(s.duration));const title=document.createElement("strong");title.textContent=s.title;const m=document.createElement("em");m.textContent=(s.hasClip||s.clipUrl?"Clip":"Image")+" · "+s.duration+" s";
    item.append(a,title,m);item.addEventListener("click",()=>{if(!editorBusy())void selectScene(i)});track.append(item);start+=Number(s.duration)||0;
  });timelineSignature=signature;lastSelected=-1;
 }
 selectionChanged();
}
function selectionChanged(){
 el("board-selected").textContent=selectedCard()?"Scène "+(selectedIndex+1)+" sélectionnée":"";
 window.refreshStudioProduction?.();window.refreshStudioMontage?.();window.refreshStorylabImage?.();
 if(active!=="edit")return;
 const track=el("timeline-track");for(const [i,item] of Array.from(track.children).entries())item.setAttribute("aria-pressed",String(i===selectedIndex));
 el("move-previous").disabled=editorBusy()||selectedIndex<=0;el("move-next").disabled=editorBusy()||selectedIndex>=scenes.length-1;el("edit-selected").disabled=editorBusy()||!selectedCard();
 if(lastSelected!==selectedIndex){lastSelected=selectedIndex;const item=track.children[selectedIndex],scroller=el("timeline-scroll");if(item&&scroller){const left=item.offsetLeft,right=left+item.offsetWidth;if(left<scroller.scrollLeft)scroller.scrollLeft=left;else if(right>scroller.scrollLeft+scroller.clientWidth)scroller.scrollLeft=right-scroller.clientWidth;}}
}
window.onStudioProjectChanged=updateSummary;window.onStudioSelection=selectionChanged;
window.onStudioPlayback=(passed,total)=>{if(active!=="edit")return;const clock=seconds(passed)+" / "+seconds(total);if(clock!==lastClock){lastClock=clock;el("timeline-time").textContent=clock;}if(lastSelected!==selectedIndex)selectionChanged();};
buttons.forEach(b=>b.addEventListener("click",()=>go(b.dataset.step)));
el("step-prev").onclick=()=>go(steps[Math.max(0,steps.findIndex(s=>s[0]===active)-1)][0]);
el("step-next").onclick=()=>{const i=steps.findIndex(s=>s[0]===active);go(i<4?steps[i+1][0]:"edit")};
el("review-montage").onclick=()=>go("edit");el("export-backup").onclick=()=>{window.openStudioLibrary("backup");document.querySelector(".backup-panel").open=true;el("backup-create").click();el("backup-status").scrollIntoView({block:"center"});};
el("ai-global-open").onclick=()=>{go("ai");window.showStudioGeneration("video");};
el("edit-selected").onclick=()=>openEditor(selectedIndex);
for(const [id,delta] of [["move-previous",-1],["move-next",1]])el(id).onclick=async()=>{try{if(await moveSelectedScene(delta)){el("timeline-status").textContent="Scène déplacée et ordre enregistré.";renderTimeline();}}catch(e){el("timeline-status").textContent="Ordre inchangé : "+e.message;}};
let initial="project";try{const saved=localStorage.getItem(storageKey);if(steps.some(s=>s[0]===saved))initial=saved;}catch{}
if(readHandoffId())initial="project";
// AI script loads next; defer restoration of its step until it is available.
active="";window.studioActiveStep="";if(initial==="ai")setTimeout(()=>go(initial,{scroll:false}),0);else go(initial,{scroll:false,library:readHandoffId()?"import":""});
})();

