import { useEffect, useState } from 'react'
import { api, rp, uploadImage, useSession, setUser, logout, tracked, variantText, orderCode } from './lib/api'
import { STORE_NAME } from './config'
import Silhouette, { StoreIcon } from './Silhouette.jsx'

const STATUSES = ['pending', 'paid', 'preparing', 'completed', 'expired', 'cancelled']
const LABEL = { pending: 'Menunggu bayar', paid: 'Sudah dibayar', preparing: 'Disiapkan', completed: 'Selesai', expired: 'Kedaluwarsa', cancelled: 'Dibatalkan' }
// aksi cepat sesuai status: [status berikutnya, teks tombol]
const NEXT = { paid: ['preparing', 'Mulai siapkan'], preparing: ['completed', 'Tandai selesai'] }
const SIZES = [['S', 'Small'], ['L', 'Large'], ['XL', 'Extra large']]
const TEMPS = [['Panas', 'Disajikan hangat'], ['Dingin', 'Disajikan dengan es']]
const dt = (s) => new Date(s).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const waLink = (phone) => {
  let n = String(phone).replace(/\D/g, '')
  if (n.startsWith('0')) n = '62' + n.slice(1)
  return `https://wa.me/${n}`
}

const AI = {
  home: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  box: <><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></>,
}
const AIcon = ({ n }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{AI[n]}</svg>
const NAV = [['home', 'Ringkasan', 'home'], ['orders', 'Pesanan', 'receipt'], ['history', 'Riwayat', 'clock'], ['products', 'Menu', 'box']]

export default function Admin() {
  const { user, ready } = useSession()
  if (!ready) return <main className="adm-login"><p className="muted">Memuat…</p></main>
  if (!user) return <Login />
  if (user.role !== 'admin') return (
    <main className="adm-login">
      <div className="panel center">
        <h1 className="h1s">Tidak punya akses</h1>
        <p className="muted">Akun ini belum terdaftar sebagai admin.</p>
        <button className="btn" onClick={logout}>Keluar</button>
      </div>
    </main>
  )
  return <Shell />
}

function Login() {
  const [f, setF] = useState({ email: '', password: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { setUser((await api('/auth/login', { method: 'POST', body: f })).user) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <main className="adm-login">
      <form className="panel" onSubmit={submit}>
        <div className="adm-brand dark"><span className="logo"><StoreIcon /></span><div><b>{STORE_NAME}</b><small>Panel admin</small></div></div>
        <h1 className="h1s">Masuk admin</h1>
        <input required type="email" placeholder="Email" autoComplete="username" onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input required type="password" placeholder="Kata sandi" autoComplete="current-password" onChange={(e) => setF({ ...f, password: e.target.value })} />
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
      </form>
    </main>
  )
}

function Shell() {
  const [tab, setTab] = useState('home')
  const title = NAV.find((n) => n[0] === tab)[1]
  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand"><span className="logo"><StoreIcon /></span><div><b>{STORE_NAME}</b><small>Panel admin</small></div></div>
        <nav aria-label="Menu admin">
          {NAV.map(([k, label, ic]) => (
            <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}><AIcon n={ic} />{label}</button>
          ))}
        </nav>
        <a className="adm-out" href="/" style={{ textAlign: 'center', textDecoration: 'none' }}>Lihat toko</a>
        <button type="button" className="adm-out" onClick={logout}>Keluar</button>
      </aside>
      <div className="adm-main">
        <header className="adm-top">
          <h1>{title}</h1>
          <button type="button" className="adm-out sm" onClick={logout}>Keluar</button>
        </header>
        <div className="adm-body">
          {tab === 'home' && <Overview go={setTab} />}
          {tab === 'orders' && <Orders key="active" />}
          {tab === 'history' && <Orders key="history" history />}
          {tab === 'products' && <Products />}
        </div>
      </div>
      <nav className="adm-dock" aria-label="Menu admin">
        {NAV.map(([k, label, ic]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}><AIcon n={ic} />{label}</button>
        ))}
      </nav>
    </div>
  )
}

