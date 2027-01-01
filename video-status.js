/* Provider diagnostics contain only fixed, safe phrases, never raw prompts or keys. */
(function(root){
"use strict";
function errorText(raw){
 let value=raw;
 if(typeof raw==="string"){try{value=JSON.parse(raw);}catch{}}
 const chunks=[];
 const read=(x,depth=0)=>{
  if(depth>4||chunks.length>=12||x==null)return;
  if(typeof x==="string"||typeof x==="number"){chunks.push(String(x).slice(0,2000));return;}
  if(Array.isArray(x)){x.slice(0,8).forEach(y=>read(y,depth+1));return;}
  if(typeof x==="object")for(const key of ["error","message","detail","reason","code","status","type","data"])if(Object.hasOwn(x,key))read(x[key],depth+1);
 };
 read(value);
 return chunks.join(" ").toLowerCase();
}
function classify(raw){
 const t=errorText(raw);
 const result=(code,message)=>({code,message});
 if(/(?:moderation|safety policy|content policy|unsafe content|nsfw|prompt (?:was )?(?:blocked|rejected))/i.test(t))return result("content","Le fournisseur a refusé le contenu.");
 if(/(?:quota.{0,80}(?:exceed|exhaust|insufficient|depleted|épuis|limit reached|not enough)|(?:exceed|exhaust|insufficient|no remaining|not enough|out of).{0,80}(?:gpu )?quota|quota_exceeded)/i.test(t))return result("quota","Le fournisseur signale un quota GPU insuffisant ou épuisé.");
 if(/(?:queue.{0,50}(?:full|saturat|capacity)|(?:full|saturat).{0,30}queue|queue_full)/i.test(t))return result("queue","Le fournisseur signale une file d’attente saturée.");
 if(/(?:\b429\b|too many requests|rate.?limit|rate_limit)/i.test(t))return result("rate","Le fournisseur limite les demandes (fréquence ou capacité). Cela ne prouve pas que le quota GPU est épuisé.");
 if(/(?:out of memory|cuda|gpu error|gpu unavailable|no gpu|memory allocation|model failed|runtimeerror)/i.test(t))return result("compute","Le fournisseur signale une erreur de calcul ou de disponibilité GPU.");
 if(/(?:\b503\b|\b502\b|service unavailable|temporarily unavailable|space is sleeping|space is paused|server error)/i.test(t))return result("unavailable","Le fournisseur signale une indisponibilité du moteur.");
 if(/(?:\b403\b|\b401\b|unauthori[sz]ed|forbidden|permission denied)/i.test(t))return result("access","Le fournisseur signale un refus d’accès.");
 if(/(?:invalid input|validation error|invalid parameter|invalid image|unsupported format)/i.test(t))return result("input","Le fournisseur signale une entrée ou un paramètre invalide.");
 return result("unknown","Le moteur a terminé en échec, mais n’a pas communiqué la cause. Impossible de conclure à un quota épuisé.");
}
function parseBlock(block){
 const lines=String(block).split(/\r?\n/);const event=lines.find(x=>x.startsWith("event:"))?.slice(6).trim()||"message";
 const data=lines.filter(x=>x.startsWith("data:")).map(x=>x.slice(5).replace(/^ /,"")).join("\n");
 return {event,data};
}
function interfaceStatus(d){
 const value=Number.isInteger(d?.provider_status)?d.provider_status:null;
 if(d?.reachable&&d.endpoint_present===true)return "Interface accessible (HTTP "+value+"). GPU et file d’attente non vérifiés.";
 if(d?.reachable&&d.endpoint_present===false)return "Interface joignable, mais le point de génération attendu est absent. Aucun calcul lancé.";
 if(d?.reachable)return "Interface joignable, contrat non confirmé. GPU non vérifié.";
 if(value===429)return "Le moteur limite actuellement les demandes (HTTP 429). Quota GPU non vérifié.";
 if(value===401||value===403)return "Accès au moteur refusé (HTTP "+value+").";
 return value?"Interface indisponible (HTTP "+value+").":"Le moteur n’a pas répondu au contrôle.";
}
const api={classify,parseBlock,interfaceStatus};
if(typeof module==="object"&&module.exports)module.exports=api;
else root.VideoStatus=api;
})(typeof window==="object"?window:{});
