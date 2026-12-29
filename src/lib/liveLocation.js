import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {isBackgroundLocationAndroid,nativeRequest} from './couple'

const interval=15000
const messageFor=error=>error?.code===1?'Konum izni verilmedi. Telefonun veya tarayıcının ayarlarını kontrol et.':error?.code===2?'Konum alınamadı. Konum hizmetlerini açıp tekrar dene.':error?.code===3?'Konum bulunamadı. Tekrar dene.':error?.message||'Konum paylaşımı başlatılamadı.'

function useForegroundLocation(userId,coupleId,enabled){
 const [state,setState]=useState({mode:'off',message:''})
 const session=useRef(null)
 const mounted=useRef(true)
 const show=useCallback(s=>{if(mounted.current)setState(s)},[])
 const remove=useCallback(async id=>{
  const {error}=await supabase.from('couple_locations').delete().eq('couple_id',coupleId).eq('user_id',userId).eq('share_id',id)
  if(error)throw error
 },[coupleId,userId])
 const stop=useCallback(async(message='Konum paylaşımı kapalı.')=>{
  const old=session.current
  session.current=null
  if(old)clearTimeout(old.timer)
  show({mode:'off',message})
  if(old){
   try{await remove(old.id)}catch{if(!session.current)show({mode:'off',message:'Paylaşım durdu. Bağlantı yoksa son konum en geç 90 saniyede gizlenir.'})}
  }
 },[remove,show])
 const start=useCallback(()=>{
  if(session.current)return
  if(!navigator.geolocation){show({mode:'off',message:'Bu cihaz konum paylaşımını desteklemiyor.'});return}
  const active={id:crypto.randomUUID(),timer:null,written:false}
  session.current=active
  show({mode:'starting',message:'Konum izni ve GPS bekleniyor…'})
  const valid=()=>session.current===active
  const refresh=()=>{
   if(!valid())return
   if(document.visibilityState!=='visible'){void stop();return}
   navigator.geolocation.getCurrentPosition(async p=>{
    if(!valid())return
    if(document.visibilityState!=='visible'){void stop();return}
    const row={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}
    try{
     const q=supabase.from('couple_locations')
     const reply=await (active.written
      ?q.update(row).eq('couple_id',coupleId).eq('user_id',userId).eq('share_id',active.id).select('share_id').maybeSingle()
      :q.upsert({...row,couple_id:coupleId,user_id:userId,share_id:active.id},{onConflict:'couple_id,user_id'}).select('share_id').single())
     if(!valid()){await remove(active.id).catch(()=>{});return}
     if(reply.error)throw reply.error
     if(!reply.data){void stop('Konum paylaşımı başka bir cihazda değişti.');return}
     if(document.visibilityState!=='visible'){void stop();return}
     active.written=true
     show({mode:'sharing',message:'Konumun yalnızca sevgilinle paylaşılıyor.',accuracy:row.accuracy})
     active.timer=setTimeout(refresh,interval)
    }catch(e){if(valid())void stop(messageFor(e))}
   },e=>{if(valid())void stop(messageFor(e))},{enableHighAccuracy:true,maximumAge:5000,timeout:20000})
  }
  refresh()
 },[coupleId,userId,remove,show,stop])
 useEffect(()=>{
  mounted.current=true
  if(!enabled)return
  const hidden=()=>{if(document.visibilityState==='hidden'&&session.current?.written)void stop('Uygulamadan ayrıldığın için konum paylaşımı kapandı.')}
  const leave=()=>{if(session.current)void stop('Uygulamadan ayrıldığın için konum paylaşımı kapandı.')}
  document.addEventListener('visibilitychange',hidden)
  window.addEventListener('pagehide',leave)
  window.addEventListener('askkokosu-app-background',leave)
  return()=>{mounted.current=false;document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',leave);window.removeEventListener('askkokosu-app-background',leave);void stop()}
 },[stop,enabled])
 return {...state,start,stop,background:false}
}

// Native shares are deliberately independent of the WebView's visibility.
// The service uses a dedicated write-only, 24-hour location capability.
function useNativeLocation(userId,coupleId,enabled){
 const [state,setState]=useState({mode:'off',message:''})
 const current=useRef(null),busy=useRef(false),mounted=useRef(true),lastMode=useRef('off')
 const publish=useCallback(value=>{lastMode.current=value.mode;if(mounted.current)setState(value)},[])
 const call=useCallback(async(action,token,fields={})=>{
  const {data,error}=await supabase.functions.invoke('android-location',{body:{action,token,...fields}})
  if(error||!data?.ok)throw new Error('Konum sunucusuna bağlanılamadı.')
  return data
 },[])
 const stop=useCallback(async()=>{
  const old=current.current;current.current=null
  publish({mode:'off',message:'Konum paylaşımı kapandı.'})
  if(!enabled)return
  try{await nativeRequest('location-stop')}catch{publish({mode:'off',message:'Paylaşımı telefon bildiriminden de kapatabilirsin.'})}
  if(old?.token)await call('stop',old.token).catch(()=>{})
 },[enabled,call,publish])
 const start=useCallback(async()=>{
  if(!enabled||current.current||busy.current)return
  const request={token:null};current.current=request;busy.current=true
  publish({mode:'starting',message:'Konum ve görünür bildirim izni bekleniyor…'})
  try{
   await nativeRequest('permission');await nativeRequest('location-permission')
   if(current.current!==request)return
   request.token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
   await call('start',request.token,{couple_id:coupleId,share_id:crypto.randomUUID()})
   if(current.current!==request){await call('stop',request.token).catch(()=>{});return}
   await nativeRequest('location-start',{token:request.token})
   if(current.current!==request){await nativeRequest('location-stop').catch(()=>{});await call('stop',request.token).catch(()=>{});return}
   publish({mode:'sharing',message:'Ekran kapalıyken de paylaşım açık. Bildirimden istediğin zaman kapatabilirsin.'})
  }catch(e){
   if(request.token)await call('stop',request.token).catch(()=>{})
   if(current.current===request){current.current=null;publish({mode:'off',message:e.message||'Konum paylaşımı başlatılamadı.'})}
  }finally{busy.current=false}
 },[enabled,coupleId,call,publish])
 useEffect(()=>{
  mounted.current=true
  if(!enabled)return
  let checking=false,active=true
  const check=async()=>{
   if(!active||checking||busy.current||document.visibilityState!=='visible')return
   checking=true
   try{
    const on=await nativeRequest('location-status').catch(()=>false)
    if(!active||busy.current)return
    if(on&&lastMode.current!=='sharing')publish({mode:'sharing',message:'Arka plan paylaşımı açık.'})
    else if(!on&&lastMode.current==='sharing'){current.current=null;publish({mode:'off',message:'Konum paylaşımı sona erdi.'})}
   }finally{checking=false}
  }
  check();const timer=setInterval(check,5000)
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check)
  return()=>{active=false;mounted.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check)}
 },[enabled,publish,userId,coupleId])
 return {...state,start,stop,background:true}
}
export function useLiveLocation(userId,coupleId){
 const background=isBackgroundLocationAndroid()
 const foreground=useForegroundLocation(userId,coupleId,!background)
 const native=useNativeLocation(userId,coupleId,background)
 return background?native:foreground
}
