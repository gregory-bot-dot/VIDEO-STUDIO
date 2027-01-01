const test=require("node:test");
const assert=require("node:assert/strict");
const H=require("../studio-image.js");
const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
test("fixed Agnes image model and one request payload, no secret or paid option",()=>{const p=H.payload("Une forêt","realistic","9:16");assert.equal(p.model,"agnes-image-2.5-flash");assert.equal(p.ratio,"9:16");assert.equal(p.extra_body.response_format,"b64_json");assert.match(p.prompt,/Une forêt/);assert.throws(()=>H.payload("","free","9:16"));assert.throws(()=>H.payload("x","invalid","9:16"));assert.throws(()=>H.payload("x","free","4K"));});
test("scene prompt and local target",()=>{assert.match(H.scenePrompt({visual:"Un volcan"},{topic:"Documentaire"}),/volcan/);assert.throws(()=>H.scenePrompt({title:"Scène 1"},{}));const t={projectId:"abc",sceneId:"x"};assert.equal(H.sameTarget(t,"abc","x"),true);assert.equal(H.sameTarget(t,"abc","y"),false);assert.equal(H.sameTarget(t,"def","x"),false);});
test("shared cooldown respects server hints and fallback",()=>{assert.equal(H.retrySeconds("60","120"),120);assert.equal(H.retrySeconds(null,""),30);assert.ok(H.retrySeconds(new Date(Date.now()+120000).toUTCString())>=119);assert.equal(H.validTime("invalid"),0);});
test("image bytes accepted only for supported signatures",async()=>{const b=H.decode(png.toString("base64"));assert.equal(b.type,"image/png");assert.equal((await H.file(new Blob([png]))).type,"image/png");assert.throws(()=>H.decode(Buffer.from("<svg/>").toString("base64")));await assert.rejects(()=>H.file(new Blob(["<html>"])));assert.throws(()=>H.decode("x".repeat(H.MAX_ENCODED+1)));});
test("provider URLs use HTTPS, no credentials or private literal hosts",()=>{assert.equal(H.safeURL("https://cdn.example.com/image.png"),"https://cdn.example.com/image.png");for(const v of ["http://cdn.example.com/a","https://u:p@cdn.example.com/a","https://127.0.0.1/a","https://server.local/a","javascript:alert(1)"])assert.throws(()=>H.safeURL(v));});

test("browser UI makes no automatic generation, requires free confirmation and keeps the selected destination",async()=>{
 const vm=require("node:vm"),fs=require("node:fs");
 const nodes=new Map();
 function elem(id){if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,files:[],removeAttribute(k){delete this[k];}});return nodes.get(id);}
 elem("native-image-transport").value="worker";elem("native-image-mode").value="scene";elem("native-image-style").value="realistic";elem("native-image-ratio").value="9:16";elem("native-image-prompt").value="Une forêt";
 const s={id:"s",title:"Forêt"};let authUser={uid:"u",getIdToken:async()=>"test-token"};let requests=0;
 const ctx={document:{getElementById:elem},storylabAuth:{getCurrentUser:()=>authUser},addEventListener(){},setInterval(){},setTimeout,clearTimeout,localStorage:{getItem(){return null;},setItem(){throw Error("storage unavailable");}},editorBusy:()=>false,selectedCard:()=>s,projectId:"p",projectSnapshot:()=>({id:"p",title:"Test",topic:"Nature",format:"9:16"}),fetch:async(url,options)=>{requests++;assert.equal(url,"https://storylab-api.pasquet-gregory.workers.dev/agnes/images/generations");assert.equal(options.headers.Authorization,"Bearer test-token");assert.equal(JSON.parse(options.body).model,"agnes-image-2.5-flash");return {ok:false,status:429,headers:{get(k){return k==="Retry-After"?"60":null;}},json:async()=>({retryAfter:"60"})};},URL,Blob,atob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp};
 vm.runInNewContext(fs.readFileSync(require.resolve("../studio-image.js"),"utf8"),ctx);
 assert.equal(requests,0);assert.equal(elem("native-image-generate").disabled,true);
 await elem("native-image-generate").onclick();assert.equal(requests,0);
 elem("native-image-free").checked=true;elem("native-image-free").onchange();assert.equal(elem("native-image-generate").disabled,false);
 await elem("native-image-generate").onclick();assert.equal(requests,1);assert.equal(elem("native-image-generate").disabled,true);assert.match(elem("native-image-status").textContent,/Agnes en pause/);
 await elem("native-image-generate").onclick();assert.equal(requests,1);
});

