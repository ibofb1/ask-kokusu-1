import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import * as webpushModule from "npm:web-push@3.6.7";

const push = (webpushModule as any).default ?? webpushModule;
const cors = {
  "Access-Control-Allow-Origin":"https://ask-kokusu-1.vercel.app",
  "Vary":"Origin",
  "Cache-Control":"no-store",
  "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type",
  "Access-Control-Allow-Methods":"POST,OPTIONS"
};
const reply = (data: unknown, status=200) => Response.json(data,{status,headers:cors});
const EVENT_SOURCES = [
  ["Tiyatro","https://biletinial.com/tr-tr/tiyatro/istanbul"],
  ["Konser","https://biletinial.com/tr-tr/muzik/istanbul"],
  ["Sinema","https://biletinial.com/tr-tr/sinema/istanbul"],
];
const safeText = (text: unknown, limit=180) => typeof text==="string" ? text.replace(/\s+/g," ").trim().slice(0,limit) : "";
const validUrl = (value: unknown) => {
  try { const url=new URL(String(value)); return url.protocol==="https:" && !url.username && !url.password ? url.href.slice(0,1000) : null; } catch { return null; }
};
async function catalog(admin: any) {
  const {data:cached}=await admin.from("event_catalog_cache").select("events,refreshed_at").eq("cache_key","istanbul").maybeSingle();
  if(cached && Date.now()-Date.parse(cached.refreshed_at)<3*3600000) return {...cached,stale:false};
  const read = async ([category,site]: string[]) => {
    const response=await fetch(site,{headers:{Accept:"text/html","Accept-Language":"tr-TR,tr;q=0.9","User-Agent":"AskKokusu Event Calendar"},signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw new Error("source unavailable");
    const html=await response.text();
    const {load}=await import("npm:cheerio@1.0.0");
    const $=load(html);
    const events: any[]=[];
    const seen=new Set<string>();
    const pathPrefix=new URL(site).pathname.split("/").slice(0,3).join("/")+"/";
    $("h3").each((_i: number,el: any)=>{
      if(events.length>=45)return;
      const title=safeText($(el).text());
      if(title.length<2)return;
      let card=$(el);
      for(let n=0;n<7;n++){
        const parent=card.parent();
        if(!parent.length||parent.find("h3").length>1)break;
        card=parent;
        if(card.find("a[href]").length && /Başlangıç Fiyatı|₺|Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık/i.test(card.text())) break;
      }
      const links=card.find("a[href]").toArray().concat($(el).closest("a[href]").toArray());
      let link="";
      for(const a of links){try {
        const u=new URL($(a).attr("href")||"",site);
        if(u.hostname.endsWith("biletinial.com")&&u.pathname.startsWith(pathPrefix)&&u.pathname!==new URL(site).pathname&&!u.pathname.endsWith("/istanbul")){link=u.origin+u.pathname;break;}
      }catch{}}
      if(!link||seen.has(link))return;
      seen.add(link);
      const content=safeText(card.text(),1500);
      const date=content.match(/\d{1,2}(?:\s*[,–-]\s*\d{1,2})*\s+(?:Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)(?:\s+20\d{2})?(?:\s*[–-]\s*\d{1,2}\s+(?:Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)(?:\s+20\d{2})?)?/i)?.[0]||"";
      const price=content.match(/₺\s*[\d.,]+/)?.[0]||"";
      const after=content.slice(content.indexOf(title)+title.length).trim();
      const venue=safeText(date&&after.includes(date)?after.slice(0,after.indexOf(date)).replace(/^(Tiyatro|Müzik|Konser|Sinema)\s*/i,""):"",90);
      events.push({key:link,title,category,url:link,date,price,venue,source:"Biletinial"});
    });
    if(!events.length)throw new Error("source contains no readable entries");
    return events;
  };
  const outcomes=await Promise.allSettled(EVENT_SOURCES.map(read));
  const events=outcomes.flatMap(x=>x.status==="fulfilled"?x.value:[]);
  if(events.length){
    const categories=new Set(events.map(x=>x.category));
    const merged=[...events,...(cached?.events||[]).filter((x:any)=>!categories.has(x.category))];
    const refreshed_at=new Date().toISOString();
    await admin.from("event_catalog_cache").upsert({cache_key:"istanbul",events:merged,refreshed_at});
    return {events:merged,refreshed_at,stale:outcomes.some(x=>x.status==="rejected")};
  }
  return {events:cached?.events??[],refreshed_at:cached?.refreshed_at??null,stale:true};
}
// Firebase HTTP v1. Private key lives in server secrets or the restricted encrypted Vault.
const projectId="ask-kokusu-ibosu-2026";
let fcmAccess:{value:string,expires:number,keyId:string}|null=null;
async function fcmConfig(admin:any){
  const raw=Deno.env.get("FCM_SERVICE_ACCOUNT_JSON"),api_key=Deno.env.get("FCM_ANDROID_API_KEY");
  const {data,error}=await admin.rpc("ask_fcm_config");
  if(!error&&data?.service&&data?.api_key)return data;
  if(raw&&api_key){try{return {service:JSON.parse(raw),api_key};}catch{}}
  if(error)console.error("FCM config unavailable");
  return null;
}
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const enc=(data:unknown)=>b64(new TextEncoder().encode(JSON.stringify(data)));
async function accessToken(sa:any){
  if(fcmAccess&&fcmAccess.keyId===sa?.private_key_id&&fcmAccess.expires>Date.now()+300000)return fcmAccess.value;
  if(!sa)throw Error("FCM is not configured");
  if(sa.project_id!==projectId||typeof sa.client_email!=="string"||typeof sa.private_key!=="string")throw Error("FCM credential mismatch");
  const pem=sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
  const key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),x=>x.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const now=Math.floor(Date.now()/1000)-30;
  const unsigned=enc({alg:"RS256",typ:"JWT",...(sa.private_key_id?{kid:sa.private_key_id}:{})})+"."+enc({iss:sa.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+1800});
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned));
  const resp=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+b64(new Uint8Array(signature))}),signal:AbortSignal.timeout(9000)});
  if(!resp.ok)throw Error("FCM authorization failed");
  const data=await resp.json();
  if(typeof data.access_token!=="string")throw Error("FCM authorization response invalid");
  fcmAccess={value:data.access_token,expires:Date.now()+(Number(data.expires_in)||3600)*1000,keyId:sa.private_key_id||""};
  return fcmAccess.value;
}
async function deliverFcm(admin:any,recipient:string,notification:any){
  const config=await fcmConfig(admin);
  const fcmReady=!!config;
  if(!fcmReady||!recipient||!notification)return {fcmReady,fcmSent:0,fcmDevices:0};
  try{
    const {data:rows,error}=await admin.from("android_notification_devices").select("token_hash,fcm_token").eq("user_id",recipient).eq("couple_id",notification.couple_id).gt("expires_at",new Date().toISOString()).not("fcm_token","is",null).limit(10);
    if(error)throw error;
    const devices=rows?.length??0;
    if(!devices)return {fcmReady,fcmSent:0,fcmDevices:0};
    const access=await accessToken(config.service);
    const results=await Promise.allSettled(rows.map(async(row:any)=>{
      const resp=await fetch("https://fcm.googleapis.com/v1/projects/"+projectId+"/messages:send",{method:"POST",headers:{"Authorization":"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({message:{token:row.fcm_token,data:{kind:"partner-notification"},android:{priority:"HIGH",ttl:"3600s",collapse_key:"ask-kokusu-notification"}}}),signal:AbortSignal.timeout(9000)});
      if(!resp.ok){
        const v=await resp.json().catch(()=>({}));
        if(v.error?.details?.some((d:any)=>d.errorCode==="UNREGISTERED"))await admin.from("android_notification_devices").update({fcm_token:null}).eq("token_hash",row.token_hash).eq("fcm_token",row.fcm_token);
        throw Error("FCM send failed");
      }
    }));
    return {fcmReady,fcmSent:results.filter((r:any)=>r.status==="fulfilled").length,fcmDevices:devices};
  }catch{console.error("Native FCM delivery unavailable");return {fcmReady,fcmSent:0,fcmDevices:0};}
}
async function deliver(admin:any,recipient:string,notification:any) {
  if(!recipient||!notification)return {sent:0,devices:0,pushReady:false};
  const {data:subs,error}=await admin.from("push_subscriptions").select("endpoint,subscription").eq("user_id",recipient).eq("couple_id",notification.couple_id);
  if(error){console.error("subscription lookup failed");return {sent:0,devices:0,pushReady:false};}
  const devices=subs?.length??0;
  const publicKey=Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey=Deno.env.get("VAPID_PRIVATE_KEY");
  if(!publicKey||!privateKey||!devices)return {sent:0,devices,pushReady:!!(publicKey&&privateKey)};
  try {push.setVapidDetails(Deno.env.get("VAPID_SUBJECT")||"mailto:notifications@example.com",publicKey,privateKey);}
  catch {console.error("VAPID configuration invalid");return {sent:0,devices,pushReady:false};}
  const payload=JSON.stringify({title:notification.title,body:notification.body,url:"/",tag:notification.id});
  const results=await Promise.allSettled((subs??[]).slice(0,10).map(async (row:any)=>{
    const url=new URL(row.subscription.endpoint);
    const host=url.hostname.toLowerCase();
    const allowed=host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||host==="push.services.mozilla.com"||host==="web.push.apple.com"||host.endsWith(".notify.windows.com")||host.endsWith(".push.apple.com");
    if(url.protocol!=="https:"||url.username||url.password||(url.port&&url.port!=="443")||!allowed)throw Error("invalid push endpoint");
    try{
      await push.sendNotification(row.subscription,payload,{TTL:86400,urgency:"high",timeout:10000});
    }catch(e){
      const status=Number((e as any)?.statusCode)||0;
      console.error("Web push delivery failed",url.hostname,status);
      if(status===404||status===410)await admin.from("push_subscriptions").delete().eq("user_id",recipient).eq("couple_id",notification.couple_id).eq("endpoint",row.endpoint);
      throw Error("web push rejected");
    }
  }));
  return {sent:results.filter(r=>r.status==="fulfilled").length,devices,pushReady:true};
}
Deno.serve(async (req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"Yalnızca POST desteklenir."},405);
  try {
    const bearer=req.headers.get("Authorization");
    if(!bearer?.startsWith("Bearer "))return reply({error:"Oturum gerekli."},401);
    const url=Deno.env.get("SUPABASE_URL")!;
    const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const userClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:bearer}}});
    const {data:{user},error:authError}=await userClient.auth.getUser(bearer.slice(7));
    if(authError||!user)return reply({error:"Oturum doğrulanamadı."},401);
    const {data:membership,error:memberError}=await admin.from("couple_members").select("couple_id").eq("user_id",user.id).maybeSingle();
    if(memberError||!membership)return reply({error:"Ortak hesap bulunamadı."},403);
    let body:any={}; try {body=await req.json();}catch{}
    if(body.action==="status"){
      const {data}=await admin.from("miss_cooldowns").select("last_sent_at").eq("user_id",user.id).maybeSingle();
      const publicKey=Deno.env.get("VAPID_PUBLIC_KEY");
      return reply({publicKey:publicKey||null,pushConfigured:!!(publicKey&&Deno.env.get("VAPID_PRIVATE_KEY")),fcmReady:!!(await fcmConfig(admin)),nextAllowedAt:data?new Date(Date.parse(data.last_sent_at)+3600000).toISOString():null});
    }
    if(body.action==="events")return reply(await catalog(admin));
    if(body.action==="push-test"){
      const result=await deliver(admin,user.id,{id:crypto.randomUUID(),couple_id:membership.couple_id,title:"Aşk Kokusu 💜",body:"Bildirim bağlantın çalışıyor!"});
      return reply({success:result.sent>0,...result});
    }
    const {data:profile}=await admin.from("profiles").select("username").eq("user_id",user.id).maybeSingle();
    const name=safeText(profile?.username||user.user_metadata?.display_name||"",60);
    let result:any;
    if(body.action==="activity"){
      const title=safeText(body.title);
      const eventUrl=validUrl(body.url);
      const activityKey=eventUrl||"manual:"+title.toLocaleLowerCase("tr");
      if(title.length<2)return reply({error:"Etkinlik adı gerekli."},400);
      const {data,error}=await admin.rpc("record_activity_interest",{p_sender:user.id,p_activity_key:activityKey.slice(0,256),p_name:title,p_url:eventUrl,p_date:safeText(body.date,120),p_category:safeText(body.category,40)||"Diğer",p_display_name:name});
      if(error)throw error;
      result=data?.[0];
      if(!result?.accepted)return reply({error:"Bu etkinliği zaten istiyorsun."},409);
    }else if(body.action==="memory-save"||body.action==="memory"){
      if(body.action==="memory-save"){
        const id=String(body.memory_id||"");const title=safeText(body.title,160),note=typeof body.note==="string"?body.note.trim().slice(0,1000):"";
        const photo=typeof body.photo_path==="string"?body.photo_path:null;
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!title)return reply({error:"Geçersiz anı"},400);
        if(body.memory_date!=null&&!/^\d{4}-\d{2}-\d{2}$/.test(String(body.memory_date)))return reply({error:"Geçersiz tarih"},400);
        if(photo){
          const prefix=membership.couple_id+"/";
          const file=photo.startsWith(prefix)?photo.slice(prefix.length):"";
          if(!/^[0-9a-f-]{36}\.[a-z0-9]{1,8}$/i.test(file))return reply({error:"Geçersiz fotoğraf"},400);
          const {data:files,error:storageError}=await admin.storage.from("couple-memories").list(membership.couple_id,{search:file,limit:10});
          if(storageError||!files?.some((f:any)=>f.name===file))return reply({error:"Yüklenen fotoğraf bulunamadı"},400);
        }
        const {error:saveError}=await userClient.from("memories").insert({id,couple_id:membership.couple_id,title,note,memory_date:body.memory_date||null,photo_path:photo});
        if(saveError){
          // A retried request can resume delivery only for the same already-saved memory.
          if(saveError.code!=="23505")throw saveError;
          const {data:old}=await userClient.from("memories").select("id,photo_path").eq("id",id).eq("couple_id",membership.couple_id).maybeSingle();
          if(!old||old.photo_path!==photo)return reply({error:"Anı kaydı çakıştı"},409);
        }
        if(!photo)return reply({success:true,saved:true,recorded:false,sent:0});
      }
      if(typeof body.memory_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.memory_id))return reply({error:"Geçersiz anı"},400);
      const {data:row,error}=await admin.from("couple_notifications").update({memory_delivery_attempted_at:new Date().toISOString()}).eq("memory_id",body.memory_id).eq("sender_id",user.id).eq("couple_id",membership.couple_id).eq("kind","memory").is("memory_delivery_attempted_at",null).select("id,recipient_id").maybeSingle();
      if(error)throw error;
      if(!row)return reply({success:true,saved:body.action==="memory-save",recorded:!!(await admin.from("couple_notifications").select("id").eq("memory_id",body.memory_id).eq("sender_id",user.id).eq("couple_id",membership.couple_id).maybeSingle()).data,sent:0,alreadyDispatched:true});
      result={notification_id:row.id,partner_id:row.recipient_id};
    }else if(!body.action||body.action==="miss"){
      const {data,error}=await admin.rpc("record_miss_notification",{p_sender:user.id,p_display_name:name});
      if(error)throw error;
      result=data?.[0];
      if(!result?.partner_id)return reply({error:"Henüz eşleştiğin bir sevgilin yok."},409);
      if(!result.accepted)return reply({error:"Bir sonraki özlem hakkını beklemelisin.",nextAllowedAt:result.next_allowed_at},429);
    }else return reply({error:"Bilinmeyen işlem."},400);
    let notification=null;
    if(result?.notification_id){
      const {data}=await admin.from("couple_notifications").select("id,couple_id,title,body").eq("id",result.notification_id).maybeSingle();
      notification=data;
    }
    const [delivery,nativeDelivery]=await Promise.all([deliver(admin,result?.partner_id,notification),deliverFcm(admin,result?.partner_id,notification)]);
    return reply({success:true,saved:body.action==="memory-save",recorded:!!result?.notification_id,nextAllowedAt:result?.next_allowed_at??null,...delivery,...nativeDelivery,webSent:delivery.sent,sent:delivery.sent+nativeDelivery.fcmSent});
  }catch(err){console.error("Request failed",(err as any)?.code??"error");return reply({error:"İşlem tamamlanamadı. Tekrar deneyin."},500);}
});
