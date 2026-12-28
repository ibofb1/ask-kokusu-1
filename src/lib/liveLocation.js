import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'

const interval=15000
const messageFor=error=>error?.code===1?'Konum izni verilmedi. Telefonun veya tarayıcının ayarlarını kontrol et.':error?.code===2?'Konum alınamadı. Konum hizmetlerini açıp tekrar dene.':error?.code===3?'Konum bulunamadı. Tekrar dene.':error?.message||'Konum paylaşımı başlatılamadı.'

export function useLiveLocation(userId,coupleId){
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
  const hidden=()=>{if(document.visibilityState==='hidden'&&session.current?.written)void stop('Uygulamadan ayrıldığın için konum paylaşımı kapandı.')}
  const leave=()=>{if(session.current)void stop('Uygulamadan ayrıldığın için konum paylaşımı kapandı.')}
  document.addEventListener('visibilitychange',hidden)
  window.addEventListener('pagehide',leave)
  window.addEventListener('askkokosu-app-background',leave)
  return()=>{mounted.current=false;document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',leave);window.removeEventListener('askkokosu-app-background',leave);void stop()}
 },[stop])
 return {...state,start,stop}
}
