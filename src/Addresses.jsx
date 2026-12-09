import { useEffect, useState } from 'react'
import { api } from './lib/api'
import Combo from './Combo.jsx'

// Daftar wilayah dimuat dari server (yang menyimpannya di cache). Tiap daftar dimuat sekali per sesi halaman.
const memo = new Map()
function useWilayah(path) {
  const [st, setSt] = useState({ list: [], loading: !!path, error: false })
  useEffect(() => {
    if (!path) return setSt({ list: [], loading: false, error: false })
    if (memo.has(path)) return setSt({ list: memo.get(path), loading: false, error: false })
    let dead = false
    setSt({ list: [], loading: true, error: false })
    api('/wilayah/' + path)
      .then((list) => { memo.set(path, list); if (!dead) setSt({ list, loading: false, error: false }) })
      .catch(() => { if (!dead) setSt({ list: [], loading: false, error: true }) })
    return () => { dead = true }
  }, [path])
  return st
}

const ICON = {
  pin: <><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />,
}
const Ic = ({ n }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICON[n]}</svg>
// Baris wilayah di bawah nama jalan: Kelurahan, Kec. X, Kota, Provinsi 40135
const regionLine = (a) => [a.village, a.district && `Kec. ${a.district}`, a.city, a.province].filter(Boolean).join(', ') + (a.postalCode ? ` ${a.postalCode}` : '')

const BLANK = { label: 'Rumah', street: '', postalCode: '' }

// Buku alamat pembeli (menu Akun). Alamat dipilih saat memesan dengan "Antar ke alamat".
export default function Addresses({ addresses, reload }) {
  const [form, setForm] = useState(BLANK)
  const [prov, setProv] = useState(null)
  const [city, setCity] = useState(null)
  const [dist, setDist] = useState(null)
  const [vill, setVill] = useState(null)
  const [manual, setManual] = useState({ province: '', city: '', district: '', village: '' }) // cadangan bila data wilayah gagal dimuat
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const provs = useWilayah(open ? 'provinces' : null)
  const cities = useWilayah(prov ? `regencies/${prov.id}` : null)
  const dists = useWilayah(city ? `districts/${city.id}` : null)
  const vills = useWilayah(dist ? `villages/${dist.id}` : null)
  const typeIn = provs.error // sumber data wilayah tidak terjangkau: isi manual

  const reset = () => { setForm(BLANK); setProv(null); setCity(null); setDist(null); setVill(null); setManual({ province: '', city: '', district: '', village: '' }); setOpen(false); setErr('') }

  async function add(e) {
    e.preventDefault()
    if (addresses.length >= 5) return setErr('Maksimal 5 alamat.')
    const loc = typeIn ? manual : { province: prov?.name, city: city?.name, district: dist?.name, village: vill?.name }
    if (!loc.province || !loc.city || !loc.district || !loc.village) return setErr('Lengkapi provinsi, kota/kabupaten, kecamatan, dan kelurahan/desa.')
    setBusy(true); setErr('')
    try {
      await api('/addresses', { method: 'POST', body: { label: form.label.trim() || 'Alamat', ...loc, street: form.street.trim(), postalCode: form.postalCode } })
      reset(); reload()
    } catch (e2) { setErr('Gagal menyimpan alamat: ' + e2.message) }
    setBusy(false)
  }
  async function makeDefault(id) {
    try { await api(`/addresses/${id}/default`, { method: 'POST' }) } catch (e) { setErr(e.message) }
    reload()
  }
  async function remove(a) {
    if (!confirm(`Hapus alamat "${a.label}"?`)) return
    try { await api(`/addresses/${a.id}`, { method: 'DELETE' }) } catch (e) { return setErr(e.message) }
    reload()
  }

  return (
    <div className="panel">
      <h2 className="h2s">Alamat saya</h2>
      {!addresses.length && !open && <p className="muted">Belum ada alamat. Simpan alamat agar tinggal memilihnya saat memesan.</p>}
      <div className="alist">
        {addresses.map((a) => (
          <article className={'ac' + (a.isDefault ? ' def' : '')} key={a.id}>
            <span className="ac-ico" aria-hidden><Ic n={a.isDefault ? 'star' : 'pin'} /></span>
            <div className="ac-body">
              <div className="ac-title">
                <b>{a.label}</b>
                {a.isDefault && <span className="ac-main"><Ic n="star" />Utama</span>}
              </div>
              {a.street ? (
                <>
                  <span className="ac-street">{a.street}</span>
                  <span className="ac-region">{regionLine(a)}</span>
                </>
              ) : <span className="ac-street">{a.address}</span>}
              <div className="ac-act">
                {!a.isDefault && (
                  <button type="button" className="chipbtn set" aria-label={`Jadikan alamat ${a.label} sebagai alamat utama`} onClick={() => makeDefault(a.id)}>
                    <Ic n="star" />Jadikan utama
                  </button>
                )}
                <button type="button" className="chipbtn del" aria-label={`Hapus alamat ${a.label}`} onClick={() => remove(a)}>
                  <Ic n="trash" />Hapus
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {open ? (
        <form className="stack" onSubmit={add}>
          <input placeholder="Nama alamat, mis. Rumah atau Kantor" aria-label="Nama alamat" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          {typeIn ? (
            <>
              <small className="muted">Daftar wilayah belum bisa dimuat. Ketik manual saja.</small>
              {[['province', 'Provinsi'], ['city', 'Kota / Kabupaten'], ['district', 'Kecamatan'], ['village', 'Kelurahan / Desa']].map(([k, l]) => (
                <input key={k} required placeholder={l} aria-label={l} value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} />
              ))}
            </>
          ) : (
            <>
              <Combo label="Provinsi" placeholder="Ketik atau pilih provinsi" options={provs.list} loading={provs.loading} value={prov}
                onPick={(o) => { setProv(o); setCity(null); setDist(null); setVill(null) }} />
              <Combo label="Kota / Kabupaten" placeholder={prov ? 'Ketik atau pilih kota/kabupaten' : 'Pilih provinsi dulu'} options={cities.list} loading={cities.loading} disabled={!prov} value={city}
                onPick={(o) => { setCity(o); setDist(null); setVill(null) }} />
              <Combo label="Kecamatan" placeholder={city ? 'Ketik atau pilih kecamatan' : 'Pilih kota/kabupaten dulu'} options={dists.list} loading={dists.loading} disabled={!city} value={dist}
                onPick={(o) => { setDist(o); setVill(null) }} />
              <Combo label="Kelurahan / Desa" placeholder={dist ? 'Ketik atau pilih kelurahan/desa' : 'Pilih kecamatan dulu'} options={vills.list} loading={vills.loading} disabled={!dist} value={vill}
                onPick={setVill} />
              {(cities.error || dists.error || vills.error) && <small className="err">Daftar wilayah gagal dimuat. Tutup form lalu coba lagi.</small>}
            </>
          )}
          <input inputMode="numeric" maxLength={5} placeholder="Kode pos (opsional)" aria-label="Kode pos" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value.replace(/\D/g, '') })} />
          <textarea required rows="3" placeholder="Nama jalan, nomor rumah, RT/RW, patokan" aria-label="Alamat jalan" value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} />
          <button className="btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan alamat'}</button>
          <button type="button" className="link" onClick={reset}>Batal</button>
        </form>
      ) : addresses.length < 5 && <button type="button" className="btn" onClick={() => setOpen(true)}>Tambah alamat</button>}
    </div>
  )
}
