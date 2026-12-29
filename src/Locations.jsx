import React,{useEffect,useState} from 'react'
import {MapPin,LockKeyhole,LocateFixed,Map,RefreshCw} from 'lucide-react'
import {supabase} from './lib/supabase'
import {isAndroidApp,isAppleMobile} from './lib/couple'

const time=v=>new Date(v).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
function MapFrame({point}){
 const lat=point.latitude,lon=point.longitude
 const span=Math.max(0.008,Math.min(0.3,point.accuracy/60000))
 const bbox=[Math.max(-180,lon-span),Math.max(-85,lat-span),Math.min(180,lon+span),Math.min(85,lat+span)].join(',')
 const src='https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({bbox,layer:'mapnik',marker:lat+','+lon})
 return Math.abs(lat)>85?<p>Bu enlem haritada görüntülenemiyor.</p>:<iframe title="Sevgilinin konumu" className="location-map" src={src} referrerPolicy="no-referrer" loading="lazy" sandbox="allow-scripts allow-same-origin"/>
}

export default function Locations({userId,coupleId,location}){
 const [partner,setPartner]=useState(null),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[map,setMap]=useState(false)
 const [now,setNow]=useState(Date.now())
 useEffect(()=>{
  let active=true,running=false
  async function load(){
   if(!active||running||document.visibilityState!=='visible')return
   running=true
   try{
    const {data,error}=await supabase.from('couple_locations').select('latitude,longitude,accuracy,updated_at,expires_at,user_id,share_id').eq('couple_id',coupleId).neq('user_id',userId).maybeSingle()
    if(!active)return
    if(error)throw error
    setPartner(data||null);setError('');setLoaded(true)
   }catch{if(active){setError('Konum kontrol edilemedi. Bağlantın geldiğinde yeniden denenecek.');setPartner(null);setLoaded(true)}}finally{running=false}
  }
  load();const poll=setInterval(load,5000),clock=setInterval(()=>setNow(Date.now()),1000)
  document.addEventListener('visibilitychange',load)
  return()=>{active=false;clearInterval(poll);clearInterval(clock);document.removeEventListener('visibilitychange',load)}
 },[coupleId,userId])
 const point=partner&&Date.parse(partner.expires_at)>now?partner:null
 const shareId=point?.share_id
 useEffect(()=>setMap(false),[shareId])
 const on=location.mode==='sharing',starting=location.mode==='starting'
 return <>
  <section className="panel wide location-panel">
   <div className="section-row"><div><h2>Konumumu paylaş</h2><p>İstediğin zaman nerede olduğunu sevgiline gösterebilirsin.</p></div><span className="iconbox"><LocateFixed/></span></div>
   <div className={'location-banner '+(on?'sharing':'')}><span className={'location-dot '+(on?'live':'')}/><div><b>{on?'Konum paylaşımın açık':starting?'Konum alınıyor':'Konum paylaşımın kapalı'}</b><p>{on?(location.background?'Ekran kapalıyken de yaklaşık 15 saniyede güncellenir.':'Yaklaşık 15 saniyede güncellenir.'):starting?'Telefonundan konum izni ver.':'Kimse konumunu göremez.'}</p></div></div>
   <div className="actions">{on||starting?<button className="primary" onClick={()=>location.stop()}><LockKeyhole size={17}/> Paylaşımı kapat</button>:<button className="primary" onClick={location.start}><MapPin size={17}/> {location.background?'Arka planda konumumu paylaş':'Konumumu paylaş'}</button>}</div>
   {location.message&&<p className="feedback" role="status">{location.message}</p>}
   <p className="small-note"><LockKeyhole size={14}/> Konum yalnızca eşleştirdiğin hesapla paylaşılır. {location.background?'Paylaşım telefonunun bildirim alanında görünür; uygulamadan veya bildirimden kapatabilirsin. En fazla 24 saat açık kalır.':'Bu sürümde uygulamadan ayrılınca durur.'} Geçmiş konum tutulmaz; bağlantı koparsa son konum 90 saniye içinde gizlenir.</p>
   {!location.background&&isAndroidApp()&&<p className="small-note">Arka plan konumu için Android 1.4.0 veya üstüne güncelle.</p>}
   {!location.background&&isAppleMobile()&&<p className="small-note">iPhone ana ekran web uygulaması arka planda konum gönderemez; uygulamayı açık tutmalısın.</p>}
  </section>
  <section className="panel wide location-panel">
   <div className="section-row"><div><h2>Sevgilinin konumu</h2><p>Sevgilin paylaşımı açtığında burada görürsün.</p></div><span className="iconbox pink"><MapPin/></span></div>
   {error?<p className="notice">{error}</p>:!loaded?<div className="empty"><RefreshCw size={27}/><p>Konum kontrol ediliyor…</p></div>:point?<div>
    <div className="location-banner sharing"><span className="location-dot live"/><div><b>Konum paylaşımı açık</b><p>Son güncelleme: {time(point.updated_at)} · Yaklaşık {Math.ceil(point.accuracy)} m doğruluk</p></div></div>
    <div className="location-coordinates"><span>Enlem <b>{point.latitude.toFixed(6)}</b></span><span>Boylam <b>{point.longitude.toFixed(6)}</b></span></div>
    {!map?<><button className="subtle" onClick={()=>setMap(true)}><Map size={17}/> Haritada göster</button><p className="small-note">Haritayı açarsan mevcut konum OpenStreetMap ile paylaşılır.</p></>:<><MapFrame point={point}/><button className="subtle" onClick={()=>setMap(false)}>Haritayı kapat</button></>}
   </div>:<div className="empty"><MapPin size={34}/><b>Şu anda konum paylaşılmıyor</b><p>Paylaşım otomatik başlamaz.</p></div>}
  </section>
 </>
}
