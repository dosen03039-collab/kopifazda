import { Order, Product } from './models.js'

const CLOSED = ['expired', 'cancelled']

// Kurangi stok (hanya produk yang stoknya dilacak). Atomik per produk: dua pembeli tidak bisa mengambil stok yang sama.
// Bila salah satu produk kurang, semua yang sudah dikurangi dikembalikan lalu Error dilempar.
export async function reserveStock(items) {
  const need = new Map()
  for (const i of items) {
    if (!i.productId) continue
    const k = String(i.productId)
    need.set(k, { qty: (need.get(k)?.qty || 0) + i.qty, name: i.name })
  }
  const done = []
  try {
    for (const [pid, { qty, name }] of need) {
      const r = await Product.updateOne({ _id: pid, stock: { $gte: qty } }, { $inc: { stock: -qty } })
      if (r.modifiedCount === 1) { done.push([pid, qty]); continue }
      const p = await Product.findById(pid).select('stock')
      if (p && p.stock !== null && p.stock !== undefined) throw new Error(`Stok ${name} tidak cukup.`)
      // stok tidak dilacak (null) atau produk sudah dihapus: lanjut
    }
  } catch (e) {
    await releaseStock(done.map(([productId, qty]) => ({ productId, qty })))
    throw e
  }
}

export async function releaseStock(items) {
  for (const i of items) {
    if (!i.productId) continue
    await Product.updateOne({ _id: i.productId, stock: { $ne: null } }, { $inc: { stock: i.qty } })
  }
}

// Satu-satunya pintu untuk mengubah status pesanan (webhook, cek pembayaran, dan admin).
// - Stok dikembalikan otomatis saat pesanan menjadi kedaluwarsa/dibatalkan, dan dikurangi lagi bila dihidupkan kembali.
// - Perubahan dijaga atomik dengan status lama, jadi notifikasi ganda tidak diproses dua kali.
// - onlyFrom: hanya ubah bila status sekarang sama dengan nilai ini.
export async function changeStatus(id, status, { onlyFrom } = {}) {
  const order = await Order.findById(id)
  if (!order) return null
  const prev = order.status
  if (prev === status || (onlyFrom && prev !== onlyFrom)) return { order, prev, changed: false }
  const wasClosed = CLOSED.includes(prev)
  const willClose = CLOSED.includes(status)

  if (wasClosed && !willClose) await reserveStock(order.items) // melempar Error bila stok sudah tidak cukup
  const upd = await Order.findOneAndUpdate(
    { _id: id, status: prev },
    { $set: { status, completedAt: status === 'completed' ? new Date() : null } },
    { new: true })
  if (!upd) {
    if (wasClosed && !willClose) await releaseStock(order.items) // kalah balapan: batalkan pengurangan tadi
    return { order: await Order.findById(id), prev, changed: false }
  }
  if (!wasClosed && willClose) await releaseStock(order.items)
  return { order: upd, prev, changed: true }
}
