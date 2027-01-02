/* Main-page relay. Does not read credentials or call an AI provider directly. */
(()=>{
"use strict";
const origin=location.origin,channel="studio-angus-v1",pending=new Map();
let frame=null,serial=0,info={connected:false,error:""},checking=null,loaded=false,lastProvider="";
const el=id=>document.getElementById(id);
function render(){
 for(const id of ["studio-angus-status","board-angus-status"]){
  const n=el(id);if(n)n.textContent=info.connected?"ANGUS connecté · "+(lastProvider?lastProvider+" gratuit":"texte gratuit"):checking?"Connexion ANGUS…":info.error||"ANGUS non connecté";
 }
 for(const id of ["studio-angus-connect","board-angus-connect"])if(el(id))el(id).hidden=info.connected;
}
function rpc(type,fields={},timeout=12000){
 if(!frame?.contentWindow)return Promise.reject(Error("Session ANGUS en cours de chargement."));
 const id=String(++serial);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending.delete(id);reject(Error(type==="state"?"Session ANGUS non détectée. Ouvre ANGUS puis reviens ici.":"ANGUS met trop de temps à répondre. Aucun nouvel appel automatique."));},timeout);
  pending.set(id,{resolve,reject,timer,type});frame.contentWindow.postMessage({channel,id,type,...fields},origin);
 });
}
window.addEventListener("message",event=>{
 if(event.origin!==origin||event.source!==frame?.contentWindow||event.data?.channel!==channel)return;
 const msg=event.data;if(msg.type==="changed"){void refresh();return;}if(msg.type!=="response")return;
 const p=pending.get(msg.id);if(!p)return;clearTimeout(p.timer);pending.delete(msg.id);
 if(msg.error)p.reject(Error(msg.error));else p.resolve(msg.result);
});
function waitLoaded(){
 if(loaded)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const finish=error=>{clearTimeout(timer);frame.removeEventListener("load",onLoad);error?reject(error):resolve();};
  const onLoad=()=>finish();
  const timer=setTimeout(()=>finish(Error("Session ANGUS non chargée. Actualise la connexion.")),15000);
  frame.addEventListener("load",onLoad,{once:true});
 });
}
async function refresh(){
 if(checking)return checking;
 checking=(async()=>{try{await waitLoaded();info=await rpc("state");return info.connected===true;}catch(e){info={connected:false,error:e.message};return false;}finally{checking=null;render();}})();
 render();return checking;
}
async function complete(messages){
 if(!Array.isArray(messages)||messages.length!==2||messages[0]?.role!=="system"||messages[1]?.role!=="user")throw Error("Demande de création invalide.");
 if(!info.connected&&!await refresh())throw Error("Connecte ANGUS avec ton compte Google, puis relance la création.");
 if([...pending.values()].some(p=>p.type==="complete"))throw Error("Une création ANGUS est déjà en cours.");
 const result=await rpc("complete",{system:messages[0].content,user:messages[1].content},95000);
 if(!((result?.provider==="openrouter"&&result?.model==="openrouter/free")||(result?.provider==="cloudflare"&&result?.model==="@cf/meta/llama-3.3-70b-instruct-fp8-fast"))||typeof result.text!=="string"||!result.text.trim())throw Error("Réponse gratuite ANGUS non confirmée.");
 lastProvider=result.provider==="cloudflare"?"Cloudflare":"OpenRouter";render();
 return result.text;
}
function reloadIfDisconnected(){
 if(checking||[...pending.values()].some(p=>p.type==="complete"))return;
 if(info.connected){void refresh();return;}
 // Reload only the invisible session: useful after signing in on the ANGUS tab.
 if(frame){loaded=false;frame.src="./studio-angus-session.html?v=2.14";}
}
function openConnection(){window.open("https://gregory-bot-dot.github.io/ANGUS/","_blank","noopener,noreferrer");}
window.studioAngusText={complete,refresh,openConnection,state:()=>({...info})};
frame=document.createElement("iframe");frame.hidden=true;frame.title="Session ANGUS";frame.setAttribute("aria-hidden","true");frame.addEventListener("load",()=>{loaded=true;void refresh();});frame.src="./studio-angus-session.html?v=2.14";document.body.append(frame);
for(const id of ["studio-angus-connect","board-angus-connect"])if(el(id))el(id).onclick=openConnection;
for(const id of ["studio-angus-refresh","board-angus-refresh"])if(el(id))el(id).onclick=()=>reloadIfDisconnected();
window.addEventListener("focus",reloadIfDisconnected);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)reloadIfDisconnected();});
render();
})();
