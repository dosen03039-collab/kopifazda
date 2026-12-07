# Langkah Instalasi Kopda

Kebutuhan: **Node.js 18.17 atau lebih baru** (cek: `node -v`), akun **MongoDB Atlas** (gratis), akun **Midtrans** (Sandbox untuk uji coba).

---

## 1. Siapkan MongoDB Atlas

1. Daftar/masuk di https://cloud.mongodb.com lalu **Create** cluster gratis (**M0 / Free**). Pilih region terdekat (mis. Singapore).
2. **Database Access** → *Add New Database User* → pilih *Password*, isi username dan password (catat keduanya). Role: *Read and write to any database*.
   - Hindari karakter khusus di password (`@ : / ? # %`). Jika terpaksa memakainya, ubah ke bentuk URL-encoded (mis. `@` → `%40`).
3. **Network Access** → *Add IP Address*:
   - Untuk uji coba di komputer sendiri: *Add Current IP Address*.
   - Untuk hosting (Render/Railway yang IP-nya berubah-ubah): **Allow access from anywhere** (`0.0.0.0/0`). Database tetap terlindungi username + password.
4. **Database** → tombol **Connect** pada cluster → **Drivers** → salin *connection string*, bentuknya:
   ```
   mongodb+srv://USERNAME:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
   Ganti `<password>`, dan **tambahkan nama database `kopda`** sebelum tanda `?`:
   ```
   mongodb+srv://USERNAME:PASSWORD@cluster0.xxxxx.mongodb.net/kopda?retryWrites=true&w=majority
   ```
   Tidak perlu membuat tabel/koleksi manual: semuanya dibuat otomatis saat aplikasi dipakai.

## 2. Pasang proyek

```
unzip kopda.zip && cd kopda
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Buka `.env` dan isi:

| Variabel | Isi |
|---|---|
| `MONGODB_URI` | connection string dari langkah 1 |
| `JWT_SECRET` | teks acak panjang. Buat dengan: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | akun admin pertama (kata sandi min. 8 karakter). Dibuat otomatis saat server jalan |
| `MIDTRANS_SERVER_KEY` | Midtrans Dashboard → Settings → Access Keys → **Server Key** (Sandbox: diawali `SB-Mid-server-`) |
| `MIDTRANS_IS_PRODUCTION` | `false` untuk Sandbox, `true` untuk produksi |
| `SITE_URL` | alamat toko tanpa `/` di akhir. Lokal: `http://localhost:5173` |

Opsional: `GOOGLE_CLIENT_ID` (login Google), `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (notifikasi pesanan baru ke penjual),
`FONNTE_TOKEN` (notifikasi WhatsApp ke pembeli).

Ganti juga nomor WhatsApp toko di `src/config.js` (`WHATSAPP_NUMBER`).

## 3. Jalankan di komputer sendiri

```
npm run seed     # opsional: isi menu contoh (aman diulang)
npm run dev
```

- Toko: http://localhost:5173
- Admin: http://localhost:5173/admin (masuk dengan `ADMIN_EMAIL` / `ADMIN_PASSWORD`)

Di admin → **Menu**, buka **Ubah** pada sebuah kopi untuk mengatur pilihan ukuran dan panas/dingin.

> Saat dev lokal, Midtrans tidak bisa mengirim notifikasi ke `localhost`. Tidak masalah: toko otomatis menanyakan status ke Midtrans
> tiap beberapa detik di menu **Pesanan**, jadi status tetap berubah menjadi "Sudah dibayar" setelah Anda membayar di Sandbox.
> (Sandbox Midtrans punya simulator pembayaran: https://simulator.sandbox.midtrans.com)

Menjalankan versi produksi di komputer sendiri: `npm run build` lalu `npm start` (http://localhost:3000, ubah `SITE_URL` ke alamat itu).

## 4. Deploy (contoh: Render.com)

1. Unggah proyek ke repositori GitHub (file `.env` sudah diabaikan lewat `.gitignore`, jangan di-commit).
2. Render → **New → Web Service** → pilih repositori.
3. Isi:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
4. **Environment** → tambahkan semua variabel dari `.env`. Ubah `SITE_URL` menjadi alamat Render Anda
   (mis. `https://kopda.onrender.com`, tanpa `/` di akhir).
5. Pastikan Atlas **Network Access** mengizinkan `0.0.0.0/0` (langkah 1.3).
6. Setelah aktif, buka `https://ALAMAT-ANDA/api/midtrans/webhook` di browser: harus tampil "midtrans-webhook aktif" dan `MIDTRANS_SERVER_KEY : terisi`.

Paket gratis Render "tidur" saat sepi, sehingga pembukaan pertama bisa lambat beberapa detik. Untuk toko sungguhan pakai paket berbayar.

## 5. Atur Midtrans

Midtrans Dashboard (pilih lingkungan Sandbox atau Production sesuai key Anda) → **Settings → Configuration**:

- **Payment Notification URL**: `https://ALAMAT-ANDA/api/midtrans/webhook`
- **Finish Redirect URL**: `https://ALAMAT-ANDA/thanks`

