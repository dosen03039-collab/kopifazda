import { Router } from 'express'
import { applyNotification, sha512 } from '../midtrans.js'

const r = Router()

// Cek cepat lewat browser: buka alamat ini. Hanya menampilkan APAKAH pengaturan terisi, bukan isinya.
r.get('/webhook', (_req, res) => {
  const v = (k) => process.env[k] || ''
  const key = v('MIDTRANS_SERVER_KEY')
  const jenis = key.startsWith('SB-') ? 'SANDBOX' : key ? 'PRODUCTION' : ''
  res.type('text/plain').send([
    'midtrans-webhook aktif',
    `MIDTRANS_SERVER_KEY : ${key ? 'terisi (' + jenis + ')' : 'KOSONG'}`,
    `MIDTRANS_IS_PRODUCTION : ${v('MIDTRANS_IS_PRODUCTION') || 'KOSONG'}`,
    `SITE_URL : ${v('SITE_URL') || 'KOSONG'}`,
    `TELEGRAM_BOT_TOKEN : ${v('TELEGRAM_BOT_TOKEN') ? 'terisi' : 'KOSONG'}`,
    `TELEGRAM_CHAT_ID : ${v('TELEGRAM_CHAT_ID') ? 'terisi' : 'KOSONG'}`,
    `FONNTE_TOKEN : ${v('FONNTE_TOKEN') ? 'terisi' : 'KOSONG'}`,
  ].join('\n'))
})

// Notifikasi HTTP dari Midtrans. Tiap permintaan diverifikasi lewat signature_key = SHA512(order_id + status_code + gross_amount + ServerKey).
r.post('/webhook', async (req, res) => {
  try {
    const evt = req.body || {}
    console.log('[midtrans] notifikasi masuk:', evt.order_id, evt.transaction_status, 'status_code', evt.status_code, 'jumlah', evt.gross_amount)
    const key = process.env.MIDTRANS_SERVER_KEY
    if (!key) { console.error('[midtrans] MIDTRANS_SERVER_KEY belum diisi'); return res.status(500).send('Server misconfigured') }
    const expected = sha512(`${evt.order_id}${evt.status_code}${evt.gross_amount}${key}`)
    if (!evt.signature_key || evt.signature_key !== expected) {
      console.error('[midtrans] signature tidak cocok. Server Key berbeda dengan akun Midtrans yang mengirim (Sandbox vs Production?)')
      return res.status(401).send('Unauthorized')
    }
    res.send(await applyNotification(evt))
  } catch (e) {
    console.error('[midtrans] webhook error:', e.message)
    res.status(500).send('error')
  }
})

export default r
