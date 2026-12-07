import { useEffect, useState } from 'react'
import { api, rp, useSession, logout, hasOptions, unitPrice, validChoice, variantText, tracked } from './lib/api'
import { STORE_NAME, WHATSAPP_NUMBER } from './config'
import AuthForm, { PhoneForm } from './Auth.jsx'
import MyOrders from './MyOrders.jsx'
import Addresses from './Addresses.jsx'
import Silhouette, { StoreIcon } from './Silhouette.jsx'

const ICONS = {
  home: <path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10" />,
  cart: <><path d="M3 4h2l2.4 11h10.2L20 7H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
}
const Icon = ({ n }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[n]}</svg>
)
// Produk tanpa foto memakai gambar siluet.
const Pic = ({ p }) => (p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : <Silhouette />)
// stok kosong (null) = tidak dilacak; angka = stok tersedia
const cap = (p) => (tracked(p) ? Math.min(99, p.stock) : 99)

// Satu baris keranjang = produk + ukuran + suhu. Kopi yang sama dengan pilihan berbeda menjadi baris berbeda.
const keyOf = (pid, size, temp) => `${pid}|${size || ''}|${temp || ''}`
const parseKey = (k) => { const [pid, size, temp] = k.split('|'); return { pid, size: size || null, temp: temp || null } }
const optionsText = (p) => [...(p.sizes || []).map((s) => s.name), ...(p.temps || []).map((t) => t.name)]

// Jumlah 1 tidak bisa dikurangi lagi (tombol − mati). Untuk membuang barang, pakai tombol hapus.
const Stepper = ({ n, onMinus, onPlus, name }) => (
  <div className="qty">
    <button type="button" aria-label={`Kurangi ${name}`} disabled={n <= 1} onClick={onMinus}>−</button>
    <span>{n}</span>
    <button type="button" aria-label={`Tambah ${name}`} onClick={onPlus}>+</button>
  </div>
)

