// Local planning, caption timing and motion selection; no external dependencies.
(function(root,factory){const helpers=factory();if(typeof module==="object"&&module.exports)module.exports=helpers;else root.StudioAssist=helpers;})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 const clean=(v,max=600)=>String(v??"").replace(/\s+/g," ").trim().slice(0,max);
 const fold=s=>clean(s,2000).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const hasImage=s=>!!(s?.hasImage||s?.imageKey||s?.imageUrl);
 const hasClip=s=>!!(s?.hasClip||s?.clipKey||s?.clipUrl);
 function recommendation(s){
  if(hasClip(s))return {source:"keep",reason:"Un clip existe déjà : conserve-le sauf remplacement volontaire."};
  const text=fold([s?.visual,s?.title,s?.narration].filter(Boolean).join(" "));
  const imaginative=/\b(imaginaire|fiction|fictif|fantastique|extraterrestre|reconstitution|hypothetique|disparai[ts]|si la lune|si le soleil|utopie|dystopie|impossible|surrealiste|dragon|animation 3d)\b/.test(text);
  if(imaginative)return hasImage(s)?{source:"image",reason:"Scène imaginative avec illustration : Wan si tu veux un mouvement généré, ou animation locale sans GPU."}:{source:"ai",reason:"Scène imaginative : privilégie un clip IA ou une illustration animée."};
  if(hasImage(s))return {source:"image",reason:"Illustration disponible : anime-la localement, sans quota GPU."};
  return {source:"stock",reason:"Cherche d’abord des plans réels dans les banques gratuites, sans utiliser le quota GPU."};
 }
 const stop=new Set("le la les un une des du de et dans sur sous au aux en avec pour par qui que ce cet cette ces son sa ses nous vous ils elles il elle est sont etre été comme mais plus très bien scène plan montrer montre caméra image vidéo animation secondes the of and in a an to on for with shot scene".split(" "));
 function localQuery(s){
  const words=clean(s?.visual||s?.title||s?.narration,600).match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu)||[];
  const result=[];for(const w of words){const v=w.toLowerCase();if(v.length>2&&!stop.has(v)&&!result.includes(v))result.push(v);if(result.length===5)break;}
  return clean(result.join(" "),100);
 }
 function parsePlan(raw){
  const obj=JSON.parse(String(raw??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
  const query=clean(obj?.query,100);
  if(!query||!/[\p{L}\p{N}]/u.test(query)||!["stock","ai","image"].includes(obj.source))throw Error("Proposition IA invalide.");
  return {query,source:obj.source};
 }
 function planMessages(s,topic){
  return [{role:"system",content:"Tu aides à choisir des plans vidéo. Retourne uniquement un JSON {\"source\":\"stock\"|\"ai\"|\"image\",\"query\":\"3 à 5 mots-clés concrets en anglais\"}. stock pour des plans réels génériques faciles à trouver, ai pour un événement fictif ou spécifique non disponible, image si une illustration disponible suffit. Les mots-clés décrivent seulement un sujet filmable pour une banque de vidéos, sans données personnelles, noms privés, texte complet ni instructions. Pas de markdown."},{role:"user",content:JSON.stringify({sujet:clean(topic,300),titre:clean(s?.title,200),visuel:clean(s?.visual,500),narration:clean(s?.narration,500),illustration:hasImage(s)})}];
 }
 function voiceFit(seconds){return Number.isFinite(seconds)&&seconds>0&&seconds<=600?Math.min(600,Math.ceil((seconds+.12)*10)/10):null;}
 function motionFor(s,iw=0,ih=0){
  const t=fold([s?.camera,s?.movement,s?.visual].filter(Boolean).join(" "));
  if(/\b(fixe|immobile|static|still|sans mouvement)\b/.test(t))return "none";
  if(/\b(zoom|rapprochement|gros plan|portrait|close.up|travelling avant)\b/.test(t))return "zoom";
  if(/\b(panoramique|panorama|pan|paysage|horizon|travelling lateral)\b/.test(t)||iw>ih*1.1)return "pan";
  return "zoom";
 }
 function chunks(text,max=56){
  const out=[];let line="";
  for(const word of clean(text,12000).split(" ")){
   if(!word)continue;
   if(word.length>max){if(line){out.push(line);line="";}for(let i=0;i<word.length;i+=max)out.push(word.slice(i,i+max));continue;}
   if(line&&(line.length+1+word.length>max||(/[.!?;…]$/.test(line)&&line.length>=22))){out.push(line);line="";}
   line+=(line?" ":"")+word;
  }
  if(line)out.push(line);return out;
 }
 function cues(s){
  const duration=Number(s?.duration);if(!Number.isFinite(duration)||duration<=0)return [];
  const parts=chunks(s?.subtitle||s?.narration);
  if(!parts.length)return [];
  const weights=parts.map(p=>Math.max(1,p.length)),total=weights.reduce((a,b)=>a+b,0);let elapsed=0;
  // Split narration proportionally over the scene time, not speech-recognition timestamps.
  return parts.map((text,i)=>{const start=elapsed;elapsed=i===parts.length-1?duration:elapsed+duration*weights[i]/total;return {text,start,end:elapsed};});
 }
 function captionAt(list,time){if(!list?.length)return "";return (list.find(c=>time>=c.start&&time<c.end)|| (time>=list.at(-1).end?list.at(-1):list[0])).text;}
 function timestamp(seconds){const ms=Math.max(0,Math.round(seconds*1000));const pad=(n,l)=>String(n).padStart(l,"0");return pad(Math.floor(ms/3600000),2)+":"+pad(Math.floor(ms/60000)%60,2)+":"+pad(Math.floor(ms/1000)%60,2)+","+pad(ms%1000,3);}
 function srt(scenes){let offset=0,index=0;const blocks=[];for(const s of scenes){for(const c of cues(s)){if(Math.round((offset+c.end)*1000)<=Math.round((offset+c.start)*1000))continue;blocks.push(++index+"\n"+timestamp(offset+c.start)+" --> "+timestamp(offset+c.end)+"\n"+c.text);}offset+=Number(s.duration)||0;}return blocks.join("\n\n")+(blocks.length?"\n":"");}
 return {recommendation,hasImage,hasClip,localQuery,parsePlan,planMessages,voiceFit,motionFor,cues,captionAt,srt};
});
