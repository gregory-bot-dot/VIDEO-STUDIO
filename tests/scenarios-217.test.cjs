const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs");
const H=require("../creative-hub.js"),P=require("../studio-production-logic.js");
const idea="Suivre un chien et découvrir ses cinq sens.";
const rows=[
 {title:"Le monde du chien",approach:"Documentaire",synopsis:"Le chien part en promenade. Des observations illustrent ses sens. La fin explique ce qu'il perçoit différemment.",visualStyle:"Lumière naturelle, macro et plans réalistes."},
 {title:"Une journée dans ses pattes",approach:"Récit",synopsis:"Un même chien raconte sa journée, découvre un parfum mystérieux et retrouve son compagnon grâce à ses sens.",visualStyle:"Caméra à hauteur du chien, couleurs chaudes."},
 {title:"L'aventure invisible",approach:"Cinématographique",synopsis:"Un chien suit une piste dans le parc. Les sons et odeurs sont représentés par des effets visuels. Il retrouve le chemin de sa maison.",visualStyle:"Travellings immersifs, inserts stylisés."}
];
test("three different approaches preserve the input and make no storyboard request yet",()=>{
 const [system,user]=H.scenarioMessages(idea,rows.slice(0,1));
 assert.equal(JSON.parse(user.content).idee,idea);
 assert.deepEqual(JSON.parse(user.content).eviter,[rows[0].title]);
 assert.match(system.content,/exactement trois/);assert.match(system.content,/Ne génère pas encore les plans/);
 assert.deepEqual(H.parseScenarios(JSON.stringify(rows)),rows);
 assert.throws(()=>H.parseScenarios(JSON.stringify([rows[0],rows[0],rows[2]])),/différents/);
 assert.throws(()=>H.parseScenarios(JSON.stringify(rows.slice(0,2))),/Trois/);
 assert.throws(()=>H.parseScenarios(JSON.stringify(rows.map(x=>({...x,visualStyle:""})))),/incomplet/);
});
test("chosen scenario is sent to the storyboard with the original idea and exact count",()=>{
 const [system,user]=P.storyboardMessages(idea,30,"character",6,rows[1]);
 const payload=JSON.parse(user.content);
 assert.equal(payload.sujet,idea);assert.equal(payload.nombre_plans,6);assert.deepEqual(payload.scenario,rows[1]);assert.equal(payload.reference,"character");
 assert.match(system.content,/ne propose pas une autre histoire/);
});
function ui(){
 const nodes=new Map();
 function node(){return {children:[],value:"",textContent:"",hidden:true,disabled:false,append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},addEventListener(){},setAttribute(){},removeAttribute(){}};}
 function el(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
 el("project-topic").value=idea;el("creative-plan-count").value="6";el("production-story").disabled=false;
 const blank={id:"s1",title:"Scène 1",duration:6,narration:""};let scene=[blank],selected=null,requests=0,plans=0,navigation=[],count=6,archived=[],lastRequest=null;
 const ctx={document:{getElementById:el,createElement:node},projectId:"project-1",scenes:scene,StudioProduction:P,editorBusy:()=>!!ctx.studioScenarioWorking?.(),controls(){},localStorage:{getItem:()=>null},addEventListener(){},selectedCard:()=>blank,projectSnapshot:()=>({id:ctx.projectId,topic:el("project-topic").value,title:"Chien",scenes:scene,scenario:selected,planCount:count}),videoStudioPlanRequest:async messages=>{requests++;lastRequest=JSON.parse(messages[1].content);return JSON.stringify(rows);},saveStudioStoryInput:async(value,n)=>{if(!P.blankScene(scene[0])||scene.length!==1){archived.push({topic:el("project-topic").value,scenes:scene});ctx.projectId="new-project";scene=[{...blank,id:"new-scene"}];selected=null;}if(el("project-topic").value!==value)selected=null;el("project-topic").value=value;count=Number(n);ctx.refreshStudioScenarios();},saveStudioPlanCount:n=>{count=Number(n);ctx.refreshStudioScenarios();return true;},saveStudioScenario:scenario=>{selected=scenario;ctx.refreshStudioScenarios();},goStudioStep:step=>navigation.push(step)};
 el("production-story").click=()=>{plans++;};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve("../creative-hub.js"),"utf8"),ctx);
 return {el,ctx,archived,lastRequest:()=>lastRequest,requests:()=>requests,plans:()=>plans,navigation,selected:()=>selected,existing:()=>{scene=[{...blank,narration:"Déjà créé"}];ctx.refreshStudioScenarios();}};
}
test("UI proposes three and waits for selection; then creates exactly the selected scenario's storyboard",async()=>{
 const h=ui();await h.el("creative-board").onclick();
 assert.equal(h.requests(),1);assert.equal(h.plans(),0);assert.equal(h.selected(),null);
 assert.equal(h.el("creative-scenario-list").children.length,3);
 h.el("creative-scenario-list").children[1].children.at(-1).onclick();
 assert.equal(h.selected().title,rows[1].title);assert.equal(h.el("project-topic").value,idea);
 assert.equal(h.el("production-count").value,"6");assert.deepEqual(h.navigation,["storyboard"]);assert.equal(h.plans(),1);
});
test("existing storyboard cannot be replaced with new scenario, and old suggestions cannot be chosen after changing idea",async()=>{
 const h=ui();await h.el("creative-board").onclick();const click=h.el("creative-scenario-list").children[0].children.at(-1).onclick;
 h.el("creative-story-input").value="Nouveau sujet";click();assert.equal(h.selected(),null);assert.equal(h.plans(),0);
 h.existing();assert.equal(h.el("creative-board-existing").hidden,false);
 h.el("creative-board-existing").onclick();assert.equal(h.requests(),1);assert.deepEqual(h.navigation,["storyboard"]);
 h.el("creative-story-input").value="Film de mariage avec ma famille.";h.el("creative-plan-count").value="10";
 await h.el("creative-board").onclick();assert.equal(h.requests(),2);assert.equal(h.lastRequest().idee,"Film de mariage avec ma famille.");assert.equal(h.archived[0].topic,idea);assert.equal(h.archived[0].scenes[0].narration,"Déjà créé");assert.equal(h.el("production-count").value,"10");
 h.el("creative-scenario-list").children[0].children.at(-1).onclick();assert.equal(h.plans(),1);assert.equal(h.el("production-count").value,"10");
});
