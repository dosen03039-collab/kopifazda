import 'dotenv/config'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { User } from './models.js'
import { loadUser, requireAdmin } from './auth.js'
import authRoutes from './routes/auth.js'
import shopRoutes from './routes/shop.js'
import adminRoutes from './routes/admin.js'
import midtransRoutes from './routes/midtrans.js'
import wilayahRoutes from './routes/wilayah.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(here, '..', 'dist')

for (const k of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[k]) { console.error(`\n[!] ${k} belum diisi. Salin .env.example menjadi .env lalu isi nilainya.\n`); process.exit(1) }
}
if (process.env.JWT_SECRET.length < 16) { console.error('\n[!] JWT_SECRET terlalu pendek (min. 16 karakter).\n'); process.exit(1) }

const app = express()
app.set('trust proxy', 1) // di belakang proxy hosting (Render/Railway/Nginx) agar HTTPS dan IP pengunjung terbaca benar
app.use(helmet({
  contentSecurityPolicy: false,                                   // halaman memuat font Google dan skrip Google Sign-In
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // diperlukan popup Google Sign-In
}))
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.use('/api', loadUser)

app.use('/api/auth', authRoutes)
app.use('/api/midtrans', midtransRoutes)
app.use('/api/wilayah', wilayahRoutes)
app.use('/api/admin', requireAdmin, adminRoutes)
app.use('/api', shopRoutes)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Alamat API tidak ditemukan.' }))

// Menyajikan hasil `npm run build` (satu server untuk tampilan + API).
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }))
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[server] error:', err.message)
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? err.message : 'Terjadi kesalahan di server.' })
})

// Akun admin pertama dibuat dari ADMIN_EMAIL / ADMIN_PASSWORD di .env. Bila email itu sudah ada, akunnya dijadikan admin.
async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || ''
  if (!email) return
  const u = await User.findOne({ email })
  if (u) {
    if (u.role !== 'admin') { u.role = 'admin'; await u.save(); console.log('[admin] akun', email, 'dijadikan admin') }
    return
  }
  if (password.length < 8) return console.error('[admin] ADMIN_PASSWORD minimal 8 karakter, akun admin belum dibuat.')
  await User.create({ name: 'Admin', email, role: 'admin', passwordHash: await bcrypt.hash(password, 10) })
  console.log('[admin] akun admin dibuat:', email)
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
} catch (e) {
  console.error('\n[!] Gagal terhubung ke MongoDB:', e.message)
  console.error('    Cek MONGODB_URI (password, nama database) dan Atlas > Network Access (izinkan IP Anda atau 0.0.0.0/0).\n')
  process.exit(1)
}
console.log('[db] terhubung ke MongoDB')
await ensureAdmin()

const port = Number(process.env.PORT) || 3000
app.listen(port, () => console.log(`[server] berjalan di http://localhost:${port}`))
