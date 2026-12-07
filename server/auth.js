import jwt from 'jsonwebtoken'
import { User } from './models.js'

const COOKIE = 'kopda_token'
const MAX_AGE = 30 * 24 * 3600 * 1000 // 30 hari

// Login disimpan sebagai cookie httpOnly (tidak bisa dibaca JavaScript halaman, jadi lebih aman dari pencurian token).
export function startSession(req, res, user) {
  const token = jwt.sign({ uid: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '30d' })
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: MAX_AGE, path: '/' })
}
export const endSession = (res) => res.clearCookie(COOKIE, { path: '/' })

// Mengisi req.user (atau null). Role dibaca ulang dari database tiap permintaan, jadi pencabutan admin langsung berlaku.
export async function loadUser(req, _res, next) {
  req.user = null
  const token = req.cookies?.[COOKIE]
  if (token) {
    try {
      const { uid } = jwt.verify(token, process.env.JWT_SECRET)
      req.user = await User.findById(uid)
    } catch { /* token rusak / kedaluwarsa: dianggap belum login */ }
  }
  next()
}
export const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
export const requireAdmin = (req, res, next) =>
  !req.user ? res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
    : req.user.role !== 'admin' ? res.status(403).json({ error: 'Akun ini bukan admin.' }) : next()

// Paksa masukan jadi string supaya tidak bisa disusupi objek query seperti {"$ne": null}.
export const str = (v) => (typeof v === 'string' ? v : '')

// "+62 812-3456-7890" / "62812..." / "0812..." -> "0812..." ; '' bila bukan nomor HP Indonesia yang valid
export function normalizePhone(v) {
  let n = String(v ?? '').replace(/[^\d+]/g, '').replace(/^\+/, '')
  if (n.startsWith('62')) n = '0' + n.slice(2)
  return /^08\d{8,12}$/.test(n) ? n : ''
}
