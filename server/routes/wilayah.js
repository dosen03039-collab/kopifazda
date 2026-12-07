import { Router } from 'express'

// Data wilayah Indonesia untuk dropdown alamat: provinsi -> kota/kabupaten -> kecamatan -> kelurahan/desa.
// Sumber: API publik gratis emsifa/api-wilayah-indonesia. Server menyimpan hasilnya di memori (cache 7 hari),
// jadi hanya permintaan pertama yang menghubungi sumber. Ganti sumber lewat WILAYAH_API_URL bila perlu.
const r = Router()
const base = () => (process.env.WILAYAH_API_URL || 'https://emsifa.github.io/api-wilayah-indonesia/api').replace(/\/+$/, '')
const TTL = 7 * 24 * 3600 * 1000
const cache = new Map()

// "KABUPATEN BOGOR" -> "Kabupaten Bogor"; singkatan tertentu tetap kapital (DKI, DI, RI)
const KEEP = new Set(['DKI', 'DI', 'RI'])
const title = (s) => String(s).toLowerCase().split(/(\s+|\/|-)/).map((w) => {
  if (KEEP.has(w.toUpperCase())) return w.toUpperCase()
  return w ? w[0].toUpperCase() + w.slice(1) : w
}).join('')

async function load(path) {
  const hit = cache.get(path)
  if (hit && Date.now() - hit.at < TTL) return hit.data
  const res = await fetch(`${base()}/${path}.json`, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error('Sumber data wilayah membalas ' + res.status)
  const raw = await res.json()
  if (!Array.isArray(raw)) throw new Error('Format data wilayah tidak dikenal')
  const data = raw.map((x) => ({ id: String(x.id), name: title(x.name) }))
  cache.set(path, { at: Date.now(), data })
  return data
}

const KINDS = { regencies: 'regencies', districts: 'districts', villages: 'villages' }
const send = (res, p) => p
  .then((d) => res.set('Cache-Control', 'public, max-age=86400').json(d))
  .catch((e) => { console.error('[wilayah]', e.message); res.status(502).json({ error: 'Data wilayah belum bisa dimuat.' }) })

r.get('/provinces', (_req, res) => send(res, load('provinces')))
r.get('/:kind/:id', (req, res) => {
  const kind = KINDS[req.params.kind]
  if (!kind || !/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
  send(res, load(`${kind}/${req.params.id}`))
})

export default r
