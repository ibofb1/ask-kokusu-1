import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const project = "ask-kokusu-ibosu-2026";
const account = "ask-kokusu-notifier@" + project + ".iam.gserviceaccount.com";
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: {"Cache-Control":"no-store"} });
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const encode = (v: unknown) => b64(new TextEncoder().encode(JSON.stringify(v)));
async function validateSender(sa: any) {
  const key = await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")),x=>x.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const now = Math.floor(Date.now()/1000);
  const assertion = encode({alg:"RS256",typ:"JWT",kid:sa.private_key_id})+"."+encode({iss:account,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
  const sig = b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(assertion))));
  const oauth = await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:assertion+"."+sig}),signal:AbortSignal.timeout(12000)});
  if(!oauth.ok)return false;
  const data=await oauth.json();
  if(typeof data.access_token!=="string")return false;
  // Google checks the dedicated sender's credentials and FCM permission; validate_only never delivers a message.
  const v=await fetch("https://fcm.googleapis.com/v1/projects/"+project+"/messages:send",{method:"POST",headers:{"Authorization":"Bearer "+data.access_token,"Content-Type":"application/json"},body:JSON.stringify({validate_only:true,message:{topic:"ask-kokusu-setup-validation",data:{kind:"setup-validation"}}}),signal:AbortSignal.timeout(12000)});
  return v.ok;
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return reply({error:"Method not allowed"},405);
  const authorization=req.headers.get("Authorization")||"";
  if(!/^Bearer [a-f0-9]{64}$/.test(authorization))return reply({error:"Invalid setup authorization"},401);
  try{
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(authorization.slice(7)))),x=>x.toString(16).padStart(2,"0")).join("");
    const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:state,error:stateError}=await admin.rpc("ask_fcm_setup_state",{p_hash:hash});
    if(stateError)throw Error("Setup status unavailable");
    if(state!=="ready"&&state!=="completed")return reply({error:"Setup code invalid or expired"},401);
    const size=Number(req.headers.get("Content-Length")||"0");
    if(size>12000)return reply({error:"Too large"},413);
    const raw=await req.text();
    if(raw.length>12000)return reply({error:"Too large"},413);
    const body=JSON.parse(raw);
    if(body.action==="status")return reply({state});
    if(state!=="ready")return reply({error:"Setup already completed"},409);
    if(body.action!=="save")return reply({error:"Unsupported operation"},400);
    const sa=body.service;
    if(!sa||sa.type!=="service_account"||sa.project_id!==project||sa.client_email!==account||typeof sa.private_key!=="string"||sa.private_key.length>4000||!/^[a-f0-9]{40}$/.test(sa.private_key_id||"")||!/^AIza[A-Za-z0-9_-]{30,60}$/.test(body.api_key||""))return reply({error:"Incorrect Firebase configuration"},400);
    // Store only the minimal verified credential fields, no arbitrary endpoints or extra keys.
    const service={type:sa.type,project_id:project,client_email:account,private_key_id:sa.private_key_id,private_key:sa.private_key};
    if(!await validateSender(service))return reply({error:"Google rejected the send-only credential; retry after IAM propagation"},422);
    const {data:saved,error}=await admin.rpc("ask_fcm_setup_save",{p_hash:hash,p_config:{service,api_key:body.api_key}});
    if(error)throw Error("Vault save failed");
    if(!saved)return reply({error:"Setup code already used or expired"},409);
    return reply({state:"completed",google_verified:true});
  }catch{return reply({error:"Setup request failed; check status before retrying"},500);}
});
