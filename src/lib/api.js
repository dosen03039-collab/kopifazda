import { useEffect, useSyncExternalStore } from 'react'

export const rp = (n) => 'Rp' + Number(n).toLocaleString('id-ID')

// Semua permintaan ke server lewat sini. Login memakai cookie (dikirim otomatis), jadi tidak ada token di JavaScript.
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  // Balasan HTML berarti permintaan /api tidak sampai ke server Node (mis. situs hanya di hosting statis seperti Netlify).
  if ((res.headers.get('content-type') || '').includes('text/html')) {
    const e = new Error('Server toko belum terhubung. Aplikasi ini butuh server Node.js + MongoDB, tidak cukup hosting statis seperti Netlify. Lihat INSTALASI.md bagian "Netlify".')
    e.status = res.status
    throw e
  }
  let data = null
  try { data = await res.json() } catch { /* balasan kosong */ }
  if (!res.ok) {
    const e = new Error(data?.error || 'Terjadi kesalahan. Coba lagi.')
    e.status = res.status
    throw e
  }
  return data
}

// Unggah foto (sudah dikecilkan) lalu kembalikan alamat gambarnya.
export async function uploadImage(blob) {
  const res = await fetch('/api/admin/images', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Foto gagal diunggah.')
  return data.url
}

// ---- Sesi login (dibagi ke semua komponen) ----
let state = { user: null, ready: false }
const subs = new Set()
const set = (s) => { state = s; subs.forEach((f) => f()) }
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }

export async function refreshSession() {
  try { set({ user: (await api('/auth/me')).user, ready: true }) } catch { set({ user: null, ready: true }) }
}
export const setUser = (user) => set({ user, ready: true })
export async function logout() { try { await api('/auth/logout', { method: 'POST' }) } catch { /* abaikan */ } setUser(null) }

let started = false
export function useSession() {
  useEffect(() => { if (!started) { started = true; refreshSession() } }, [])
  return useSyncExternalStore(subscribe, () => state)
}

// ---- Pilihan ukuran & suhu ----
export const hasOptions = (p) => (p.sizes?.length || 0) + (p.temps?.length || 0) > 0
// Harga satuan untuk tampilan. Server menghitung ulang sendiri saat memesan.
export function unitPrice(p, size, temp) {
  const base = p.sizes?.length ? (p.sizes.find((s) => s.name === size)?.price ?? p.price) : p.price
  return base + (p.temps?.length ? (p.temps.find((t) => t.name === temp)?.extra || 0) : 0)
}
// Pilihan masih sesuai pengaturan admin saat ini?
export const validChoice = (p, size, temp) =>
  (p.sizes?.length ? p.sizes.some((s) => s.name === size) : !size) &&
  (p.temps?.length ? p.temps.some((t) => t.name === temp) : !temp)
export const variantText = (size, temp) => [size, temp].filter(Boolean).join(' · ')
export const orderCode = (o) => String(o.id).slice(-8).toUpperCase()

// Pelacakan stok: null = tidak dilacak
export const tracked = (p) => p.stock !== null && p.stock !== undefined
