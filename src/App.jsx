import React, { useState } from 'react'
import { Heart, CalendarDays, Sparkles, PawPrint, Music2, Camera, Clock3, LockKeyhole, Cloud } from 'lucide-react'
import { backendReady } from './lib/supabase'

const initialMemories = [
  { date: 'Birlikte geçirdiğiniz güzel günler', title: 'İlk anınızı buraya ekleyin', note: 'Fotoğraflarınız ve notlarınız burada saklanacak.' }
]
export default function App() {
  const [tab, setTab] = useState('home')
  const [meeting, setMeeting] = useState('')
  const [memories, setMemories] = useState(initialMemories)
  const [activity, setActivity] = useState('')
  const [wish, setWish] = useState(false)
  const [fed, setFed] = useState(false)
  const [showLogin, setShowLogin] = useState(true)
  const nav = [
    ['home','Ana Sayfa',Heart],['date','Özel Date',Camera],['countdown','Kavuşma Sayacı',Clock3],
    ['activities','Aktiviteler',Music2],['tosi','Tosi',PawPrint]
  ]
  const addMemory = () => {
    const title = prompt('Bu anının adı ne olsun?')
    if (title) setMemories([...memories,{date:new Date().toLocaleDateString('tr-TR'),title,note:'Yeni anınız 💜'}])
  }
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon">💜</span><div><b>ask kokusu</b><small>iki kalp, tek hikâye</small></div></div>
      <nav>{nav.map(([id,label,Icon])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}><Icon size={18}/>{label}</button>)}</nav>
      <div className="side-note">Birbirinizden uzakta olsanız da aynı hikâyenin içindesiniz. ✨</div>
    </aside>
    <main>
      <header><div><span className="eyebrow">SİZİN KÜÇÜK DÜNYANIZ</span><h1>{nav.find(x=>x[0]===tab)?.[1] || 'Ana Sayfa'}</h1></div><div className="avatar">💗</div></header>
      {!backendReady && <div className="notice"><Cloud size={17}/> Ön izleme modu: ortak hesap ve bulut senkronizasyonu henüz bağlanmadı.</div>}
      {tab==='home' && <><section className="hero"><div><span className="pill">♥ sadece ikinize özel</span><h2>Mesafeler var,<br/>ama biz <em>birlikteyiz.</em></h2><p>Her gün birbirinize biraz daha yakın.</p><button className="primary" onClick={()=>setWish(!wish)}><Heart size={17} fill="currentColor"/> Seni Özledim</button>{wish&&<p className="inline-success">Özlem mesajı ön izlemesi 💜 Gerçek bildirim için sunucu bağlantısı gerekiyor.</p>}</div><div className="hero-art">💌<span>♡</span></div></section>
      <div className="grid two"><article className="panel"><div className="panel-head"><span className="iconbox"><CalendarDays/></span><span className="muted">BİR SONRAKİ BULUŞMA</span></div><h3>{meeting ? new Date(meeting+'T00:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'}) : 'Henüz tarih yok'}</h3><p>Az kaldı sevgilim… 💜</p><button className="subtle" onClick={()=>setTab('countdown')}>Tarihi belirle</button></article>
      <article className="panel"><div className="panel-head"><span className="iconbox pink"><PawPrint/></span><span className="muted">ORTAK DOSTUNUZ</span></div><h3>Tosi</h3><p>{fed?'Tosi tok ve mutlu! 🥰':'Tosi mama kabının yanında seni bekliyor.'}</p><button className="subtle" onClick={()=>setTab('tosi')}>Tosi'yi gör</button></article></div></>}
      {tab==='countdown'&&<section className="panel wide"><div className="big-emoji">🗓️</div><h2>Kavuşma Sayacı</h2><p>Bir sonraki buluşma tarihinizi belirleyin.</p><input type="date" value={meeting} onChange={e=>setMeeting(e.target.value)}/><p className="love-line">Az kaldı sevgilim… 💜</p>{meeting&&<p className="muted">Tarih kaydı şu an bu ön izleme oturumunda tutuluyor.</p>}</section>}
      {tab==='date'&&<section className="panel wide"><div className="section-row"><div><h2>Biriktirdiğiniz anılar</h2><p>Güzel günlerinizi burada saklayın.</p></div><button className="primary" onClick={addMemory}>+ Anı ekle</button></div>{memories.map((m,i)=><div className="memory" key={i}><div className="memory-pic">📷</div><div><b>{m.title}</b><p>{m.date}</p><small>{m.note}</small></div></div>)}</section>}
      {tab==='activities'&&<section className="panel wide"><h2>Birlikte gitmek istedikleriniz</h2><p>İstanbul'daki etkinlikler bu alanda listelenecek.</p><div className="activity-placeholder"><Sparkles/><b>Etkinlik keşfi</b><span>Canlı etkinlik kaynakları ve otomatik güncelleme sunucu bağlantısı kurulduğunda eklenecek.</span></div><div className="activity-add"><input placeholder="Aklınızdaki etkinlik..." value={activity} onChange={e=>setActivity(e.target.value)}/><button className="primary" onClick={()=>{if(activity.trim()){alert(activity+' — istek ön izlemesi');setActivity('')}}}>Gitmek istiyorum</button></div></section>}
      {tab==='tosi'&&<section className="panel wide tosi"><div className="tosi-face">🐻</div><h2>Tosi</h2><p>{fed?'Karnı doydu, çok mutlu!':'Biraz acıktı… Mama kabının yanında bekliyor.'}</p><div className="meter"><span style={{width:fed?'100%':'28%'}}/></div><button className="primary" onClick={()=>setFed(!fed)}>🍓 Tosi'yi besle</button><small>Bu yalnızca görsel ön izlemedir; ortak Tosi durumu henüz sunucuya kaydedilmiyor.</small></section>}
      <footer><LockKeyhole size={14}/> Özel alanınız • Güvenli ortak kullanım için hesap ve sunucu bağlantısı sonraki aşamada</footer>
    </main>
  </div>
}