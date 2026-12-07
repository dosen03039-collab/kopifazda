import { Router } from 'express'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import { OAuth2Client } from 'google-auth-library'
import { User } from '../models.js'
import { startSession, endSession, requireAuth, str, normalizePhone } from '../auth.js'

const r = Router()
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' },
})
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

r.get('/me', (req, res) => res.json({ user: req.user ? req.user.toJSON() : null }))

r.post('/signup', limiter, async (req, res) => {
  try {
    const name = str(req.body?.name).trim()
    const email = str(req.body?.email).trim().toLowerCase()
    const password = str(req.body?.password)
    const phone = normalizePhone(str(req.body?.phone))
    if (!name || !email || !password) throw new Error('Lengkapi semua kolom.')
    if (!EMAIL.test(email)) throw new Error('Format email tidak valid.')
    if (!phone) throw new Error('Nomor WhatsApp tidak valid. Contoh: 081234567890')
    if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.')
    if (await User.exists({ email })) throw new Error('Email ini sudah terdaftar. Silakan masuk.')
    const user = await User.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 10) })
    startSession(req, res, user)
    res.json({ user: user.toJSON() })
  } catch (e) { res.status(400).json({ error: e.message }) }
})

r.post('/login', limiter, async (req, res) => {
  const email = str(req.body?.email).trim().toLowerCase()
  const password = str(req.body?.password)
  const user = email ? await User.findOne({ email }) : null
  if (user && !user.passwordHash)
    return res.status(400).json({ error: 'Akun ini terdaftar lewat Google. Pakai tombol "Lanjutkan dengan Google".' })
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    return res.status(400).json({ error: 'Email atau kata sandi salah.' })
  startSession(req, res, user)
  res.json({ user: user.toJSON() })
})

// Login Google: browser mengirim ID token dari Google Identity Services, server memverifikasinya ke Google.
r.post('/google', limiter, async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID
    if (!clientId) throw new Error('Login Google belum diaktifkan.')
    const ticket = await new OAuth2Client(clientId).verifyIdToken({ idToken: str(req.body?.credential), audience: clientId })
    const p = ticket.getPayload()
    if (!p?.email || !p.email_verified) throw new Error('Email Google belum terverifikasi.')
    const email = p.email.toLowerCase()
    let user = await User.findOne({ email })
    if (!user) user = await User.create({ name: p.name || email.split('@')[0], email, googleId: p.sub })
    else if (!user.googleId) { user.googleId = p.sub; await user.save() }
    startSession(req, res, user)
    res.json({ user: user.toJSON() })
  } catch (e) {
    console.error('[auth] google gagal:', e.message)
    res.status(400).json({ error: 'Login Google gagal. Coba lagi.' })
  }
})

r.post('/logout', (_req, res) => { endSession(res); res.json({ ok: true }) })

// Untuk akun Google yang belum punya nomor WhatsApp. Sekali tersimpan, tidak bisa diubah (sama seperti toko sebelumnya).
r.post('/phone', requireAuth, async (req, res) => {
  const phone = normalizePhone(str(req.body?.phone))
  if (!phone) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid. Contoh: 081234567890' })
  if (req.user.phone) return res.status(400).json({ error: 'Nomor sudah tersimpan dan tidak bisa diubah.' })
  req.user.phone = phone
  await req.user.save()
  res.json({ user: req.user.toJSON() })
})

export default r
