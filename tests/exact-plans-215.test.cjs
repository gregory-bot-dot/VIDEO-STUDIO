const test=require("node:test");
const assert=require("node:assert/strict");
const P=require("../studio-production-logic.js"),I=require("../studio-image.js");
const fs=require("node:fs");
const fixture=n=>({scenes:Array.from({length:n},(_,i)=>({title:"Plan "+(i+1),narration:"Le récit continue au plan "+(i+1),visual:"Le chien explore un décor différent au moment "+(i+1)+", lumière naturelle et arrière-plan détaillé.",camera:"Plan rapproché "+(i+1),movement:"Le chien avance vers le décor "+(i+1)}))});
test("1 to 10 requested photos give exactly that many individually described plans",()=>{
 for(let n=1;n<=10;n++){
  const messages=P.storyboardMessages("Les sens du chien",30,"character",n);
  assert.equal(JSON.parse(messages[1].content).nombre_plans,n);
  const plans=P.parseStoryboard(JSON.stringify(fixture(n)),30,n);
  assert.equal(plans.length,n);
  assert.ok(Math.abs(plans.reduce((a,p)=>a+p.duration,0)-30)<.01);
  assert.equal(new Set(plans.map(p=>I.scenePrompt(p,{topic:"Les sens du chien"}))).size,n);
 }
});
test("six plans must be complete, distinct, with shot and video directions",()=>{
 assert.throws(()=>P.parseStoryboard(JSON.stringify(fixture(5)),30,6),/incomplet/);
 let same=fixture(6);same.scenes[1].visual=same.scenes[0].visual;
 assert.throws(()=>P.parseStoryboard(JSON.stringify(same),30,6),/différents/);
 same=fixture(6);same.scenes[0].movement="";
 assert.throws(()=>P.parseStoryboard(JSON.stringify(same),30,6),/cadrage et un mouvement/);
});
test("count is chosen before generation, and a plan starts with one image rather than six copies",()=>{
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 for(const id of ["creative-plan-count","production-count"]){
  const select=html.match(new RegExp('<select[^>]+id="'+id+'">([\\s\\S]*?)</select>'));
  assert.ok(select);assert.equal((select[1].match(/<option/g)||[]).length,10);
 }
 const creative=fs.readFileSync(require.resolve("../creative-hub.js"),"utf8");
 assert.match(creative,/\$\("production-count"\)\.value=\$\("creative-plan-count"\)\.value/);
 assert.match(creative,/\$\("native-image-count"\)\.value="1"/);
 const production=fs.readFileSync(require.resolve("../studio-production.js"),"utf8");
 assert.match(production,/storyboardMessages\(.*reference\?\.mode,count,projectSnapshot\(\)\.scenario\)\),target,count\)/);
});
