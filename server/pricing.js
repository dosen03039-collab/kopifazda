import { SIZES, TEMPS } from './models.js'

// Harga dasar produk bila ada ukuran = harga ukuran termurah.
export const basePrice = (p) => (p.sizes?.length ? Math.min(...p.sizes.map((s) => s.price)) : p.price)

// Hitung harga satuan dari pilihan pembeli. Melempar Error bila pilihan tidak sesuai pengaturan admin.
// Dipakai server saat membuat pesanan, jadi harga dari browser tidak pernah dipercaya.
export function priceFor(p, size, temp) {
  let unit = p.price
  if (p.sizes?.length) {
    const s = p.sizes.find((x) => x.name === size)
    if (!s) throw new Error(`Pilih ukuran untuk ${p.name}.`)
    unit = s.price
  } else if (size) throw new Error(`${p.name} tidak punya pilihan ukuran.`)
  if (p.temps?.length) {
    const t = p.temps.find((x) => x.name === temp)
    if (!t) throw new Error(`Pilih panas atau dingin untuk ${p.name}.`)
    unit += t.extra || 0
  } else if (temp) throw new Error(`${p.name} tidak punya pilihan panas/dingin.`)
  return unit
}

// Rapikan masukan form admin menjadi data produk yang valid. Melempar Error berisi pesan untuk admin.
export function cleanProduct(b) {
  const name = String(b.name || '').trim()
  if (!name) throw new Error('Nama produk wajib diisi.')
  const int = (v) => Math.round(Number(v))
  const out = {
    name,
    description: String(b.description || '').trim().slice(0, 400),
    category: String(b.category || '').trim().slice(0, 40) || null,
    imageUrl: b.imageUrl ? String(b.imageUrl) : null,
    stock: b.stock === '' || b.stock === null || b.stock === undefined ? null : Math.max(0, int(b.stock) || 0),
    sizes: [], temps: [],
  }
  if (typeof b.isAvailable === 'boolean') out.isAvailable = b.isAvailable

  const sizes = Array.isArray(b.sizes) ? b.sizes : []
  for (const n of SIZES) {                       // urutan tetap S, L, XL
    const s = sizes.find((x) => x && x.name === n)
    if (!s) continue
    const price = int(s.price)
    if (!(price > 0)) throw new Error(`Harga ukuran ${n} harus lebih dari 0.`)
    out.sizes.push({ name: n, price })
  }
  const temps = Array.isArray(b.temps) ? b.temps : []
  for (const n of TEMPS) {
    const t = temps.find((x) => x && x.name === n)
    if (!t) continue
    const extra = int(t.extra || 0)
    if (!(extra >= 0)) throw new Error(`Tambahan harga ${n} tidak boleh negatif.`)
    out.temps.push({ name: n, extra })
  }
  if (out.sizes.length) out.price = Math.min(...out.sizes.map((s) => s.price))
  else {
    out.price = int(b.price)
    if (!(out.price > 0)) throw new Error('Harga harus lebih dari 0.')
  }
  return out
}
