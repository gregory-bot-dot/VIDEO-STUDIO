const test=require("node:test");
const assert=require("node:assert/strict");
const H=require("../creative-hub.js");
test("local ideas: no provider, three original topics for each theme",()=>{for(const t of ["science","history","nature","fiction","invalid"]){const rows=H.localIdeas(t);assert.equal(rows.length,3);assert.equal(new Set(rows.map(x=>x.title)).size,3);}});
test("AI response is validated and bounded",()=>{const rows=H.localIdeas("science");assert.deepEqual(H.parseIdeas(JSON.stringify(rows)),rows);assert.throws(()=>H.parseIdeas("[]"));assert.throws(()=>H.parseIdeas(JSON.stringify([{},...rows.slice(1)])));assert.equal(H.parseIdeas(JSON.stringify(rows.map(r=>({...r,title:"x".repeat(150)}))))[0].title.length,90);});
test("Flow prompt preserves scene and aspect, supports reference",()=>{const p=H.flowPrompt({title:"Plan",visual:"Un volcan",camera:"plan large"},{topic:"Documentaire",format:"9:16"},"image",8);assert.match(p,/8 secondes/);assert.match(p,/9:16/);assert.match(p,/Un volcan/);assert.match(p,/image de référence/);assert.throws(()=>H.flowPrompt({title:"Scène 1"},{},"text",8));assert.throws(()=>H.flowPrompt({title:"Lune"},{},"text",15));});
test("target is bound to the exact project and scene",()=>{const t={projectId:"p",sceneId:"s"};assert.equal(H.matchTarget(t,"p","s"),true);assert.equal(H.matchTarget(t,"other","s"),false);assert.equal(H.matchTarget(t,"p","other"),false);assert.equal(H.matchTarget(null,"p","s"),false);});
test("MP4 limits and signature",()=>{assert.doesNotThrow(()=>H.checkFile({name:"a.mp4",size:12,type:""}));assert.throws(()=>H.checkFile({name:"a.mov",size:12,type:"video/quicktime"}));assert.throws(()=>H.checkFile({name:"a.mp4",size:26*1024*1024}));assert.equal(H.mp4Header(new Uint8Array([0,0,0,32,102,116,121,112,105,115,111,109])),true);assert.equal(H.mp4Header(new Uint8Array(12)),false);});

test("reference image is validated and can prepare an otherwise blank scene",async()=>{
 const b=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0])]);
 assert.equal((await H.referenceFile(b)).type,"image/png");await assert.rejects(()=>H.referenceFile(new Blob(["<svg/>"])));
 assert.match(H.flowPrompt({title:"Scène 1"},{},"image",8,"Un volcan sous la neige"),/Un volcan sous la neige/);
 assert.match(H.flowPrompt({title:"Scène 1"},{},"image",8),/Animer naturellement/);
 assert.equal(H.validRefKey("flow-reference:01234567-89ab-cdef-0123-456789abcdef"),true);
 assert.equal(H.validRefKey("other-media-key"),false);
});

test("generated image is selected, saved, restored, and forwarded to Wan without a provider request",async()=>{
 const vm=require("node:vm"),fs=require("node:fs"),storage=new Map(),media=new Map(),scene={id:"s",title:"Scène 1"},calls=[];
 const blob=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0])],{type:"image/png"});
 function boot(){const nodes=new Map();function elem(id){if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,files:[],children:[],addEventListener(){},removeAttribute(k){delete this[k];}});return nodes.get(id);}
 elem("creative-flow-mode").value="text";elem("creative-flow-seconds").value="8";
 const ctx={document:{getElementById:elem},addEventListener(){},editorBusy:()=>false,selectedCard:()=>scene,projectId:"p",scenes:[scene],projectSnapshot:()=>({id:"p",title:"Test",topic:"",format:"9:16"}),localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},imageDb:async(op,k,b)=>{if(op==="put")media.set(k,b);else if(op==="delete")media.delete(k);else return media.get(k);},crypto:require("node:crypto").webcrypto,prepareStudioWanImage:(b,d)=>calls.push({b,d}),URL:{createObjectURL:()=>"blob:reference",revokeObjectURL(){}},Blob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp};
 vm.runInNewContext(fs.readFileSync(require.resolve("../creative-hub.js"),"utf8"),ctx);return {ctx,elem};}
 let {ctx,elem}=boot();await ctx.useStudioImageInFlow({blob,label:"Image Agnes",description:"Un volcan"});
 assert.equal(elem("creative-flow-ref-preview").hidden,false);assert.equal(elem("creative-flow-ref-download").href,"blob:reference");assert.equal(media.size,1);
 elem("creative-flow-prepare").onclick();assert.match(elem("creative-flow-prompt").value,/Un volcan/);
 elem("creative-flow-wan").onclick();assert.equal(calls.length,1);assert.equal(calls[0].d.sceneId,"s");
 ({ctx,elem}=boot());await new Promise(r=>setImmediate(r));assert.equal(elem("creative-flow-ref-preview").hidden,false);assert.match(elem("creative-flow-prompt").value,/Un volcan/);
 await elem("creative-flow-ref-clear").onclick();assert.equal(media.size,0);assert.equal(elem("creative-flow-ref-preview").hidden,true);
});
