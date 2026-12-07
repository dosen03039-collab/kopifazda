// Siluet cangkir kopi untuk produk tanpa foto, dan ikon cangkir untuk header.
export default function Silhouette() {
  return (
    <svg className="sil" viewBox="0 0 64 64" aria-hidden>
      <path d="M10 24h34v14a14 14 0 0 1-14 14h-6A14 14 0 0 1 10 38z" fill="currentColor" />
      <path d="M44 28h4a7 7 0 0 1 0 14h-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M20 17c-2-3 2-5 0-9M30 17c-2-3 2-5 0-9M40 17c-2-3 2-5 0-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <rect x="8" y="55" width="40" height="4" rx="2" fill="currentColor" />
    </svg>
  )
}

export const StoreIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
    <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16.5" />
    <path d="M8 3.5c-.8 1.2.8 1.8 0 3M12 3.5c-.8 1.2.8 1.8 0 3" />
  </svg>
)
