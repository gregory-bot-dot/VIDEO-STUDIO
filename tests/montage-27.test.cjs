const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../studio-production-logic.js"),Q=require("../studio-montage.js"),S=require("../studio-storylab.js");
test("formats bornés et nouveaux formats invalident une validation de rendu existante",()=>{
 const scene={title:"Lune",duration:6,narration:"Une scène",visual:"Lune",imageKey:"img"};
 assert.equal(P.format("720x1280"),"9:16");assert.equal(P.format("16:9"),"16:9");
 const p=P.localPlan(scene,"Lune"),s={...scene,productionPlan:p,planApproved:P.planToken(p)};
 s.reviewApproved=P.reviewBasis(s,"Lune",null,"9:16");
 assert.equal(P.reviewed(s,"Lune",null,"9:16"),true);assert.equal(P.reviewed(s,"Lune",null,"1:1"),false);
});
test("transitions : fondus bornés, durée conservée, coupes pour actions, pas de fondu aux extrémités",()=>{
 const a={title:"Paysage",duration:5},b={title:"Lune",duration:6},c={title:"Course rapide",duration:2};
 assert.equal(P.transitionBetween(a,b),"fade");assert.equal(P.transitionBetween(b,c),"cut");
 assert.equal(P.transitionOpacity(a,null,b,0),0);assert.equal(P.transitionOpacity(a,null,b,a.duration),1);
 assert.equal(P.transitionOpacity(b,a,c,0),1);assert.equal(P.transitionOpacity(b,a,c,b.duration),0);
 assert.equal(P.transitionOpacity(b,a,c,1),0);
 assert.ok(P.boundaryDuration(a,{title:"plan court",duration:.1})<=.02+Number.EPSILON);
});
test("contrôle local distingue médias absents, distants, voix trop longue et prolongement",()=>{
 const s={title:"Lune",duration:7,narration:"La lune"};
 const issues=Q.sceneIssues(s,0,{clip:{state:"ok",duration:4},voice:{state:"ok",duration:8},image:{state:"remote"}});
 assert.match(issues.map(x=>x.message).join(" "),/distante.*prolongé.*Voix plus longue/);
 const missing=Q.sceneIssues(s,1,{clip:{state:"missing"},voice:{state:"absent"},image:{state:"absent"}});
 assert.equal(missing.length,3);assert.ok(missing.every(x=>x.index===1));
 assert.equal(Q.projectIssues({scenes:[{duration:181}]}).length,1);
});
test("analyse IA texte stricte, indices contrôlés, aucune correction exécutée",()=>{
 assert.deepEqual(Q.parseQuality('{"suggestions":[{"index":0,"message":"Raccourcir la narration"}]}',1),[{index:0,message:"Raccourcir la narration"}]);
 assert.throws(()=>Q.parseQuality('{"suggestions":[{"index":9,"message":"x"}]}',1));
 assert.throws(()=>Q.parseQuality('{"suggestions":[{"index":0,"message":42}]}',1));
 const q=Q.qualityMessages({topic:"Lune",format:"1:1",scenes:[{title:"Plan",duration:5,narration:"Texte",imageKey:"PRIVATE_MEDIA"}]});
 assert.ok(!JSON.stringify(q).includes("PRIVATE_MEDIA"));assert.match(q[0].content,/ni aux images/);
});
test("Storylab : une seule image locale matérialisée, cible stable, refuse SVG, vides et dossiers non associés",async()=>{
 const p={id:"p",scenes:[{id:"s",title:"Lune"}]},r=S.request({projectId:"p",sceneId:"s",extra:"ignored"});
 assert.equal(S.target(r,p),p.scenes[0]);assert.equal(S.target(r,{...p,id:"other"}),null);
 const bytes=Uint8Array.of(1,2,3).buffer,v={type:"image/png",encoding:"angus.media-bytes.v1",bytes};
 const image=S.image(v);assert.equal(image.type,"image/png");assert.deepEqual(new Uint8Array(await image.arrayBuffer()),new Uint8Array(bytes));
 assert.equal(S.image({...v,type:"image/svg+xml"}),null);assert.equal(S.image({...v,bytes:new ArrayBuffer(0)}),null);
 assert.match(S.prompt({visual:"Lune et Terre"},"Astronomie","16:9"),/Lune et Terre.*16:9/);
});
