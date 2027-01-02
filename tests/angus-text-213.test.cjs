const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
test("creative text uses the same authenticated ANGUS Flash route as Storylab",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");let calls=0;
 const reply=await requestStudioText({token:"test",system:"JSON",user:"Une histoire",fetchImpl:async(url,opts)=>{
  calls++;assert.equal(url,"https://angus-api.pasquet-gregory.workers.dev/api/v1/requests");assert.equal(opts.headers.Authorization,"Bearer test");const body=JSON.parse(opts.body);assert.equal(body.workMode,"flash");assert.match(body.message,/JSON/);assert.match(body.message,/Une histoire/);assert.match(body.message,/Aucune action externe/);assert.equal(opts.redirect,"error");
  return Response.json({status:"success",message:"[1]",metadata:{provider:"openrouter",model:"openrouter/free"}});
 }});
 assert.equal(reply.text,"[1]");assert.equal(calls,1);
});
test("reject actions, unfamiliar models and failed requests; no browser fallback",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");let calls=0;
 const base={token:"test",system:"JSON",user:"Une histoire"};
 for(const data of [
  {status:"success",message:"ok",metadata:{provider:"paid",model:"paid"}},
  {status:"success",message:"ok",metadata:{provider:"openrouter",model:"openrouter/free",actionProposal:{status:"pending"}}},
  {status:"success",message:"",metadata:{provider:"openrouter",model:"openrouter/free"}},
 ])await assert.rejects(requestStudioText({...base,fetchImpl:async()=>{calls++;return Response.json(data)}}));
 await assert.rejects(requestStudioText({...base,fetchImpl:async()=>{calls++;return Response.json({status:"error",message:"Quota gratuit atteint"},{status:429})}}),/Quota gratuit/);
 assert.equal(calls,4);
});
test("Studio removes direct text calls to Cloudflare and uses ANGUS relay",()=>{
 const js=fs.readFileSync(require.resolve("../video-ai.js"),"utf8");
 assert.match(js,/window\.studioAngusText\.complete\(messages\)/);
 assert.match(js,/accept\(await window\.videoStudioPlanRequest\(messages\)\)/);
 assert.doesNotMatch(js,/@cf\/meta\/llama/);
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 assert.match(html,/studio-angus-text\.js\?v=2\.18/);assert.match(html,/id="board-angus-status"/);
 assert.match(html,/id="studio-angus-test"/);assert.match(html,/id="studio-angus-diagnostic"/);
});
test("accept existing configured ANGUS provider model responses",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");
 const base={token:"test",system:"JSON",user:"Une histoire"};
 for(const [provider,model] of [["cloudflare","@cf/meta/llama-3.3-70b-instruct-fp8-fast"],["groq","openai/gpt-oss-120b"],["gemini","gemini-helium"],["openrouter","google/gemma-4-26b-a4b-it:free"]]){
  assert.equal((await requestStudioText({...base,fetchImpl:async()=>Response.json({status:"success",message:"ok",metadata:{provider,model}})})).provider,provider);
 }
 await assert.rejects(requestStudioText({...base,fetchImpl:async()=>Response.json({status:"success",message:"ok",metadata:{provider:"openrouter",model:"paid"}})}),/Modèle non reconnu/);
});
