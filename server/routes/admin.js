import { Router } from 'express'
import express from 'express'
import mongoose from 'mongoose'
import { Product, Order, Image, STATUSES } from '../models.js'
import { cleanProduct } from '../pricing.js'
import { changeStatus } from '../stock.js'

const r = Router()
const bad = (res, e, code = 400) => res.status(code).json({ error: e.message || String(e) })
const okId = (req, res, next) => (mongoose.isValidObjectId(req.params.id) ? next() : res.sendStatus(404))

// ---------- Foto menu ----------
// Browser mengirim JPEG yang sudah dikecilkan (maks. ~900px). Isi file diperiksa lewat byte awal, bukan nama file.
const sniff = (b) =>
  b.length > 12 && b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
    : b.length > 12 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png'
      : b.length > 12 && b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : null

r.post('/images', express.raw({ type: 'image/*', limit: '1mb' }), async (req, res) => {
  const buf = req.body
  const type = Buffer.isBuffer(buf) ? sniff(buf) : null
  if (!type) return bad(res, new Error('File bukan gambar JPEG/PNG/WEBP yang valid.'))
  const img = await Image.create({ data: buf, contentType: type })
  res.json({ url: `/api/images/${img._id}` })
})
async function dropImage(url) {
  const m = /^\/api\/images\/([a-f\d]{24})$/.exec(url || '')
  if (m && !(await Product.exists({ imageUrl: url }))) await Image.deleteOne({ _id: m[1] })
}

// ---------- Produk ----------
r.get('/products', async (_req, res) => res.json(await Product.find().sort({ name: 1 })))

r.post('/products', async (req, res) => {
  try { res.json(await Product.create(cleanProduct(req.body || {}))) } catch (e) { bad(res, e) }
})

r.put('/products/:id', okId, async (req, res) => {
  try {
    const old = await Product.findById(req.params.id)
    if (!old) return res.sendStatus(404)
    const data = cleanProduct(req.body || {})
    if (data.isAvailable === undefined) data.isAvailable = old.isAvailable
    const p = await Product.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true })
    if (old.imageUrl && old.imageUrl !== p.imageUrl) await dropImage(old.imageUrl)
    res.json(p)
  } catch (e) { bad(res, e) }
})

r.patch('/products/:id/available', okId, async (req, res) => {
  const p = await Product.findByIdAndUpdate(req.params.id, { $set: { isAvailable: !!req.body?.isAvailable } }, { new: true })
  p ? res.json(p) : res.sendStatus(404)
})

r.delete('/products/:id', okId, async (req, res) => {
  const p = await Product.findByIdAndDelete(req.params.id)
  if (p?.imageUrl) await dropImage(p.imageUrl)
  res.json({ ok: true }) // riwayat pesanan tetap utuh: nama dan harga sudah tersalin di tiap item pesanan
})

// Tambah / kurangi stok. Hanya untuk produk yang stoknya dilacak; bila belum dilacak, mulai dari 0.
r.post('/products/:id/stock', okId, async (req, res) => {
  const delta = Math.round(Number(req.body?.delta))
  if (!Number.isFinite(delta) || delta === 0) return bad(res, new Error('Jumlah tidak valid.'))
  const p = await Product.findById(req.params.id)
  if (!p) return res.sendStatus(404)
  if (p.stock == null) await Product.updateOne({ _id: p._id, stock: null }, { $set: { stock: Math.max(0, delta) } })
  else if (delta > 0) await Product.updateOne({ _id: p._id }, { $inc: { stock: delta } })
  else { // mengurangi: tidak boleh di bawah 0
    const a = await Product.updateOne({ _id: p._id, stock: { $gte: -delta } }, { $inc: { stock: delta } })
    if (!a.modifiedCount) await Product.updateOne({ _id: p._id, stock: { $lt: -delta } }, { $set: { stock: 0 } })
  }
  res.json(await Product.findById(p._id))
})

// ---------- Pesanan ----------
// scope: active = belum selesai, history = selesai, all = semuanya (untuk ringkasan)
r.get('/orders', async (req, res) => {
  const scope = req.query.scope
  const q = scope === 'history' ? { status: 'completed' } : scope === 'all' ? {} : { status: { $ne: 'completed' } }
  const sort = scope === 'history' ? { completedAt: -1, createdAt: -1 } : { createdAt: -1 }
  res.json(await Order.find(q).sort(sort).limit(500))
})

r.patch('/orders/:id/status', okId, async (req, res) => {
  const status = String(req.body?.status || '')
  if (!STATUSES.includes(status)) return bad(res, new Error('Status tidak valid.'))
  try {
    const r2 = await changeStatus(req.params.id, status)
    r2 ? res.json(r2.order) : res.sendStatus(404)
  } catch (e) { bad(res, e, 409) }
})

export default r
