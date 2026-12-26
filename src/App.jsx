
import React, { useState, useEffect } from 'react'
import {
  Heart, CalendarDays, Sparkles, PawPrint, Music2,
  Camera, Clock3, LockKeyhole, Cloud
} from 'lucide-react'
import { supabase, backendReady } from './lib/supabase'

const initialMemories = [
  {
    date: 'Birlikte geçirdiğiniz güzel günler',
    title: 'İlk anınızı buraya ekleyin',
    note: 'Fotoğraflarınız ve notlarınız burada saklanacak.'
  }
]

export default function App() {
  const [tab, setTab] = useState('home')
  const [meeting, setMeeting] = useState('')
  const [coupleId, setCoupleId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now())
  const [memories, setMemories] = useState(initialMemories)
  const [activity, setActivity] = useState('')
  const [wish, setWish] = useState(false)
  const [fed, setFed] = useState(false)

  const nav = [
    ['home', 'Ana Sayfa', Heart],
    ['date', 'Özel Date', Camera],
    ['countdown', 'Kavuşma Sayacı', Clock3],
    ['activities', 'Aktiviteler', Music2],
    ['tosi', 'Tosi', PawPrint]
  ]

  // Ortak buluşma tarihini Supabase'den yükle
  useEffect(() => {
    if (!backendReady) return

    let active = true

    const loadMeeting = async () => {
      const { data: { user }, error: userError } =
        await supabase.auth.getUser()

      if (userError || !user) {
        if (active) setMessage('Hesap bilgisi alınamadı. Tekrar giriş yapın.')
        return
      }

      const { data: membership, error: memberError } = await supabase
        .from('couple_members')
        .select('couple_id')
        .eq('user_id', user.id)
        .maybeSingle()

      if (memberError || !membership) {
        if (active) setMessage('Ortak hesabınız bulunamadı.')
        return
      }

      if (!active) return

      setCoupleId(membership.couple_id)

      const { data, error } = await supabase
        .from('shared_settings')
        .select('meeting_date')
        .eq('couple_id', membership.couple_id)
        .maybeSingle()

      if (error) {
        if (active) setMessage('Tarih yüklenemedi: ' + error.message)
        return
      }

      if (active && data?.meeting_date) {
        setMeeting(data.meeting_date)
      }
    }

    loadMeeting()

    // Diğer kişinin değiştirdiği tarihi düzenli kontrol et
    const refresh = setInterval(async () => {
      if (!active) return

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: membership } = await supabase
        .from('couple_members')
        .select('couple_id')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!membership || !active) return

      const { data } = await supabase
        .from('shared_settings')
        .select('meeting_date')
        .eq('couple_id', membership.couple_id)
        .maybeSingle()

      if (active && data) {
        setMeeting(data.meeting_date || '')
      }
    }, 5000)

    return () => {
      active = false
      clearInterval(refresh)
    }
  }, [])

  // Sayaç her saniye yenilensin
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const saveMeeting = async () => {
    if (!supabase || !coupleId || !meeting) {
      setMessage('Önce bir buluşma tarihi seçmelisin.')
      return
    }

    setSaving(true)
    setMessage('')

    const { error } = await supabase
      .from('shared_settings')
      .upsert(
        {
          couple_id: coupleId,
          meeting_date: meeting,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'couple_id' }
      )

    setSaving(false)

    if (error) {
      setMessage('Kayıt başarısız: ' + error.message)
    } else {
      setMessage('Buluşma tarihiniz ikiniz için kaydedildi! 💜')
    }
  }

  const addMemory = () => {
    const title = prompt('Bu anının adı ne olsun?')
    if (title) {
      setMemories([
        ...memories,
        {
          date: new Date().toLocaleDateString('tr-TR'),
          title,
          note: 'Yeni anınız 💜'
        }
      ])
    }
  }

  const targetDate = meeting
    ? new Date(meeting + 'T00:00:00').getTime()
    : null

  const remaining = targetDate
    ? Math.max(0, targetDate - now)
    : 0

  const days = Math.floor(remaining / 86400000)
  const hours = Math.floor((remaining % 86400000) / 3600000)
  const minutes = Math.floor((remaining % 3600000) / 60000)
  const seconds = Math.floor((remaining % 60000) / 1000)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">💜</span>
          <div><b>ask kokusu</b><small>iki kalp, tek hikâye</small></div>
        </div>

        <nav>
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              className={tab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              <Icon size={18} />{label}
            </button>
          ))}
        </nav>

        <div className="side-note">
          Birbirinizden uzakta olsanız da aynı hikâyenin içindesiniz. ✨
        </div>
      </aside>

      <main>
        <header>
          <div>
            <span className="eyebrow">SİZİN KÜÇÜK DÜNYANIZ</span>
            <h1>{nav.find(x => x[0] === tab)?.[1] || 'Ana Sayfa'}</h1>
          </div>
          <div className="avatar">💗</div>
        </header>

        {!backendReady && (
          <div className="notice">
            <Cloud size={17} /> Supabase bağlantısı bulunamadı.
          </div>
        )}

        {tab === 'home' && (
          <>
            <section className="hero">
              <div>
                <span className="pill">♥ sadece ikinize özel</span>
                <h2>Mesafeler var,<br />ama biz <em>birlikteyiz.</em></h2>
                <p>Her gün birbirinize biraz daha yakın.</p>
                <button className="primary" onClick={() => setWish(!wish)}>
                  <Heart size={17} fill="currentColor" /> Seni Özledim
                </button>
                {wish && (
                  <p className="inline-success">Özlem mesajı 💜</p>
                )}
              </div>
              <div className="hero-art">💌<span>♡</span></div>
            </section>

            <div className="grid two">
              <article className="panel">
                <div className="panel-head">
                  <span className="iconbox"><CalendarDays /></span>
                  <span className="muted">BİR SONRAKİ BULUŞMA</span>
                </div>
                <h3>
                  {meeting
                    ? new Date(meeting + 'T00:00:00').toLocaleDateString(
                        'tr-TR',
                        { day: 'numeric', month: 'long', year: 'numeric' }
                      )
                    : 'Henüz tarih yok'}
                </h3>
                <p>Az kaldı sevgilim… 💜</p>
                <button className="subtle" onClick={() => setTab('countdown')}>
                  Tarihi belirle
                </button>
              </article>

              <article className="panel">
                <div className="panel-head">
                  <span className="iconbox pink"><PawPrint /></span>
                  <span className="muted">ORTAK DOSTUNUZ</span>
                </div>
                <h3>Tosi</h3>
                <p>
                  {fed
                    ? 'Tosi tok ve mutlu! 🥰'
                    : 'Tosi mama kabının yanında seni bekliyor.'}
                </p>
                <button className="subtle" onClick={() => setTab('tosi')}>
                  Tosi'yi gör
                </button>
              </article>
            </div>
          </>
        )}

        {tab === 'countdown' && (
          <section className="panel wide">
            <div className="big-emoji">🗓️</div>
            <h2>Kavuşma Sayacı</h2>
            <p>Bir sonraki buluşma tarihinizi belirleyin.</p>

            <input
              type="date"
              value={meeting}
              onChange={e => {
                setMeeting(e.target.value)
                setMessage('')
              }}
            />

            <button
              className="primary"
              onClick={saveMeeting}
              disabled={saving || !coupleId}
            >
              {saving ? 'Kaydediliyor...' : '💜 Tarihi ikimiz için kaydet'}
            </button>

            {message && <p className="love-line">{message}</p>}

            {meeting && (
              <>
                <p className="love-line">
                  {remaining > 0
                    ? 'Kavuşmanıza kalan süre 💗'
                    : 'Kavuşma gününüz geldi! 💗'}
                </p>

                <div className="grid two">
                  {[
                    [days, 'GÜN'],
                    [hours, 'SAAT'],
                    [minutes, 'DAKİKA'],
                    [seconds, 'SANİYE']
                  ].map(([value, label]) => (
                    <article className="panel" key={label}>
                      <h2>{value}</h2>
                      <p className="muted">{label}</p>
                    </article>
                  ))}
                </div>
              </>
            )}

            {!coupleId && backendReady && (
              <p className="muted">Ortak hesabınız yükleniyor...</p>
            )}
          </section>
        )}

        {tab === 'date' && (
          <section className="panel wide">
            <div className="section-row">
              <div>
                <h2>Biriktirdiğiniz anılar</h2>
                <p>Güzel günlerinizi burada saklayın.</p>
              </div>
              <button className="primary" onClick={addMemory}>+ Anı ekle</button>
            </div>
            {memories.map((m, i) => (
              <div className="memory" key={i}>
                <div className="memory-pic">📷</div>
                <div>
                  <b>{m.title}</b>
                  <p>{m.date}</p>
                  <small>{m.note}</small>
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === 'activities' && (
          <section className="panel wide">
            <h2>Birlikte gitmek istedikleriniz</h2>
            <p>İstanbul'daki etkinlikler bu alanda listelenecek.</p>
            <div className="activity-placeholder">
              <Sparkles />
              <b>Etkinlik keşfi</b>
              <span>
                Canlı etkinlik kaynakları ve otomatik güncelleme sonraki aşamada eklenecek.
              </span>
            </div>
            <div className="activity-add">
              <input
                placeholder="Aklınızdaki etkinlik..."
                value={activity}
                onChange={e => setActivity(e.target.value)}
              />
              <button
                className="primary"
                onClick={() => {
                  if (activity.trim()) {
                    alert(activity + ' — istek ön izlemesi')
                    setActivity('')
                  }
                }}
              >
                Gitmek istiyorum
              </button>
            </div>
          </section>
        )}

        {tab === 'tosi' && (
          <section className="panel wide tosi">
            <div className="tosi-face">🐻</div>
            <h2>Tosi</h2>
            <p>
              {fed
                ? 'Karnı doydu, çok mutlu!'
                : 'Biraz acıktı… Mama kabının yanında bekliyor.'}
            </p>
            <div className="meter">
              <span style={{ width: fed ? '100%' : '28%' }} />
            </div>
            <button className="primary" onClick={() => setFed(!fed)}>
              🍓 Tosi'yi besle
            </button>
            <small>Bu özellik şimdilik görsel ön izlemedir.</small>
          </section>
        )}

        <footer>
          <LockKeyhole size={14} />
          Özel alanınız • Güvenli ortak kullanım
        </footer>
      </main>
    </div>
  )
}
