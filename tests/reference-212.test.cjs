const test=require("node:test");
const assert=require("node:assert/strict");
const I=require("../studio-image.js"),P=require("../studio-production-logic.js");
const data="data:image/png;base64,iVBORw0KGgo=";
test("reference photo: three distinct instructions, actual image payload and no silent omission",()=>{
 for(const mode of ["style","object","character"]){
  const payload=I.payload("Un chien dans un jardin","realistic","9:16",{mode,data});
  assert.equal(payload.image,data);assert.match(payload.prompt,/référence/);
 }
 assert.match(I.payload("Un chien","realistic","9:16",{mode:"character",data}).prompt,/traits/);
 assert.match(I.payload("Une ville","realistic","9:16",{mode:"style",data}).prompt,/direction artistique/);
 assert.match(I.payload("Un objet","realistic","9:16",{mode:"object",data}).prompt,/proportions/);
 assert.throws(()=>I.payload("x","realistic","9:16",{mode:"unknown",data}));
 assert.throws(()=>I.payload("x","realistic","9:16",{mode:"style",data:"https://site.test/photo.png"}));
 assert.equal(I.payload("x","realistic","9:16").image,undefined);
});
test("storyboard has image description, camera and motion; photo itself is not sent to text model",()=>{
 const messages=P.storyboardMessages("L’histoire du chien",30,"character");
 assert.match(messages[0].content,/camera, movement/);
 assert.equal(JSON.parse(messages[1].content).reference,"character");
 const n=P.sceneCount(30),raw=JSON.stringify({scenes:Array.from({length:n},()=>({title:"Plan",narration:"Histoire",visual:"Un chien au soleil",camera:"Gros plan",movement:"Travelling lent"}))});
 const plans=P.parseStoryboard(raw,30);
 assert.equal(plans[0].camera,"Gros plan");assert.equal(plans[0].movement,"Travelling lent");assert.match(I.scenePrompt(plans[0],{topic:"Le chien"}),/Gros plan/);
});
test("UI image generation sends actual reference to direct Agnes and never silently falls back",async()=>{
 const vm=require("node:vm"),fs=require("node:fs"),nodes=new Map(),calls=[];
 function el(id){if(!nodes.has(id))nodes.set(id,{value:"",checked:false,hidden:false,disabled:false,files:[],removeAttribute(k){delete this[k];}});return nodes.get(id);}
 for(const [id,value] of Object.entries({"native-image-count":"2","native-image-transport":"direct","native-image-mode":"standalone","native-image-style":"realistic","native-image-ratio":"9:16","native-image-prompt":"Un chien dans le jardin"}))el(id).value=value;
 class Reader{readAsDataURL(){this.result=data;this.onload();}}
 const context={document:{getElementById:el},addEventListener(){},setInterval(){},localStorage:{getItem:k=>k==="storylab_keys"?JSON.stringify(["sk-test"]):null,setItem(){}},editorBusy:()=>false,selectedCard:()=>null,projectId:"p",URL,Blob,FileReader:Reader,atob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp,readStudioProjectReference:async()=>({mode:"character",blob:new Blob(["x"],{type:"image/png"})}),fetch:async(url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:false,status:400,headers:{get:()=>null},text:async()=>""};}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../studio-image.js"),"utf8"),context);
 el("native-image-free").checked=true;el("native-image-free").onchange();await el("native-image-generate").onclick();
 assert.equal(calls.length,1);assert.equal(calls[0].image,data);assert.match(calls[0].prompt,/apparence reconnaissable/);assert.match(el("native-image-status").textContent,/Aucun nouvel essai automatique/);
});
