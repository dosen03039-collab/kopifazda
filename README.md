# Kopda — Toko Kopi Online (React + Express + MongoDB Atlas + Midtrans)

Beranda menu kopi, keranjang per akun, login email/Google, pembayaran **Midtrans Snap**, riwayat pesanan pembeli,
dan panel admin (`/admin`) untuk pesanan aktif, riwayat, serta pengelolaan menu + foto + **pilihan ukuran dan panas/dingin**.

## Pilihan ukuran & panas/dingin (diatur di admin)

Di **/admin → Menu → Tambah/Ubah menu** ada dua pengaturan untuk tiap kopi:

| Pengaturan | Mati | Menyala |
|---|---|---|
| **Pilihan ukuran** | Kopi dijual satu ukuran, satu harga | Admin memilih ukuran yang dijual (**S / L / XL**) dan **harga tiap ukuran** |
| **Pilihan panas / dingin** | Tanpa pilihan suhu | Admin memilih **Panas** dan/atau **Dingin**, plus **tambahan harga** (mis. es +Rp2.000, atau 0) |

Keduanya bebas dikombinasikan per kopi, jadi ada kopi yang punya pilihan dan ada yang tidak. Contoh (lihat `npm run seed`):
Kopi Susu (ukuran + suhu), Matcha (hanya ukuran), Americano (hanya suhu), Espresso (tanpa pilihan).

- Pembeli **wajib** memilih bila pilihan itu aktif. Kopi yang sama dengan pilihan berbeda menjadi baris terpisah di keranjang.
- Harga akhir = harga ukuran + tambahan suhu. **Harga selalu dihitung ulang di server**, jadi tidak bisa dimanipulasi dari browser,
  dan pilihan yang sudah dimatikan admin otomatis ditolak.
- Pesanan menyimpan ukuran, suhu, dan harga satuan saat itu, sehingga riwayat tidak berubah walau harga menu diganti kemudian.

## Struktur

```
server/        API Express + Mongoose (auth, produk, pesanan, admin, Midtrans webhook)
src/           Tampilan React (toko + admin)
scripts/       seed menu contoh, make-admin, uji webhook
```

Satu server melayani tampilan dan API sekaligus. Perhatikan: karena sekarang ada server sendiri, hosting statis
(Netlify) tidak cukup lagi. Gunakan hosting Node.js (Render, Railway, VPS, dll.).

## Instalasi cepat

Lihat **INSTALASI.md** untuk langkah lengkap (MongoDB Atlas, Midtrans, deploy).

```
npm install
cp .env.example .env     # lalu isi
npm run seed             # (opsional) menu contoh
npm run dev              # toko: http://localhost:5173  ·  admin: http://localhost:5173/admin
```
