
import React, { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import App from './App'

export default function AuthGate() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [signup, setSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [coupleId, setCoupleId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function loadCouple(user) {
    const { data, error } = await supabase
      .from('couple_members')
      .select('couple_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (error) throw error
    setCoupleId(data?.couple_id || null)
  }

  useEffect(() => {
    if (!supabase) {
      setError('Supabase bağlantısı bulunamadı. .env dosyanı kontrol et.')
      setLoading(false)
      return
    }

    let mounted = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      setSession(data.session)

      if (data.session?.user) {
        try {
          await loadCouple(data.session.user)
        } catch (err) {
          setError(err.message)
        }
      }

      if (mounted) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, newSession) => {
        if (!mounted) return
        setSession(newSession)
        setCoupleId(null)

        if (newSession?.user) {
          try {
            await loadCouple(newSession.user)
          } catch (err) {
            setError(err.message)
          }
        }
      }
    )

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  async function handleAuth(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password
        })
        if (error) throw error

        if (data.session) {
          setSession(data.session)
          await loadCouple(data.session.user)
        } else {
          setMessage('Kayıt oluşturuldu. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.')
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        })
        if (error) throw error
        setSession(data.session)
        await loadCouple(data.user)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function createCouple() {
    setBusy(true)
    setError('')
    try {
      const { data, error } = await supabase.rpc('create_my_couple')
      if (error) throw error
      setCoupleId(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function joinCouple() {
    setBusy(true)
    setError('')
    try {
      const { error } = await supabase.rpc('join_my_couple', {
        code: code.trim().toUpperCase()
      })
      if (error) throw error
      await loadCouple(session.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function createInvite() {
    setBusy(true)
    setError('')
    try {
      const { data, error } = await supabase.rpc('create_my_invite')
      if (error) throw error
      setMessage('Eşleştirme kodunuz: ' + data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setSession(null)
    setCoupleId(null)
  }

  const panel = {
    width: 'min(420px, 92vw)',
    margin: '8vh auto',
    padding: '32px',
    borderRadius: '24px',
    background: 'white',
    boxShadow: '0 12px 45px #58345b18',
    color: '#49334f'
  }

  const field = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '13px',
    margin: '8px 0 16px',
    border: '1px solid #e5d6e9',
    borderRadius: '12px',
    fontSize: '15px'
  }

  const button = {
    width: '100%',
    padding: '14px',
    border: 0,
    borderRadius: '12px',
    background: '#9565a9',
    color: 'white',
    fontSize: '15px',
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: '8px'
  }

  if (loading) return <div style={panel}>Yükleniyor… 💜</div>

  if (!supabase) return <div style={panel}>{error}</div>

  if (!session) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8f0fa', padding: '1px' }}>
        <form style={panel} onSubmit={handleAuth}>
          <h1 style={{ textAlign: 'center' }}>💜 ask kokusu</h1>
          <p style={{ textAlign: 'center' }}>İki kalp, tek hikâye</p>
          <h2>{signup ? 'Hesap oluştur' : 'Tekrar hoş geldin'}</h2>

          <label>E-posta adresin</label>
          <input style={field} type="email" required value={email}
            onChange={e => setEmail(e.target.value)} placeholder="ornek@mail.com" />

          <label>Şifren</label>
          <input style={field} type="password" required minLength={6}
            value={password} onChange={e => setPassword(e.target.value)}
            placeholder="En az 6 karakter" />

          {error && <p style={{ color: '#b42342' }}>{error}</p>}
          {message && <p style={{ color: '#387b53' }}>{message}</p>}

          <button style={button} disabled={busy}>
            {busy ? 'Bekle…' : signup ? 'Kayıt ol' : 'Giriş yap'}
          </button>

          <p style={{ textAlign: 'center', marginTop: '22px' }}>
            {signup ? 'Zaten hesabın var mı?' : 'Henüz hesabın yok mu?'}
            <button type="button" onClick={() => {
              setSignup(!signup)
              setError('')
              setMessage('')
            }} style={{ border: 0, background: 'none', color: '#9565a9', cursor: 'pointer' }}>
              {signup ? ' Giriş yap' : ' Kayıt ol'}
            </button>
          </p>
        </form>
      </div>
    )
  }

  if (!coupleId) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8f0fa', padding: '1px' }}>
        <div style={panel}>
          <h1 style={{ textAlign: 'center' }}>💜 Birlikte olalım</h1>
          <p>Ortak dünyanızı oluşturun veya sevgilinizin koduyla katılın.</p>

          <button style={button} disabled={busy} onClick={createCouple}>
            Ortak dünyamızı oluştur
          </button>

          <hr style={{ border: 0, borderTop: '1px solid #eee', margin: '24px 0' }} />

          <label>Sevgilinin eşleştirme kodu</label>
          <input style={field} value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="Örn. A1B2C3D4" />

          <button style={button} disabled={busy || !code.trim()} onClick={joinCouple}>
            Koda katıl
          </button>

          {error && <p style={{ color: '#b42342' }}>{error}</p>}
          {message && <p>{message}</p>}
          <button style={{ ...button, background: '#eee', color: '#49334f' }}
            onClick={logout}>Çıkış yap</button>
        </div>
      </div>
    )
  }

  return (
    <>
      <App />
<button onClick={createInvite} disabled={busy} style={{
  position: 'fixed', bottom: 60, right: 12,
  zIndex: 1000, padding: '12px 16px',
  border: 0, borderRadius: 12,
  background: '#9565a9', color: 'white',
  cursor: 'pointer'
}}>
  💜 Sevgilime davet kodu oluştur
</button>

{message && (
  <div style={{
    position: 'fixed', bottom: 110, right: 12,
    background: 'white', padding: 16,
    borderRadius: 12, zIndex: 1000
  }}>
    {message}
  </div>
)}

{error && <p style={{position:'fixed',bottom:150,right:12,color:'red',zIndex:1000}}>{error}</p>}
      <button onClick={logout} style={{
        position: 'fixed', bottom: 12, right: 12,
        zIndex: 1000, padding: '9px 13px',
        border: 0, borderRadius: 10, background: '#9565a9',
        color: 'white', cursor: 'pointer'
      }}>Çıkış yap</button>
    </>
  )
}
