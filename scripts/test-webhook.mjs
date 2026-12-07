// Uji webhook TANPA menunggu Midtrans. Hanya untuk pesanan uji di Sandbox:
// pesanan ditandai "sudah dibayar" dan notifikasi Telegram/WhatsApp ikut terkirim (bila diaktifkan).
//
// Pakai:
//   node scripts/test-webhook.mjs <URL_WEBHOOK> <ID_PESANAN_LENGKAP> <TOTAL> <SERVER_KEY>
// Contoh:
//   node scripts/test-webhook.mjs https://kopda.onrender.com/api/midtrans/webhook 66a1...24hex 38000 SB-Mid-server-xxxx
//
// ID_PESANAN dan TOTAL: Atlas > Browse Collections > orders (pilih pesanan yang masih "pending"; ID = _id).
import { createHash } from 'node:crypto'

const [url, orderId, total, key] = process.argv.slice(2)
if (!url || !orderId || !total || !key) {
  console.log('Pemakaian: node scripts/test-webhook.mjs <URL_WEBHOOK> <ID_PESANAN> <TOTAL> <SERVER_KEY>')
  process.exit(1)
}
const status_code = '200'
const gross_amount = Number(total).toFixed(2)
const signature_key = createHash('sha512').update(orderId + status_code + gross_amount + key).digest('hex')
const body = { order_id: orderId, status_code, gross_amount, transaction_status: 'settlement', fraud_status: 'accept', payment_type: 'qris', signature_key }

const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const text = await res.text()
console.log('Status HTTP:', res.status)
console.log('Balasan   :', text)
console.log('')
if (res.status === 200 && text === 'ok') console.log('BERHASIL. Cek /admin (status "Sudah dibayar") dan Telegram.')
else if (res.status === 200) console.log('Diterima tapi DIABAIKAN (pesanan sudah bukan pending, ID salah, atau nominal berbeda). Lihat log server.')
else if (res.status === 401) console.log('Signature ditolak: MIDTRANS_SERVER_KEY di server berbeda dengan key yang Anda ketik di sini.')
else if (res.status === 404) console.log('URL salah. Alamat yang benar berakhiran /api/midtrans/webhook')
else console.log('Hasil tidak biasa. Lihat log server.')