Server Key Sandbox dan Production berbeda, dan keduanya harus sesuai dengan lingkungan dashboard yang Anda atur.
Untuk go-live: ganti `MIDTRANS_SERVER_KEY` ke key Production dan `MIDTRANS_IS_PRODUCTION=true`.

## 6. Uji satu pesanan

1. Buka toko → pilih kopi → pilih ukuran/suhu → keranjang → daftar/masuk → **Bayar**.
2. Bayar lewat Midtrans Sandbox. Kembali ke toko: menu **Pesanan** berubah jadi "Sudah dibayar".
3. Di `/admin` → **Pesanan**: pesanan muncul beserta ukuran/suhu tiap item. Tekan **Mulai siapkan** → **Tandai selesai** (pindah ke **Riwayat**).

Bila status tidak berubah: lihat Midtrans → Settings → Configuration → *See History* dan log server (Render → Logs).
`scripts/test-webhook.mjs` memicu webhook tanpa Midtrans (hanya untuk pesanan uji milik sendiri).

## Perintah berguna

| Perintah | Fungsi |
|---|---|
| `npm run seed` | isi menu kopi contoh |
| `npm run make-admin -- email@anda.com "sandi-baru"` | buat admin baru / jadikan akun admin / reset kata sandi |
| `npm run build` · `npm start` | build tampilan · jalankan server produksi |

## Bila ingin tetap memakai Netlify

Netlify hanya menyajikan file statis, sehingga **tidak bisa** menjalankan server Kopda sendirian. Gejalanya: toko terbuka tetapi
muncul "Produk gagal dimuat". Ada dua cara:

**Cara A (disarankan): semuanya di satu tempat.** Deploy ke Render/Railway seperti langkah 4. Satu alamat melayani tampilan dan API, tidak perlu Netlify.

**Cara B: tampilan di Netlify, server di Render.**
1. Deploy server dulu di Render (langkah 4). Catat alamatnya, mis. `https://kopda.onrender.com`. Pastikan
   `https://kopda.onrender.com/api/products` menampilkan data JSON.
2. Buka `public/_redirects`, ganti alamat pada baris `/api/*` dengan alamat Render Anda, lalu hapus tanda `#` di depan baris itu:
   ```
   /api/*  https://kopda.onrender.com/api/:splat  200
   /*  /index.html  200
   ```
3. Build dan unggah ulang ke Netlify (`npm run build`, unggah folder `dist`; atau hubungkan repositori dengan Build command `npm run build`, Publish directory `dist`).
4. Di environment server (Render) set `SITE_URL` = alamat **Netlify** Anda (mis. `https://kopda.netlify.app`), karena ke sanalah pembeli dikembalikan setelah membayar.
5. Di Midtrans, **Payment Notification URL** tetap menunjuk ke server: `https://kopda.onrender.com/api/midtrans/webhook`.
   **Finish Redirect URL** menunjuk ke Netlify: `https://kopda.netlify.app/thanks`.

Catatan Cara B: semua permintaan API lewat proxy Netlify, jadi server melihat pembeli dari alamat IP yang sama. Batas percobaan login
(30 kali per 15 menit) akan dibagi bersama semua pembeli. Untuk toko yang ramai, pakai Cara A.

## Tampilan pembeli & alamat

- Halaman pembeli bertema **ungu**; panel admin tetap tema cokelat. Warna diatur lewat variabel di blok `body.shop` pada `src/styles.css`.
- Menu **Akun** ada di pojok kanan atas (tombol "Masuk" atau avatar + nama). Keranjang berupa tombol bulat di tengah menu bawah.
- Di keranjang, jumlah 1 tidak bisa dikurangi lagi; gunakan tombol **Hapus** untuk membuang menu.
- **Alamat**: dropdown bertingkat yang bisa diketik: Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan/Desa, lalu kode pos dan jalan.
  Datanya diambil dari API publik gratis [emsifa/api-wilayah-indonesia](https://github.com/emsifa/api-wilayah-indonesia) lewat server Anda
  (hasilnya di-cache 7 hari), jadi server perlu akses internet. Bila sumber itu sedang tidak bisa dihubungi, form otomatis beralih ke isian manual.

## Catatan perubahan dari versi Supabase

- Database: Supabase Postgres → **MongoDB Atlas**. Edge Functions → server Express (`server/`).
- Login: Supabase Auth → akun sendiri (kata sandi di-hash bcrypt, sesi lewat cookie httpOnly). **Belum ada** verifikasi email
  dan fitur "lupa kata sandi" (reset lewat `npm run make-admin`). Login Google tetap tersedia bila `GOOGLE_CLIENT_ID` diisi
  (Google Cloud Console → Credentials → OAuth client ID → *Web application*; tambahkan alamat toko ke *Authorized JavaScript origins*).
- Foto menu disimpan di MongoDB (dikecilkan di browser), tidak perlu layanan penyimpanan terpisah.
- Pembaruan status pesanan memakai penyegaran otomatis berkala (8–10 detik), bukan realtime Supabase.
- Keranjang tamu kini **digabung** ke akun saat login (sebelumnya dibuang).
- Fitur lain dipertahankan: stok opsional (berkurang otomatis, kembali bila pesanan batal/kedaluwarsa), alamat tersimpan, ambil di tempat/antar,
  chat WhatsApp, notifikasi Telegram/WhatsApp.
