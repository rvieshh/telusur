# Aturan kerja antarmuka Telusur

Berkas ini mengikat setiap perubahan yang menyentuh tampilan. Isinya bukan
saran: kalau sebuah perubahan melanggar salah satu poin di sini, perubahan itu
belum selesai.

Ditulis dalam bahasa Indonesia karena seluruh antarmuka dan dokumentasi proyek
ini berbahasa Indonesia, dan karena kode ini harus bisa dijelaskan pemiliknya
ke juri.

---

## 1. Sumber kebenaran desain

- **Baca `docs/DESIGN.md` lebih dulu** sebelum menyentuh tampilan.
- **DESIGN.md adalah sumber kebenaran visual.** Kalau kode dan dokumen
  berselisih, dokumen yang menang, kecuali ada catatan tertulis yang menyatakan
  bagian mana yang sudah digantikan dan mengapa.
- **Pakai token yang sudah ada** (`--color-*`, `--radius-*`, `--font-*` di
  `src/app/globals.css`). Jangan menulis kode warna langsung di komponen.
- **Pakai komponen yang sudah ada sebelum membuat yang baru.** Komponen yang
  ada: `src/components/ui/Select.tsx` (select kustom), `src/components/search/`
  (palet perintah), `src/components/site/ThemeToggle.tsx` (sakelar tema).
- **Jangan pernah memasang sistem desain kedua.** Tidak ada pustaka komponen
  yang membawa gayanya sendiri (Tailwind saja, tanpa shadcn/ui atau antd).
- **Setiap komponen wajib jalan di tema terang dan gelap.** Tidak ada pengecualian.

## 2. Komponen dasar

Selalu pakai komponen yang bisa dipakai ulang dan bisa diakses untuk:

| Kebutuhan | Komponen |
|---|---|
| Select | `components/ui/Select.tsx` |
| Menu turun | pola yang sama dengan `Select` (pemicu `button` + daftar `role="menu"`) |
| Popover | pola yang sama dengan `.marker-popover` di `components/hero/HeroStage.tsx` |
| Tooltip | `title` bawaan untuk teks pendek; tooltip kaya untuk informasi penting |
| Dialog / konfirmasi | elemen `dialog` atau panel modal dengan `role="dialog"` |
| Palet perintah | `components/search/GlobalSearch.tsx` |
| Sakelar | `components/site/ThemeToggle.tsx` |

- ⛔ **`<select>` bawaan tidak boleh tampil di antarmuka.** Daftar pilihannya
  digambar oleh sistem operasi, warnanya tidak bisa disetel, dan di tema gelap
  ia tetap putih dengan sorotan biru sistem. Pakai `Select.tsx`.
- Elemen HTML semantik tetap boleh dipakai di dalam komponen (mis. `button`,
  `ul`, `li`) — yang dilarang adalah memakai kontrol bawaan yang tampilannya
  tidak bisa dikendalikan.
- **Jangan mengganti perilaku aksesibel bawaan dengan `div`.** Kalau membuat
  komponen kustom, pastikan perilaku papan tombol dan pembaca layarnya sama
  atau lebih baik daripada kontrol bawaan yang digantikan.

## 3. Mutu interaksi

Setiap komponen yang bisa disentuh wajib punya keadaan yang jelas:

- **Default** — permukaan tenang, teks `--color-body` atau `--color-ink`.
- **Hover** — hanya mengubah warna (teks, ikon, atau latar permukaan). **Dilarang
  memunculkan garis putih terang**, menggeser posisi, atau membesarkan elemen.
- **Active** — ditekan: pakai token aksen yang lebih kuat, tanpa animasi tambahan.
- **Fokus papan tombol** — wajib terlihat dan **berbeda dari hover**. Proyek ini
  memakai `:focus-visible` dengan `outline: 2px solid var(--color-accent)`.
- **Disabled** — turunkan kontras dan matikan `cursor`.
- **Loading** — tampilkan teks atau penanda status, jangan biarkan diam kosong.
- **Selected** — permukaan yang sedikit terangkat (`--color-surface-raised`),
  **bukan garis aksen tebal**.

Gerak: halus, bertujuan, 150-250ms, `ease-out` atau
`cubic-bezier(0.22, 1, 0.36, 1)`. **Wajib menghormati `prefers-reduced-motion`** —
matikan animasi transform/opacity pembuka, bukan mempercepatnya.

**Dilarang:** tombol abu-abu generik, gradien berlebih, material kaca di luar
popover lokasi, kartu bersudut sangat besar, dan efek dekoratif yang tidak
menambah kemampuan apa pun.

## 4. Kesadaran tema

- Setiap komponen baru diuji di **dua tema** sebelum dinyatakan selesai.
- **Mengganti tema tidak boleh mereset keadaan aplikasi**: posisi dan zoom peta,
  filter, proyek terpilih, teks formulir, dan posisi gulir harus tetap.
- **Komponen pihak ketiga wajib disinkronkan dengan tema yang berlaku** —
  peta, grafik, dan apa pun yang mewarnai dirinya sendiri di luar CSS.
  - Peta Leaflet: gaya ubin diganti lewat rute `/api/map-tiles?...&style=`
    (`light_all` untuk terang, `dark_all` untuk gelap) memakai `setUrl`.
    **Jangan** membalik ubin terang dengan `filter: invert()` — hasilnya bukan
    peta gelap yang benar, dan di tema terang petanya malah jadi gelap.
  - Kanvas: warna digambar di JS, jadi dibaca dari token tema dan digambar ulang
    saat tema berubah (lihat `components/hero/HeroStage.tsx`).
- Tema yang dipakai selalu **tema yang benar-benar berlaku** (hasil resolve),
  bukan pilihan tersimpan yang masih bernilai "sistem".

## 5. Verifikasi visual

- **Kompilasi hijau bukan bukti apa pun.** Tugas tampilan belum selesai sebelum
  hasil rendernya diperiksa di peramban sungguhan.
- Periksa: **tangkapan layar** pada 1920×1080, 1440×900, 1440×778, 1280×720,
  dan 390×844; perilaku responsif; hierarki visual; perataan; jarak; tipografi;
  kontras; luapan mendatar; dan kesesuaian dengan DESIGN.md.
- Ukur, jangan menebak: tinggi elemen, jumlah baris judul, tinggi baris,
  jarak antar bagian, jumlah ubin yang termuat, dan nilai token yang benar-benar
  terhitung. Angka hasil ukur ditulis di laporan.
- **Buktikan dengan angka kalau bisa.** Contoh yang sudah dipakai di proyek ini:
  menakar kecerahan piksel peta untuk membuktikan basemap benar-benar berganti,
  dan membandingkan koordinat layar penanda sebelum/sesudah ganti tema untuk
  membuktikan viewport peta tidak bergeser.
- Periksa juga: **0 galat konsol** dan **0 peringatan hidrasi**.

## 6. Bahasa dan penamaan

- Seluruh teks antarmuka **bahasa Indonesia**.
- Identifier kode dan alamat rute **bahasa Inggris**.
- Selalu "indikasi ketidaksesuaian", "perlu verifikasi lebih lanjut",
  "bukti belum mencukupi". **Jangan pernah** "korupsi", "fraud", atau
  "pelanggaran hukum" — semua indikator pemantauan, bukan kesimpulan hukum.

## 7. Komentar kode

Komentar menjelaskan **mengapa**, bukan apa. Kalau sebuah nilai atau cara
tertentu dipilih karena alasan teknis (batas z-index peta, koordinat kanvas,
ambang kontras), tuliskan alasannya di komentar — itu bagian yang paling sering
ditanya juri.