export default function Shop() {
  const { user, ready: authReady } = useSession()
  const [products, setProducts] = useState(null) // null = memuat
  const [cart, setCart] = useState({})
  const [form, setForm] = useState({ address: '', note: '' })
  const [delivery, setDelivery] = useState(false) // false = ambil di tempat
  const [addresses, setAddresses] = useState([])
  const [addrId, setAddrId] = useState('')
  const [cartOwner, setCartOwner] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('Semua')
  const [view, setView] = useState('home') // home | cart | orders | account
  const [preview, setPreview] = useState(null)
  const [sel, setSel] = useState({ size: null, temp: null })
  const [pq, setPq] = useState(1)
  const [toast, setToast] = useState('')

  useEffect(() => { // tema ungu hanya untuk halaman pembeli (admin tetap tema lama)
    document.body.classList.add('shop')
    return () => document.body.classList.remove('shop')
  }, [])
  useEffect(() => {
    api('/products')
      .then(setProducts)
      .catch((e) => { setError('Produk gagal dimuat: ' + e.message); setProducts([]) })
  }, [])

  // Tiap akun punya keranjang sendiri (localStorage "cart:<userId>").
  // Barang yang dipilih sebelum login (keranjang tamu) digabung ke keranjang akun saat login, jadi tidak hilang.
  const uid = user?.id || 'guest'
  const name = user?.name || ''
  const phone = user?.phone || ''
  const readCart = (k) => { try { return JSON.parse(localStorage.getItem('cart:' + k)) || {} } catch { return {} } }
  useEffect(() => {
    if (!authReady) return
    const c = readCart(uid)
    if (uid !== 'guest') {
      for (const [k, n] of Object.entries(readCart('guest'))) c[k] = Math.min(99, (c[k] || 0) + n)
      try { localStorage.removeItem('cart:guest') } catch { /* abaikan */ }
    }
    setCart(c); setCartOwner(uid)
  }, [uid, authReady])
  useEffect(() => {
    if (cartOwner !== uid) return
    try { localStorage.setItem('cart:' + uid, JSON.stringify(cart)) } catch { /* abaikan */ }
  }, [cart, cartOwner, uid])

  // Alamat tersimpan milik pembeli (untuk dipilih saat memesan)
  const loadAddresses = async () => {
    if (!user) return setAddresses([])
    try { setAddresses(await api('/addresses')) } catch { setAddresses([]) }
  }
  useEffect(() => { loadAddresses() }, [uid])
  useEffect(() => {
    setAddrId((cur) => (cur === 'manual' || addresses.some((a) => a.id === cur)) ? cur
      : (addresses.find((a) => a.isDefault) || addresses[0])?.id || '')
  }, [addresses])

  // Pembeli yang kembali ke toko secara manual (tanpa lewat /thanks): cek pembayaran yang masih menunggu.
  useEffect(() => {
    if (!authReady || uid === 'guest') return
    let back = false
    try { back = sessionStorage.getItem('afterCheckout') === '1'; sessionStorage.removeItem('afterCheckout') } catch { /* abaikan */ }
    if (back) { setView('orders'); setToast('Pesanan tersimpan di menu Pesanan') }
    api('/orders/check-payment', { method: 'POST', body: {} })
      .then((d) => { if (d?.changed) { setToast('Pembayaran diterima. Terima kasih!'); go('orders') } })
      .catch(() => {})
  }, [uid, authReady])

  // Tombol "kembali" dari Midtrans memunculkan halaman lama dari memori browser (keadaan lama ikut kembali).
  // Muat ulang saja, agar tombol, keranjang, dan status selalu segar.
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) window.location.reload() }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 1800)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    if (!preview) return
    const k = (e) => e.key === 'Escape' && setPreview(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [preview])

  // ---- Keranjang ----
  const byId = new Map((products || []).map((p) => [p.id, p]))
  const lines = Object.entries(cart).map(([key, qty]) => {
    const { pid, size, temp } = parseKey(key)
    const p = byId.get(pid)
    if (!p) return null
    return { key, p, size, temp, qty, unit: unitPrice(p, size, temp), invalid: !validChoice(p, size, temp) }
  }).filter(Boolean)
  const usedOf = (pid) => lines.filter((l) => l.p.id === pid).reduce((s, l) => s + l.qty, 0)
  const overIds = new Set(lines.filter((l) => tracked(l.p) && usedOf(l.p.id) > l.p.stock).map((l) => l.p.id))
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const total = lines.reduce((s, l) => s + l.unit * l.qty, 0)
  const hasInvalid = lines.some((l) => l.invalid)

  const go = (v) => { setView(v); window.scrollTo(0, 0) }
  const add = (p, size, temp, n = 1) => {
    const room = cap(p) - usedOf(p.id)
    if (room <= 0) return setToast(tracked(p) ? `Stok ${p.name} hanya ${p.stock}` : 'Jumlah maksimal tercapai')
    const k = Math.min(n, room)
    const key = keyOf(p.id, size, temp)
    setCart((c) => ({ ...c, [key]: (c[key] || 0) + k }))
    const vt = variantText(size, temp)
    setToast(`${k > 1 ? k + '× ' : ''}${p.name}${vt ? ` (${vt})` : ''} masuk keranjang`)
  }
  const change = (key, d) => {
    const l = lines.find((x) => x.key === key)
    setCart((c) => {
      const cur = c[key] || 0
      let n = cur + d
      if (d > 0 && l) n = Math.min(n, cur + Math.max(0, cap(l.p) - usedOf(l.p.id)))
      n = Math.max(0, n)
      if (!n) { const { [key]: _, ...rest } = c; return rest }
      return { ...c, [key]: n } // diubah di tempat agar urutan baris tidak berpindah
    })
  }

  const removeLine = (key) => setCart((c) => { const { [key]: _, ...rest } = c; return rest })

  // Kopi dengan pilihan dibuka di lembar pratinjau; yang tanpa pilihan langsung masuk keranjang.
  const openPreview = (p) => {
    setPq(1); setPreview(p)
    setSel({ size: p.sizes?.[0]?.name || null, temp: p.temps?.[0]?.name || null })
  }
  const quickAdd = (p) => (hasOptions(p) ? openPreview(p) : add(p, null, null))

  const chosen = addresses.find((a) => a.id === addrId)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const cats = ['Semua', ...[...new Set((products || []).map((p) => p.category || 'Lainnya'))].sort()]
  const shown = (products || []).filter((p) =>
    (cat === 'Semua' || (p.category || 'Lainnya') === cat) &&
    `${p.name} ${p.description || ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const room = preview ? Math.max(0, cap(preview) - usedOf(preview.id)) : 0
  const pvUnit = preview ? unitPrice(preview, sel.size, sel.temp) : 0

  async function checkout(e) {
    e.preventDefault()
    if (!user || overIds.size || hasInvalid) return
    setBusy(true); setError('')
    try {
      const data = await api('/orders', {
        method: 'POST',
        body: {
          customer: { address: delivery ? (chosen ? chosen.address : form.address) : '', note: form.note },
          items: lines.map((l) => ({ product_id: l.p.id, size: l.size, temp: l.temp, qty: l.qty })),
        },
      })
      // Pesanan sudah tersimpan di database: kosongkan keranjang agar tidak tertinggal saat pembeli kembali.
      // Bila pembayaran belum selesai, lanjutkan lewat menu Pesanan > "Bayar sekarang".
      try { localStorage.removeItem('cart:' + uid); sessionStorage.setItem('afterCheckout', '1') } catch { /* abaikan */ }
      setCart({})
      window.location.href = data.invoice_url // halaman pembayaran Midtrans
    } catch (err) {
      setError(err.message || 'Pembayaran belum bisa dibuat. Coba lagi sebentar.'); setBusy(false)
    }
  }

  return (
    <>
      <header className="top">
        <b className="brand"><span className="logo" aria-hidden><StoreIcon /></span>{STORE_NAME}</b>
        <button type="button" className={'acctbtn' + (view === 'account' ? ' on' : '')} aria-label={user ? `Akun ${name}` : 'Masuk atau daftar'}
          aria-current={view === 'account' ? 'page' : undefined} onClick={() => go('account')}>
          {user
            ? <><span className="avatar" aria-hidden>{(name || '?').trim().charAt(0).toUpperCase()}</span><span className="acctname">{name.split(' ')[0]}</span></>
            : <><span className="avatar" aria-hidden><Icon n="user" /></span><span className="acctname">Masuk</span></>}
        </button>
      </header>

      {view === 'home' && (
        <main className="page">
          <div className="intro">
            <h1>Mau ngopi apa hari ini?</h1>
            <p>Pilih kopi favoritmu, bayar online, lalu ambil di tempat atau minta diantar.</p>
            <input className="search" type="search" placeholder="Cari kopi…" aria-label="Cari kopi" value={q} onChange={(e) => setQ(e.target.value)} />
            {cats.length > 2 && (
              <div className="cats" role="group" aria-label="Kategori">
                {cats.map((c) => (
                  <button key={c} type="button" className={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
                ))}
              </div>
            )}
          </div>
          {error && <p className="err box" role="alert">{error}</p>}
          <div className="grid">
            {products === null && [1, 2, 3, 4].map((i) => <div key={i} className="card sk" />)}
            {shown.map((p) => {
              const out = tracked(p) && p.stock <= 0
              return (
                <article className={'card' + (out ? ' soldout' : '')} key={p.id}>
                  <button type="button" className="cardbtn" onClick={() => openPreview(p)} aria-label={`Lihat ${p.name}`}>
                    <div className="tile"><Pic p={p} />{out && <span className="ribbon">Stok habis</span>}</div>
                    <div className="info">
                      <h3>{p.name}</h3>
                      <p className="desc">{p.description}</p>
                      {hasOptions(p) && <div className="optlist">{optionsText(p).map((t) => <span key={t}>{t}</span>)}</div>}
                      {tracked(p) && !out && <p className={'stock' + (p.stock <= 5 ? ' low' : '')}>Stok: {p.stock}</p>}
                    </div>
                  </button>
                  <div className="foot">
                    <span className="price">{p.sizes?.length > 0 && <small>mulai </small>}{rp(p.price)}</span>
                    <button type="button" className="add" disabled={out}
                      aria-label={hasOptions(p) ? `Pilih ukuran atau suhu ${p.name}` : `Tambah ${p.name} ke keranjang`}
                      onClick={() => quickAdd(p)}>+</button>
                  </div>
                </article>
              )
            })}
          </div>
          {products && !shown.length && !error && <p className="muted">{q || cat !== 'Semua' ? 'Tidak ada kopi yang cocok.' : 'Menu belum tersedia.'}</p>}
        </main>
      )}

      {view === 'cart' && (
        <main className="page slim">
          <h1 className="h1s">Keranjang</h1>
          {!lines.length ? (
            <div className="panel center">
              <p className="muted">Keranjang masih kosong.</p>
              <button type="button" className="btn" onClick={() => go('home')}>Lihat menu</button>
            </div>
          ) : (
            <>
              <div className="panel">
                {lines.map((l) => (
                  <div className="cl" key={l.key}>
                    <div className="thumbc"><Pic p={l.p} /></div>
                    <div className="meta">
                      <b>{l.p.name}</b>
                      {variantText(l.size, l.temp) && <small className="vari">{variantText(l.size, l.temp)}</small>}
                      <small>{rp(l.unit)}</small>
                      {tracked(l.p) && <small>Stok {l.p.stock}</small>}
                      {l.invalid && <small className="err">Pilihan ini sudah tidak tersedia. Hapus lalu pilih ulang.</small>}
                      {overIds.has(l.p.id) && <small className="err">Melebihi stok, kurangi jumlahnya.</small>}
                    </div>
                    <div className="clr">
                      <Stepper n={l.qty} name={l.p.name} onMinus={() => change(l.key, -1)} onPlus={() => change(l.key, 1)} />
                      <button type="button" className="trash" aria-label={`Hapus ${l.p.name}${variantText(l.size, l.temp) ? ' ' + variantText(l.size, l.temp) : ''} dari keranjang`} onClick={() => removeLine(l.key)}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
                <div className="row total"><span>Total</span><i className="dots" /><span>{rp(total)}</span></div>
              </div>
              {!user ? (
                <div className="panel"><AuthForm /></div>
              ) : (
                <form className="panel" onSubmit={checkout}>
                  <h2 className="h2s">Data pemesan</h2>
                  <input className="locked" readOnly aria-label="Nama" value={name} />
                  {phone ? <input className="locked" readOnly aria-label="Nomor WhatsApp" value={phone} /> : <PhoneForm />}
                  <small className="muted">Nama dan nomor WhatsApp diambil dari akun Anda.</small>
                  <div className="seg" role="group" aria-label="Cara menerima pesanan">
                    <button type="button" aria-pressed={!delivery} className={!delivery ? 'on' : ''} onClick={() => setDelivery(false)}>Ambil di tempat</button>
                    <button type="button" aria-pressed={delivery} className={delivery ? 'on' : ''} onClick={() => setDelivery(true)}>Antar ke alamat</button>
                  </div>
                  {delivery && (
                    <>
                      {addresses.length > 0 && (
                        <select value={addrId} onChange={(e) => setAddrId(e.target.value)} aria-label="Pilih alamat pengantaran">
                          {addresses.map((a) => <option key={a.id} value={a.id}>{a.label}{a.isDefault ? ' (utama)' : ''}</option>)}
                          <option value="manual">Alamat lain (ketik sendiri)…</option>
                        </select>
                      )}
                      {chosen
                        ? <div className="addr-box"><b>{chosen.label}</b><span>{chosen.address}</span></div>
                        : <textarea required rows="2" placeholder="Alamat lengkap pengantaran" value={form.address} onChange={set('address')} />}
                      {!addresses.length && <small className="muted">Simpan alamat di menu Akun agar tinggal memilihnya.</small>}
                    </>
                  )}
                  <input placeholder="Catatan untuk penjual (mis. less sugar)" value={form.note} onChange={set('note')} />
                  {error && <p className="err" role="alert">{error}</p>}
                  <button className="btn" disabled={busy || !phone || overIds.size > 0 || hasInvalid}>{busy ? 'Membuat pembayaran…' : `Bayar ${rp(total)}`}</button>
                </form>
              )}
            </>
          )}
        </main>
      )}

      {view === 'orders' && (
        <main className="page slim">
          <h1 className="h1s">Pesanan saya</h1>
          <MyOrders user={user} />
        </main>
      )}

      {view === 'account' && (
        <main className="page slim">
          <h1 className="h1s">Akun</h1>
          <div className="panel">
            {user ? (
              <>
                <small>Masuk sebagai</small>
                <b>{name}</b>
                <span className="muted">{user.email}</span>
                {phone ? <span className="muted">WhatsApp: {phone}</span> : <PhoneForm />}
                {user.role === 'admin' && <a className="btn ghost" href="/admin">Buka panel admin</a>}
                <button type="button" className="btn" onClick={logout}>Keluar</button>
              </>
            ) : <AuthForm />}
          </div>
          {user && <Addresses addresses={addresses} reload={loadAddresses} />}
          <div className="panel">
            <h2 className="h2s">Butuh bantuan?</h2>
            <p className="muted">Tanya menu, stok, atau pesanan Anda langsung ke penjual lewat WhatsApp.</p>
            <a className="btn wa" target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Halo ${STORE_NAME}, ${name ? 'saya ' + name + ' ' : ''}ingin bertanya.`)}`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.5 8.5 0 1 1 21 11.5z" />
              </svg>
              Chat penjual di WhatsApp
            </a>
          </div>
        </main>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}

      <nav className="dock" aria-label="Menu utama">
        <button type="button" className={view === 'home' ? 'on' : ''} aria-current={view === 'home' ? 'page' : undefined} onClick={() => go('home')}>
          <Icon n="home" />Beranda
        </button>
        <button type="button" className={'cart' + (view === 'cart' ? ' on' : '')} aria-label={`Keranjang${count ? `, ${count} barang` : ''}`} aria-current={view === 'cart' ? 'page' : undefined} onClick={() => go('cart')}>
          <Icon n="cart" />
          {count > 0 && <span className="badge">{count}</span>}
        </button>
        <button type="button" className={view === 'orders' ? 'on' : ''} aria-current={view === 'orders' ? 'page' : undefined} onClick={() => go('orders')}>
          <Icon n="receipt" />Pesanan
        </button>
      </nav>

      {preview && (
        <div className="scrim" onClick={() => setPreview(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={preview.name} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="close" onClick={() => setPreview(null)} aria-label="Tutup">✕</button>
            <div className="tile"><Pic p={preview} /></div>
            <div className="sheet-body">
              <h2>{preview.name}</h2>
              {preview.description && <p className="muted">{preview.description}</p>}
              {tracked(preview) && <p className={'stock' + (preview.stock <= 5 ? ' low' : '')}>{preview.stock <= 0 ? 'Stok habis' : `Stok tersedia: ${preview.stock}`}</p>}

              {preview.sizes?.length > 0 && (
                <div className="optgroup" role="group" aria-label="Pilih ukuran">
                  <b>Ukuran</b>
                  <div className="optchips">
                    {preview.sizes.map((s) => (
                      <button key={s.name} type="button" className={'chip' + (sel.size === s.name ? ' on' : '')} aria-pressed={sel.size === s.name} onClick={() => setSel({ ...sel, size: s.name })}>
                        {s.name}<small>{rp(s.price)}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {preview.temps?.length > 0 && (
                <div className="optgroup" role="group" aria-label="Pilih panas atau dingin">
                  <b>Suhu</b>
                  <div className="optchips">
                    {preview.temps.map((t) => (
                      <button key={t.name} type="button" className={'chip' + (sel.temp === t.name ? ' on' : '')} aria-pressed={sel.temp === t.name} onClick={() => setSel({ ...sel, temp: t.name })}>
                        {t.name}{t.extra > 0 && <small>+{rp(t.extra)}</small>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pv-row">
                <b className="price big">{rp(pvUnit)}</b>
                <Stepper n={Math.min(pq, Math.max(room, 1))} name={preview.name} onMinus={() => setPq(Math.max(1, pq - 1))} onPlus={() => setPq(Math.min(Math.max(room, 1), pq + 1))} />
              </div>
              <button type="button" className="btn" disabled={room === 0}
                onClick={() => { add(preview, sel.size, sel.temp, Math.min(pq, room)); setPreview(null) }}>
                {room === 0 ? (tracked(preview) && preview.stock <= 0 ? 'Stok habis' : 'Sudah maksimal di keranjang') : `Tambah ke keranjang · ${rp(pvUnit * Math.min(pq, room))}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
