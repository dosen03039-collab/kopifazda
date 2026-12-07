import { Router } from 'express'
import mongoose from 'mongoose'
import { Product, Order, Address, Image } from '../models.js'
import { requireAuth, str, normalizePhone } from '../auth.js'
import { priceFor } from '../pricing.js'
import { reserveStock, releaseStock } from '../stock.js'
import { createSnap, fetchStatus, applyNotification } from '../midtrans.js'
import { itemLabel } from '../notify.js'

const r = Router()
const tracked = (p) => p.stock !== null && p.stock !== undefined

r.get('/config', (_req, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || '' }))

r.get('/products', async (_req, res) => {
  res.json(await Product.find({ isAvailable: true }).sort({ name: 1 }))
})

r.get('/images/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404)
  const img = await Image.findById(req.params.id)
  if (!img) return res.sendStatus(404)
  res.set('Content-Type', img.contentType).set('Cache-Control', 'public, max-age=31536000, immutable').send(img.data)
})

// ---------- Alamat pembeli (maks. 5) ----------
r.get('/addresses', requireAuth, async (req, res) => {
  res.json(await Address.find({ userId: req.user._id }).sort({ isDefault: -1, createdAt: 1 }))
})
r.post('/addresses', requireAuth, async (req, res) => {
  const b = req.body || {}
  const f = (k, n = 100) => str(b[k]).trim().slice(0, n)
  const a = { province: f('province'), city: f('city'), district: f('district'), village: f('village'), postalCode: f('postalCode', 10).replace(/\D/g, ''), street: f('street', 250) }
  if (!a.province || !a.city || !a.district || !a.village) return res.status(400).json({ error: 'Lengkapi provinsi, kota/kabupaten, kecamatan, dan kelurahan/desa.' })
  if (!a.street) return res.status(400).json({ error: 'Isi nama jalan, nomor rumah, dan RT/RW.' })
  const n = await Address.countDocuments({ userId: req.user._id })
  if (n >= 5) return res.status(400).json({ error: 'Maksimal 5 alamat.' })
  const doc = await Address.create({
    userId: req.user._id, label: f('label', 40) || 'Alamat', ...a, isDefault: n === 0,
    address: `${a.street}, ${a.village}, Kec. ${a.district}, ${a.city}, ${a.province}${a.postalCode ? ' ' + a.postalCode : ''}`,
  })
  res.json(doc)
})
r.post('/addresses/:id/default', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404)
  const a = await Address.findOne({ _id: req.params.id, userId: req.user._id })
  if (!a) return res.sendStatus(404)
  await Address.updateMany({ userId: req.user._id, isDefault: true }, { $set: { isDefault: false } })
  a.isDefault = true; await a.save()
  res.json({ ok: true })
})
r.delete('/addresses/:id', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404)
  const a = await Address.findOneAndDelete({ _id: req.params.id, userId: req.user._id })
  if (a?.isDefault) {
    const next = await Address.findOne({ userId: req.user._id }).sort({ createdAt: 1 })
    if (next) { next.isDefault = true; await next.save() }
  }
  res.json({ ok: true })
})

// ---------- Pesanan ----------
// Membuat pesanan dari harga di database (harga dari browser tidak dipercaya), mengurangi stok, lalu membuat pembayaran Midtrans Snap.
r.post('/orders', requireAuth, async (req, res) => {
  let order = null
  let reserved = false
  try {
    const { customer, items } = req.body || {}
    if (!Array.isArray(items) || !items.length || items.length > 50) throw new Error('Keranjang masih kosong.')
    const u = req.user
    if (!normalizePhone(u.phone)) throw new Error('Lengkapi nomor WhatsApp di menu Akun dulu.')

    const ids = items.map((i) => str(i?.product_id)).filter((x) => mongoose.isValidObjectId(x))
    const products = await Product.find({ _id: { $in: ids }, isAvailable: true })
    const perProduct = new Map()
    const lines = items.map((i) => {
      const p = products.find((x) => String(x._id) === str(i?.product_id))
      const qty = Math.floor(Number(i?.qty))
      if (!p || !(qty >= 1) || qty > 100) throw new Error('Ada menu yang sudah tidak tersedia.')
      const size = str(i.size) || null
      const temp = str(i.temp) || null
      const price = priceFor(p, size, temp) // memeriksa pilihan sesuai pengaturan admin
      perProduct.set(String(p._id), (perProduct.get(String(p._id)) || 0) + qty)
      return { productId: p._id, name: p.name, size, temp, price, qty }
    })
    for (const [pid, qty] of perProduct) {
      const p = products.find((x) => String(x._id) === pid)
      if (tracked(p) && qty > p.stock) throw new Error(p.stock <= 0 ? `Stok ${p.name} habis.` : `Stok ${p.name} tinggal ${p.stock}.`)
    }
    const total = lines.reduce((s, l) => s + l.price * l.qty, 0)

    order = await Order.create({
      customerName: u.name, phone: u.phone, userId: u._id, customerEmail: u.email,
      address: str(customer?.address).trim().slice(0, 400) || null,
      note: str(customer?.note).trim().slice(0, 300) || null,
      total, items: lines,
    })
    await reserveStock(order.items)
    reserved = true

    const site = (process.env.SITE_URL || '').trim().replace(/\/+$/, '')
    const snap = await createSnap({
      transaction_details: { order_id: String(order._id), gross_amount: total },
      item_details: lines.map((l, idx) => ({
        id: `${l.productId}-${l.size || 'x'}-${l.temp || 'x'}`.slice(0, 50),
        price: l.price, quantity: l.qty, name: itemLabel(l).slice(0, 50),
      })),
      customer_details: { first_name: u.name.slice(0, 100), email: u.email, phone: u.phone },
      callbacks: { finish: `${site}/thanks` },
      expiry: { unit: 'hours', duration: 24 },
    })
    order.invoiceUrl = snap.redirect_url
    await order.save()
    res.json({ invoice_url: snap.redirect_url })
  } catch (e) {
    console.error('[orders] gagal membuat pesanan:', e.message)
    if (order) { // bersihkan pesanan setengah jadi (stok dikembalikan)
      try { if (reserved) await releaseStock(order.items); await Order.deleteOne({ _id: order._id }) } catch { /* abaikan */ }
    }
    res.status(400).json({ error: e.message })
  }
})

r.get('/orders/mine', requireAuth, async (req, res) => {
  res.json(await Order.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100))
})

// Cadangan bila notifikasi Midtrans terlambat: tanya langsung ke Midtrans untuk pesanan "menunggu bayar" milik pembeli ini.
r.post('/orders/check-payment', requireAuth, async (req, res) => {
  try {
    const q = { userId: req.user._id, status: 'pending', createdAt: { $gte: new Date(Date.now() - 3 * 864e5) } }
    const oid = str(req.body?.order_id)
    if (oid) { if (!mongoose.isValidObjectId(oid)) return res.json({ checked: 0, changed: 0 }); q._id = oid }
    const pending = await Order.find(q).sort({ createdAt: -1 }).limit(10)
    let changed = 0
    for (const o of pending) {
      const st = await fetchStatus(String(o._id))
      // Midtrans membalas status_code "404" bila pembeli belum memilih/menyelesaikan pembayaran.
      if (!st || !st.transaction_status || st.status_code === '404') continue
      if ((await applyNotification(st)) === 'ok') changed++
    }
    res.json({ checked: pending.length, changed })
  } catch (e) {
    console.error('[orders] check-payment gagal:', e.message)
    res.status(500).json({ error: e.message })
  }
})

export default r
