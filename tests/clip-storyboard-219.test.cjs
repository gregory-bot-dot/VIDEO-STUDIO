const test=require("node:test");
const assert=require("node:assert/strict");
const P=require("../studio-production-logic.js"),H=require("../creative-hub.js"),I=require("../studio-image.js");
const vm=require("node:vm"),fs=require("node:fs");
const fixture=n=>({scenes:Array.from({length:n},(_,i)=>({title:"Scène "+(i+1),narration:"Le chien explore de nouvelles sensations.",visual:"Le même chien découvre le jardin sous une lumière douce, action "+(i+1),camera:"Plan large",movement:"Le chien s'avance",flow:{reason:"Selon la scène",shots:Array.from({length:[1,2,4][i%3]},(_,j)=>({visual:"Action "+(i+1)+"-"+(j+1),camera:"Cadrage "+(j+1),movement:"Mouvement "+(j+1)}))}}))});
test("three requested scenes, three separate contextual images and 24 seconds maximum",()=>{
 const [sys,user]=P.clipStoryboardMessages("Les sens du chien",3,"character",{title:"Dans ses pattes",synopsis:"Une promenade",approach:"Documentaire"});
 const data=JSON.parse(user.content);assert.equal(data.nombre_scenes,3);assert.equal(data.duree_secondes,24);assert.equal(data.duree_max_scene,8);
 assert.match(sys.content,/UNE image contextuelle/);assert.match(sys.content,/1, 2 ou 4 plans/);
 for(let n=1;n<=10;n++){
  const scenes=P.parseClipStoryboard(JSON.stringify(fixture(n)),n);
  assert.equal(scenes.length,n);assert.equal(scenes.reduce((sum,s)=>sum+s.duration,0),n*8);
  assert.ok(scenes.every(s=>s.duration===8&&P.currentFlowPlan(s)));
 }
 const scenes=P.parseClipStoryboard(JSON.stringify(fixture(3)),3);
 assert.deepEqual(scenes.map(s=>P.currentFlowPlan(s).shots.length),[1,2,4]);
 assert.throws(()=>P.parseClipStoryboard(JSON.stringify(fixture(2)),3),/incomplet/);
 let broken=fixture(3);broken.scenes[1].flow.shots=[];assert.throws(()=>P.parseClipStoryboard(JSON.stringify(broken),3),/découpage interne/);
 assert.equal(P.currentFlowPlan({...scenes[1],visual:"Une nouvelle description"}),null);
});
test("contextual image uses first shot, and Flow prompt reuses the saved directions",()=>{
 const scene=P.parseClipStoryboard(JSON.stringify(fixture(3)),3)[1],plan=P.currentFlowPlan(scene);
 const image=I.scenePrompt(scene,{topic:"Les sens du chien"},plan.shots[0]);
 assert.match(image,/Image unique, première image du clip/);assert.match(image,/Action 2-1/);assert.doesNotMatch(image,/Action 2-2/);
 const video=H.timedFlowPrompt(scene,{format:"9:16"},"image",plan.shots);
 assert.match(video,/image de référence fournie/);assert.match(video,/00:00–00:04/);assert.match(video,/00:04–00:08/);
});
test("opening video asks ANGUS for the mode once and reuses the saved storyboard shots",async()=>{
 const nodes=new Map(),storage=new Map(),media=new Map(),scene={...P.parseClipStoryboard(JSON.stringify(fixture(3)),3)[1],id:"scene-2"},p={id:"p",title:"Chien",topic:"Les sens du chien",scenes:[scene],format:"9:16"};
 const blob=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0])],{type:"image/png"});
 function el(id){if(!nodes.has(id))nodes.set(id,{value:"",textContent:"",hidden:false,disabled:false,files:[],children:[],addEventListener(){},removeAttribute(){}});return nodes.get(id);}
 el("creative-flow-prepare").click=()=>el("creative-flow-prepare").onclick();
 let requests=0;
 const ctx={document:{getElementById:el},StudioProduction:P,projectId:"p",scenes:[scene],projectSnapshot:()=>p,selectedCard:()=>scene,readSceneMedia:async()=>blob,editorBusy:()=>false,addEventListener(){},goStudioStep(){},showStudioGeneration(){},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},imageDb:async(op,k,b)=>{if(op==="put")media.set(k,b);else if(op==="delete")media.delete(k);else return media.get(k);},crypto:require("node:crypto").webcrypto,URL:{createObjectURL:()=>"blob:scene",revokeObjectURL(){}},Blob,Uint8Array,videoStudioPlanRequest:async()=>{requests++;return JSON.stringify({mode:"image",reason:"Animer l’image de départ"});}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../creative-hub.js"),"utf8"),ctx);
 await ctx.openStudioPlanVideo(scene.id);
 assert.equal(el("creative-flow-mode").value,"image");assert.match(el("creative-flow-ref-status").textContent,/Image de départ/);assert.equal(requests,1);
 assert.match(el("creative-flow-prompt").value,/Action 2-2/);assert.equal(JSON.parse(storage.get("video-studio.flow-draft.v1")).target.sceneId,scene.id);
});
