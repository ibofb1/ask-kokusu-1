import ScreenZoom from './ScreenZoom'
import {Pet,TosiRoom} from './Tosi'
import React,{useEffect,useState,useCallback,useRef} from 'react'
import {Heart,CalendarDays,Sparkles,PawPrint,Music2,Headphones,Camera,Clock3,LockKeyhole,Bell,LogOut,Settings,Plus,Check,ArrowUpRight,Image,Gift,Utensils,Moon,RefreshCw,CheckCircle2,Trash2,Film,MapPin,X} from 'lucide-react'
import {supabase} from './lib/supabase'
import Movies from './Movies'
import Locations from './Locations'
import SongPicks from './SongPicks'
import DailySong from './DailySong'
import {istanbulDay} from './lib/dailySong'
import InstallHint from './InstallHint'
import {useLiveLocation} from './lib/liveLocation'
import {dateParts,localDate,formatDate,timeLeft,petStats,invoke,registerPush,isAndroidApp,nativePushEnabled,nativeFcmEnabled,syncWebPush} from './lib/couple'

const nav=[['home','Ana Sayfa',Heart],['countdown','Kavuşma Sayacı',Clock3],['date','Özel Date',Camera],['activities','Aktiviteler',Music2],['location','Konum',MapPin],['movies','Filmler',Film],['songs','Şarkılar',Headphones],['tosi','Tosi',PawPrint],['us','Bizim Hikâyemiz',CalendarDays],['notifications','Bildirimler',Bell]]
const prompts=['İlk buluşmamızdan en çok neyi hatırlıyorsun?','Birlikte gerçekleştirmek istediğin en güzel hayalin ne?','Bir sonraki buluşmamızda ne yapalım?']
const sources=[['Tiyatro','https://biletinial.com/tr-tr/tiyatro/istanbul'],['Konser','https://biletinial.com/tr-tr/muzik/istanbul'],['Sinema','https://biletinial.com/tr-tr/sinema/istanbul'],['Sergi ve atölye','https://kultur.istanbul/etkinlikler/']]
const emptyMemory={title:'',note:'',memory_date:localDate(),file:null}
const errText=e=>e?.message||'Bir hata oluştu.'
function Countdown({meeting,now,small=false}){
 const p=dateParts(meeting,now)
 if(!p)return <div className="empty"><CalendarDays size={27}/><p>Henüz buluşma tarihi yok.</p></div>
 return <><div className={'counter '+(small?'compact':'')}>{[[p.days,'Gün'],[p.hours,'Saat'],[p.minutes,'Dakika'],[p.seconds,'Saniye']].map(([val,label])=><div key={label}><strong>{String(val).padStart(2,'0')}</strong><small>{label}</small></div>)}</div><p className="love-line">{p.ms>0?'Az kaldı sevgilim… 💜':'Kavuşma gününüz geldi! 💗'}</p></>
}
export default function App({user,coupleId,onLogout,onInvite,inviteMessage,authError}){
 const [tab,setTab]=useState('home'),[now,setNow]=useState(Date.now())
 const [settings,setSettings]=useState({}),[meetingDraft,setMeetingDraft]=useState(null),[relationshipDraft,setRelationshipDraft]=useState(null)
 const [shop,setShop]=useState(null)
 const updateShop=data=>setShop(old=>old?.couple_id===coupleId && old.revision>data.revision?old:data)
 const day=istanbulDay(now)
 const earn=useCallback(async event=>{
  try{
   const {data,error}=await supabase.rpc('pati_event',{p_couple:coupleId,p_event:event}).single()
   if(error)return false
   updateShop(data)
   return true
  }catch{return false}
 },[coupleId])
 useEffect(()=>{
  const login=()=>{if(document.visibilityState==='visible')earn('login')}
  login()
  document.addEventListener('visibilitychange',login)
  window.addEventListener('online',login)
  return ()=>{document.removeEventListener('visibilitychange',login);window.removeEventListener('online',login)}
 },[day,earn])
 const dress=async(slot,item,buy)=>{
  const {data,error}=await supabase.rpc('tosi_dress',{p_couple:coupleId,p_slot:slot,p_item:item,p_buy:buy}).single()
  if(error)throw error
  updateShop(data)
 }
 const wardrobe=shop?.couple_id===coupleId?shop:null
 const [pet,setPet]=useState(null),[memories,setMemories]=useState([]),[interests,setInterests]=useState([]),[plans,setPlans]=useState([]),[notifications,setNotifications]=useState([]),[cooldown,setCooldown]=useState(null),[profile,setProfile]=useState(null)
 const [displayName,setDisplayName]=useState(''),[nameEditing,setNameEditing]=useState(false)
 const [busy,setBusy]=useState(''),[status,setStatus]=useState(''),[dataError,setDataError]=useState(''),[synced,setSynced]=useState(false),[unread,setUnread]=useState(0)
 const [pushEnabled,setPushEnabled]=useState(false),[instantPush,setInstantPush]=useState(false),[showMemory,setShowMemory]=useState(false),[memory,setMemory]=useState(emptyMemory),[viewPhoto,setViewPhoto]=useState(null)
 const [events,setEvents]=useState([]),[eventStatus,setEventStatus]=useState(''),[category,setCategory]=useState('Tümü'),[manual,setManual]=useState('')
 const [planKind,setPlanKind]=useState('todo'),[planTitle,setPlanTitle]=useState(''),[planDate,setPlanDate]=useState('')
 const runLock=useRef(false), active=useRef(true), syncRunning=useRef(false), lastSync=useRef(0)
 const uid=user.id
 useEffect(()=>{if(!viewPhoto)return;const close=e=>{if(e.key==='Escape')setViewPhoto(null)};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close)},[viewPhoto])
 const liveLocation=useLiveLocation(uid,coupleId)
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[])
 const refresh=useCallback(async()=>{
  if(syncRunning.current)return
  syncRunning.current=true
  try{
   const tasks=[
    ['settings',supabase.from('shared_settings').select('*').eq('couple_id',coupleId).maybeSingle()],
    ['shop',supabase.from('tosi_shop').select('*').eq('couple_id',coupleId).maybeSingle()],
    ['pet',supabase.from('pet_state').select('*').eq('couple_id',coupleId).maybeSingle()],
    ['memories',supabase.from('memories').select('*').eq('couple_id',coupleId).order('memory_date',{ascending:false}).order('created_at',{ascending:false})],
    ['interests',supabase.from('activity_interests').select('*').eq('couple_id',coupleId).order('created_at',{ascending:false})],
    ['plans',supabase.from('couple_plans').select('*').eq('couple_id',coupleId).order('created_at',{ascending:false})],
    ['notifications',supabase.from('couple_notifications').select('*').eq('recipient_id',uid).order('created_at',{ascending:false}).limit(100)],
    ['cooldown',supabase.from('miss_cooldowns').select('last_sent_at').eq('user_id',uid).maybeSingle()],
    ['profile',supabase.from('profiles').select('username').eq('user_id',uid).maybeSingle()]
   ]
   const results=await Promise.all(tasks.map(async([name,task])=>[name,await task]))
   if(!active.current)return
   const errors=[]
   for(const [name,r] of results){
    if(r.error){errors.push(name);continue}
    const d=r.data
    if(name==='settings')setSettings(d||{})
    if(name==='shop')updateShop(d||{couple_id:coupleId,balance:0,owned:[],equipped:{},revision:0})
    if(name==='pet')setPet(d)
    if(name==='interests')setInterests(d||[])
    if(name==='plans')setPlans(d||[])
    if(name==='notifications'){setNotifications(d||[]);setUnread((d||[]).filter(n=>!n.read_at).length)}
    if(name==='cooldown')setCooldown(d?Date.parse(d.last_sent_at)+3600000:null)
    if(name==='profile')setProfile(d)
    if(name==='memories'){
     const list=await Promise.all((d||[]).map(async m=>{if(!m.photo_path)return m;const {data}=await supabase.storage.from('couple-memories').createSignedUrl(m.photo_path,3600);return {...m,photoUrl:data?.signedUrl}}))
     if(active.current)setMemories(list)
    }
   }
   setSynced(!errors.length)
   setDataError(errors.length?'Bazı ortak veriler yüklenemedi. Bağlantınız yeniden denenecek.':'')
   lastSync.current=Date.now()
  }catch(e){if(active.current){setSynced(false);setDataError('Bağlantı kurulamadı. Yeniden denenecek.')}}finally{syncRunning.current=false}
 },[coupleId,uid])
 useEffect(()=>{
  active.current=true;refresh()
  const channel=supabase.channel('couple-'+coupleId+'-'+uid)
  for(const table of ['shared_settings','tosi_shop','pet_state','memories','activity_interests','couple_plans'])channel.on('postgres_changes',{event:'*',schema:'public',table,filter:'couple_id=eq.'+coupleId},refresh)
  channel.on('postgres_changes',{event:'*',schema:'public',table:'couple_notifications',filter:'recipient_id=eq.'+uid},refresh)
  channel.on('postgres_changes',{event:'*',schema:'public',table:'miss_cooldowns',filter:'user_id=eq.'+uid},refresh).subscribe()
  const poll=setInterval(refresh,15000)
  let pushChecking=false
  const checkPush=async()=>{
   if(pushChecking||!active.current||document.visibilityState!=='visible')return
   pushChecking=true
   try{
    if(isAndroidApp()){const s=await nativePushEnabled();if(active.current)setPushEnabled(s);const ready=s&&await nativeFcmEnabled();if(active.current)setInstantPush(ready)}
    else {const s=await syncWebPush(uid,coupleId);if(active.current)setPushEnabled(s)}
   }catch{if(active.current)setPushEnabled(false)}finally{pushChecking=false}
  }
  const focus=()=>{setNow(Date.now());if(Date.now()-lastSync.current>3000)refresh();void checkPush()}
  window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus)
  void checkPush()
  return()=>{active.current=false;clearInterval(poll);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);supabase.removeChannel(channel)}
 },[coupleId,uid,refresh])
 useEffect(()=>{if(tab!=='activities')return;loadEvents();const timer=setInterval(loadEvents,15*60*1000);return()=>clearInterval(timer)},[tab])
 async function action(key,fn){
  if(runLock.current)return
  runLock.current=true;setBusy(key);setStatus('')
  try{await fn()}catch(e){setStatus(errText(e));if(e.details?.nextAllowedAt)setCooldown(Date.parse(e.details.nextAllowedAt))}finally{setBusy('');runLock.current=false}
 }
 const stats=petStats(pet,now),remaining=Math.max(0,(cooldown||0)-now)
 const meeting=settings.meeting_date||'',relationship=settings.relationship_start||''
 const daysTogether=relationship?Math.max(0,Math.floor((Date.parse(localDate(now)+'T00:00:00+03:00')-Date.parse(relationship+'T00:00:00+03:00'))/86400000)):null
 const anniversary=relationship?(()=>{let y=+localDate(now).slice(0,4);let md=relationship.slice(5);const candidate=year=>md==='02-29'&&new Date(Date.UTC(year,1,29)).getUTCMonth()!==1?year+'-02-28':year+'-'+md;let d=candidate(y);return d<localDate(now)?candidate(y+1):d})():''
 const saveSetting=(field,value)=>action(field,async()=>{
  const {error}=await supabase.from('shared_settings').upsert({couple_id:coupleId,[field]:value||null,updated_at:new Date().toISOString()},{onConflict:'couple_id'})
  if(error)throw error
  setSettings(x=>({...x,[field]:value||null}))
  if(field==='meeting_date'){setMeetingDraft(null);earn('meet')}else setRelationshipDraft(null)
  setStatus('İkiniz için kaydedildi. 💜')
 })
 const miss=()=>action('miss',async()=>{
   if(remaining>0)return
   const result=await invoke('miss')
   if(result.sent||result.recorded)earn('miss')
   if(result.nextAllowedAt)setCooldown(Date.parse(result.nextAllowedAt))
   setStatus(result.sent>0?'Özlem bildirimin gönderildi! 💜':result.recorded?'Özlemin ortak bildirim merkezine ulaştı. Cihaz bildirimleri açıksa sevgiline iletilir. 💜':'Özlem kaydedilemedi.')
   await refresh()
 })
 const enablePush=()=>action('push',async()=>{await registerPush(uid,coupleId);setPushEnabled(true);const ready=isAndroidApp()?await nativeFcmEnabled():false;setInstantPush(ready);setStatus(isAndroidApp()?(ready?'Anlık Android bildirimleri açıldı. 💜':'Android bildirimleri açıldı. Arka planda teslimat gecikebilir. 💜'):'Bu cihazda bildirimler açıldı. 💜')})
 const testPush=()=>action('push-test',async()=>{await registerPush(uid,coupleId);setPushEnabled(true);const result=await invoke('push-test');setStatus(result.sent?'Deneme bildirimi telefonuna gönderildi. 💜':'Bildirim gönderilemedi. Telefonun bildirim iznini kontrol et.')})
 const saveName=()=>action('name',async()=>{
  const name=displayName.trim().slice(0,60)
  if(!name)throw Error('İsmini yazmalısın.')
  const {error}=await supabase.from('profiles').upsert({user_id:uid,username:name},{onConflict:'user_id'})
  if(error)throw error
  setProfile({username:name});setNameEditing(false);setStatus('İsmin kaydedildi. 💜')
 })
 const addMemory=e=>{e.preventDefault();action('memory',async()=>{
   if(!memory.title.trim())throw Error('Anının başlığını yaz.')
   let path=null
   try{
    if(memory.file){
     if(!memory.file.type.startsWith('image/')||memory.file.size>10*1024*1024)throw Error('En fazla 10 MB boyutunda bir fotoğraf seç.')
     const ext=(memory.file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8)||'jpg'
     path=coupleId+'/'+crypto.randomUUID()+'.'+ext
     const {error}=await supabase.storage.from('couple-memories').upload(path,memory.file,{contentType:memory.file.type})
     if(error){path=null;throw error}
    }
    const id=crypto.randomUUID()
    // Saving and notification delivery are handled by the server in one request.
    // Do not delete an uploaded image on an ambiguous network error: the memory
    // may already exist and the original photo must not be lost.
    let result
    try{result=await invoke('memory-save',{memory_id:id,title:memory.title.trim(),note:memory.note.trim(),memory_date:memory.memory_date||null,photo_path:path})}
    catch(e){
     const {data:existing}=await supabase.from('memories').select('id').eq('id',id).eq('couple_id',coupleId).maybeSingle()
     if(!existing)throw e
     result={saved:true,recorded:!!path}
    }
    if(path)earn('photo')
    setMemory({...emptyMemory,memory_date:localDate()});setShowMemory(false)
    setStatus(path?(result.sent>0?'Anınız saklandı, sevgiline bildirim gönderildi. 💜':result.recorded?'Anınız ve sevgilinin bildirimi kaydedildi. 💜':'Anınız ikiniz için saklandı. 💜'):'Anınız ikiniz için saklandı. 💜')
    await refresh()
   }catch(e){throw e}
 })}
 async function loadEvents(){
  setEventStatus('Etkinlikler kontrol ediliyor…')
  try{const data=await invoke('events');setEvents(data.events||[]);setEventStatus(data.stale?'Bazı kaynaklar şu anda okunamadı. Kaynak bağlantılarından kontrol edebilirsin.':data.refreshed_at?'Son tarama: '+new Date(data.refreshed_at).toLocaleString('tr-TR'):'Henüz güncel etkinlik bulunamadı.')}
  catch(e){setEventStatus('Etkinlik kaynağına ulaşılamadı. Kaynaklara aşağıdan göz atabilir veya kendi etkinliğini ekleyebilirsin.')}
 }
 const interested=(event)=>action('interest',async()=>{
  const result=await invoke('activity',{title:event.title,url:event.url,date:event.date,category:event.category})
  setManual('');setStatus(result.sent?'Sevgiline bildirim gönderildi. 💜':result.recorded?'İsteğin sevgilinin bildirim merkezine eklendi. 💜':'İsteğin kaydedildi. 💜')
  await refresh()
 })
 const feed=()=>action('feed',async()=>{const {data,error}=await supabase.rpc('feed_tosi',{p_couple:coupleId});if(error)throw error;setPet(data);earn('feed');setStatus('Tosi’nin karnı doydu! 💜');await refresh()})
 const petUpdate=(patch,message)=>action('pet',async()=>{const {error}=await supabase.from('pet_state').upsert({couple_id:coupleId,...patch,updated_at:new Date().toISOString()},{onConflict:'couple_id'});if(error)throw error;setPet(x=>({...x,...patch}));if(patch.sleeping)earn('sleep');if('happiness' in patch)earn('love');setStatus(message);await refresh()})
 const addPlan=e=>{e.preventDefault();action('plan',async()=>{
  if(!planTitle.trim())throw Error('Başlık gerekli.')
  const {error}=await supabase.from('couple_plans').insert({couple_id:coupleId,kind:planKind,title:planTitle.trim(),due_date:planKind==='special_date'?planDate||null:null})
  if(error)throw error
  setPlanTitle('');setPlanDate('');await refresh()
 })}
 const togglePlan=p=>action('plan',async()=>{const {error}=await supabase.from('couple_plans').update({done:!p.done}).eq('id',p.id);if(error)throw error;await refresh()})
 const readAll=()=>action('read',async()=>{const {error}=await supabase.from('couple_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',uid).is('read_at',null);if(error)throw error;await refresh()})
 const groups=Object.values(interests.reduce((acc,item)=>{const key=item.activity_key||item.activity_name;const entry=acc[key]||(acc[key]={...item,people:[]});if(!entry.people.includes(item.interested_by))entry.people.push(item.interested_by);return acc},{}))
 const selectedEvents=events.filter(e=>category==='Tümü'||e.category===category)
 const switchTab=(id)=>{setViewPhoto(null);setTab(id);setStatus('')}
 return <div className="shell">
  {viewPhoto&&<div className="photo-lightbox" role="dialog" aria-modal="true" aria-label={viewPhoto.title} onClick={()=>setViewPhoto(null)}><button className="photo-close" autoFocus aria-label="Fotoğrafı kapat" onClick={()=>setViewPhoto(null)}><X size={24}/></button><figure onClick={e=>e.stopPropagation()}><img src={viewPhoto.photoUrl} alt={viewPhoto.title}/><figcaption>{viewPhoto.title}</figcaption></figure></div>}
  <aside className="sidebar"><div className="brand"><span className="brand-icon">💜</span><div><b>ask kokusu</b><small>iki kalp, tek hikâye</small></div></div>
   <nav>{nav.map(([id,label,Icon])=><button key={id} className={tab===id?'active':''} onClick={()=>switchTab(id)}><Icon size={18}/>{label}{id==='location'&&liveLocation.mode==='sharing'&&<span className="location-dot live" title="Konumun paylaşılıyor"/>}{id==='notifications'&&unread>0&&<span className="unread">{unread}</span>}</button>)}</nav>
   <div className="side-note"><span className={synced?'sync-dot':'sync-dot offline'}/>{synced?'Ortak dünyanız bağlı':'Bağlantı kontrol ediliyor'}<p>Birbirinizden uzakta olsanız da aynı hikâyenin içindesiniz. ✨</p></div>
   <div className="side-actions"><button className="subtle" onClick={onInvite}><Gift size={14}/> Davet kodu</button><button className="subtle" onClick={async()=>{await liveLocation.stop();onLogout()}}><LogOut size={14}/> Çıkış</button></div>
  </aside>
  <main><header><div><h1>{nav.find(n=>n[0]===tab)?.[1]}</h1><p className="head-sub">İkinizin küçük dünyası</p></div><ScreenZoom/><button className="avatar" title="İsmini düzenle" onClick={()=>{setDisplayName(profile?.username||'');setNameEditing(x=>!x)}}>{profile?.username?.slice(0,1).toUpperCase()||'💗'}</button></header>
  {nameEditing&&<section className="panel profile-form"><label>Bildirimlerde görünecek ismin</label><div className="actions"><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="İsmin" maxLength={60}/><button className="primary" disabled={!!busy} onClick={saveName}>Kaydet</button></div></section>}
  {(inviteMessage||authError)&&<p className="notice">{authError||inviteMessage}</p>}
  {dataError&&<p className="notice">{dataError}</p>}
  {status&&<p className="feedback" role="status">{status}</p>}
  {tab==='home'&&<>
   <InstallHint/>
   <section className="hero"><div><span className="pill">♥ sadece ikinize özel</span><h2>Mesafeler var,<br/>ama biz <em>birlikteyiz.</em></h2><p>Her gün birbirinize biraz daha yakın.</p>
    <div className="actions"><button className="primary" disabled={!!busy||remaining>0} onClick={miss}><Heart size={17} fill="currentColor"/>Seni Özledim</button><button className="subtle" onClick={enablePush} disabled={!!busy}><Bell size={16}/>{pushEnabled?'Bildirimleri kontrol et':'Bildirimleri Aç'}</button></div>
    <p className="cooldown">{timeLeft(remaining)}</p></div><div className="hero-art">💌<span>♡</span></div></section>
   <DailySong day={day} earn={earn}/>
   <div className="grid two"><article className="panel"><div className="panel-head"><span className="iconbox"><CalendarDays/></span><span className="muted">BİR SONRAKİ BULUŞMA</span></div><h3>{meeting?formatDate(meeting):'Tarihinizi belirleyin'}</h3><Countdown meeting={meeting} now={now} small/><button className="subtle" onClick={()=>switchTab('countdown')}>Tarihi belirle</button></article>
   <article className="panel"><div className="panel-head"><span className="iconbox pink"><PawPrint/></span><span className="muted">ORTAK DOSTUNUZ</span></div><h3>Tosi</h3><p>{stats.hunger>=55?'Tosi biraz acıkmış.':'Tosi tok ve mutlu!'} 💜</p><Pet shop={wardrobe} pet={pet} stats={stats}/><button className="subtle" onClick={()=>switchTab('tosi')}>Tosi’yi gör</button></article></div>
  </>}
  {tab==='countdown'&&<section className="panel wide"><div className="big-emoji">🗓️</div><h2>Kavuşma Sayacı</h2><p>Bir sonraki buluşma tarihinizi belirleyin. Tarih olmadan sayaç başlamaz.</p><div className="actions"><input aria-label="Buluşma tarihi" type="date" value={meetingDraft??meeting} onChange={e=>setMeetingDraft(e.target.value)}/><button className="primary" disabled={!!busy||!(meetingDraft??meeting)} onClick={()=>saveSetting('meeting_date',meetingDraft??meeting)}>İkimiz için kaydet</button>{meeting&&<button className="subtle" disabled={!!busy} onClick={()=>saveSetting('meeting_date',null)}>Tarihi kaldır</button>}</div><Countdown meeting={meeting} now={now}/></section>}
  {tab==='date'&&<section className="panel wide"><div className="section-row"><div><h2>Biriktirdiğiniz anılar</h2><p>Fotoğraflarınız yalnızca ortak dünyanızda görünür.</p></div><button className="primary" onClick={()=>setShowMemory(x=>!x)}><Plus size={16}/>Anı ekle</button></div>
   {showMemory&&<form className="edit-form" onSubmit={addMemory}><label>Başlık<input required maxLength={160} value={memory.title} onChange={e=>setMemory(x=>({...x,title:e.target.value}))}/></label><label>Tarih<input type="date" value={memory.memory_date} onChange={e=>setMemory(x=>({...x,memory_date:e.target.value}))}/></label><label>Not<textarea rows="3" maxLength={1000} value={memory.note} onChange={e=>setMemory(x=>({...x,note:e.target.value}))}/></label><label>Fotoğraf<input type="file" accept="image/*" onChange={e=>setMemory(x=>({...x,file:e.target.files?.[0]||null}))}/></label><button className="primary" disabled={!!busy}>{busy==='memory'?'Kaydediliyor…':'Anıyı sakla'}</button></form>}
   {!memories.length&&!showMemory&&<div className="empty"><Camera size={32}/><h3>İlk anınızı ekleyin</h3><p>Birlikte çekildiğiniz fotoğraflar burada kalacak.</p></div>}
   <div className="memory-grid">{memories.map(m=><article className="memory-card" key={m.id}>{m.photoUrl?<button className="memory-thumb" type="button" onClick={()=>setViewPhoto(m)} aria-label={m.title+' fotoğrafını büyüt'}><img src={m.photoUrl} alt={m.title} loading="lazy" decoding="async"/></button>:<div className="photo-placeholder"><Image size={32}/></div>}<div><small>{formatDate(m.memory_date)}</small><h3>{m.title}</h3><p>{m.note}</p></div></article>)}</div>
  </section>}
  {tab==='activities'&&<section className="panel wide"><div className="section-row"><div><h2>İstanbul'da birlikte</h2><p>Konserler, tiyatrolar, filmler ve yeni planlar.</p></div><button className="subtle" onClick={loadEvents}><RefreshCw size={15}/>Yenile</button></div>
  <div className="filters">{['Tümü','Konser','Tiyatro','Sinema'].map(c=><button key={c} className={category===c?'primary':'subtle'} onClick={()=>setCategory(c)}>{c}</button>)}</div><p className="small-note">{eventStatus}</p>
  {selectedEvents.length>0?<div className="event-grid">{selectedEvents.map(e=>{const mine=interests.some(i=>i.interested_by===uid&&i.activity_key===e.key.slice(0,256));return <article className="event-card" key={e.key}><div className="event-icon">{e.category==='Konser'?'🎤':e.category==='Tiyatro'?'🎭':'🎬'}</div><div><small>{e.category} · {e.source}</small><h3>{e.title}</h3><p>{[e.date,e.venue,e.price&&'Başlangıç '+e.price].filter(Boolean).join(' · ')||'Tarih ve fiyat için kaynağa bakın.'}</p><div className="actions"><button className="primary" disabled={!!busy||mine} onClick={()=>interested(e)}>{mine?<Check size={15}/>:<Heart size={15}/>} {mine?'İstiyorum':'Gitmek istiyorum'}</button><a className="text-link" href={e.url} target="_blank" rel="noreferrer">Detay <ArrowUpRight size={14}/></a></div></div></article>})}</div>:<div className="empty"><Music2 size={30}/><p>Bu kategoride okunabilen etkinlik yok.</p></div>}
  <div className="source-links">{sources.map(([label,url])=><a href={url} key={url} target="_blank" rel="noreferrer">{label} <ArrowUpRight size={13}/></a>)}</div>
  <h3>Kendiniz bir etkinlik ekleyin</h3><form className="activity-add" onSubmit={e=>{e.preventDefault();interested({title:manual,category:'Diğer'})}}><input required value={manual} onChange={e=>setManual(e.target.value)} maxLength={180} placeholder="Gitmek istediğin etkinliğin adı"/><button className="primary" disabled={!!busy||!manual.trim()}>Gitmek istiyorum</button></form>
  <h3>Ortak planlarınız</h3>{groups.length?groups.map(e=><div className="list-row" key={e.activity_key||e.id}><div><b>{e.activity_name}</b><p>{e.activity_date||e.category}</p></div><span className="tag">{e.people.length>1?'İkiniz de istiyorsunuz 💜':e.people.includes(uid)?'Sen istiyorsun':'Sevgilin istiyor'}</span>{!e.people.includes(uid)&&<button className="subtle" disabled={!!busy} onClick={()=>interested({title:e.activity_name,url:e.activity_url,date:e.activity_date,category:e.category})}>Ben de!</button>}</div>):<p>Henüz ortak planınız yok.</p>}
  </section>}
  {tab==='location'&&<Locations userId={uid} coupleId={coupleId} location={liveLocation}/>}
  {tab==='songs'&&<SongPicks key={coupleId+'-'+day} day={day} uid={uid} coupleId={coupleId} updateShop={updateShop}/>}
  {tab==='movies'&&<Movies earn={earn} user={user} coupleId={coupleId}/>}
  {tab==='tosi'&&<section className="panel wide tosi"><TosiRoom key={coupleId} shop={wardrobe} dress={dress} uid={uid} earn={earn}><Pet shop={wardrobe} pet={pet} stats={stats}/><p>{pet?.sleeping?'Tosi uyuyor…':stats.hunger>=55?'Biraz acıktı, mama kabının yanında bekliyor.':'Karnı tok, çok mutlu!'}</p><div className="meter-label"><span>Tokluk</span><b>%{stats.fullness}</b></div><div className="meter"><span style={{width:stats.fullness+'%'}}/></div><div className="meter-label"><span>Mutluluk</span><b>%{stats.happiness}</b></div><div className="meter"><span style={{width:stats.happiness+'%',background:'#e296c3'}}/></div>
   <div className="pet-actions"><button className="primary" disabled={!!busy} onClick={feed}><Utensils size={17}/>Besle</button><button className="subtle" disabled={!!busy} onClick={()=>petUpdate({happiness:Math.min(100,(pet?.happiness??70)+10)},'Tosi sevgini hissetti! 💜')}><Heart size={17}/>Sevgi göster</button><button className="subtle" disabled={!!busy} onClick={()=>petUpdate({sleeping:!pet?.sleeping},pet?.sleeping?'Tosi uyandı.':'Tosi uyuyor.')}><Moon size={17}/>{pet?.sleeping?'Uyandır':'Uyut'}</button></div><small>İki hesabınız aynı Tosi ile ilgilenir.</small></TosiRoom>
  </section>}
  {tab==='us'&&<><section className="panel wide"><h2>Bizim hikâyemiz</h2><p>İlişkinizin başladığı günü kaydedin.</p><div className="actions"><input type="date" aria-label="İlişkinizin başladığı tarih" max={localDate(now)} value={relationshipDraft??relationship} onChange={e=>setRelationshipDraft(e.target.value)}/><button className="primary" disabled={!!busy||!(relationshipDraft??relationship)} onClick={()=>saveSetting('relationship_start',relationshipDraft??relationship)}>Kaydet</button></div>{daysTogether!==null&&<><h3 className="day-count">{daysTogether} gündür birlikte 💜</h3><p>Bir sonraki yıl dönümünüz: {formatDate(anniversary)}</p><Countdown meeting={anniversary} now={now} small/></>}</section><section className="panel wide"><h2>Birlikte yapacaklarımız</h2><form className="edit-form" onSubmit={addPlan}><label>Tür<select value={planKind} onChange={e=>setPlanKind(e.target.value)}><option value="todo">Yapılacaklar</option><option value="special_date">Önemli gün</option><option value="question">Birbirinize özel soru</option></select></label><label>Başlık<input required maxLength={300} value={planTitle} onChange={e=>setPlanTitle(e.target.value)}/></label>{planKind==='special_date'&&<label>Tarih<input required type="date" value={planDate} onChange={e=>setPlanDate(e.target.value)}/></label>}{planKind==='question'&&<div className="filters">{prompts.map(s=><button key={s} type="button" className="subtle" onClick={()=>setPlanTitle(s)}>{s}</button>)}</div>}<button className="primary" disabled={!!busy}>Ekle</button></form>{plans.map(p=><div className="list-row" key={p.id}><button className="check-button" onClick={()=>togglePlan(p)} aria-label="Tamamlandı olarak işaretle" disabled={!!busy}>{p.done?<CheckCircle2/>:<span className="check-empty"/>}</button><div style={{flex:1}}><b className={p.done?'done':''}>{p.title}</b><p>{p.kind==='special_date'?formatDate(p.due_date):p.kind==='question'?'Birbirinize özel soru':'Yapılacaklar'}</p></div><button className="subtle" title="Kaldır" onClick={()=>{if(confirm('Bu kaydı ortak listenizden kaldırmak istiyor musunuz?'))action('plan',async()=>{const {error}=await supabase.from('couple_plans').delete().eq('id',p.id);if(error)throw error;await refresh()})}}><Trash2 size={15}/></button></div>)}</section></>}
  {tab==='notifications'&&<section className="panel wide"><div className="section-row"><div><h2>Bildirimler</h2><p>Özlem, etkinlik ve anı bildirimleriniz burada saklanır.</p></div><button className="subtle" onClick={readAll} disabled={!unread||!!busy}>Tümünü okundu yap</button></div><button className="primary" onClick={enablePush} disabled={!!busy}><Bell size={16}/>{pushEnabled?'Cihaz bildirimlerini kontrol et':'Bu cihazda bildirimleri aç'}</button>{!isAndroidApp()&&<button className="subtle" onClick={testPush} disabled={!!busy}><Bell size={16}/>Deneme bildirimi</button>}<InstallHint/>{isAndroidApp()&&<p className="small-note">{instantPush?'Anlık bildirim bağlantısı hazır. Telefonun bildirim izni ve internet bağlantısı açık olmalı.':'Android APK, arka planda bildirimleri belirli aralıklarla kontrol eder; teslimat gecikebilir.'}</p>}{notifications.length?notifications.map(n=><div key={n.id} className={'notification-row '+(!n.read_at?'new':'')}><span className="iconbox">{n.kind==='miss'?<Heart/>:n.kind==='memory'?<Camera/>:<Music2/>}</span><div><b>{n.title}</b><p>{n.body}</p><small>{new Date(n.created_at).toLocaleString('tr-TR')}</small></div>{!n.read_at&&<span className="sync-dot"/>}</div>):<div className="empty"><Bell size={32}/><p>Henüz yeni bildirim yok.</p></div>}</section>}
  <footer><LockKeyhole size={14}/> Özel alanınız • Ortak dünyanız</footer></main></div>
}

