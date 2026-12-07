import { useEffect, useId, useRef, useState } from 'react'

// Dropdown yang bisa diketik: daftar menyempit otomatis sesuai huruf yang diketik. Mendukung keyboard (↑ ↓ Enter Esc).
// value = opsi terpilih ({id, name}) atau null. onPick(opsi | null) dipanggil saat memilih / saat pilihan dihapus.
export default function Combo({ label, options, value, onPick, disabled, loading, placeholder }) {
  const [text, setText] = useState(value?.name || '')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef(null)
  const id = useId()

  useEffect(() => { setText(value?.name || '') }, [value])

  const term = text.trim().toLowerCase()
  const shown = (value && text === value.name ? options : options.filter((o) => o.name.toLowerCase().includes(term))).slice(0, 100)

  const pick = (o) => { onPick(o); setText(o.name); setOpen(false) }
  const close = () => { setOpen(false); setText(value?.name || '') } // teks yang tidak cocok dikembalikan ke pilihan terakhir

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(shown.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
    else if (e.key === 'Enter' && open && shown[hi]) { e.preventDefault(); pick(shown[hi]) }
    else if (e.key === 'Escape') close()
  }
  useEffect(() => {
    if (!open) return
    const out = (e) => { if (box.current && !box.current.contains(e.target)) close() }
    document.addEventListener('mousedown', out)
    return () => document.removeEventListener('mousedown', out)
  })

  return (
    <div className="fld combo" ref={box}>
      <span id={id + 'l'}>{label}</span>
      <input
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id} aria-labelledby={id + 'l'}
        autoComplete="off" disabled={disabled}
        placeholder={loading ? 'Memuat…' : placeholder}
        value={text}
        onFocus={() => { if (!disabled) setOpen(true) }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); if (value) onPick(null) }}
        onKeyDown={onKey}
      />
      {open && !disabled && (
        <ul className="combo-list" role="listbox" id={id}>
          {shown.map((o, i) => (
            <li key={o.id} role="option" aria-selected={value?.id === o.id} className={i === hi ? 'hi' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(o) }} onMouseEnter={() => setHi(i)}>{o.name}</li>
          ))}
          {!shown.length && <li className="combo-empty">{loading ? 'Memuat…' : 'Tidak ditemukan'}</li>}
        </ul>
      )}
    </div>
  )
}
