import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const ORIGIN="https://ask-kokusu-1.vercel.app";
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
function out(body:unknown,status=200){return Response.json(body,{status,headers:cors});}
async function fcmConfig(admin:any){
  const raw=Deno.env.get("FCM_SERVICE_ACCOUNT_JSON"),key=Deno.env.get("FCM_ANDROID_API_KEY");
  const {data,error}=await admin.rpc("ask_fcm_config");
  if(!error&&data?.service&&typeof data.api_key==="string"&&/^AIza[A-Za-z0-9_-]{30,60}$/.test(data.api_key))return data.api_key;
  if(raw&&key&&/^AIza[A-Za-z0-9_-]{30,60}$/.test(key))return key;
  if(error)console.error("FCM config unavailable");
  return null;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const stamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
async function hash(token:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return out({error:"Yöntem desteklenmiyor"},405);
  try {
    const raw=await req.text();
    if(raw.length>8192)return out({error:"İstek çok büyük"},413);
    const body=JSON.parse(raw);
    const token=body.token;
    if(typeof token!=="string"||!(/^[a-f0-9]{64}$/).test(token))return out({error:"Geçersiz cihaz anahtarı"},401);
    const tokenHash=await hash(token);
    const url=Deno.env.get("SUPABASE_URL")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    if(body.action==="register"){
      const jwt=req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"";
      const {data:{user},error:authError}=await admin.auth.getUser(jwt);
      if(authError||!user)return out({error:"Oturum gerekli"},401);
      if(typeof body.couple_id!=="string"||!uuid.test(body.couple_id))return out({error:"Ortak hesap gerekli"},400);
      const {data:member,error:memberError}=await admin.from("couple_members").select("user_id").eq("user_id",user.id).eq("couple_id",body.couple_id).maybeSingle();
      if(memberError)throw memberError;
      if(!member)return out({error:"Bu ortak hesaba bağlı değilsin"},403);
      const {data:device,error}=await admin.from("android_notification_devices").insert({token_hash:tokenHash,user_id:user.id,couple_id:body.couple_id}).select("created_at").single();
      if(error)throw error;
      return out({cursor:device.created_at});
    }
    if(body.action==="revoke"){
      const {error}=await admin.from("android_notification_devices").delete().eq("token_hash",tokenHash);
      if(error)throw error;return out({ok:true});
    }
    if(body.action!=="poll"&&body.action!=="bind_fcm"&&body.action!=="fcm_config")return out({error:"Geçersiz işlem"},400);
    const {data:device,error}=await admin.from("android_notification_devices").select("user_id,couple_id,created_at,expires_at").eq("token_hash",tokenHash).maybeSingle();
    if(error)throw error;
    if(!device||Date.parse(device.expires_at)<=Date.now())return out({error:"Cihaz kaydı bulunamadı"},401);
    const {data:membership,error:memError}=await admin.from("couple_members").select("user_id").eq("user_id",device.user_id).eq("couple_id",device.couple_id).maybeSingle();
    if(memError)throw memError;
    if(!membership)return out({error:"Eşleşme sona erdi"},403);
    if(body.action==="fcm_config"){
      const key=await fcmConfig(admin);
      const ready=!!key;
      return out({fcm_ready:ready,api_key:ready?key:null});
    }
    if(body.action==="bind_fcm"){
      const fcm=body.fcm_token;
      if(typeof fcm!=="string"||fcm.length<20||fcm.length>1024||/\s/.test(fcm))return out({error:"Geçersiz FCM kaydı"},400);
      // An installation may change accounts. The latest verified device credential owns this delivery token.
      const {error:clearError}=await admin.from("android_notification_devices").update({fcm_token:null}).eq("fcm_token",fcm).neq("token_hash",tokenHash);
      if(clearError)throw clearError;
      const {data:bound,error:bindError}=await admin.from("android_notification_devices").update({fcm_token:fcm,expires_at:new Date(Date.now()+90*86400000).toISOString()}).eq("token_hash",tokenHash).gt("expires_at",new Date().toISOString()).select("token_hash").maybeSingle();
      if(bindError)throw bindError;
      if(!bound)return out({error:"Cihaz kaydı sona erdi"},401);
      return out({ok:true,fcm_ready:!!(await fcmConfig(admin))});
    }
    // A device token can read ONLY new notifications for the verified recipient in its original couple.
    let query=admin.from("couple_notifications").select("id,title,body,created_at").eq("recipient_id",device.user_id).eq("couple_id",device.couple_id).is("read_at",null).gte("created_at",device.created_at);
    if(typeof body.cursor==="string"&&stamp.test(body.cursor)&&Number.isFinite(Date.parse(body.cursor))){
      if(typeof body.cursor_id==="string"&&uuid.test(body.cursor_id))query=query.or("created_at.gt."+body.cursor+",and(created_at.eq."+body.cursor+",id.gt."+body.cursor_id+")");
      else query=query.gt("created_at",body.cursor);
    }
    const {data:rows,error:readError}=await query.order("created_at",{ascending:true}).order("id",{ascending:true}).limit(100);
    if(readError)throw readError;
    // Extend active device registrations occasionally; expired tokens cannot be revived.
    if(Date.parse(device.expires_at)-Date.now()<30*86400000)await admin.from("android_notification_devices").update({expires_at:new Date(Date.now()+90*86400000).toISOString()}).eq("token_hash",tokenHash);
    return out({notifications:rows||[]});
  }catch(e){console.error("Android notification request failed",e instanceof Error?e.name:"database error");return out({error:"Bildirim hizmetine ulaşılamadı"},500);}
});
