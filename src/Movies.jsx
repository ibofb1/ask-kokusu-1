import React,{useCallback,useEffect,useRef,useState} from 'react'
import {Film,Search,Plus,Check,Star,MessageSquare,ArrowUpRight,Trash2,RefreshCw,Clock3,Heart} from 'lucide-react'
import {supabase} from './lib/supabase'
import {manualMovie,safePoster,safeSource,searchMovies,resolveSavedMoviePosters} from './lib/movieSearch'

const NAMES=['İbo','Su']
const who=(members,id)=>NAMES[members.findIndex(m=>m.user_id===id)]||'Partner'
const yearOf=y=>y?String(y):''
const dateOf=v=>v?new Date(v).toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Istanbul'}):''
function Poster({url,fallback,title}){
 const [failed,setFailed]=useState([])
 useEffect(()=>setFailed([]),[url,fallback])
 const safe=[safePoster(url),safePoster(fallback)].find(x=>x&&!failed.includes(x))
 const label=safe?.includes('images.metahub.space')?'MetaHub afişi':'Wikimedia Commons afişi'
 return <div className="film-poster">{safe?<img src={safe} alt={title+' afişi'} title={label} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(prev=>[...prev,safe])}/>:<Film strokeWidth={1.5} size={29}/>}</div>
}
function ReviewForm({movie,review,onSave,onCancel,busy}){
 const [rating,setRating]=useState(review?.rating??null)
 const [comment,setComment]=useState(review?.comment||'')
 return <form className="film-review-editor" onSubmit={e=>{e.preventDefault();onSave(movie,rating,comment)}}>
  <label>Puanın</label><div className="film-score-picker" role="group" aria-label="10 üzerinden puan">{Array.from({length:10},(_,i)=>i+1).map(v=><button className={rating===v?'selected':''} aria-pressed={rating===v} type="button" key={v} onClick={()=>setRating(v)}>{v}</button>)}</div>
  <label htmlFor={'review-'+movie.id}>Yorumun</label><textarea id={'review-'+movie.id} rows="3" maxLength={1500} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Filmi nasıl buldun?"/>
  <div className="actions"><button className="primary" disabled={busy||(!rating&&!comment.trim()&&!review)}><Check size={15}/> Kaydet</button><button className="subtle" type="button" disabled={busy} onClick={onCancel}>Vazgeç</button>{rating!==null&&<button className="subtle" type="button" onClick={()=>setRating(null)}>Puanı temizle</button>}</div>
 </form>
}
export default function Movies({user,coupleId,earn}){
 const uid=user.id
 const [mode,setMode]=useState('watchlist'),[movies,setMovies]=useState([]),[reviews,setReviews]=useState([]),[members,setMembers]=useState([])
 const [coverByMovie,setCoverByMovie]=useState({})
 const [loading,setLoading]=useState(true),[dataError,setDataError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState(null)
 const [query,setQuery]=useState(''),[results,setResults]=useState([]),[searching,setSearching]=useState(false),[searched,setSearched]=useState(false),[searchError,setSearchError]=useState('')
 const [showManual,setShowManual]=useState(false),[manualTitle,setManualTitle]=useState(''),[manualYear,setManualYear]=useState('')
 const mounted=useRef(true),refreshing=useRef(false),lock=useRef(false),abort=useRef(null)
 const refresh=useCallback(async()=>{
  if(refreshing.current)return
  refreshing.current=true
  try{
   const [m,r,p]=await Promise.all([
    supabase.from('couple_movies').select('*').eq('couple_id',coupleId).order('created_at',{ascending:false}),
    supabase.from('couple_movie_reviews').select('*').eq('couple_id',coupleId),
    supabase.from('couple_members').select('user_id,joined_at').eq('couple_id',coupleId).order('joined_at').order('user_id')
   ])
   if(!mounted.current)return
   if(m.error||r.error||p.error)throw m.error||r.error||p.error
   setMovies(m.data||[]);setReviews(r.data||[]);setMembers(p.data||[]);setDataError('')
  }catch(e){if(mounted.current)setDataError('Film listesi yüklenemedi: '+(e.message||'Bağlantıyı kontrol et.'))}
  finally{if(mounted.current)setLoading(false);refreshing.current=false}
 },[coupleId])
 useEffect(()=>{
  mounted.current=true;refresh()
  const channel=supabase.channel('films-'+coupleId+'-'+uid)
   .on('postgres_changes',{event:'*',schema:'public',table:'couple_movies',filter:'couple_id=eq.'+coupleId},refresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'couple_movie_reviews',filter:'couple_id=eq.'+coupleId},refresh).subscribe()
  const timer=setInterval(refresh,15000)
  const focus=()=>refresh()
  window.addEventListener('focus',focus)
  return()=>{mounted.current=false;abort.current?.abort();clearInterval(timer);window.removeEventListener('focus',focus);supabase.removeChannel(channel)}
 },[coupleId,uid,refresh])
 const missingCoverKey=JSON.stringify(movies.filter(m=>!safePoster(m.poster_url)).map(m=>[m.id,m.film_key,m.title,m.release_year]).sort((a,b)=>a[0].localeCompare(b[0])))
 useEffect(()=>{
  if(missingCoverKey==='[]')return
  const controller=new AbortController()
  resolveSavedMoviePosters(movies,controller.signal).then(found=>{
   if(!controller.signal.aborted&&mounted.current)setCoverByMovie(prev=>({...prev,...found}))
  }).catch(()=>{})
  return()=>controller.abort()
 },[missingCoverKey])
 async function perform(fn){
  if(lock.current)return
  lock.current=true;setBusy(true);setMessage('')
  try{await fn()}catch(e){if(mounted.current)setMessage(e?.message||'İşlem tamamlanamadı.')}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 async function search(e){
  e.preventDefault();if(query.trim().length<2)return
  abort.current?.abort()
  const controller=new AbortController();abort.current=controller
  setSearching(true);setSearchError('');setSearched(true);setResults([])
  try{const films=await searchMovies(query,controller.signal);if(!controller.signal.aborted&&mounted.current)setResults(films)}
  catch(e){if(!controller.signal.aborted&&mounted.current)setSearchError('Film araması şu anda yapılamadı. Tekrar dene veya elle ekle.')}
  finally{if(!controller.signal.aborted&&mounted.current)setSearching(false)}
 }
 const add=(film,status)=>perform(async()=>{
  if(movies.some(m=>m.film_key===film.key))throw Error('Bu film zaten listenizde.')
  const {data,error}=await supabase.from('couple_movies').insert({couple_id:coupleId,film_key:film.key.slice(0,256),title:film.title.slice(0,240),release_year:film.year||null,genre:film.genre?.slice(0,100)||null,poster_url:safePoster(film.poster),source_url:safeSource(film.source),status,watched_at:status==='watched'?new Date().toISOString():null}).select().single()
  if(error){if(error.code==='23505')throw Error('Bu film zaten listenizde.');throw error}
  setMovies(prev=>prev.some(m=>m.id===data.id)?prev:[data,...prev]);setMode(status);setMessage(status==='watched'?'Film izlediklerinize eklendi. 💜':'Film izleme listenize eklendi. 💜');setManualTitle('');setManualYear('');setShowManual(false);await refresh()
 })
 const changeStatus=(movie,status)=>perform(async()=>{
  const patch={status,watched_at:status==='watched'?new Date().toISOString():null}
  const {error}=await supabase.from('couple_movies').update(patch).eq('id',movie.id).eq('couple_id',coupleId)
  if(error)throw error
  if(status==='watched')earn("movie")
  setMovies(prev=>prev.map(m=>m.id===movie.id?{...m,...patch}:m));setMode(status);setMessage(status==='watched'?'Şimdi İbo ve Su ayrı ayrı puan verebilir.':'Film izleme listenize taşındı.');await refresh()
 })
 const saveReview=(movie,rating,comment)=>perform(async()=>{
  const existing=reviews.find(r=>r.movie_id===movie.id&&r.user_id===uid)
  const fields={rating,comment:comment.trim(),updated_at:new Date().toISOString()}
  if(rating===null&&!fields.comment&&!existing)throw Error('Puan veya yorum ekle.')
  let result
  if(existing)result=await supabase.from('couple_movie_reviews').update(fields).eq('movie_id',movie.id).eq('user_id',uid).eq('couple_id',coupleId).select().single()
  else result=await supabase.from('couple_movie_reviews').insert({movie_id:movie.id,couple_id:coupleId,...fields}).select().single()
  if(result.error)throw result.error
  if(rating)earn("movie")
  setReviews(prev=>[...prev.filter(r=>r.movie_id!==movie.id||r.user_id!==uid),result.data]);setEditing(null);setMessage('Puanın ve yorumun kaydedildi. 💜');await refresh()
 })
 const remove=(movie)=>perform(async()=>{
  const {data,error}=await supabase.from('couple_movies').delete().eq('id',movie.id).eq('couple_id',coupleId).select('id')
  if(error)throw error
  if(!data?.length)throw Error('Bu film kaldırılamadı; yalnızca eklediğin ve yorumlanmamış izleme listesi filmlerini kaldırabilirsin.')
  setMovies(prev=>prev.filter(m=>m.id!==movie.id));setMessage('Film listenizden kaldırıldı.')
 })
 const watchlist=movies.filter(m=>m.status==='watchlist'),watched=movies.filter(m=>m.status==='watched')
 const shown=mode==='watched'?watched:watchlist
 const savedKeys=new Set(movies.map(m=>m.film_key))
 return <section className="panel wide film-panel">
  <div className="film-hero"><div><h2>İki kişilik sinema</h2><p>Birlikte izlemek istedikleriniz, izledikleriniz ve film yorumlarınız.</p></div><div className="film-hero-art"><Film size={42}/><Heart size={25} fill="currentColor"/></div></div>
  <form className="film-search" onSubmit={search}><div className="film-search-field"><Search size={19}/><input aria-label="Film ara" value={query} onChange={e=>setQuery(e.target.value)} maxLength={120} placeholder="Film adı ara… örn. Yıldızlararası"/></div><button className="primary" disabled={searching||query.trim().length<2}>{searching?'Aranıyor…':'Ara'}</button></form>
  {searched&&<section className="film-search-results">
   <div className="section-row"><h3>Arama sonuçları</h3><button className="subtle" onClick={()=>{abort.current?.abort();setSearched(false);setSearching(false)}}>Kapat</button></div>
   {searching?<p className="small-note" role="status">Film kataloğu taranıyor…</p>:searchError?<p className="notice">{searchError}</p>:!results.length?<p>Film bulunamadı. Farklı adla arayabilir veya elle ekleyebilirsin.</p>:<div className="film-result-grid">{results.map(f=><article className="film-result" key={f.key}><Poster url={f.poster} fallback={f.posterFallback} title={f.title}/><div className="film-details"><b>{f.title}</b><p>{[f.original,yearOf(f.year),f.genre].filter(Boolean).join(' · ')||'Film'}</p>{savedKeys.has(f.key)?<span className="tag"><Check size={13}/> Listede</span>:<div className="actions"><button className="primary" disabled={busy} onClick={()=>add(f,'watchlist')}><Plus size={14}/> İzlemek istiyorum</button><button className="subtle" disabled={busy} onClick={()=>add(f,'watched')}><Check size={14}/> İzledik</button></div>}<a className="text-link film-source" href={f.source} target="_blank" rel="noreferrer">Wikidata <ArrowUpRight size={12}/></a></div></article>)}</div>}
  </section>}
  <button className="film-manual-link" onClick={()=>setShowManual(x=>!x)}><Plus size={15}/> Film bulamadın mı? Elle ekle</button>
  {showManual&&<form className="edit-form film-manual" onSubmit={e=>{e.preventDefault();add(manualMovie(manualTitle,manualYear),'watchlist')}}><label>Film adı<input required maxLength={180} value={manualTitle} onChange={e=>setManualTitle(e.target.value)}/></label><label>Yapım yılı (isteğe bağlı)<input type="number" min="1870" max="2200" value={manualYear} onChange={e=>setManualYear(e.target.value)}/></label><button disabled={busy||!manualTitle.trim()} className="primary">İzleme listesine ekle</button></form>}
  {message&&<p className="feedback" role="status">{message}</p>}
  {dataError&&<p className="notice">{dataError}</p>}
  <div className="film-tabs" role="tablist" aria-label="Film listeleri"><button role="tab" aria-selected={mode==='watchlist'} className={mode==='watchlist'?'active':''} onClick={()=>{setMode('watchlist');setEditing(null)}}><Clock3 size={17}/> İzlemek istediklerim <span>{watchlist.length}</span></button><button role="tab" aria-selected={mode==='watched'} className={mode==='watched'?'active':''} onClick={()=>{setMode('watched');setEditing(null)}}><Check size={17}/> İzlediklerim <span>{watched.length}</span></button><button className="film-refresh" aria-label="Listeyi yenile" onClick={refresh}><RefreshCw size={17}/></button></div>
  {loading?<p className="small-note">Ortak listeniz yükleniyor…</p>:!shown.length?<div className="empty"><Film size={35}/><h3>{mode==='watchlist'?'İlk film gecenizi planlayın':'Henüz izlediğiniz film yok'}</h3><p>{mode==='watchlist'?'Yukarıdan bir film aratıp listeye ekleyin.':'İzleme listesindeki bir filmi izledik olarak işaretleyin.'}</p></div>:<div className="film-list">{shown.map(movie=>{
    const all=reviews.filter(r=>r.movie_id===movie.id),own=all.find(r=>r.user_id===uid),ratings=all.filter(r=>r.rating!==null).map(r=>r.rating)
    const avg=ratings.length?(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1).replace(/\.0$/,''):null
    return <article className="film-card" key={movie.id}><div className="film-card-top"><Poster url={safePoster(movie.poster_url)||coverByMovie[movie.id]?.poster} fallback={coverByMovie[movie.id]?.fallback} title={movie.title}/><div className="film-details"><h3>{movie.title}</h3><p>{[yearOf(movie.release_year),movie.genre].filter(Boolean).join(' · ')||'Film'}</p><small>{mode==='watched'?(movie.watched_at?'İzlendi: '+dateOf(movie.watched_at):'İzlendi'):'Ekleyen: '+who(members,movie.added_by)}</small>{safeSource(movie.source_url)&&<a className="text-link film-source" href={safeSource(movie.source_url)} target="_blank" rel="noreferrer">Film bilgisi <ArrowUpRight size={12}/></a>}<div className="actions">{mode==='watchlist'?<><button className="primary" disabled={busy} onClick={()=>changeStatus(movie,'watched')}><Check size={15}/> İzledik</button>{movie.added_by===uid&&all.length===0&&<button className="subtle" title="Listeden kaldır" aria-label={movie.title+' listeden kaldır'} disabled={busy} onClick={()=>{if(confirm('Bu filmi izleme listesinden kaldırmak istiyor musun?'))remove(movie)}}><Trash2 size={15}/></button>}</>:<><button className="subtle" disabled={busy} onClick={()=>setEditing(editing===movie.id?null:movie.id)}><Star size={15}/> {own?'Puanı ve yorumu düzenle':'Puan ver / yorum yaz'}</button>{avg&&<span className="film-average"><Star size={14} fill="currentColor"/> {avg}/10 · {ratings.length===2?'Ortak ortalama':'Verilen puan'}</span>}</>}</div></div></div>
     {mode==='watched'&&<div className="film-reviews">{NAMES.map((name,i)=>{
      const id=members[i]?.user_id,review=all.find(r=>r.user_id===id)
      return <div className={'film-review '+(id===uid?'mine':'')} key={name}><div className="film-review-head"><span className={'film-initial '+(i===1?'su':'')}>{name.slice(0,1)}</span><b>{name}</b><span className="film-rating">{review?.rating? <><Star size={14} fill="currentColor"/> {review.rating}/10</>: 'Henüz puan yok'}</span></div>{review?.comment?<p>{review.comment}</p>:<p className="small-note"><MessageSquare size={13}/> Henüz yorum yok</p>}</div>
     })}</div>}
     {mode==='watched'&&editing===movie.id&&<ReviewForm key={movie.id} movie={movie} review={own} busy={busy} onSave={saveReview} onCancel={()=>setEditing(null)}/>}
    </article>
   })}</div>}
  <p className="film-footnote">Film kataloğu: Wikidata · Afişler: MetaHub / Wikimedia Commons · Puanlar ve yorumlar yalnızca ortak dünyanızda görünür.</p>
 </section>
}
