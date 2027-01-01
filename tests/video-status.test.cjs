const {test}=require("node:test");
const assert=require("node:assert/strict");
const {classify,parseBlock,interfaceStatus}=require("../video-status.js");
test("quota only when explicitly signalled",()=>{
 assert.equal(classify('{"error":"GPU quota exceeded. Try again later."}').code,"quota");
 assert.equal(classify('null').code,"unknown");
 assert.equal(classify('{"message":"quota, file d’attente ou moteur indisponible"}').code,"unknown");
 assert.equal(classify('{"detail":"HTTP 429 Too Many Requests"}').code,"rate");
});
test("queue, compute, access, validation and moderation are distinct",()=>{
 for(const [raw,code] of [["Queue is full","queue"],["CUDA out of memory","compute"],["403 Forbidden","access"],["invalid image","input"],["content policy","content"],["503 Service unavailable","unavailable"]])assert.equal(classify(JSON.stringify({error:raw})).code,code);
});
test("provider-supplied secrets or prompts are not persisted or echoed",()=>{
 const data=classify('{"error":"hf_EXAMPLESECRET my personal prompt CUDA out of memory"}');
 assert.equal(data.code,"compute");assert.doesNotMatch(data.message,/EXAMPLESECRET|personal prompt/);
});
test("SSE error and multiline data are parsed correctly",()=>{
 assert.deepEqual(parseBlock('event: error\r\ndata: {\r\ndata: "error":"Queue is full"}'),{event:"error",data:'{\n"error":"Queue is full"}'});
 assert.deepEqual(parseBlock("event: error\ndata: null"),{event:"error",data:"null"});
});
test("metadata reachability is never reported as GPU availability",()=>{
 assert.match(interfaceStatus({reachable:true,provider_status:200,endpoint_present:true}),/GPU et file d’attente non vérifiés/);
 assert.match(interfaceStatus({reachable:false,provider_status:429}),/Quota GPU non vérifié/);
 assert.match(interfaceStatus({reachable:true,provider_status:200,endpoint_present:false}),/absent/);
});
