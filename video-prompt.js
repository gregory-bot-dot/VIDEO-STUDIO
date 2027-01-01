// Pure preparation helpers, no network or GPU.
(function(root,factory){const helpers=factory();if(typeof module==="object"&&module.exports)module.exports=helpers;else root.VideoPrompt=helpers;})(typeof globalThis!=="undefined"?globalThis:this,()=>{
 "use strict";
 const motion=Object.freeze({
  auto:"Choisis un mouvement adapté à l’action et au rythme de la scène.",
  fixed:"Caméra fixe, mouvement naturel du sujet si pertinent.",
  slow:"Mouvement lent de caméra, panoramique ou léger rapprochement.",
  dynamic:"Mouvement de caméra dynamique mais fluide, sujet lisible."
 });
 const clean=(v,max)=>String(v??"").trim().slice(0,max);
 const maxDuration=model=>model==="wan-fast"?3:5;
 const duration=(value,model)=>Math.max(1,Math.min(maxDuration(model),Math.round(Number(value)||5)));
 const imageModel=model=>model==="wan"||model==="wan-preview"||model==="wan-fast";
 function buildMessages({topic,scene,prompt,seconds,movement,model}){
  const instruction="Tu prépares une seule description vidéo IA en français. Réponds uniquement par un paragraphe en français (maximum 800 caractères), sans titre, guillemets, markdown ni commentaire. Respecte le contexte et les choix de l’utilisateur, sans inventer des éléments essentiels. Décris des actions visuelles réalisables pendant le clip, le cadrage, le déplacement de caméra et la lumière. Une seule prise continue, pas de texte incrusté, logos, voix, musique ni bande sonore. "+(imageModel(model)?"L'image existante est le premier plan : ne présume pas de détails absents du texte et préserve le sujet, les proportions et la composition. ":"Décris le sujet et l'environnement assez précisément pour créer le plan à partir du texte. ")+(motion[movement]||motion.auto);
  return [{role:"system",content:instruction},{role:"user",content:JSON.stringify({sujet:clean(topic,600),titre:clean(scene?.title,240),visuel:clean(scene?.visual,800),narration:clean(scene?.narration,600),camera:clean(scene?.camera,200),mouvement:clean(scene?.movement,200),description:clean(prompt,1200),duree_secondes:duration(seconds,model),cadre:imageModel(model)?"selon l’illustration":"vertical"})}];
 }
 function accept(text){const s=typeof text==="string"?text.trim():"";if(!s||s.length>2000)throw Error("La description IA est vide ou trop longue.");return s;}
 function addMotion(prompt,movement){const p=String(prompt??"").trim();if(!p||movement==="auto"||!Object.hasOwn(motion,movement))return p;const hint=motion[movement];if(p.includes(hint))return p;if(p.length+hint.length+1>2000)throw Error("Description trop longue pour ajouter ce mouvement. Raccourcis-la.");return p+" "+hint;}
 return {duration,maxDuration,imageModel,buildMessages,accept,addMotion};
});
