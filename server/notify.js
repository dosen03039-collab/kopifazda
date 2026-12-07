// Notifikasi pesanan yang baru dibayar: Telegram ke penjual dan WhatsApp (Fonnte) ke pembeli. Keduanya opsional.
const rp = (n) => 'Rp' + Number(n).toLocaleString('id-ID')
export const orderCode = (o) => String(o._id || o.id).slice(-8).toUpperCase()
export const itemLabel = (i) => i.name + (i.size || i.temp ? ` (${[i.size, i.temp].filter(Boolean).join(', ')})` : '')

export async function notifyPaid(o) {
  const bot = process.env.TELEGRAM_BOT_TOKEN
  const chat = process.env.TELEGRAM_CHAT_ID
  if (bot && chat) {
    const text = [
      '🔔 Pesanan baru (sudah dibayar)',
      `Kode: ${orderCode(o)}`,
      `${o.customerName} · ${o.phone}`,
      ...o.items.map((i) => `• ${i.qty}× ${itemLabel(i)}`),
      `Total: ${rp(o.total)}`,
      o.address ? `Antar ke: ${o.address}` : 'Ambil di tempat',
      o.note ? `Catatan: ${o.note}` : '',
    ].filter(Boolean).join('\n')
    try {
      const r = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) console.error('[notif] Telegram gagal:', r.status, await r.text())
    } catch (e) { console.error('[notif] Telegram error:', e.message) }
  }

  const fonnte = process.env.FONNTE_TOKEN
  if (fonnte) {
    let target = String(o.phone).replace(/\D/g, '')
    if (target.startsWith('0')) target = '62' + target.slice(1)
    const message = [
      `Halo ${o.customerName}, pembayaran Anda sudah kami terima. Terima kasih sudah memesan di ${process.env.STORE_NAME || 'Kopda'}! ☕`,
      '',
      ...o.items.map((i) => `• ${i.qty}× ${itemLabel(i)}`),
      `Total: ${rp(o.total)}`,
      o.address ? `Diantar ke: ${o.address}` : 'Silakan ambil pesanan di tempat.',
      '',
      `Kode pesanan: ${orderCode(o)}`,
      'Pesanan Anda sedang kami siapkan.',
    ].join('\n')
    try {
      const r = await fetch('https://api.fonnte.com/send', {
        method: 'POST', headers: { Authorization: fonnte },
        body: new URLSearchParams({ target, message, countryCode: '0' }), signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) console.error('[notif] WhatsApp (Fonnte) status HTTP', r.status)
    } catch (e) { console.error('[notif] WhatsApp error:', e.message) }
  }
}
