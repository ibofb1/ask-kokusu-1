import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import * as webpushModule from "npm:web-push@3.6.7";

const push = (webpushModule as any).default ?? webpushModule;
const cors = {
  "Access-Control-Allow-Origin":"*",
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
async function deliver(admin:any,recipient:string,notification:any) {
  if(!recipient||!notification)return {sent:0,devices:0,pushReady:false};
  const {data:subs,error}=await admin.from("push_subscriptions").select("subscription").eq("user_id",recipient).eq("couple_id",notification.couple_id);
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
    await push.sendNotification(row.subscription,payload,{TTL:3600,timeout:10000});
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
    const userClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await userClient.auth.getUser(bearer.slice(7));
    if(authError||!user)return reply({error:"Oturum doğrulanamadı."},401);
    const {data:membership,error:memberError}=await admin.from("couple_members").select("couple_id").eq("user_id",user.id).maybeSingle();
    if(memberError||!membership)return reply({error:"Ortak hesap bulunamadı."},403);
    let body:any={}; try {body=await req.json();}catch{}
    if(body.action==="status"){
      const {data}=await admin.from("miss_cooldowns").select("last_sent_at").eq("user_id",user.id).maybeSingle();
      const publicKey=Deno.env.get("VAPID_PUBLIC_KEY");
      return reply({publicKey:publicKey||null,pushConfigured:!!(publicKey&&Deno.env.get("VAPID_PRIVATE_KEY")),nextAllowedAt:data?new Date(Date.parse(data.last_sent_at)+3600000).toISOString():null});
    }
    if(body.action==="events")return reply(await catalog(admin));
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
    const delivery=await deliver(admin,result?.partner_id,notification);
    return reply({success:true,recorded:!!result?.notification_id,nextAllowedAt:result?.next_allowed_at??null,...delivery});
  }catch(err){console.error("Request failed",(err as any)?.code??"error");return reply({error:"İşlem tamamlanamadı. Tekrar deneyin."},500);}
});
