const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const A=require("../studio-assist.js"),P=require("../studio-production-logic.js");
const code=fs.readFileSync(path.join(__dirname,"../studio-production.js"),"utf8");
function harness(initial,opts={}){
 const nodes=new Map();let seq=0,saveFail=false,requests=0,media=opts.media||null;
 function node(){return {children:[],dataset:{},style:{},hidden:false,disabled:false,textContent:"",value:"",append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}};}
 function el(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
 const window={StudioProduction:P,StudioAssist:A,studioActiveStep:"storyboard",refreshVideoAIControls(){},videoStudioPlanRequest:async()=>{requests++;return JSON.stringify({scenes:Array.from({length:3},(_,i)=>({title:"Plan "+i,narration:"Une narration",visual:"Un plan"}))});}};
 const context={window,document:{getElementById:el,createElement:()=>node()},scenes:initial,selectedIndex:0,projectId:"p1",projectSource:null,projectCaptions:null,prepared:true,previewHasImage:false,video:{hasAttribute:()=>true},voice:{hasAttribute:()=>true},crypto:{randomUUID:()=>String(++seq)},confirm:()=>true,controls(){},editorBusy:()=>!!window.studioProductionWorking?.(),renderScenes(){},readSceneMedia:async()=>media,projectSnapshot:()=>({id:context.projectId,topic:"La Lune",title:"Test",scenes:context.scenes,source:context.projectSource,captions:context.projectCaptions}),persist:()=>{if(saveFail)throw Error("Quota localStorage");window.refreshStudioProduction?.();},selectedCard:()=>context.scenes[context.selectedIndex],openEditor(){},selectScene:i=>{context.selectedIndex=i;}};
 vm.createContext(context);vm.runInContext(code,context);
 const settled=async()=>{for(let i=0;i<100&&window.studioProductionWorking();i++)await new Promise(r=>setImmediate(r));};
 const click=async id=>{await el(id).onclick();await settled();};
 return {context,el,click,settled,fail:v=>{saveFail=v},requests:()=>requests};
}
const blank={id:"s",title:"Scène 1",duration:6,narration:""};
test("assistant propose tout sans écraser tant que non accepté, puis crée et valide chaque plan",async()=>{
 const h=harness([blank]);h.el("production-duration").value="15";
 await h.click("production-story");assert.equal(h.requests(),1);assert.equal(h.context.scenes.length,1);assert.equal(h.el("production-proposal").hidden,false);
 await h.click("production-apply");assert.equal(h.context.scenes.length,3);assert.equal(h.context.scenes.every(s=>!!s.productionPlan),true);
 assert.match(h.el("production-progress-text").textContent,/0 \/ 3 plans/);
 for(let i=0;i<3;i++){const card=h.el("production-list").children[i],b=card.children.at(-1).children.find(x=>x.textContent==="Valider ce plan");b.onclick();}
 assert.match(h.el("production-progress-text").textContent,/3 \/ 3 plans/);assert.equal(h.context.scenes.every(s=>P.planApproved(s,"La Lune")),true);
 h.el("production-review-button").onclick();assert.equal(P.reviewed(h.context.scenes[0],"La Lune",null),true);
 h.el("caption-color").value="yellow";h.el("caption-color").onchange();assert.equal(P.reviewed(h.context.scenes[0],"La Lune",h.context.projectCaptions),false);
});
test("une scène ancienne dotée d'un média invisible ne peut pas être remplacée",async()=>{
 const h=harness([blank],{media:new Blob(["x"],{type:"image/png"})});h.el("production-duration").value="15";
 await h.click("production-story");await h.click("production-apply");assert.equal(h.context.scenes.length,1);assert.match(h.el("production-status").textContent,/contient déjà un média/);
});
test("préparation locale d'un projet existant, aucun appel IA et retour à l'ancien état si stockage échoue",async()=>{
 const old=[{id:"1",title:"Plan A",duration:5,narration:"Bonjour",imageKey:"image"},{id:"2",title:"Plan B",duration:6,clipKey:"clip"}];
 const h=harness(old);h.fail(true);await h.click("production-prepare");assert.equal(h.context.scenes,old);assert.match(h.el("production-status").textContent,/Quota localStorage/);
 h.fail(false);await h.click("production-prepare");assert.equal(h.requests(),0);assert.equal(h.context.scenes[0].productionPlan.source,"image");assert.equal(h.context.scenes[1].productionPlan.source,"keep");assert.equal(h.context.scenes[1].clipKey,"clip");
});
