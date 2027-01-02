/* Only the authenticated, read-only ANGUS Studio route can generate text. */
const endpoint="https://angus-api.pasquet-gregory.workers.dev/api/v1/apps/studio/text";
export async function requestStudioText({token,system,user,fetchImpl=fetch,timeoutMs=85000}){
 if(typeof token!=="string"||!token)throw Error("Connecte ANGUS.");
 if(typeof system!=="string"||!system.trim()||typeof user!=="string"||!user.trim())throw Error("Demande textuelle invalide.");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetchImpl(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({system,user}),signal:controller.signal,credentials:"omit",redirect:"error",cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.status!=="success"){
   const reason=typeof data.message==="string"?data.message:"HTTP "+response.status;
   throw Error("ANGUS : "+reason);
  }
  if(data.metadata?.billingPolicy!=="free-only"||!((data.metadata?.provider==="openrouter"&&data.metadata?.model==="openrouter/free")||(data.metadata?.provider==="cloudflare"&&data.metadata?.model==="@cf/meta/llama-3.3-70b-instruct-fp8-fast"))||typeof data.text!=="string"||!data.text.trim())throw Error("Politique 0 € non confirmée. Aucun autre moteur lancé.");
  return {text:data.text.trim(),provider:data.metadata.provider,model:data.metadata.model};
 }catch(e){if(e.name==="AbortError")throw Error("ANGUS met trop de temps à répondre. Aucun nouvel appel automatique.");throw e;}
 finally{clearTimeout(timer);}
}
