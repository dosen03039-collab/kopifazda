import { useEffect, useState } from 'react'
import { api, rp, orderCode, variantText } from './lib/api'
import AuthForm from './Auth.jsx'

const LABEL = {
  pending: 'Menunggu pembayaran', paid: 'Sudah dibayar', preparing: 'Sedang disiapkan',
  completed: 'Selesai', expired: 'Kedaluwarsa', cancelled: 'Dibatalkan',
}
const HINT = {
  pending: 'Selesaikan pembayaran agar pesanan diproses.',
  paid: 'Pembayaran diterima. Pesanan akan segera disiapkan.',
  preparing: 'Pesanan Anda sedang disiapkan.',
  completed: 'Pesanan selesai. Terima kasih!',
  expired: 'Batas waktu pembayaran habis. Silakan pesan lagi.',
  cancelled: 'Pembayaran dibatalkan atau gagal. Silakan pesan lagi.',
}
const FILTERS = [
  ['all', 'Semua', null],
  ['pending', 'Menunggu bayar', ['pending']],
  ['active', 'Diproses', ['paid', 'preparing']],
  ['completed', 'Selesai', ['completed']],
]

export default function MyOrders({ user }) {
  const uid = user?.id
  const [orders, setOrders] = useState(null) // null = memuat
  const [err, setErr] = useState('')
  const [f, setF] = useState('all')

  const load = async () => {
    try { setOrders(await api('/orders/mine')); setErr('') }
    catch (e) { setErr('Riwayat gagal dimuat: ' + e.message); setOrders((o) => o || []) }
  }

  // Status diperbarui otomatis tiap 8 detik. Selama ada pesanan "menunggu bayar", server juga bertanya langsung ke Midtrans
  // (cadangan bila notifikasi Midtrans terlambat).
  const hasPending = (orders || []).some((o) => o.status === 'pending')
  useEffect(() => {
    if (!uid) { setOrders(null); return }
    load()
  }, [uid])
  useEffect(() => {
    if (!uid) return
    let stop = false
    const tick = async () => {
      if (hasPending) { try { await api('/orders/check-payment', { method: 'POST', body: {} }) } catch { /* abaikan */ } }
      if (!stop) load()
    }
    if (hasPending) tick()
    const t = setInterval(tick, 8000)
    return () => { stop = true; clearInterval(t) }
  }, [uid, hasPending])

  if (!user) return <div className="panel"><p className="muted">Masuk untuk melihat riwayat pesanan Anda.</p><AuthForm /></div>
  if (orders === null) return <p className="muted">Memuat pesanan…</p>

  const group = FILTERS.find((x) => x[0] === f)[2]
  const shown = group ? orders.filter((o) => group.includes(o.status)) : orders
  const countOf = (g) => (g ? orders.filter((o) => g.includes(o.status)).length : orders.length)

  return (
    <>
      <div className="fchips" role="group" aria-label="Saring pesanan">
        {FILTERS.map(([k, label, g]) => (
          <button key={k} type="button" className={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => setF(k)}>
            {label} ({countOf(g)})
          </button>
        ))}
      </div>
      {err && <p className="err box" role="alert">{err}</p>}
      {!shown.length && !err && <div className="panel center"><p className="muted">{orders.length ? 'Tidak ada pesanan di kategori ini.' : 'Belum ada pesanan.'}</p></div>}
      {shown.map((o) => (
        <article className="ord" key={o.id}>
          <div className="ord-top">
            <b>Pesanan #{orderCode(o)}</b>
            <span className={`pill ${o.status}`}>{LABEL[o.status] || o.status}</span>
          </div>
          <small>{new Date(o.createdAt).toLocaleString('id-ID')}</small>
          <ul>{o.items.map((i, n) => <li key={n}>{i.qty}× {i.name}{variantText(i.size, i.temp) && <span className="vari"> ({variantText(i.size, i.temp)})</span>}</li>)}</ul>
          <div className="row total"><span>Total</span><i className="dots" /><span>{rp(o.total)}</span></div>
          <small>{o.address ? `Diantar ke: ${o.address}` : 'Ambil di tempat'}</small>
          {o.note && <small>Catatan: {o.note}</small>}
          <p className="hint">{HINT[o.status]}</p>
          {o.status === 'pending' && o.invoiceUrl && <a className="btn" href={o.invoiceUrl}>Bayar sekarang</a>}
        </article>
      ))}
      <button type="button" className="link" onClick={async () => { try { await api('/orders/check-payment', { method: 'POST', body: {} }) } catch { /* abaikan */ } load() }}>Muat ulang</button>
    </>
  )
}
