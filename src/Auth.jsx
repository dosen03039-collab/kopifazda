import { useEffect, useRef, useState } from 'react'
import { api, setUser } from './lib/api'

// "+62 812-3456-7890" / "62812..." / "0812..." -> "0812..." ; '' bila bukan nomor HP Indonesia yang valid
export function normalizePhone(v) {
  let n = String(v).replace(/[^\d+]/g, '').replace(/^\+/, '')
  if (n.startsWith('62')) n = '0' + n.slice(2)
  return /^08\d{8,12}$/.test(n) ? n : ''
}

// Tombol Google resmi (Google Identity Services). Hanya muncul bila GOOGLE_CLIENT_ID diisi di server.
let gisPromise = null
const loadGis = () => (gisPromise ||= new Promise((resolve, reject) => {
  if (window.google?.accounts?.id) return resolve()
  const s = document.createElement('script')
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true
  s.onload = () => resolve(); s.onerror = () => { gisPromise = null; reject(new Error('gagal memuat Google')) }
  document.head.appendChild(s)
}))
let cfgPromise = null
const loadCfg = () => (cfgPromise ||= api('/config').catch(() => ({ googleClientId: '' })))

function GoogleButton({ onError }) {
  const box = useRef(null)
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let dead = false
    ;(async () => {
      const { googleClientId } = await loadCfg()
      if (!googleClientId || dead) return
      try { await loadGis() } catch { return }
      if (dead || !box.current) return
      setEnabled(true)
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          try { setUser((await api('/auth/google', { method: 'POST', body: { credential } })).user) }
          catch (e) { onError(e.message) }
        },
      })
      const w = Math.max(200, Math.min(400, Math.round(box.current.parentElement.clientWidth || 300)))
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: w })
    })()
    return () => { dead = true }
  }, [])
  return (
    <>
      <div className="gslot" ref={box} />
      {enabled && <div className="or"><span>atau pakai email</span></div>}
    </>
  )
}

// Bukan <form>: komponen ini berada di dalam <form> keranjang, dan form bersarang tidak valid di HTML.
export default function AuthForm() {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [msg, setMsg] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit() {
    if (!f.email || !f.password || (mode === 'signup' && (!f.name || !f.phone)))
      return setMsg({ type: 'err', text: 'Lengkapi semua kolom.' })
    if (mode === 'signup' && !normalizePhone(f.phone)) return setMsg({ type: 'err', text: 'Nomor WhatsApp tidak valid. Contoh: 081234567890' })
    if (mode === 'signup' && f.password.length < 8) return setMsg({ type: 'err', text: 'Kata sandi minimal 8 karakter.' })
    setBusy(true); setMsg({ type: '', text: '' })
    try {
      const { user } = await api(mode === 'login' ? '/auth/login' : '/auth/signup', {
        method: 'POST',
        body: mode === 'login' ? { email: f.email, password: f.password } : { name: f.name, phone: f.phone, email: f.email, password: f.password },
      })
      setUser(user)
    } catch (e) { setMsg({ type: 'err', text: e.message }) }
    setBusy(false)
  }

  const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit() } }
  const toggle = () => { setMode(mode === 'login' ? 'signup' : 'login'); setMsg({ type: '', text: '' }) }

  return (
    <div className="stack auth" onKeyDown={onKey}>
      <b>{mode === 'login' ? 'Masuk untuk memesan' : 'Buat akun baru'}</b>
      <GoogleButton onError={(t) => setMsg({ type: 'err', text: t })} />
      {mode === 'signup' && <input placeholder="Nama" autoComplete="name" value={f.name} onChange={set('name')} />}
      {mode === 'signup' && <input type="tel" placeholder="Nomor WhatsApp, mis. 081234567890" autoComplete="tel" value={f.phone} onChange={set('phone')} />}
      <input type="email" placeholder="Email" autoComplete="email" value={f.email} onChange={set('email')} />
      <input type="password" placeholder="Kata sandi (min. 8 karakter)" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={set('password')} />
      {msg.text && <p className={msg.type === 'err' ? 'err' : 'okmsg'} role="alert">{msg.text}</p>}
      <button type="button" className="btn" disabled={busy} onClick={submit}>{busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'}</button>
      <button type="button" className="link" onClick={toggle}>{mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}</button>
    </div>
  )
}

// Untuk akun (mis. Google) yang belum punya nomor WhatsApp. Disimpan sekali, lalu tampil read-only.
export function PhoneForm() {
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    const phone = normalizePhone(v)
    if (!phone) return setErr('Nomor WhatsApp tidak valid. Contoh: 081234567890')
    setBusy(true); setErr('')
    try { setUser((await api('/auth/phone', { method: 'POST', body: { phone } })).user) } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="stack" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }}>
      <small className="muted">Lengkapi nomor WhatsApp Anda. Setelah disimpan, nomor tidak bisa diubah.</small>
      <input type="tel" placeholder="Nomor WhatsApp, mis. 081234567890" autoComplete="tel" value={v} onChange={(e) => setV(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <button type="button" className="btn" disabled={busy} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan nomor'}</button>
    </div>
  )
}
