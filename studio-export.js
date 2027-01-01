/* Local, real-time MP4 rendering. No external encoder, GPU API or paid service. */
(()=>{
"use strict";
const el=id=>document.getElementById(id);
const canvas=el("export-canvas"),button=el("export-mp4"),cancel=el("export-cancel"),download=el("export-file");
let W=720,H=1280;const FPS=24,MAX_BYTES=100*1024*1024,MAX_SECONDS=180;
let running=false,cancelled=false,outputUrl="",recording=null,subtitleUrl="",cueCache=new WeakMap();
window.studioExportWorking=()=>running;
function supportedMime(){
 if(typeof MediaRecorder!=="function"||typeof canvas?.captureStream!=="function")return "";
 for(const mime of ["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4"]){try{if(MediaRecorder.isTypeSupported?.(mime))return mime;}catch{}}
 return "";
}
const progress=message=>{el("export-status").textContent=message;};
function check(){if(cancelled||document.hidden)throw Error("Export interrompu. Garde Video Studio visible et l’écran allumé.");}
function releaseOutput(){if(outputUrl)URL.revokeObjectURL(outputUrl);outputUrl="";download.hidden=true;download.removeAttribute("href");}
window.resetStudioExport=()=>{if(!running){releaseOutput();if(subtitleUrl)URL.revokeObjectURL(subtitleUrl);subtitleUrl="";el("export-progress").hidden=true;if(supportedMime())progress("Prêt pour le rendu de ce projet.");}};
function active(value){running=value;button.disabled=value||!supportedMime();cancel.hidden=!value;el("export-subtitles").disabled=value;el("export-srt").disabled=value;el("export-fit").disabled=value;el("export-format").disabled=value;el("export-motion").disabled=value;controls();}
function onceEvent(target,event,errorEvent="error",timeout=12000){
 return new Promise((resolve,reject)=>{
  const finish=(error)=>{clearTimeout(timer);target.removeEventListener(event,onReady);target.removeEventListener(errorEvent,onError);error?reject(error):resolve();};
  const onReady=()=>finish(),onError=()=>finish(Error("Média ou encodeur incompatible."));
  const timer=setTimeout(()=>finish(Error("Délai de chargement dépassé.")),timeout);
  target.addEventListener(event,onReady,{once:true});target.addEventListener(errorEvent,onError,{once:true});
 });
}
async function mediaBlob(scene,kind){
 const local=await readSceneMedia(scene,kind);if(local?.size)return local;
 const url=kind==="voice"?"":safeHttps(scene[kind+"Url"]);
 if(url){const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout?.(15000)});if(!response.ok)throw Error("Média distant indisponible : "+scene.title+". Importe-le depuis Fichiers.");const blob=await response.blob();if(!blob.size||blob.size>25*1024*1024)throw Error("Média distant vide ou trop volumineux.");return blob;}
 if(kind==="clip"&&scene.hasClip||kind==="voice"&&(scene.hasVoice||scene.voiceKey)||kind==="image"&&(scene.imageKey||scene.hasImage))throw Error("Média local manquant : "+scene.title+".");
 return null;
}
function fitRect(iw,ih,cover=false){const scale=(cover?Math.max:Math.min)(W/iw,H/ih),w=iw*scale,h=ih*scale;return [(W-w)/2,(H-h)/2,w,h];}
function imageMotionRect(iw,ih,cover,motion,progress){
 const base=fitRect(iw,ih,cover);if(!["zoom","pan"].includes(motion))return base;
 const t=Math.max(0,Math.min(1,progress)),ease=t*t*(3-2*t);
 // The slight zoom/pan applies only to photographs; real clips retain their pixels.
 const z=motion==="zoom"?1+0.12*ease:1.10,w=base[2]*z,h=base[3]*z;
 const offset=motion==="pan"?Math.min(W*.04,Math.max(0,(w-W)/2))*(2*ease-1):0;
 return [(W-w)/2+offset,(H-h)/2,w,h];
}
function wrap(ctx,text,width){const lines=[];let line="";for(const word of String(text||"").trim().split(/\s+/)){if(!word)continue;const candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>width){lines.push(line);line=word;}else line=candidate;}if(line)lines.push(line);return lines;}
function draw(ctx,scene,img,clip,elapsed,duration,subtitles,cover,motion="none",captionOptions=null,tailFrame=null,opacity=0){
 ctx.fillStyle="#101321";ctx.fillRect(0,0,W,H);
 const tail=clip?window.StudioProduction?.tailProgress(duration/1000,clip.duration,elapsed/1000):null;
 const extending=tail!=null,source=extending?(img||tailFrame||(clip.readyState>=2?clip:null)):(clip&&clip.readyState>=2?clip:img);
 if(source){const iw=source.videoWidth||source.naturalWidth||source.width,ih=source.videoHeight||source.naturalHeight||source.height;
  if(iw&&ih)ctx.drawImage(source,...(source===clip&&!extending?fitRect(iw,ih,cover):imageMotionRect(iw,ih,cover,motion==="auto"?(window.StudioAssist?.motionFor(scene,iw,ih)||"zoom"):motion,extending?tail:elapsed/duration)));}

 if(!source){
  ctx.fillStyle="#f1f3fc";ctx.font="bold 44px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
  const lines=wrap(ctx,scene.title||"Scène",W-120);lines.forEach((line,i)=>ctx.fillText(line,W/2,H*.43+(i-(lines.length-1)/2)*54,W-120));
 }
 if(subtitles&&(scene.subtitle||scene.narration)){
  const design=window.StudioProduction?.captionDesign(captionOptions)||{font:35,line:45,weight:600,background:"rgba(0,0,0,.76)",ink:"#fff",position:"bottom",outline:false};
  ctx.font=design.weight+" "+design.font+"px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
  const assist=window.StudioAssist;
  if(assist&&!cueCache.has(scene))cueCache.set(scene,assist.cues(scene));
  const caption=assist?assist.captionAt(cueCache.get(scene),elapsed/1000):(scene.subtitle||scene.narration);
  const shown=wrap(ctx,caption,W-100),height=shown.length*design.line+36,y=design.position==="center"?(H-height)/2:Math.max(12,H-Math.round(H*.11)-height);
  if(design.background!=="transparent"){ctx.fillStyle=design.background;ctx.fillRect(28,y,W-56,height);}
  ctx.fillStyle=design.ink;shown.forEach((line,i)=>{const cy=y+18+design.line/2+i*design.line;if(design.outline&&ctx.strokeText){ctx.lineWidth=5;ctx.strokeStyle="#07090d";ctx.strokeText(line,W/2,cy,W-84);}ctx.fillText(line,W/2,cy,W-84);});
 }
 if(opacity>0){ctx.fillStyle="rgba(0,0,0,"+opacity+")";ctx.fillRect(0,0,W,H);}
}
async function prepareScene(scene,video,audio,urls){
 const [clipBlob,voiceBlob]=await Promise.all([mediaBlob(scene,"clip"),mediaBlob(scene,"voice")]);
 check();let img=null;
 const make=blob=>{const url=URL.createObjectURL(blob);urls.push(url);return url;};
 for(const [element,blob] of [[video,clipBlob],[audio,voiceBlob]]){
  element.pause();element.removeAttribute("src");element.load();
  if(blob){const ready=onceEvent(element,"loadeddata");element.src=make(blob);element.load();await ready;}
 }
 // Only load the optional illustration when it can be used, to protect mobile memory.
 const short=clipBlob&&Number.isFinite(video.duration)&&Number(scene.duration)-video.duration>=.15;
 if(!clipBlob||short){
  try{const imageBlob=await mediaBlob(scene,"image");if(imageBlob){img=new Image();const ready=onceEvent(img,"load");img.src=make(imageBlob);await ready;}}
  catch(e){if(!clipBlob)throw e;img=null;} // keep the usable clip if its optional tail image is missing
 }
 return {img,clip:clipBlob?video:null,voice:voiceBlob?audio:null,tailFrame:null,lastFrameTime:-1};
}
function releaseScene(video,audio,urls){for(const media of [video,audio]){media.pause();media.removeAttribute("src");media.load();}for(const url of urls.splice(0))URL.revokeObjectURL(url);}
function captureTailFrame(prepared,sceneSeconds,elapsedSeconds){
 const v=prepared.clip;if(prepared.img||!v||!Number.isFinite(v.duration)||sceneSeconds-v.duration<.15||elapsedSeconds<v.duration-.3||v.readyState<2||!v.videoWidth||!v.videoHeight)return;
 if(prepared.tailFrame&&v.currentTime<=prepared.lastFrameTime)return;
 if(!prepared.tailFrame){const c=document.createElement("canvas"),scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));c.width=Math.max(1,Math.round(v.videoWidth*scale));c.height=Math.max(1,Math.round(v.videoHeight*scale));prepared.tailFrame=c;}
 try{prepared.tailFrame.getContext("2d").drawImage(v,0,0,prepared.tailFrame.width,prepared.tailFrame.height);prepared.lastFrameTime=v.currentTime;}catch{prepared.tailFrame=null;}
}
async function animate(ctx,scene,prepared,subtitles,cover,secondsBefore,total,motion,captions,prev,next){
 const duration=Number(scene.duration)*1000,started=performance.now();let last=-1;
 await new Promise((resolve,reject)=>{
  const frame=(now)=>{
   try{check();const elapsed=Math.min(duration,Math.max(0,now-started));captureTailFrame(prepared,duration/1000,elapsed/1000);draw(ctx,scene,prepared.img,prepared.clip,elapsed,duration,subtitles,cover,motion,captions,prepared.tailFrame,window.StudioProduction?.transitionOpacity(scene,prev,next,elapsed/1000)||0);
    const value=Math.min(100,Math.round((secondsBefore+elapsed/1000)/total*100));if(value!==last){last=value;el("export-progress").value=value;progress("Rendu du montage · "+value+" %");}
    if(elapsed>=duration)resolve();else requestAnimationFrame(frame);
   }catch(e){reject(e);}
  };
  requestAnimationFrame(frame);
 });
}
async function start(){
 if(running||editorBusy()||window.videoAIWorking?.()||window.studioMediaWorking?.())return;
 if(window.confirmStudioExport&&!window.confirmStudioExport())return;
 const mime=supportedMime();if(!mime){progress("Ce navigateur ne sait pas encoder directement en MP4. Le projet reste intact.");return;}
 const snapshot=structuredClone(projectSnapshot()),total=snapshot.scenes.reduce((n,s)=>n+Number(s.duration),0);
 if(!Number.isFinite(total)||total<=0||total>MAX_SECONDS||snapshot.scenes.some(s=>!Number.isFinite(Number(s.duration))||Number(s.duration)<=0)){progress("Pour ce premier moteur mobile, prévois un montage de 1 à 180 secondes.");return;}
 releaseOutput();cancelled=false;stopPlayback();active(true);el("export-progress").hidden=false;el("export-progress").value=0;
 const subtitles=el("export-subtitles").checked,cover=el("export-fit").value==="cover",motion=el("export-motion").value;
 const video=document.createElement("video"),audio=document.createElement("audio"),urls=[],chunks=[];let stream=null,ctxAudio=null,destination=null,videoGain=null,audioGain=null,recorded=0,stopped=null;
 video.playsInline=true;video.preload="auto";audio.preload="auto";video.muted=true;
 try{
  // Unlock audio in the actual user gesture, before asynchronous storage reads.
  const hasAudio=snapshot.scenes.some(s=>s.hasVoice||s.voiceKey||((s.hasClip||s.clipUrl||s.clipKey)&&!s.clipMuted));
  if(hasAudio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error("Le mixage audio n’est pas pris en charge.");
    ctxAudio=new AC();destination=ctxAudio.createMediaStreamDestination();videoGain=ctxAudio.createGain();audioGain=ctxAudio.createGain();
    ctxAudio.createMediaElementSource(video).connect(videoGain);ctxAudio.createMediaElementSource(audio).connect(audioGain);
    videoGain.connect(destination);audioGain.connect(destination);await ctxAudio.resume();}
  const size=window.StudioProduction?.formats[window.StudioProduction.format(snapshot.format)]||{width:720,height:1280};W=size.width;H=size.height;
  canvas.width=W;canvas.height=H;const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponible.");
  canvas.hidden=false;progress("Préparation du premier plan…");let prepared=await prepareScene(snapshot.scenes[0],video,audio,urls);
  draw(ctx,snapshot.scenes[0],prepared.img,prepared.clip,0,Number(snapshot.scenes[0].duration)*1000,subtitles,cover,motion,snapshot.captions);
  stream=canvas.captureStream(FPS);if(destination)for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
  recording=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1800000,audioBitsPerSecond:96000});
  const recorder=recording;stopped=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=()=>{cancelled=true;reject(Error("L’encodeur du navigateur a échoué."));};});stopped.catch(()=>{});
  recorder.ondataavailable=event=>{if(event.data?.size){recorded+=event.data.size;if(recorded>MAX_BYTES){cancelled=true;return;}chunks.push(event.data);}};
  let passed=0;
  for(let i=0;i<snapshot.scenes.length;i++){
    check();const scene=snapshot.scenes[i];
    if(i>0){progress("Préparation de la scène "+(i+1)+"…");releaseScene(video,audio,urls);prepared=await prepareScene(scene,video,audio,urls);}
    if(videoGain)videoGain.gain.value=prepared.voice||scene.clipMuted?0:1;if(audioGain)audioGain.gain.value=prepared.voice?1:0;
    video.muted=!destination||!!prepared.voice||!!scene.clipMuted;
    draw(ctx,scene,prepared.img,prepared.clip,0,Number(scene.duration)*1000,subtitles,cover,motion,snapshot.captions,null,window.StudioProduction?.transitionOpacity(scene,snapshot.scenes[i-1],snapshot.scenes[i+1],0)||0);
    // Preserve native playback; extend any shorter clip with an animated still.
    await Promise.all([prepared.clip?.play(),prepared.voice?.play()]);check();
    if(i===0)recorder.start(1000);else recorder.resume();
    await animate(ctx,scene,prepared,subtitles,cover,passed,total,motion,snapshot.captions,snapshot.scenes[i-1],snapshot.scenes[i+1]);passed+=Number(scene.duration);
    video.pause();audio.pause();
    if(i<snapshot.scenes.length-1){const paused=onceEvent(recorder,"pause");recorder.pause();await paused;}
  }
  recorder.stop();await Promise.race([stopped,new Promise((_,reject)=>setTimeout(()=>reject(Error("Finalisation du MP4 trop longue.")),15000))]);check();
  const blob=new Blob(chunks,{type:"video/mp4"});const signature=new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if(!blob.size||signature.length<12||String.fromCharCode(...signature.slice(4,8))!=="ftyp")throw Error("Le navigateur n’a pas produit un MP4 valide.");
  outputUrl=URL.createObjectURL(blob);download.href=outputUrl;download.download=(snapshot.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,"").trim().slice(0,80)||"Video Studio")+".mp4";download.hidden=false;
  el("export-progress").value=100;progress("MP4 prêt · "+(blob.size/1024/1024).toFixed(1)+" Mo. Télécharge-le dans Fichiers.");
 }catch(e){progress((cancelled?"Export arrêté.":("Export impossible : "+e.message))+" Le projet et les médias restent intacts.");}
 finally{
  if(recording&&recording.state!=="inactive")try{recording.stop();}catch{}recording=null;releaseScene(video,audio,urls);
  for(const track of stream?.getTracks()||[])track.stop();for(const track of destination?.stream.getTracks()||[])track.stop();
  if(ctxAudio)await ctxAudio.close().catch(()=>{});canvas.hidden=true;active(false);
 }
}
function requestStop(){cancelled=true;if(recording&&recording.state!=="inactive")try{recording.stop();}catch{}progress("Arrêt demandé…");}
el("export-srt").addEventListener("click",()=>{
 if(running||editorBusy()||!window.StudioAssist)return;
 const snapshot=projectSnapshot(),srt=window.StudioAssist.srt(snapshot.scenes);
 if(!srt){el("srt-status").textContent="Ajoute une narration ou des sous-titres dans le storyboard.";return;}
 if(subtitleUrl)URL.revokeObjectURL(subtitleUrl);
 subtitleUrl=URL.createObjectURL(new Blob([srt],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=subtitleUrl;a.download=(snapshot.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,"").trim().slice(0,80)||"Video Studio")+".srt";
 document.body.append(a);a.click();a.remove();el("srt-status").textContent="Fichier SRT préparé. Les temps sont estimés à partir du texte et de la durée des scènes.";
});
button.addEventListener("click",()=>void start());cancel.addEventListener("click",requestStop);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&running)requestStop();});
if(!supportedMime()){button.disabled=true;progress("Export MP4 direct non pris en charge par ce navigateur. Essaie Safari récent sur iPhone ou Mac.");}
window.addEventListener("pagehide",()=>{if(running)cancelled=true;releaseOutput();if(subtitleUrl)URL.revokeObjectURL(subtitleUrl);});
})();
