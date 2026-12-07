import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { Order } from './models.js'
import { changeStatus } from './stock.js'
import { notifyPaid } from './notify.js'

const prod = () => process.env.MIDTRANS_IS_PRODUCTION === 'true'
// MIDTRANS_SNAP_URL / MIDTRANS_API_URL hanya untuk pengujian (mengarah ke server tiruan). Biarkan kosong.
const snapUrl = () => process.env.MIDTRANS_SNAP_URL ||
  (prod() ? 'https://app.midtrans.com/snap/v1/transactions' : 'https://app.sandbox.midtrans.com/snap/v1/transactions')
const apiBase = () => process.env.MIDTRANS_API_URL ||
  (prod() ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com')
const authHeader = () => 'Basic ' + Buffer.from((process.env.MIDTRANS_SERVER_KEY || '') + ':').toString('base64')

export const sha512 = (t) => crypto.createHash('sha512').update(t).digest('hex')

// Server Key hanya dipakai di sini (server), tidak pernah dikirim ke browser.
export async function createSnap(payload) {
  if (!process.env.MIDTRANS_SERVER_KEY) throw new Error('MIDTRANS_SERVER_KEY belum diisi di file .env.')
  const res = await fetch(snapUrl(), {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.redirect_url) throw new Error(data.error_messages?.join(', ') || 'Gagal membuat pembayaran Midtrans.')
  return data
}

export async function fetchStatus(orderId) {
  const r = await fetch(`${apiBase()}/v2/${orderId}/status`, {
    headers: { Accept: 'application/json', Authorization: authHeader() },
    signal: AbortSignal.timeout(8000),
  })
  return r.json().catch(() => null)
}

// Menerapkan hasil transaksi Midtrans ke pesanan. Mengembalikan 'ok' (berubah) atau 'ignored'.
// Pemanggil harus sudah memastikan data asli: webhook memeriksa signature_key, cek-pembayaran bertanya langsung ke Midtrans.
export async function applyNotification(evt) {
  const ts = evt.transaction_status
  const paid = evt.status_code === '200' && (ts === 'settlement' || (ts === 'capture' && evt.fraud_status === 'accept'))
  const status = paid ? 'paid' : ts === 'expire' ? 'expired' : ['cancel', 'deny', 'failure'].includes(ts) ? 'cancelled' : null
  if (!status) { console.log('[midtrans] diabaikan, status belum final:', ts); return 'ignored' }
  if (!mongoose.isValidObjectId(evt.order_id)) { console.log('[midtrans] diabaikan, order_id tidak dikenal:', evt.order_id); return 'ignored' }

  const cur = await Order.findById(evt.order_id)
  if (!cur) { console.log('[midtrans] diabaikan, pesanan tidak ditemukan:', evt.order_id); return 'ignored' }
  if (cur.status !== 'pending') { console.log('[midtrans] diabaikan, status pesanan sudah', cur.status); return 'ignored' }
  if (Math.round(Number(evt.gross_amount)) !== cur.total) {
    console.error('[midtrans] diabaikan, nominal', evt.gross_amount, 'tidak sama dengan total pesanan', cur.total)
    return 'ignored'
  }
  const r = await changeStatus(evt.order_id, status, { onlyFrom: 'pending' })
  if (!r?.changed) return 'ignored'
  console.log('[midtrans] pesanan', evt.order_id, '->', status)
  if (status === 'paid') notifyPaid(r.order).catch((e) => console.error('[notif] error:', e.message))
  return 'ok'
}
