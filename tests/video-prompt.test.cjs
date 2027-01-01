const {test}=require("node:test");
const assert=require("node:assert/strict");
const {duration,imageModel,buildMessages,accept,addMotion}=require("../video-prompt.js");
test("clip durations follow the scene within the free limit",()=>{
 for(const [scene,clip] of [[0,5],[0.2,1],[2.4,2],[4.8,5],[15,5],[undefined,5]])assert.equal(duration(scene),clip);
});
test("both existing modes and opt-in Wan Preview are distinguished",()=>{
 assert.equal(imageModel("ltx"),false);assert.equal(imageModel("wan"),true);assert.equal(imageModel("wan-preview"),true);
});
test("French direction uses scene, camera, selected duration and preserves image composition",()=>{
 const input={topic:"La Lune",scene:{title:"Océan",visual:"Marée",narration:"La Lune attire l'eau.",camera:"Plan large"},prompt:"Eau en mouvement",seconds:3,movement:"slow",model:"wan-preview"};
 const [system,user]=buildMessages(input);
 assert.match(system.content,/en français/);assert.match(system.content,/préserve le sujet/);assert.match(system.content,/panoramique/);assert.match(system.content,/pas de texte incrusté/);
 assert.equal(JSON.parse(user.content).duree_secondes,3);assert.equal(JSON.parse(user.content).sujet,"La Lune");
 assert.match(buildMessages({...input,model:"ltx"})[0].content,/à partir du texte/);
});
test("the automatic camera choice leaves existing prompts unchanged; explicit choice is visible",()=>{
 assert.equal(addMotion("Mer calme","auto"),"Mer calme");const prompt=addMotion("Mer calme","fixed");assert.match(prompt,/Caméra fixe/);assert.equal(addMotion(prompt,"fixed"),prompt);assert.throws(()=>addMotion("x".repeat(2000),"slow"));
 assert.equal(accept("  Une mer calme.  "),"Une mer calme.");assert.throws(()=>accept(""));assert.throws(()=>accept("x".repeat(2001)));
});
