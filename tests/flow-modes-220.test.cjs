const test=require("node:test");
const assert=require("node:assert/strict");
const H=require("../creative-hub.js"),P=require("../studio-production-logic.js"),vm=require("node:vm"),fs=require("node:fs");
const scene={id:"dog",title:"L'odorat",visual:"Le même chien découvre un jardin fleuri.",narration:"Il découvre les traces que nous ne voyons pas.",camera:"Plan large",movement:"Il avance",duration:8};
const project={id:"p",topic:"Les sens du chien",title:"Chien",scenario:{title:"Promenade",synopsis:"Explorer le monde avec un chien.",visualStyle:"Documentaire réaliste"},format:"9:16",scenes:[scene],reference:{mode:"character",key:"ref"}};
const sample=[{visual:"Le chien avance vers les fleurs",camera:"Plan large",movement:"Travelling"},{visual:"Il renifle une fleur",camera:"Gros plan",movement:"Caméra fixe"}];
test("ANGUS receives only available modes and roles, not uploaded reference images",()=>{
 const inputs={available:["text","image","ingredients"],context:{},ingredients:[{kind:"project",label:"Personnage",blob:"SECRET_PIXEL_DATA"},{kind:"scene",label:"Image de scène",blob:"MORE_DATA"}]};
 const [system,user]=H.flowModeMessages(scene,project,inputs);const data=JSON.parse(user.content);
 assert.deepEqual(data.modes_disponibles,inputs.available);assert.equal(data.scenario.title,"Promenade");assert.equal(data.references.length,2);
 assert.doesNotMatch(user.content,/SECRET_PIXEL_DATA|MORE_DATA/);assert.match(system.content,/ne te sont pas transmises/);
 assert.equal(H.parseFlowMode('{"mode":"ingredients","reason":"Même chien"}',inputs.available).mode,"ingredients");
 assert.throws(()=>H.parseFlowMode('{"mode":"image","reason":"x"}',["text"]),/non disponible/);
});
test("Ingredients uses references as identities and compositions, not a mandatory starting frame",()=>{
 const prompt=H.timedFlowPrompt(scene,project,"ingredients",sample,"Référence 1 : personnage ; Référence 2 : décor");
 assert.match(prompt,/pas comme cadre de départ imposé/);assert.match(prompt,/Référence 1/);assert.match(prompt,/00:04–00:08/);
 assert.doesNotMatch(prompt,/Commencer avec l’image/);
 assert.match(H.flowPrompt(scene,project,"ingredients",8,"Personnage"),/ingrédients visuels/);
 assert.match(H.timedFlowPrompt(scene,project,"image",sample),/Commencer avec l’image/);
});
test("auto mode selects Ingredients and exposes two local downloads with a correctly bound clip",async()=>{
 const nodes=new Map(),storage=new Map();let calls=0;
 function node(){return {value:"",textContent:"",hidden:false,disabled:false,files:[],children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(){},removeAttribute(){}};}
 function el(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
 const png=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0])],{type:"image/png"});
 const ctx={document:{getElementById:el,createElement:node},StudioProduction:P,projectId:"p",scenes:[scene],projectSnapshot:()=>project,selectedCard:()=>scene,readSceneMedia:async()=>png,readStudioProjectReference:async()=>({mode:"character",blob:png}),editorBusy:()=>false,addEventListener(){},goStudioStep(){},showStudioGeneration(){},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},URL:{createObjectURL:()=>"blob:ingredient",revokeObjectURL(){}},Blob,Uint8Array,videoStudioPlanRequest:async messages=>{calls++;return calls===1?JSON.stringify({mode:"ingredients",reason:"Conserver le sujet"}):JSON.stringify({reason:"Deux cadrages",shots:sample});}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../creative-hub.js"),"utf8"),ctx);
 await ctx.openStudioPlanVideo(scene.id);
 assert.equal(calls,2);assert.equal(el("creative-flow-mode").value,"ingredients");assert.equal(el("creative-flow-ingredients").hidden,false);
 assert.equal(el("creative-flow-ingredient-list").children.length,2);
 assert.match(el("creative-flow-mode-decision").textContent,/Ingredients to Video/);
 assert.match(el("creative-flow-prompt").value,/Référence 1 : personnage/);assert.match(el("creative-flow-prompt").value,/Référence 2 : image de la scène/);
 assert.equal(JSON.parse(storage.get("video-studio.flow-draft.v1")).target.sceneId,scene.id);
});
