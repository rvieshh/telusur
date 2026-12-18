# Telusur

Platform transparansi infrastruktur publik: warga mengirim bukti kondisi lapangan, sistem
membandingkan progress resmi dengan estimasi warga, lalu menampilkan status pemantauan yang bisa
dijelaskan. Dibuat untuk **TECHCOMFEST 2027** (lomba Web Application, sub-tema Smart Governance).

Situs: <https://telusur.hubina.net>

> Seluruh data proyek di aplikasi ini adalah **data simulasi** untuk keperluan demonstrasi.

## Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**, gaya dengan **Tailwind 4**
- **PostgreSQL** (terkelola) + **Drizzle ORM** (`postgres.js`), migrasi lewat berkas SQL di `src/db/migrations`
- **Leaflet** + ubin **CARTO** untuk peta; **Recharts** untuk grafik; **Zod** untuk validasi
- **sharp** + **exifr** untuk memproses foto bukti (memutar sesuai EXIF lalu membuang metadatanya)
- Monolit modular, **tanpa serverless**. Satu proses Next.js melayani halaman dan API.

## Menjalankan di lokal

```bash
npm install
cp .env.example .env        # lalu isi nilainya
npm run db:migrate
npm run db:seed             # data simulasi (bisa beberapa menit)
npm run dev                 # http://localhost:3000
```

Variabel lingkungan yang dibutuhkan ada di `.env.example`. **Tidak ada kredensial di dalam repo** —
semuanya dibaca dari berkas di luar repo.

## Memeriksa mutu

```bash
npm run typecheck           # tsc --noEmit
npm run lint                # eslint
npm test                    # vitest
npm run build               # build produksi
npm run db:verify           # memeriksa rantai audit (rangkaian / entri / rusak)
```

Ada juga pemeriksa tata letak dan tampilan berbasis peramban di `scripts/`
(mis. `uji-wadah-publik.mjs` memastikan wadah dan jarak tepi setiap halaman publik tidak regresi).

## Deploy

Aplikasi berjalan sebagai satu layanan systemd di balik nginx.

**Prasyarat di server:** Node.js v22, layanan systemd `telusur` (proses berjalan sebagai pengguna
`telusur`), kode di `/opt/telusur`, dan konfigurasi rahasia di `/etc/telusur/app.env`
(izin `640 root:telusur`, di luar repo sehingga tidak pernah ikut ter-commit).

```bash
# 1. Bangun dari checkout yang bersih
npm ci
npm run typecheck && npm run lint && npm test
npm run build

# 2. Salin hasil build ke direktori layanan.
#    ⛔ Jangan ikut menyalin .env, .git, atau node_modules — server punya sendiri,
#    dan .env di mesin pengembang berisi kredensial produksi.
rsync -a --delete \
  --exclude node_modules --exclude .env --exclude .git --exclude .env.uji \
  ./ /opt/telusur/ --chown=telusur:telusur

# 3. Muat ulang layanan
systemctl restart telusur
```

Lalu pastikan halaman publik membalas **200**:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://telusur.hubina.net/
```

Kredensial produksi **hanya** ada di `/etc/telusur/app.env` (dan berkas lain di `/etc/telusur/`).
Rahasia tidak pernah ditulis di baris perintah: systemd mencatat command line ke jurnal.

## Membuat kata sandi admin

Panel admin tidak punya pendaftaran publik. Akun dibuat dari server:

```bash
cd /root/telusur
bash scripts/buat-admin.sh
```

Skrip itu menyusun kredensial dari `/etc/telusur/`, lalu **meminta alamat surel dan kata sandi lewat
masukan standar** — bukan lewat argumen perintah, supaya tidak tercatat di riwayat shell maupun
jurnal systemd. Kata sandi yang diketik tidak ditampilkan di layar.

Yang perlu diketahui:

- Kata sandi disimpan sebagai **hash scrypt** (`node:crypto`). Tidak ada kata sandi bawaan.
- Lupa kata sandi? Jalankan skrip yang sama untuk mencetak kredensial baru; sesi lama ikut diputus.
- Batas percobaan masuk: 8 kegagalan per 15 menit, dihitung per akun **dan** per alamat IP.
- Sesi disimpan sebagai hash token, cookie `HttpOnly` + `SameSite=Lax`, dan setiap permintaan yang
  mengubah data wajib membawa token CSRF.

> `npm run admin:buat` melakukan hal yang sama, tetapi jalur itu menuntut identitas pemilik basis
> data di lingkungannya. `scripts/buat-admin.sh` yang menangani itu sendiri, jadi pakai skrip itu.

## Struktur singkat

```
src/app/            halaman (kelompok (publik) dan admin) + rute API
src/components/     komponen antarmuka (site, admin, lapor, proyek, ui)
src/db/             skema, klien, migrasi, data simulasi, pemeriksa rantai audit
src/reports/        validasi dan pemrosesan laporan warga
src/moderation/     operasi moderasi (khusus server, tanpa rute publik)
src/engine/         perhitungan ulang status pemantauan
scripts/            skrip operasional, penyiapan lingkungan uji, dan uji peramban
```
