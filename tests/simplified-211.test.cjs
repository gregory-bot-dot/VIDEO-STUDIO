const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const H=require("../creative-hub.js"),I=require("../studio-image.js");
test("five varied ideas, other proposals, and direct text-to-video",()=>{
 const rows=H.localIdeas("mixed");
 assert.equal(rows.length,5);assert.equal(new Set(rows.map(r=>r.category)).size,5);
 assert.equal(new Set(H.localIdeas("mixed",1).map(r=>r.title)).size,5);
 assert.notDeepEqual(rows,H.localIdeas("mixed",1));
 assert.equal(H.parseIdeas(JSON.stringify(rows),5).length,5);
 assert.throws(()=>H.parseIdeas(JSON.stringify(rows.slice(0,4)),5));
 assert.match(H.ideaMessages("mixed",["Titre précédent"])[1].content,/Titre précédent/);
 assert.match(H.flowPrompt({title:"Scène 1"},{topic:"Une forêt sous la neige"},"text",8),/Une forêt sous la neige/);
});
test("image counts and partial batch: stops at quota after first result",async()=>{
 assert.equal(I.imageCount("10"),10);assert.equal(I.imageCount("0"),1);assert.equal(I.imageCount("11"),1);
 const nodes=new Map();let calls=0;
 function el(id){if(!nodes.has(id))nodes.set(id,{value:"",checked:false,hidden:false,disabled:false,files:[],removeAttribute(k){delete this[k];}});return nodes.get(id);}
 for(const [id,value] of Object.entries({"native-image-count":"4","native-image-transport":"direct","native-image-mode":"standalone","native-image-style":"realistic","native-image-ratio":"9:16","native-image-prompt":"Une forêt"}))el(id).value=value;
 const context={document:{getElementById:el},addEventListener(){},setInterval(){},localStorage:{getItem:k=>k==="storylab_keys"?JSON.stringify(["sk-test"]):null,setItem(){}},editorBusy:()=>false,selectedCard:()=>null,projectId:"p",URL,Blob,atob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp,fetch:async()=>{calls++;return calls===1?{ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify({data:[{url:"https://cdn.example.com/image.png"}]})}:{ok:false,status:429,headers:{get:()=>"60"},json:async()=>({})};}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../studio-image.js"),"utf8"),context);
 el("native-image-free").checked=true;el("native-image-free").onchange();await el("native-image-generate").onclick();
 assert.equal(calls,2);assert.equal(el("native-image-output").hidden,false);assert.equal(el("native-image-remote").href,"https://cdn.example.com/image.png");assert.match(el("native-image-status").textContent,/1 \/ 4/);assert.equal(el("native-image-generate").disabled,true);
});
test("management panels start separate from the creation home and image count is selectable",()=>{
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 for(const page of ["projects","trash","import","backup"]){assert.match(html,new RegExp('data-library-page="'+page+'" (?:open )?hidden'));assert.match(html,new RegExp('data-library="'+page+'"'));}
 assert.match(html,/<select class="text-input" id="native-image-count">[\s\S]*?<option value="10">10<\/option><\/select>/);
 assert.match(html,/id="video-tools" hidden/);
});
