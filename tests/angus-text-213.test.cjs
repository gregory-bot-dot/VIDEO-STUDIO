const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
test("creative text uses only the authenticated ANGUS free route",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");
 let calls=0;
 const reply=await requestStudioText({token:"test",system:"JSON",user:"Une histoire",fetchImpl:async(url,opts)=>{
  calls++;assert.equal(url,"https://angus-api.pasquet-gregory.workers.dev/api/v1/apps/studio/text");assert.equal(opts.headers.Authorization,"Bearer test");assert.deepEqual(JSON.parse(opts.body),{system:"JSON",user:"Une histoire"});assert.equal(opts.redirect,"error");
  return Response.json({status:"success",text:"[1]",metadata:{provider:"openrouter",model:"openrouter/free",billingPolicy:"free-only"}});
 }});
 assert.equal(reply.text,"[1]");assert.equal(calls,1);
});
test("no paid or unconfirmed fallback; errors preserved and never replayed",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");let calls=0;
 const base={token:"test",system:"JSON",user:"Une histoire"};
 await assert.rejects(requestStudioText({...base,fetchImpl:async()=>{calls++;return Response.json({status:"success",text:"ok",metadata:{provider:"paid",model:"paid",billingPolicy:"unknown"}})}}),/non confirmée/);
 await assert.rejects(requestStudioText({...base,fetchImpl:async()=>{calls++;return Response.json({status:"error",message:"Quota gratuit atteint"},{status:429})}}),/Quota gratuit/);
 assert.equal(calls,2);
});
test("Studio removes direct text calls to Cloudflare and uses ANGUS relay",()=>{
 const js=fs.readFileSync(require.resolve("../video-ai.js"),"utf8");
 assert.match(js,/window\.studioAngusText\.complete\(messages\)/);
 assert.match(js,/accept\(await window\.videoStudioPlanRequest\(messages\)\)/);
 assert.doesNotMatch(js,/@cf\/meta\/llama/);
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 assert.match(html,/studio-angus-text\.js\?v=2\.14/);assert.match(html,/id="board-angus-status"/);
});

test("Cloudflare is accepted only with the exact free model and policy",async()=>{
 const {requestStudioText}=await import("../studio-angus-request.mjs");
 const base={token:"test",system:"JSON",user:"Une histoire"};
 const metadata={provider:"cloudflare",model:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",billingPolicy:"free-only"};
 assert.equal((await requestStudioText({...base,fetchImpl:async()=>Response.json({status:"success",text:"ok",metadata})})).provider,"cloudflare");
 await assert.rejects(requestStudioText({...base,fetchImpl:async()=>Response.json({status:"success",text:"ok",metadata:{...metadata,model:"other"}})}),/non confirmée/);
});