test("direct keys: reuse the first valid Storylab key, no raw secret in UI",()=>{
 assert.equal(H.savedKey(JSON.stringify(["sk-example","sk-other"])),"sk-example");assert.equal(H.savedKey(JSON.stringify(["invalid","sk-other"])),"");assert.equal(H.savedKey("broken"),"");assert.equal(H.validKey("sk-test\nmalicious"),false);assert.equal(H.retrySecondsFor(true,null),900);assert.equal(H.retrySecondsFor(true,"60"),60);assert.equal(H.retrySecondsFor(false,null),30);
});
test("direct mode without Google sends only the Agnes request and never falls back",async()=>{
 const vm=require("node:vm"),fs=require("node:fs"),nodes=new Map(),calls=[];
 function elem(id){if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,files:[],removeAttribute(k){delete this[k];}});return nodes.get(id);}
 elem("native-image-transport").value="direct";elem("native-image-mode").value="standalone";elem("native-image-style").value="realistic";elem("native-image-ratio").value="9:16";elem("native-image-prompt").value="Une forêt";
 const ctx={document:{getElementById:elem},addEventListener(){},setInterval(){},setTimeout,clearTimeout,localStorage:{getItem(k){return k==="storylab_keys"?JSON.stringify(["sk-test-key","sk-unused"]):null;},setItem(){}},editorBusy:()=>false,selectedCard:()=>({id:"s"}),projectId:"p",projectSnapshot:()=>({id:"p",title:"Test",topic:"Nature",format:"9:16"}),fetch:async(url,options)=>{calls.push(url);assert.equal(url,"https://apihub.agnes-ai.com/v1/images/generations");assert.equal(options.headers.Authorization,"Bearer sk-test-key");assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");return {ok:false,status:503,headers:{get(){return null;}},text:async()=>"<html>Cloudflare 1015</html>"};},URL,Blob,atob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp};
 vm.runInNewContext(fs.readFileSync(require.resolve("../studio-image.js"),"utf8"),ctx);
 assert.equal(elem("native-image-worker").hidden,true);assert.equal(elem("native-image-generate").disabled,true);assert.match(elem("native-image-key-status").textContent,/Clé Storylab trouvée/);assert.doesNotMatch(elem("native-image-key-status").textContent,/sk-test-key/);
 await elem("native-image-generate").onclick();assert.equal(calls.length,0);
 elem("native-image-free").checked=true;elem("native-image-free").onchange();assert.equal(elem("native-image-generate").disabled,false);
 await elem("native-image-generate").onclick();assert.equal(calls.length,1);assert.equal(elem("native-image-generate").disabled,true);
 await elem("native-image-generate").onclick();assert.equal(calls.length,1);assert.match(elem("native-image-status").textContent,/Agnes en pause/);
});

test("explicit Agnes key save survives reload, forget does not touch shared Storylab keys",()=>{
 const vm=require("node:vm"),fs=require("node:fs"),storage=new Map([["storylab_keys",JSON.stringify(["sk-shared"])]]);
 function boot(){const nodes=new Map();function elem(id){if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,files:[],removeAttribute(k){delete this[k];}});return nodes.get(id);}
 elem("native-image-transport").value="direct";const ctx={document:{getElementById:elem},addEventListener(){},setInterval(){},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},editorBusy:()=>false,selectedCard:()=>({id:"s"}),projectId:"p",URL,Blob,atob,Uint8Array,Date,JSON,Number,Math,String,Object,Array,Error,RegExp};
 vm.runInNewContext(fs.readFileSync(require.resolve("../studio-image.js"),"utf8"),ctx);return elem;}
 let elem=boot();elem("native-image-key").value="sk-local-example";elem("native-image-key").oninput();elem("native-image-key-save").onclick();
 assert.equal(storage.get("studio_creatif_agnes_key_v1"),"sk-local-example");assert.equal(elem("native-image-key").value,"");
 elem=boot();assert.match(elem("native-image-key-status").textContent,/Clé Studio enregistrée/);assert.doesNotMatch(elem("native-image-key-status").textContent,/sk-local-example/);
 elem("native-image-key-forget").onclick();assert.equal(storage.has("studio_creatif_agnes_key_v1"),false);assert.equal(storage.get("storylab_keys"),JSON.stringify(["sk-shared"]));
});