function Overview({ go }) {
  const [orders, setOrders] = useState(null)
  const [prods, setProds] = useState([])
  useEffect(() => {
    api('/admin/orders?scope=all').then(setOrders).catch(() => setOrders([]))
    api('/admin/products').then(setProds).catch(() => setProds([]))
  }, [])
  if (!orders) return <p className="muted">Memuat…</p>

  const today = new Date().toDateString()
  const isToday = (o) => new Date(o.createdAt).toDateString() === today
  const earned = (o) => ['paid', 'preparing', 'completed'].includes(o.status)
  const cnt = (...st) => orders.filter((o) => st.includes(o.status)).length
  const revenue = orders.filter((o) => isToday(o) && earned(o)).reduce((s, o) => s + o.total, 0)
  const low = prods.filter((p) => tracked(p) && p.stock <= 5).sort((a, b) => a.stock - b.stock) // produk tanpa stok (null) tidak ikut
  const stats = [
    ['Pendapatan hari ini', rp(revenue), 'orders'],
    ['Pesanan hari ini', orders.filter(isToday).length, 'orders'],
    ['Menunggu pembayaran', cnt('pending'), 'orders'],
    ['Perlu diproses', cnt('paid', 'preparing'), 'orders'],
  ]
  return (
    <>
      <div className="stats">
        {stats.map(([label, val, to]) => (
          <button type="button" className="stat" key={label} onClick={() => go(to)}>
            <span>{label}</span><b>{val}</b>
          </button>
        ))}
      </div>
      <div className="two">
        <section className="card2">
          <div className="card2-h"><h2>Stok menipis</h2><button type="button" className="link" onClick={() => go('products')}>Kelola stok</button></div>
          {!low.length && <p className="muted">Semua stok aman.</p>}
          {low.map((p) => (
            <div className="li" key={p.id}><span>{p.name}</span><span className={'tag2 ' + (p.stock <= 0 ? 'bad' : 'warn')}>{p.stock <= 0 ? 'Habis' : `Sisa ${p.stock}`}</span></div>
          ))}
        </section>
        <section className="card2">
          <div className="card2-h"><h2>Pesanan terbaru</h2><button type="button" className="link" onClick={() => go('orders')}>Lihat semua</button></div>
          {!orders.length && <p className="muted">Belum ada pesanan.</p>}
          {orders.slice(0, 6).map((o) => (
            <div className="li" key={o.id}>
              <span><b>{o.customerName}</b><small>{rp(o.total)} · {dt(o.createdAt)}</small></span>
              <span className={`pill ${o.status}`}>{LABEL[o.status]}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  )
}

// Pesanan berstatus "Selesai" otomatis pindah dari daftar aktif ke Riwayat. Daftar diperbarui sendiri tiap 10 detik.
function Orders({ history }) {
  const [orders, setOrders] = useState(null)
  const [f, setF] = useState('all')
  const [q, setQ] = useState('')
  const load = () => api(`/admin/orders?scope=${history ? 'history' : 'active'}`).then(setOrders).catch(() => setOrders((o) => o || []))
  useEffect(() => {
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [])
  const setStatus = async (id, status) => {
    try { await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status } }) } catch (e) { alert(e.message) }
    load()
  }
  if (!orders) return <p className="muted">Memuat…</p>

  const FILTERS = [['all', 'Semua', null], ['pending', 'Menunggu bayar', ['pending']], ['paid', 'Dibayar', ['paid']], ['preparing', 'Disiapkan', ['preparing']], ['closed', 'Batal / kedaluwarsa', ['expired', 'cancelled']]]
  const grp = history ? null : FILTERS.find((x) => x[0] === f)[2]
  const term = q.trim().toLowerCase()
  const shown = orders.filter((o) =>
    (!grp || grp.includes(o.status)) &&
    (!term || `${o.customerName} ${o.phone} ${o.customerEmail || ''} ${o.id} ${orderCode(o)}`.toLowerCase().includes(term)))
  const countOf = (g) => (g ? orders.filter((o) => g.includes(o.status)).length : orders.length)

  return (
    <>
      {history && orders.length > 0 && (
        <div className="stats">
          <div className="stat"><span>Pesanan selesai</span><b>{orders.length}</b></div>
          <div className="stat"><span>Total penjualan</span><b>{rp(orders.reduce((s, o) => s + o.total, 0))}</b></div>
        </div>
      )}
      <div className="toolbar">
        <input className="search2" type="search" placeholder="Cari nama, nomor, atau kode pesanan…" aria-label="Cari pesanan" value={q} onChange={(e) => setQ(e.target.value)} />
        {!history && (
          <div className="chips" role="group" aria-label="Saring status">
            {FILTERS.map(([k, label, g]) => (
              <button key={k} type="button" className={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => setF(k)}>{label} ({countOf(g)})</button>
            ))}
          </div>
        )}
      </div>
      {!shown.length && <div className="card2 center"><p className="muted">{history ? 'Belum ada pesanan yang selesai.' : 'Tidak ada pesanan di sini.'}</p></div>}
      <div className="ogrid">
        {shown.map((o) => (
          <article className="ocard" key={o.id}>
            <div className="ocard-top">
              <div><b>{o.customerName}</b><small>#{orderCode(o)} · {dt(o.createdAt)}</small></div>
              <span className={`pill ${o.status}`}>{LABEL[o.status] || o.status}</span>
            </div>
            <ul className="oitems">
              {o.items.map((i, n) => (
                <li key={n}>
                  <span>{i.qty}× {i.name}{variantText(i.size, i.temp) && <b> · {variantText(i.size, i.temp)}</b>}</span>
                  <span>{rp(i.price * i.qty)}</span>
                </li>
              ))}
            </ul>
            <div className="row total"><span>Total</span><i className="dots" /><span>{rp(o.total)}</span></div>
            <div className="ometa">
              <span>{o.address ? `Antar ke: ${o.address}` : 'Ambil di tempat'}</span>
              {o.note && <span>Catatan: {o.note}</span>}
              <a href={waLink(o.phone)} target="_blank" rel="noopener noreferrer">{o.phone} · Chat pembeli</a>
              {o.customerEmail && <span>{o.customerEmail}</span>}
              {history && o.completedAt && <span>Selesai: {dt(o.completedAt)}</span>}
            </div>
            <div className="oact">
              {NEXT[o.status] && <button type="button" className="btn sm" onClick={() => setStatus(o.id, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>}
              <select value={o.status} onChange={(e) => setStatus(o.id, e.target.value)} aria-label="Ubah status pesanan">
                {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
              </select>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

// ---------- Menu kopi + pengaturan ukuran & suhu ----------
const blank = () => ({
  name: '', description: '', price: '', category: '', stock: '', imageUrl: '',
  useSizes: false, sizes: { S: { on: true, price: '' }, L: { on: true, price: '' }, XL: { on: true, price: '' } },
  useTemps: false, temps: { Panas: { on: true, extra: '0' }, Dingin: { on: true, extra: '0' } },
})
const fromProduct = (p) => ({
  ...blank(),
  name: p.name, description: p.description || '', category: p.category || '', stock: p.stock ?? '', imageUrl: p.imageUrl || '',
  price: p.sizes?.length ? '' : String(p.price),
  useSizes: p.sizes?.length > 0,
  sizes: Object.fromEntries(SIZES.map(([n]) => { const s = p.sizes?.find((x) => x.name === n); return [n, { on: !!s, price: s ? String(s.price) : '' }] })),
  useTemps: p.temps?.length > 0,
  temps: Object.fromEntries(TEMPS.map(([n]) => { const t = p.temps?.find((x) => x.name === n); return [n, { on: !!t, extra: t ? String(t.extra) : '0' }] })),
})
const optSummary = (p) => [
  p.sizes?.length ? `Ukuran ${p.sizes.map((s) => s.name).join(' · ')}` : null,
  p.temps?.length ? p.temps.map((t) => t.name).join('/') : null,
].filter(Boolean)

const Switch = ({ checked, onChange, label }) => (
  <label className="switch">
    <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
    <span />
  </label>
)

// Foto dari HP (sering 5MB+) dikecilkan ke JPEG maks. 900px sebelum diunggah.
function shrink(file, max = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Foto tidak bisa diproses'))), 'image/jpeg', 0.82)
    }
    img.onerror = () => reject(new Error('File bukan gambar yang valid'))
    img.src = URL.createObjectURL(file)
  })
}

function Products() {
  const [items, setItems] = useState(null)
  const [f, setF] = useState(blank())
  const [file, setFile] = useState(null)
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)
  const [catMode, setCatMode] = useState('select') // select = pilih yang ada, new = ketik kategori baru
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('Semua')
  const load = () => api('/admin/products').then(setItems).catch((e) => { setMsg(e.message); setItems((x) => x || []) })
  useEffect(() => { load() }, [])
  if (!items) return <p className="muted">Memuat…</p>

  const cats = [...new Set(items.map((p) => p.category).filter(Boolean))].sort()
  // Belum ada kategori sama sekali -> langsung ketik. Sudah ada -> dropdown, dengan tombol untuk membuat yang baru.
  const typeCat = cats.length === 0 || catMode === 'new'

  const reset = () => { setF(blank()); setFile(null); setEditing(null); setMsg(''); setCatMode('select'); setOpen(false) }
  const startNew = () => { setF(blank()); setFile(null); setEditing(null); setMsg(''); setCatMode('select'); setOpen(true) }
  const startEdit = (p) => {
    setEditing(p.id); setFile(null); setMsg(''); setCatMode('select'); setOpen(true)
    setF(fromProduct(p))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const chooseMode = (m) => { setCatMode(m); setF({ ...f, category: '' }) }

  const setSize = (n, patch) => setF({ ...f, sizes: { ...f.sizes, [n]: { ...f.sizes[n], ...patch } } })
  const setTemp = (n, patch) => setF({ ...f, temps: { ...f.temps, [n]: { ...f.temps[n], ...patch } } })
  const toggleSizes = (on) => {
    if (!on) return setF({ ...f, useSizes: false })
    // Saat pertama dihidupkan, isi harga awal dari harga dasar: S = dasar, L = +4.000, XL = +8.000 (boleh diubah).
    const base = parseInt(f.price, 10)
    const empty = SIZES.every(([n]) => !f.sizes[n].price)
    const sizes = { ...f.sizes }
    if (empty && base > 0) SIZES.forEach(([n], i) => { sizes[n] = { on: true, price: String(base + i * 4000) } })
    if (!SIZES.some(([n]) => sizes[n].on)) SIZES.forEach(([n]) => { sizes[n] = { ...sizes[n], on: true } })
    setF({ ...f, useSizes: true, sizes })
  }
  const toggleTemps = (on) => {
    const temps = { ...f.temps }
    if (on && !TEMPS.some(([n]) => temps[n].on)) TEMPS.forEach(([n]) => { temps[n] = { ...temps[n], on: true } })
    setF({ ...f, useTemps: on, temps })
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setMsg('')
    try {
      const sizes = f.useSizes ? SIZES.filter(([n]) => f.sizes[n].on).map(([n]) => ({ name: n, price: parseInt(f.sizes[n].price, 10) })) : []
      const temps = f.useTemps ? TEMPS.filter(([n]) => f.temps[n].on).map(([n]) => ({ name: n, extra: parseInt(f.temps[n].extra, 10) || 0 })) : []
      if (f.useSizes) {
        if (!sizes.length) throw new Error('Pilih minimal satu ukuran, atau matikan pilihan ukuran.')
        const badSize = sizes.find((s) => !(s.price > 0))
        if (badSize) throw new Error(`Isi harga ukuran ${badSize.name}.`)
      } else if (!(parseInt(f.price, 10) > 0)) throw new Error('Isi harga produk.')
      if (f.useTemps && !temps.length) throw new Error('Pilih minimal satu suhu (panas atau dingin), atau matikan pilihan suhu.')
      if (temps.some((t) => t.extra < 0)) throw new Error('Tambahan harga tidak boleh negatif.')

      let imageUrl = f.imageUrl || ''
      if (file) imageUrl = await uploadImage(await shrink(file))
      const body = {
        name: f.name, description: f.description, category: f.category.trim(), imageUrl,
        stock: f.stock === '' ? null : Math.max(0, parseInt(f.stock, 10) || 0), // kosong = tidak dilacak
        price: f.useSizes ? undefined : parseInt(f.price, 10), sizes, temps,
      }
      await (editing ? api(`/admin/products/${editing}`, { method: 'PUT', body }) : api('/admin/products', { method: 'POST', body }))
      reset(); load()
    } catch (err) {
      setMsg('Gagal menyimpan: ' + err.message)
    }
    setBusy(false)
  }
  const toggle = async (p) => { await api(`/admin/products/${p.id}/available`, { method: 'PATCH', body: { isAvailable: !p.isAvailable } }); load() }
  const remove = async (p) => { if (confirm(`Hapus ${p.name}?`)) { await api(`/admin/products/${p.id}`, { method: 'DELETE' }); load() } }
  const addStock = async (p) => {
    const v = prompt(`Tambah stok "${p.name}" berapa? (angka negatif untuk mengurangi)`, '10')
    if (v === null) return
    const n = parseInt(v, 10)
    if (!Number.isFinite(n) || n === 0) return
    try { await api(`/admin/products/${p.id}/stock`, { method: 'POST', body: { delta: n } }) } catch (e) { alert('Gagal mengubah stok: ' + e.message) }
    load()
  }
  const preview = file ? URL.createObjectURL(file) : f.imageUrl
  const shown = items.filter((p) =>
    (cat === 'Semua' || p.category === cat) &&
    `${p.name} ${p.description || ''}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <>
      <div className="toolbar">
        <input className="search2" type="search" placeholder="Cari kopi…" aria-label="Cari kopi" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn sm" onClick={open ? reset : startNew}>{open ? 'Tutup form' : '+ Tambah menu'}</button>
      </div>
      {cats.length > 0 && (
        <div className="chips" role="group" aria-label="Kategori">
          {['Semua', ...cats].map((c) => <button key={c} type="button" className={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
        </div>
      )}
      {!open && msg && <p className="err box" role="alert">{msg}</p>}

      {open && (
        <form className="card2 pform" onSubmit={save}>
          <h2>{editing ? 'Ubah menu' : 'Tambah menu'}</h2>
          <div className="fgrid">
            <label className="fld"><span>Nama menu</span>
              <input required placeholder="mis. Caffe Latte" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            {f.useSizes
              ? <div className="fld"><span>Harga</span><small className="muted">Ditentukan per ukuran di bawah.</small></div>
              : <label className="fld"><span>Harga (Rp)</span>
                <input required type="number" min="1" placeholder="18000" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>}
            <label className="fld wide"><span>Deskripsi</span>
              <input placeholder="Keterangan singkat (opsional)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>

            <div className="fld">
              <span>Kategori</span>
              {cats.length > 0 && (
                <div className="seg mini" role="group" aria-label="Cara mengisi kategori">
                  <button type="button" className={!typeCat ? 'on' : ''} aria-pressed={!typeCat} onClick={() => chooseMode('select')}>Pilih yang ada</button>
                  <button type="button" className={typeCat ? 'on' : ''} aria-pressed={typeCat} onClick={() => chooseMode('new')}>Kategori baru</button>
                </div>
              )}
              {typeCat
                ? <input aria-label="Nama kategori" placeholder={cats.length ? 'Nama kategori baru, mis. Non-Kopi' : 'Belum ada kategori. Ketik, mis. Kopi'} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
                : (
                  <select aria-label="Pilih kategori" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                    <option value="">Tanpa kategori</option>
                    {cats.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
            </div>
            <label className="fld"><span>Stok (opsional)</span>
              <input type="number" min="0" placeholder="Kosongkan jika tidak dilacak" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></label>
            <small className="muted wide">Isi stok hanya untuk menu yang jumlahnya terbatas, seperti roti. Stok berkurang otomatis saat ada pesanan dan kembali bila pesanan batal atau kedaluwarsa.</small>

            {/* ===== Pengaturan pilihan pembeli ===== */}
            <div className="optbox wide">
              <div className="optbox-h">
                <div><b>Pilihan ukuran</b><small className="muted">{f.useSizes ? 'Pembeli wajib memilih ukuran. Atur ukuran mana yang dijual dan harganya.' : 'Mati: menu ini dijual dalam satu ukuran saja.'}</small></div>
                <Switch checked={f.useSizes} onChange={toggleSizes} label="Aktifkan pilihan ukuran" />
              </div>
              {f.useSizes && (
                <div className="optrows">
                  {SIZES.map(([n, sub]) => (
                    <div className={'optrow' + (f.sizes[n].on ? '' : ' off')} key={n}>
                      <input type="checkbox" aria-label={`Jual ukuran ${n}`} checked={f.sizes[n].on} onChange={(e) => setSize(n, { on: e.target.checked })} />
                      <span className="nm">{n}<small>{sub}</small></span>
                      <input type="number" min="1" aria-label={`Harga ukuran ${n}`} placeholder="Harga (Rp)" disabled={!f.sizes[n].on} value={f.sizes[n].price} onChange={(e) => setSize(n, { price: e.target.value })} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="optbox wide">
              <div className="optbox-h">
                <div><b>Pilihan panas / dingin</b><small className="muted">{f.useTemps ? 'Pembeli wajib memilih. Isi tambahan harga bila ada (mis. es +2.000), atau 0.' : 'Mati: menu ini tidak punya pilihan panas/dingin.'}</small></div>
                <Switch checked={f.useTemps} onChange={toggleTemps} label="Aktifkan pilihan panas atau dingin" />
              </div>
              {f.useTemps && (
                <div className="optrows">
                  {TEMPS.map(([n, sub]) => (
                    <div className={'optrow' + (f.temps[n].on ? '' : ' off')} key={n}>
                      <input type="checkbox" aria-label={`Sediakan ${n}`} checked={f.temps[n].on} onChange={(e) => setTemp(n, { on: e.target.checked })} />
                      <span className="nm">{n}<small>{sub}</small></span>
                      <input type="number" min="0" aria-label={`Tambahan harga ${n}`} placeholder="Tambahan (Rp)" disabled={!f.temps[n].on} value={f.temps[n].extra} onChange={(e) => setTemp(n, { extra: e.target.value })} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="photo wide">
              {preview ? <img src={preview} alt="Pratinjau foto" /> : <span className="ph-box"><Silhouette /><small>Belum ada foto. Akan tampil gambar cangkir.</small></span>}
              <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
            </label>
            {preview && <button type="button" className="link wide" onClick={() => { setFile(null); setF({ ...f, imageUrl: '' }) }}>Hapus foto</button>}
          </div>
          {msg && <p className="err" role="alert">{msg}</p>}
          <div className="fact">
            <button className="btn" disabled={busy}>{busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Tambah menu'}</button>
            <button type="button" className="btn ghost" onClick={reset}>Batal</button>
          </div>
        </form>
      )}

      {!shown.length && <div className="card2 center"><p className="muted">{items.length ? 'Tidak ada menu yang cocok.' : 'Belum ada menu. Klik "+ Tambah menu".'}</p></div>}
      <div className="pgrid">
        {shown.map((p) => (
          <article className={'pcard' + (p.isAvailable ? '' : ' off')} key={p.id}>
            <div className="ptile">{p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : <Silhouette />}</div>
            <div className="pbody">
              <b>{p.name}</b>
              <span className="pprice">{p.sizes?.length > 0 && <small className="muted">mulai </small>}{rp(p.price)}</span>
              <div className="ptags">
                {p.category && <span className="tag2">{p.category}</span>}
                {optSummary(p).length
                  ? optSummary(p).map((t) => <span className="tag2 ok" key={t}>{t}</span>)
                  : <span className="tag2">Tanpa pilihan</span>}
                {tracked(p)
                  ? <span className={'tag2 ' + (p.stock <= 0 ? 'bad' : p.stock <= 5 ? 'warn' : 'ok')}>Stok {p.stock}</span>
                  : <span className="tag2">Stok tidak dilacak</span>}
                {!p.isAvailable && <span className="tag2 bad">Disembunyikan</span>}
              </div>
            </div>
            <div className="pact">
              <button type="button" onClick={() => addStock(p)}>Tambah stok</button>
              <button type="button" onClick={() => startEdit(p)}>Ubah</button>
              <button type="button" onClick={() => toggle(p)}>{p.isAvailable ? 'Sembunyikan' : 'Tampilkan'}</button>
              <button type="button" className="danger" onClick={() => remove(p)}>Hapus</button>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
