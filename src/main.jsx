import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { api } from './lib/api'
import Shop from './Shop.jsx'
import Admin from './Admin.jsx'
import './styles.css'

// Midtrans menambahkan ?transaction_status=... saat mengembalikan pembeli ke halaman ini.
const ThanksView = () => {
  const st = new URLSearchParams(window.location.search).get('transaction_status')
  const waiting = st === 'pending'
  return (
    <main className="narrow">
      <h1>{waiting ? 'Menunggu pembayaran' : 'Terima kasih!'}</h1>
      <p>
        {waiting
          ? 'Pesanan Anda sudah tercatat. Selesaikan pembayaran sesuai petunjuk yang tampil di Midtrans. Pesanan diproses setelah pembayaran kami terima.'
          : 'Pembayaran Anda sedang kami konfirmasi. Pesanan akan segera disiapkan.'}
      </p>
      <Link className="btn" to="/">Pesan lagi</Link>
    </main>
  )
}

function Thanks() {
  useEffect(() => {
    document.body.classList.add('shop')
    return () => document.body.classList.remove('shop')
  }, [])
  useEffect(() => {
    try { sessionStorage.removeItem('afterCheckout') } catch { /* abaikan */ } // sudah sampai di sini: tidak perlu dibawa ke menu Pesanan lagi
    ;(async () => {
      try {
        const { user } = await api('/auth/me')
        if (!user) return
        const oid = new URLSearchParams(window.location.search).get('order_id')
        try { await api('/orders/check-payment', { method: 'POST', body: oid ? { order_id: oid } : {} }) } catch { /* abaikan */ }
        try { localStorage.removeItem('cart:' + user.id) } catch { /* abaikan */ }
      } catch { /* abaikan */ }
    })()
  }, [])
  return <ThanksView />
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Shop />} />
      <Route path="/thanks/*" element={<Thanks />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={<Shop />} />
    </Routes>
  </BrowserRouter>
)
