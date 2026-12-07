// Mengisi contoh menu kopi. Aman dijalankan ulang: produk dengan nama yang sama dilewati.
// Pakai: npm run seed
import 'dotenv/config'
import mongoose from 'mongoose'
import { Product } from '../server/models.js'

const S = (s, l, xl) => [{ name: 'S', price: s }, { name: 'L', price: l }, { name: 'XL', price: xl }]
const T = (dingin = 0) => [{ name: 'Panas', extra: 0 }, { name: 'Dingin', extra: dingin }]

const menu = [
  // Ada pilihan ukuran + panas/dingin
  { name: 'Kopi Susu Kopda', category: 'Kopi', description: 'Espresso, susu segar, gula aren.', price: 18000, sizes: S(18000, 22000, 26000), temps: T(2000) },
  { name: 'Cappuccino', category: 'Kopi', description: 'Espresso dengan susu berbusa tebal.', price: 20000, sizes: S(20000, 24000, 28000), temps: T(2000) },
  { name: 'Caffe Latte', category: 'Kopi', description: 'Lembut, susunya lebih dominan.', price: 20000, sizes: S(20000, 24000, 28000), temps: T(2000) },
  // Hanya ukuran, tanpa panas/dingin
  { name: 'Matcha Latte', category: 'Non-Kopi', description: 'Matcha Jepang dengan susu.', price: 22000, sizes: S(22000, 26000, 30000), temps: [] },
  // Hanya panas/dingin, tanpa ukuran
  { name: 'Americano', category: 'Kopi', description: 'Espresso ganda dengan air.', price: 16000, sizes: [], temps: T(0) },
  // Tanpa pilihan apa pun
  { name: 'Espresso', category: 'Kopi', description: 'Satu shot, pekat.', price: 14000, sizes: [], temps: [] },
  { name: 'Croissant Butter', category: 'Makanan', description: 'Renyah, dipanggang pagi ini.', price: 15000, sizes: [], temps: [], stock: 12 },
]

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
let n = 0
for (const p of menu) {
  if (await Product.exists({ name: p.name })) continue
  await Product.create(p); n++
}
console.log(`Selesai: ${n} produk contoh ditambahkan (${menu.length - n} sudah ada).`)
await mongoose.disconnect()
