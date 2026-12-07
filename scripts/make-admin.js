// Membuat admin baru, menjadikan akun yang ada sebagai admin, atau mengatur ulang kata sandinya.
// Pakai: npm run make-admin -- email@anda.com "kata-sandi-baru"
//   - email belum ada            -> akun admin dibuat (kata sandi wajib)
//   - email sudah ada            -> dijadikan admin; bila kata sandi diisi, kata sandinya diganti
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { User } from '../server/models.js'

const [emailArg, password] = process.argv.slice(2)
const email = (emailArg || '').trim().toLowerCase()
if (!email) { console.log('Pemakaian: npm run make-admin -- email@anda.com "kata-sandi"'); process.exit(1) }
if (password && password.length < 8) { console.log('Kata sandi minimal 8 karakter.'); process.exit(1) }

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
let u = await User.findOne({ email })
if (!u) {
  if (!password) { console.log('Akun belum ada. Sertakan kata sandi untuk membuatnya.'); process.exit(1) }
  u = await User.create({ name: 'Admin', email, role: 'admin', passwordHash: await bcrypt.hash(password, 10) })
  console.log('Admin dibuat:', email)
} else {
  u.role = 'admin'
  if (password) u.passwordHash = await bcrypt.hash(password, 10)
  await u.save()
  console.log('Akun', email, 'sekarang admin.' + (password ? ' Kata sandi diperbarui.' : ''))
}
await mongoose.disconnect()
