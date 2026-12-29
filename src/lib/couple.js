import { supabase } from './supabase'
export const dayMs = 86400000
export function dateParts(value, now=Date.now()) {
  if (!value) return null
  const t=Date.parse(value+'T00:00:00+03:00')
  if (!Number.isFinite(t)) return null
  const ms=Math.max(0,t-now)
  return {ms,days:Math.floor(ms/dayMs),hours:Math.floor(ms/3600000)%24,minutes:Math.floor(ms/60000)%60,seconds:Math.floor(ms/1000)%60}
}
export function localDate(now=Date.now()){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now))
}
export function formatDate(v){
  if(!v)return 'Tarih belirlenmedi'
  return new Date(v+'T12:00:00+03:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Istanbul'})
}
export function timeLeft(ms){
  if(ms<=0)return 'Özlem hakkın hazır'
  const seconds=Math.ceil(ms/1000)
  return Math.floor(seconds/60)+' dk '+String(seconds%60).padStart(2,'0')+' sn'
}
export function petStats(pet,now=Date.now()){
  const hours=pet?Math.max(0,(now-Date.parse(pet.last_fed_at))/3600000):0
  const hunger=Math.min(100,Math.round((pet?.hunger_level??30)+hours*5))
  const happiness=Math.max(0,Math.min(100,(pet?.happiness??70)-Math.floor(hours*3)))
  return {hunger,happiness,fullness:100-hunger}
}
export async function invoke(action,body={}){
  const {data,error}=await supabase.functions.invoke('swift-handler',{body:{action,...body}})
  if(error){
    let details
    try {details=await error.context?.json()}catch{}
    const err=new Error(details?.error||error.message||'Sunucuya ulaşılamadı')
    err.details=details
    throw err
  }
  return data
}
export function fromBase64(value){
  const text=value.replace(/-/g,'+').replace(/_/g,'/')
  return Uint8Array.from(atob(text+'='.repeat((4-text.length%4)%4)),c=>c.charCodeAt(0))
}
export const isAppleMobile=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
export const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
export async function registerPush(userId,coupleId){
  if(isAndroidApp())return registerAndroidPush(coupleId)
  if(isAppleMobile()&&!isStandalone())throw new Error('Önce Safari’den Ana Ekrana Ekle ile Aşk Kokusu’nu yükle. iOS 16.4+ sürümünde ana ekrandaki uygulamadan bildirimleri aç.')
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)) throw new Error('Tarayıcın web bildirimlerini desteklemiyor.')
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission()
  if(permission!=='granted')throw new Error('Tarayıcı ayarlarından bildirimlere izin vermelisin.')
  const config=await invoke('status')
  if(!config.publicKey||!config.pushConfigured)throw new Error('Bildirim anahtarları sunucuda henüz hazır değil.')
  const key=fromBase64(config.publicKey)
  await navigator.serviceWorker.register('/sw.js')
  const registration=await navigator.serviceWorker.ready
  let sub=await registration.pushManager.getSubscription()
  const existing=sub?.options?.applicationServerKey
  if(sub&&existing&&String(new Uint8Array(existing))!==String(key)){await sub.unsubscribe();sub=null}
  if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
  const {error}=await supabase.from('push_subscriptions').upsert({user_id:userId,couple_id:coupleId,endpoint:sub.endpoint,subscription:sub.toJSON()},{onConflict:'endpoint'})
  if(error)throw error
  return sub
}
// Repair a previously permitted web subscription without asking again. Safari
// still requires the initial installation and user gesture to grant permission.
export async function syncWebPush(userId,coupleId){
  if(isAndroidApp()||!('Notification'in window)||Notification.permission!=='granted'||(isAppleMobile()&&!isStandalone()))return false
  await registerPush(userId,coupleId)
  return true
}
export async function unlinkPush(){
  if(isAndroidApp())return nativeRequest('unregister')
  if(!('serviceWorker' in navigator))return
  const registration=await navigator.serviceWorker.getRegistration()
  const sub=await registration?.pushManager.getSubscription()
  if(!sub)return
  const {error}=await supabase.from('push_subscriptions').delete().eq('endpoint',sub.endpoint)
  if(error)throw error
  await sub.unsubscribe()
}

// Android app: native permission and device registration, not browser Web Push.
export const isAndroidApp=()=>/AskKokusuAndroid\//.test(navigator.userAgent)
let nativeQueue=Promise.resolve()
export function nativeRequest(action,params={}){
  const request=nativeQueue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
    const id=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
    const clean=()=>{clearTimeout(timer);window.removeEventListener('askkokosu-native-result',receive)}
    const receive=e=>{if(e.detail?.id!==id)return;clean();e.detail.ok?resolve(true):reject(new Error(e.detail.error||'Android bildirim işlemi başarısız.'))}
    const timer=setTimeout(()=>{clean();reject(new Error('Android bildirim işlemi zaman aşımına uğradı.'))},action==='fcm-status'?12000:60000)
    window.addEventListener('askkokosu-native-result',receive)
    window.location.href='askkokosu-native://'+action+'?'+new URLSearchParams({id,...params}).toString()
  }))
  nativeQueue=request.catch(()=>{})
  return request
}
export const isBackgroundLocationAndroid=()=>/AskKokusuAndroid\/(?:1\.[4-9]\b|1\.\d{2,}\b|[2-9]\d*\.)/.test(navigator.userAgent)
export const isFcmAndroid=()=>/AskKokusuAndroid\/(?:1\.[3-9]\b|[2-9]\d*\.)/.test(navigator.userAgent)
export const nativeFcmEnabled=()=>isFcmAndroid()?nativeRequest('fcm-status').catch(()=>false):Promise.resolve(false)
export const nativePushEnabled=()=>isAndroidApp()?nativeRequest('status').catch(()=>false):Promise.resolve(false)
async function registerAndroidPush(coupleId){
  await nativeRequest('permission')
  if(await nativePushEnabled())return true
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
  const {data,error}=await supabase.functions.invoke('android-notifications',{body:{action:'register',token,couple_id:coupleId}})
  if(error||!data?.cursor)throw new Error('Android bildirim kaydı yapılamadı.')
  await nativeRequest('register',{token,cursor:data.cursor})
  return true
}
