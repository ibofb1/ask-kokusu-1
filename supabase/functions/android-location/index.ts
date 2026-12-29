import {createClient} from "npm:@supabase/supabase-js@2.49.4";
const cors={"Access-Control-Allow-Origin":"https://ask-kokusu-1.vercel.app","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const out=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const finite=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
async function hash(token:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return out({error:"Yalnızca POST"},405);
 try {
  const raw=await req.text();if(raw.length>4096)return out({error:"Geçersiz istek"},413);
  let b:any;try{b=JSON.parse(raw)}catch{return out({error:"Geçersiz istek"},400)}
  if(typeof b.token!=="string"||!/^[a-f0-9]{64}$/.test(b.token))return out({error:"Konum oturumu gerekli"},401);
  const key=await hash(b.token);
  const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  if(b.action==="start"){
   const jwt=req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"";
   const {data:{user},error:authError}=await admin.auth.getUser(jwt);
   if(authError||!user)return out({error:"Oturum gerekli"},401);
   if(!UUID.test(String(b.couple_id))||!UUID.test(String(b.share_id)))return out({error:"Geçersiz ortak hesap"},400);
   const {data,error}=await admin.rpc("start_android_location",{p_user:user.id,p_couple:b.couple_id,p_share:b.share_id,p_hash:key});
   if(error)throw error;
   return data?out({ok:true,expires_in:86400}):out({error:"Bu ortak hesaba bağlı değilsin"},403);
  }
  if(b.action==="stop"){
   const {error}=await admin.rpc("stop_android_location",{p_hash:key});if(error)throw error;
   return out({ok:true});
  }
  if(b.action==="update"){
   if(!finite(b.latitude,-90,90)||!finite(b.longitude,-180,180)||!finite(b.accuracy,0,10000000))return out({error:"Geçersiz konum"},400);
   const {data,error}=await admin.rpc("update_android_location",{p_hash:key,p_lat:b.latitude,p_lon:b.longitude,p_accuracy:b.accuracy});
   if(error)throw error;
   return data?out({ok:true}):out({error:"Konum paylaşımı sona erdi"},410);
  }
  return out({error:"Geçersiz işlem"},400);
 }catch(e){console.error("Native location request failed",(e as any)?.code||"error");return out({error:"Konum hizmetine ulaşılamadı"},500)}
});
