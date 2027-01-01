const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../studio-production-logic.js");
const s={id:"s1",title:"La lune",duration:6,narration:"La Lune éclaire la nuit.",visual:"Ciel nocturne",imageKey:"image"};
test("plan local: conserve les clips, propose une image disponible, débit français adapté",()=>{
 assert.equal(P.localPlan(s,"documentaire").source,"image");
 assert.equal(P.localPlan({...s,clipKey:"clip"},"La Lune",{source:"ai",query:"moon"}).source,"keep");
 assert.equal(P.voiceProfile(s,"science"),"calm");
 assert.equal(P.voiceProfile({title:"Course sportive"},"Sport et humour"),"dynamic");
 assert.equal(P.voiceProfile({title:"Portrait"}),"neutral");
});
test("validation individuelle: durée et média invalident le rendu mais pas la proposition",()=>{
 const topic="La lune",plan=P.localPlan(s,topic);
 const approved={...s,productionPlan:plan,planApproved:P.planToken(plan)};
 assert.equal(P.planApproved(approved,topic),true);
 assert.equal(P.planApproved({...approved,duration:7},topic),true);
 const reviewed={...approved,reviewApproved:P.reviewBasis(approved,topic,null)};
 assert.equal(P.reviewed(reviewed,topic,null),true);
 for(const edit of [{duration:8},{clipKey:"new"},{narration:"Texte modifié"},{title:"Autre titre"}])
  assert.equal(P.reviewed({...reviewed,...edit},topic,null),false);
 assert.equal(P.reviewed(reviewed,topic,{style:"social"}),false);
 assert.equal(P.reviewed(reviewed,"Autre sujet",null),false);
});
test("creation uniquement sur scène vierge et storyboard strict avec durée totale",()=>{
 const blank={id:"s",title:"Scène 1",duration:6,narration:""};
 assert.equal(P.canPropose({topic:"Sujet",scenes:[blank]}),true);
 assert.equal(P.canPropose({topic:"Sujet",scenes:[{...blank,clipKey:"old"}]}),false);
 assert.equal(P.canPropose({topic:"Sujet",scenes:[{...blank,visual:"A"}]}),false);
 const count=P.sceneCount(30),raw=JSON.stringify({scenes:Array.from({length:count},(_,i)=>({title:"Plan "+i,narration:"Texte français",visual:"Un plan"}))});
 const parts=P.parseStoryboard(raw,30);assert.equal(parts.length,count);assert.ok(Math.abs(parts.reduce((n,x)=>n+x.duration,0)-30)<.001);
 assert.throws(()=>P.parseStoryboard('{"scenes":[]}',30));
});
test("batch de propositions: les index sont complets et unique, pas de moteur payant",()=>{
 const raw='{"plans":[{"index":1,"source":"stock","query":"forest"},{"index":0,"source":"ai","query":"moon"}]}';
 assert.equal(P.parseBatch(raw,2)[0].query,"moon");
 assert.throws(()=>P.parseBatch('{"plans":[{"index":0,"source":"stock","query":"x"},{"index":0,"source":"ai","query":"y"}]}',2));
 assert.throws(()=>P.parseBatch('{"plans":[{"index":0,"source":"paid","query":"x"}]}',1));
});
test("styles de légende uniquement prédéfinis et personnalisations bornées",()=>{
 assert.equal(P.captionDesign({style:"social",size:"large",color:"yellow",position:"center"}).ink,"#ffe05c");
 assert.ok(P.captionDesign({style:"social",size:"large"}).font>P.captionDesign({style:"documentary"}).font);
 assert.deepEqual(P.captionSettings({style:"evil",color:"url()",position:"bad",size:"xxl"}),P.captionSettings(null));
});
test("extension d'un clip après sa durée réelle, jamais pendant la lecture native",()=>{
 assert.equal(P.tailProgress(10,4,3.8),null);
 assert.equal(P.tailProgress(10,4,4),0);
 assert.equal(P.tailProgress(10,4,7),.5);
 assert.equal(P.tailProgress(10,4,10),1);
 assert.equal(P.tailProgress(4,4,4),null);
 assert.equal(P.tailProgress(5,NaN,4),null);
});
