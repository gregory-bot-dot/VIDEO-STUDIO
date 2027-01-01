const {test}=require("node:test");
const assert=require("node:assert/strict");
const A=require("../studio-assist.js");
test("conseil de scène préserve les clips, images et quotas",()=>{
 assert.equal(A.recommendation({hasClip:true,visual:"fiction"}).source,"keep");
 assert.equal(A.recommendation({visual:"Une forêt sous la pluie"}).source,"stock");
 assert.equal(A.recommendation({visual:"Un dragon fantastique"}).source,"ai");
 assert.equal(A.recommendation({imageKey:"image"}).source,"image");
 assert.equal(A.recommendation({imageUrl:"https://image.test"}).source,"image");
});
test("mots-clés locaux et plan IA borné, sans action ou fournisseur injecté",()=>{
 assert.equal(A.localQuery({visual:"Un plan de la forêt avec les oiseaux et le soleil"}),"forêt oiseaux soleil");
 assert.equal(A.parsePlan('```json\n{"query":"volcano eruption aerial","source":"stock"}\n```').query,"volcano eruption aerial");
 assert.throws(()=>A.parsePlan('{"query":"volcano","source":"paid"}'));
 assert.throws(()=>A.parsePlan('{"query":" ","source":"stock"}'));
 assert.ok(A.parsePlan(JSON.stringify({query:"t".repeat(150),source:"ai"})).query.length<=100);
});
test("durée mesurée : adaptation dans les deux sens et limite de 600 s",()=>{
 assert.equal(A.voiceFit(2.01),2.2);assert.equal(A.voiceFit(8.13),8.3);assert.equal(A.voiceFit(600),600);
 assert.equal(A.voiceFit(0),null);assert.equal(A.voiceFit(Infinity),null);
});
test("motion : respect du cadrage et mouvement local adapté aux dimensions",()=>{
 assert.equal(A.motionFor({camera:"Caméra fixe"},1920,1080),"none");
 assert.equal(A.motionFor({visual:"Portrait"},1920,1080),"zoom");
 assert.equal(A.motionFor({},1920,1080),"pan");
 assert.equal(A.motionFor({},720,1280),"zoom");
});
test("sous-titres courts, texte intégral, plages contiguës, sous-titre manuel prioritaire",()=>{
 const text="La Terre tourne autour du Soleil. Notre planète possède une atmosphère qui nous protège des rayons nocifs. Ici, nous observons le phénomène.";
 const cues=A.cues({duration:12,narration:text});
 assert.ok(cues.length>1);assert.equal(cues.map(x=>x.text).join(" "),text);
 assert.equal(cues[0].start,0);assert.equal(cues.at(-1).end,12);
 for(let i=0;i<cues.length;i++){assert.ok(cues[i].text.length<=56);assert.ok(cues[i].end>cues[i].start);if(i)assert.equal(cues[i-1].end,cues[i].start);}
 assert.equal(A.captionAt(cues,cues[1].start),cues[1].text);
 assert.equal(A.cues({duration:1,narration:"Original",subtitle:"Remplacement"})[0].text,"Remplacement");
});
test("SRT : décalage des scènes silencieuses, pas de narration inventée",()=>{
 const out=A.srt([{duration:2},{duration:3,narration:"Bonjour."},{duration:2,subtitle:"Fin."}]);
 assert.equal(out,"1\n00:00:02,000 --> 00:00:05,000\nBonjour.\n\n2\n00:00:05,000 --> 00:00:07,000\nFin.\n");
 assert.equal(A.srt([{duration:2}]),"");
});
