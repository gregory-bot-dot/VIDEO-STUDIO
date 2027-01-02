/* Main-page relay. Does not read credentials or call an AI provider directly. */
(()=>{
"use strict";
const origin=location.origin,channel="studio-angus-v1",pending=new Map();
let frame=null,serial=0,info={connected:false,error:""},checking=null,loaded=false,lastProvider="",lastError="",testing=false;
const el=id=>document.getElementById(id);
function render(){
 for(const id of ["studio-angus-status","board-angus-status"]){
  const n=el(id);if(n)n.textContent=info.connected?(testing?"Test IA en cours…":lastError?"Session ANGUS active · IA à vérifier":lastProvider?"ANGUS répond · "+lastProvider:"Session ANGUS active · IA non testée"):checking?"Connexion ANGUS…":info.error||"ANGUS non connecté";
 }
 for(const id of ["studio-angus-connect","board-angus-connect"])if(el(id))el(id).hidden=info.connected;
 for(const prefix of ["studio","board"]){const d=el(prefix+"-angus-diagnostic"),b=el(prefix+"-angus-test");if(d){d.hidden=!lastError;d.textContent=lastError;}if(b)b.disabled=testing||!info.connected||[...pending.values()].some(p=>p.type==="complete");}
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
 try{
  const pendingRequest=rpc("complete",{system:messages[0].content,user:messages[1].content},100000);render();
  const result=await pendingRequest;
  const labels={openrouter:"OpenRouter",cloudflare:"Cloudflare",groq:"Groq",gemini:"Gemini"};
  if(!Object.hasOwn(labels,result?.provider)||typeof result.text!=="string"||!result.text.trim())throw Error("Réponse ANGUS non exploitable.");
  lastProvider=labels[result.provider];lastError="";return result.text;
 }catch(e){lastError=String(e.message||"Erreur ANGUS").slice(0,500);throw e;}finally{render();}
}
async function testConnection(){
 if(testing||[...pending.values()].some(p=>p.type==="complete")||window.studioProductionWorking?.()||window.videoAIWorking?.())return;
 testing=true;lastError="";render();
 try{await complete([{role:"system",content:"Réponds uniquement par OK."},{role:"user",content:"Test de génération textuelle."}]);}
 catch(e){lastError=String(e.message||"Erreur ANGUS").slice(0,500);}
 finally{testing=false;render();}
}
function reloadIfDisconnected(){
 if(checking||[...pending.values()].some(p=>p.type==="complete"))return;
 if(info.connected){void refresh();return;}
 // Reload only the invisible session: useful after signing in on the ANGUS tab.
 if(frame){loaded=false;frame.src="./studio-angus-session.html?v=2.16";}
}
function openConnection(){window.open("https://gregory-bot-dot.github.io/ANGUS/","_blank","noopener,noreferrer");}
function reportOutputError(){if(!lastError)lastError="ANGUS a répondu, mais la réponse ne contient pas les éléments attendus. Réessaie la génération.";render();}
window.studioAngusText={complete,refresh,openConnection,testConnection,reportOutputError,state:()=>({...info,lastProvider,lastError})};
frame=document.createElement("iframe");frame.hidden=true;frame.title="Session ANGUS";frame.setAttribute("aria-hidden","true");frame.addEventListener("load",()=>{loaded=true;void refresh();});frame.src="./studio-angus-session.html?v=2.16";document.body.append(frame);
for(const id of ["studio-angus-connect","board-angus-connect"])if(el(id))el(id).onclick=openConnection;
for(const id of ["studio-angus-refresh","board-angus-refresh"])if(el(id))el(id).onclick=()=>reloadIfDisconnected();
for(const id of ["studio-angus-test","board-angus-test"])if(el(id))el(id).onclick=()=>void testConnection();
window.addEventListener("focus",reloadIfDisconnected);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)reloadIfDisconnected();});
render();
})();
