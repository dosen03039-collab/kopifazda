// Mengirim ulang notifikasi ASLI dari Midtrans ke webhook Anda, supaya terlihat balasan persisnya.
//
// Cara:
//  1) Midtrans > Settings > Configuration > See History > baris bertipe HTTP > Details > salin seluruh JSON notifikasinya.
//  2) Simpan ke file, misalnya notif.json (di folder proyek).
//  3) Jalankan:  node scripts/replay-notification.mjs <URL_WEBHOOK> notif.json
import fs from 'node:fs'

const [url, file] = process.argv.slice(2)
if (!url || !file) { console.log('Pemakaian: node scripts/replay-notification.mjs <URL_WEBHOOK> <FILE_JSON>'); process.exit(1) }
const body = fs.readFileSync(file, 'utf8')
try { JSON.parse(body) } catch { console.log('Isi file bukan JSON yang valid. Salin ulang seluruh JSON dari Details.'); process.exit(1) }

const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
const text = await res.text()
console.log('Status HTTP:', res.status)
console.log('Balasan   :', text)
console.log('')
if (res.status === 200 && text === 'ok') console.log('BERHASIL. Cek /admin (status "Sudah dibayar").')
else if (res.status === 200) console.log('Diterima tapi DIABAIKAN (pesanan sudah bukan pending, ID tidak ada, atau nominal berbeda). Lihat log server.')
else if (res.status === 401) console.log('Signature ditolak: MIDTRANS_SERVER_KEY di server tidak sama dengan key akun Midtrans yang mengirim (Sandbox vs Production?).')
else if (res.status === 404) console.log('URL salah. Alamat yang benar berakhiran /api/midtrans/webhook')
else console.log('Hasil tidak biasa. Lihat log server.')
