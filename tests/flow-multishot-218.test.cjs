const test=require("node:test");
const assert=require("node:assert/strict");
const H=require("../creative-hub.js");
const vm=require("node:vm"),fs=require("node:fs");
const scene={id:"dog",title:"L'odorat",visual:"Un chien renifle de l'herbe dans un jardin.",narration:"Son odorat lui révèle des traces invisibles.",camera:"Plan rapproché",movement:"Le chien avance"};
const project={id:"p",title:"Sens du chien",topic:"Les cinq sens du chien",scenario:{title:"Dans ses pattes",approach:"Documentaire",synopsis:"Suivre le même chien en promenade.",visualStyle:"Cinéma réaliste"},format:"9:16",scenes:[{id:"start",title:"Présentation" },scene,{id:"next",title:"L’ouïe"}]};
const shots=n=>Array.from({length:n},(_,i)=>({visual:"Le chien renifle l'herbe, action "+(i+1),camera:"Cadrage "+(i+1),movement:"Mouvement "+(i+1)}));
test("ANGUS chooses counts from the selected scenario and adjacent storyboard plans",()=>{
 const [sys,user]=H.flowShotMessages(scene,project,"text","auto");
 const data=JSON.parse(user.content);assert.equal(data.scenario.title,"Dans ses pattes");assert.equal(data.scene.title,"L'odorat");assert.equal(data.avant.title,"Présentation");assert.equal(data.apres.title,"L’ouïe");
 assert.match(sys.content,/1 plan continu de 8 s/);assert.match(sys.content,/2 plans de 4 s/);assert.match(sys.content,/4 plans de 2 s/);assert.match(sys.content,/sans introduire les événements/);
});
test("all choices make exactly eight seconds; no duplicate or unsupported count",()=>{
 for(const n of [1,2,4]){
  const r=H.parseFlowShots(JSON.stringify({reason:"Selon l’action",shots:shots(n)}));
  const prompt=H.timedFlowPrompt(scene,project,"text",r.shots);
  for(let i=0;i<n;i++)assert.ok(prompt.includes("[00:"+String(i*8/n).padStart(2,"0")+"–00:"+String((i+1)*8/n).padStart(2,"0")+"]"));
  assert.equal((prompt.match(/\[00:/g)||[]).length,n);
 }
 assert.throws(()=>H.parseFlowShots(JSON.stringify({reason:"x",shots:shots(3)})),/découpage/);
 assert.throws(()=>H.parseFlowShots(JSON.stringify({reason:"x",shots:shots(2)}),"4"),/découpage/);
 assert.throws(()=>H.parseFlowShots(JSON.stringify({reason:"x",shots:[shots(1)[0],shots(1)[0]]})),/identiques/);
 const large=shots(4).map((x,i)=>({visual:String(i)+"x".repeat(234),camera:"y".repeat(75),movement:"z".repeat(75)}));
 assert.ok(H.timedFlowPrompt(scene,project,"image",large).length<=2000);
 assert.match(H.timedFlowPrompt(scene,project,"image",shots(2)),/image de référence fournie/);
});
function boot(){
 const nodes=new Map(),storage=new Map();let calls=0,resolve,hold=false;
 function elem(id){if(!nodes.has(id))nodes.set(id,{value:"",textContent:"",hidden:false,disabled:false,files:[],children:[],addEventListener(){},removeAttribute(){}});return nodes.get(id);}
 elem("creative-flow-mode").value="text";elem("creative-flow-seconds").value="8";elem("creative-flow-shots").value="auto";
 const ctx={document:{getElementById:elem},addEventListener(){},editorBusy:()=>false,selectedCard:()=>scene,projectId:"p",scenes:project.scenes,projectSnapshot:()=>project,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},videoStudioPlanRequest:async()=>{calls++;if(hold)await new Promise(r=>resolve=r);return JSON.stringify({reason:"Le nez puis la réaction",shots:shots(2)});}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../creative-hub.js"),"utf8"),ctx);
 return {ctx,elem,storage,calls:()=>calls,hold:()=>hold=true,release:()=>resolve()};
}
test("automatic UI makes one text request and binds the whole timed clip to the original scene",async()=>{
 const h=boot();await h.elem("creative-flow-prepare").onclick();
 assert.equal(h.calls(),1);assert.match(h.elem("creative-flow-shot-decision").textContent,/2 plans/);
 assert.match(h.elem("creative-flow-prompt").value,/00:04–00:08/);
 const draft=JSON.parse(h.storage.get("video-studio.flow-draft.v1"));assert.equal(draft.target.sceneId,"dog");assert.equal(draft.decision.count,2);assert.equal(draft.shots,"auto");
 h.elem("creative-flow-seconds").value="4";h.elem("creative-flow-seconds").onchange();assert.equal(h.elem("creative-flow-shots").value,"1");await h.elem("creative-flow-prepare").onclick();assert.equal(h.calls(),1);
});
test("a stale asynchronous answer does not create a prompt for an edited scene",async()=>{
 const h=boot();h.hold();const pending=h.elem("creative-flow-prepare").onclick();h.ctx.projectSnapshot=()=>({...project,topic:"Autre idée"});h.release();await pending;
 assert.equal(h.storage.size,0);assert.equal(h.elem("creative-flow-prompt").value,"");assert.match(h.elem("creative-flow-status").textContent,/changé/);
});
