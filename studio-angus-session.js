/* Isolated default Firebase app reuses ANGUS's same-origin session.
 * The Firebase ID token stays in this document and is sent only to ANGUS. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { requestStudioText } from "./studio-angus-request.mjs?v=2.16";
const firebaseConfig={
 apiKey:"AIzaSyCw9b8zJDMFIC417IpTF_8YYXUFo3Xlj58",
 authDomain:"angus-55e6d.firebaseapp.com",projectId:"angus-55e6d",storageBucket:"angus-55e6d.firebasestorage.app",messagingSenderId:"923670721604",appId:"1:923670721604:web:c2171502c347a86d6eb811"
};
const origin=location.origin,channel="studio-angus-v1";
let auth=null,err="",resolveReady,busy=false;
const ready=new Promise(r=>resolveReady=r);
function signal(){if(parent!==window)parent.postMessage({channel,type:"changed"},origin);}
try{auth=getAuth(initializeApp(firebaseConfig));onAuthStateChanged(auth,()=>{resolveReady();signal();},()=>{err="Connexion Firebase ANGUS indisponible.";resolveReady();signal();});}
catch{err="Connexion Firebase ANGUS indisponible.";resolveReady();}
window.addEventListener("message",async event=>{
 const msg=event.data;
 if(parent===window||event.origin!==origin||event.source!==parent||msg?.channel!==channel||typeof msg.id!=="string")return;
 const reply=(result,error)=>parent.postMessage({channel,type:"response",id:msg.id,result,error},origin);
 try{
  await ready;
  if(msg.type==="state"){reply({connected:!!auth?.currentUser,error:err});return;}
  if(msg.type!=="complete")throw Error("Demande ANGUS inconnue.");
  if(busy)throw Error("Une création textuelle ANGUS est déjà en cours.");
  const u=auth?.currentUser;if(!u)throw Error("Connecte ANGUS avec ton compte Google.");
  busy=true;
  try{
   const token=await u.getIdToken();
   if(auth?.currentUser?.uid!==u.uid)throw Error("Session ANGUS modifiée.");
   const result=await requestStudioText({token,system:msg.system,user:msg.user});
   if(auth?.currentUser?.uid!==u.uid)throw Error("Session ANGUS modifiée.");
   reply(result);
  }finally{busy=false;}
 }catch(e){reply(null,e.message||"ANGUS indisponible.");}
});
