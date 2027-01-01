import React,{useEffect,useState} from 'react'
import {Headphones,Heart,Play,Send} from 'lucide-react'
import {supabase} from './lib/supabase'
import {Search} from 'lucide-react'
import './songPicks.css'

function Pick({pick,own,history=false}){
 const label=own?'Senin önerin':'Sevgilinin önerisi'
 return <article className="daily-song">
  <span className="song-disc">{own?<Headphones size={22}/>:<Heart size={21} fill="currentColor"/>}</span>
  <div className="song-info"><small>{label}{history?' · '+pick.pick_day.split('-').reverse().join('.') : ''}</small>
   <strong>{pick.title}</strong><span>{pick.artist}</span>
  </div>
  <a className="song-play" href={'https://open.spotify.com/search/'+encodeURIComponent(pick.artist+' '+pick.title)} rel="noreferrer" aria-label={pick.title+' için Spotify’ı aç'}><Play size={14} fill="currentColor"/>Çal</a>
 </article>
}

export default function SongPicks({day,uid,coupleId,updateShop,db=supabase}){
 const date=new Date(day*86400000).toISOString().slice(0,10)
 const [rows,setRows]=useState(null),[title,setTitle]=useState(''),[artist,setArtist]=useState('')
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
  let active=true,n=0
  async function load(){
   const request=++n
   const {data,error}=await db.from('song_picks').select('user_id,title,artist,pick_day').eq('couple_id',coupleId).order('pick_day',{ascending:false}).order('created_at',{ascending:false}).limit(22)
   if(!active||request!==n)return
   setFailed(!!error)
   if(!error)setRows(data)
  }
  load()
  const channel=db.channel('song-picks-'+coupleId).on('postgres_changes',{event:'INSERT',schema:'public',table:'song_picks',filter:'couple_id=eq.'+coupleId},load).subscribe()
  const timer=setInterval(load,15000)
  window.addEventListener('focus',load)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',load);db.removeChannel(channel)}
 },[db,coupleId,retry])
 const today=(rows||[]).filter(r=>r.pick_day===date)
 const mine=today.find(r=>r.user_id===uid),partner=today.find(r=>r.user_id!==uid)
 const history=(rows||[]).filter(r=>r.pick_day<date).slice(0,20)
 const [query,setQuery]=useState(''),[matches,setMatches]=useState([]),[notice,setNotice]=useState('')
 useEffect(()=>{
  const term=query.trim()
  if(!term||mine)return
  const controller=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const response=await fetch('/api/song-search?q='+encodeURIComponent(term),{signal:controller.signal})
    if(!response.ok)throw Error()
    const {songs}=await response.json()
    if(controller.signal.aborted)return
    setMatches(songs)
    setNotice(songs.length?'':'Sonuç bulunamadı. Şarkıyı aşağıya kendin yazabilirsin.')
   }catch{
    if(!controller.signal.aborted)setNotice('Arama şu an çalışmıyor. Şarkıyı aşağıya kendin yazabilirsin.')
   }
  },550)
  return ()=>{clearTimeout(timer);controller.abort()}
 },[query,!!mine])
 function changeQuery(value){
  setQuery(value);setMatches([]);setNotice(value.trim()?'Aranıyor…':'')
 }
 async function submit(event){
  event.preventDefault()
  if(busy||mine||!title.trim()||!artist.trim())return
  setBusy(true);setMessage('')
  try{
   const {data,error}=await db.rpc('recommend_song',{p_couple:coupleId,p_title:title.trim(),p_artist:artist.trim()}).single()
   if(error)throw error
   updateShop(data)
   setRows(old=>[{user_id:uid,pick_day:date,title:title.trim(),artist:artist.trim()},...old.filter(r=>r.user_id!==uid||r.pick_day!==date)])
   setMessage('Şarkın paylaşıldı. 💜')
  }catch(e){setMessage(e.code==='23505'?'Bugünkü önerini zaten paylaştın.':'Öneri doğrulanamadı. Bağlantını kontrol et.')}
  finally{setBusy(false);setRetry(x=>x+1)}
 }
 return <section className="picks">
  <div className="panel wide"><h2>Günlük şarkı öner</h2>
   <p>İkiniz de günde bir şarkı önerebilirsiniz. Her öneri 1 Pati kazandırır. Yeni gün Türkiye saatiyle 00.00’da başlar.</p>
   {failed&&<button className="subtle" onClick={()=>setRetry(x=>x+1)}>Öneriler yüklenemedi. Tekrar dene</button>}
   {!rows&&!failed&&<p>Öneriler yükleniyor…</p>}
   {rows&&!mine&&<>
    <div className="pick-search">
     <label><span><Search size={16}/> Şarkı veya sanatçı ara</span>
      <input type="search" autoComplete="off" placeholder="Örn. mor ve ötesi" value={query} maxLength={150} disabled={busy} onChange={e=>changeQuery(e.target.value)}/>
     </label>
     <div role="status">{notice}</div>
     {matches.length>0&&<div className="pick-options">{matches.map(s=><button disabled={busy} type="button" key={JSON.stringify(s)} onClick={()=>{setTitle(s.title);setArtist(s.artist);changeQuery('')}}><strong>{s.title}</strong><span>{s.artist}</span></button>)}</div>}
    </div>
    <p>Listeden seç veya istediğin şarkıyı kendin yaz.</p>
    <form onSubmit={submit}>
    <label>Şarkı adı<input required maxLength={150} disabled={busy} value={title} placeholder="Örn. Beni Çok Sev" onChange={e=>setTitle(e.target.value)}/></label>
    <label>Sanatçı<input required maxLength={120} disabled={busy} value={artist} placeholder="Örn. Tarkan" onChange={e=>setArtist(e.target.value)}/></label>
    <button className="primary" disabled={busy||!title.trim()||!artist.trim()}><Send size={16}/>{busy?'Paylaşılıyor…':'Şarkı öner'}</button>
   </form></>}
   <div role="status">{message}</div>
   {mine&&<Pick pick={mine} own/>}
   {partner?<Pick pick={partner}/>:rows&&<p>Sevgilin bugün henüz bir şarkı önermedi.</p>}
  </div>
  {history.length>0&&<details><summary>Önceki öneriler</summary>{history.map(r=><Pick key={r.pick_day+r.user_id} pick={r} own={r.user_id===uid} history/>)}</details>}
 </section>
}
