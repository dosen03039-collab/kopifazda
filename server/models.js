import mongoose from 'mongoose'
const { Schema, model } = mongoose

// Pilihan yang boleh diatur admin. Urutan ini juga urutan tampil di toko.
export const SIZES = ['S', 'L', 'XL']
export const TEMPS = ['Panas', 'Dingin']
export const STATUSES = ['pending', 'paid', 'preparing', 'completed', 'expired', 'cancelled']

// Semua dokumen keluar sebagai JSON dengan "id" (bukan _id / __v).
mongoose.plugin((schema) => {
  if (schema.get('toJSON')) return // jangan timpa pengaturan khusus (mis. User, yang menyembunyikan passwordHash)
  schema.set('toJSON', {
    versionKey: false,
    transform: (_doc, ret) => { ret.id = String(ret._id); delete ret._id; return ret },
  })
})

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, default: '' },
  passwordHash: { type: String, default: null }, // null = akun yang hanya masuk lewat Google
  googleId: { type: String, default: null },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
}, { timestamps: true })
// Khusus user: jangan pernah mengirim passwordHash ke browser.
userSchema.set('toJSON', {
  versionKey: false,
  transform: (_d, r) => ({ id: String(r._id), name: r.name, email: r.email, phone: r.phone || '', role: r.role }),
})
export const User = model('User', userSchema)

// ---- Produk kopi ----
// sizes : kosong = kopi ini TIDAK punya pilihan ukuran. Bila ada, tiap ukuran punya harga sendiri.
// temps : kosong = TIDAK punya pilihan panas/dingin. Bila ada, tiap pilihan punya harga tambahan (boleh 0).
// price : harga dasar. Bila ada ukuran, nilainya = harga ukuran termurah (dipakai untuk "mulai dari").
// stock : null = tidak dilacak; angka = sisa cup.
const productSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: '', maxlength: 400 },
  category: { type: String, default: null, trim: true, maxlength: 40 },
  imageUrl: { type: String, default: null },
  isAvailable: { type: Boolean, default: true },
  price: { type: Number, required: true, min: 1 },
  sizes: { type: [new Schema({ name: { type: String, enum: SIZES }, price: { type: Number, min: 1 } }, { _id: false })], default: [] },
  temps: { type: [new Schema({ name: { type: String, enum: TEMPS }, extra: { type: Number, min: 0, default: 0 } }, { _id: false })], default: [] },
  stock: { type: Number, default: null, min: 0 },
}, { timestamps: true })
export const Product = model('Product', productSchema)

const itemSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
  name: { type: String, required: true },
  size: { type: String, default: null },
  temp: { type: String, default: null },
  price: { type: Number, required: true }, // harga satuan final (sudah termasuk ukuran + suhu)
  qty: { type: Number, required: true, min: 1 },
}, { _id: false })

const orderSchema = new Schema({
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  customerEmail: { type: String, default: '' },
  address: { type: String, default: null },
  note: { type: String, default: null },
  total: { type: Number, required: true },
  status: { type: String, enum: STATUSES, default: 'pending', index: true },
  invoiceUrl: { type: String, default: null },
  completedAt: { type: Date, default: null },
  items: { type: [itemSchema], default: [] },
}, { timestamps: true })
orderSchema.index({ createdAt: -1 })
export const Order = model('Order', orderSchema)

const addressSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, default: 'Rumah', maxlength: 40 },
  province: { type: String, default: '' },
  city: { type: String, default: '' },      // kota / kabupaten
  district: { type: String, default: '' },  // kecamatan
  village: { type: String, default: '' },   // kelurahan / desa
  postalCode: { type: String, default: '' },
  street: { type: String, default: '' },    // jalan, nomor, RT/RW
  address: { type: String, required: true, maxlength: 600 }, // gabungan semua kolom di atas (dipakai di pesanan)
  isDefault: { type: Boolean, default: false },
}, { timestamps: true })
export const Address = model('Address', addressSchema)

// Foto menu disimpan di MongoDB (sudah dikecilkan di browser), jadi tidak butuh layanan penyimpanan lain.
const imageSchema = new Schema({
  data: { type: Buffer, required: true },
  contentType: { type: String, required: true },
}, { timestamps: true })
export const Image = model('Image', imageSchema)
