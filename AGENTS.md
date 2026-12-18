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

---

## 8. Keseragaman tata letak

- **Setiap bagian halaman wajib memakai wadah `.layout`** (`src/app/globals.css`):
  lebar maksimum `--layout-max`, jarak mendatar `--layout-gutter` (96px di layar
  lebar, 32px ≤1024px, 20px ≤700px), dan dipusatkan.
- ⛔ **Jangan membuat `max-width` dan padding mendatar sendiri-sendiri per bagian.**
  Itu penyebab tepi konten antar bagian tidak sejajar, dan halaman terlihat
  seperti gabungan beberapa produk. Sebelum ini hero memakai jarak 96px sementara
  bagian 3 memakai wadah 1425px — selisih 183px pada layar yang sama.
- Nilai wadah **dihitung, bukan dipilih**: 1728px isi + 2x96px jarak = 1920px,
  diambil dari komposisi hero yang sudah disetujui. Mengubahnya berarti menggeser
  seluruh halaman.
- **Pengecualian melebar penuh yang disengaja:** header global, bar pemberitahuan,
  latar bagian, peta hero, dan efek visual dekoratif. Elemen dekoratif boleh
  melewati batas wadah **tanpa** menimbulkan gulir mendatar.
- Verifikasi dengan **kotak pembatas**: pada satu ukuran layar, tepi kiri isi
  hero, deretan prinsip, judul bagian 3, bilah alat, penjelajah, bagian
  berikutnya, dan footer harus **satu nilai**. Ukur, jangan dikira-kira.

## 9. Arsitektur lapisan mengambang

- **Semua z-index memakai token semantik** di `:root` (`globals.css`):
  `--z-base` · `--z-raised` · `--z-map` · `--z-map-control` · `--z-sticky` ·
  `--z-dropdown` · `--z-popover` · `--z-tooltip` · `--z-dialog` ·
  `--z-palette` · `--z-toast`.
- ⛔ **Jangan pernah menulis angka z-index langsung di komponen**, dan jangan
  menaikkannya sampai menang (mis. 999999) — itu menambal gejala, bukan sebabnya.
- **Komponen pihak ketiga yang punya sistem z-index sendiri harus dikurung.**
  Peta Leaflet memakai pane bernilai 200-1000; tanpa `contain`, pane itu ikut
  bertarung di akar halaman. `.explorer-map` dan `.hero-visual` memakai
  `isolation: isolate`, jadi seluruh angka internalnya berhenti di situ.
- **Konten mengambang dirender lewat portal ke `<body>`** (mis.
  `components/ui/Select.tsx` memakai `createPortal`): ia lolos dari `overflow: hidden`
  dan dari konteks tumpukan leluhurnya, lalu memakai satu token lapisan.
- **Posisi mengambang yang `fixed` wajib dihitung ulang saat halaman digulir dan
  jendela diubah ukurannya** — kalau tidak, daftarnya tertinggal di tempat lama.
- **Pembalikan arah dan penepian tepi layar wajib ada**: buka ke atas bila ruang
  bawah kurang, dan jepit kiri/kanan supaya tidak terpotong.
- ⛔ Sebuah komponen mengambang **belum selesai sebelum lapisan rendernya diuji**:
  buka di atas peta, di atas header lengket, dan di atas grafik, di dua tema.
  Buktikan dengan `elementsFromPoint` bahwa elemen teratas di titik itu memang
  isi mengambangnya.

---

## 10. Tema: kedipan salah tema (FOWT) tidak boleh ada

- **Tema awal ditentukan SEBELUM cat pertama**, oleh skrip di dalam `<head>`
  (`themeInitScript` di `src/theme/ThemeProvider.tsx`). Tema harus sudah benar
  pada bingkai pertama yang berisi konten.
- ⛔ **Jangan pernah menentukan tema awal lewat `useEffect` atau pembaruan state
  setelah hidrasi.** React baru berjalan setelah HTML pertama tercetak; apa pun
  yang ditulisnya sudah terlambat, dan menulis tema "tebakan" dari state awal
  akan menimpa tema yang sudah benar — itulah penyebab kedipan yang pernah
  terjadi di proyek ini.
- **React MEMBACA tema yang sudah terpasang** (`document.documentElement.dataset.theme`)
  secara sinkron di penginisialisasian state, bukan menebaknya.
- **React hanya menulis tema** saat pengguna mengubahnya, atau saat pengaturan
  sistem berubah DAN pengguna belum pernah memilih. Tidak ada penulisan saat mount.
- **Markah yang dirender tidak boleh bergantung tema.** Kalau bergantung, HTML
  dari server akan berbeda dari render pertama di browser dan memicu
  ketidakcocokan hidrasi. Tampilan tema diatur CSS dari `data-theme` di `<html>`;
  nilai ARIA yang bergantung tema disinkronkan setelah aplikasi hidup
  (`components/site/ThemeToggle.tsx`).
- **Peralihan warna hanya menyala setelah aplikasi hidup** (penanda
  `data-tema-siap` di `<html>`, diatur `ThemeProvider`). Saat pemuatan tidak ada
  satu pun warna yang beranimasi; saat pengguna mengganti tema, animasinya tetap.
- `suppressHydrationWarning` di `<html>` hanya untuk perubahan atribut yang
  memang dilakukan skrip pra-cat — **bukan** penambal tema yang salah.
- **Verifikasi wajib dengan peramban sungguhan**: muat ulang beruntun, muat ulang
  paksa, CPU diperlambat, keempat kombinasi sistem × pilihan tersimpan, dan
  perekaman bingkai layar. Hitung berapa kali `data-theme` ditulis SETELAH cat
  pertama — harus nol.

---

## 11. Arsitektur lapisan mengambang

Seluruh tumpukan mengambang memakai satu daftar token di `:root` (`globals.css`).
Angka boleh berubah; **urutannya** yang bermakna:

| Lapisan | Token | Isi |
| --- | --- | --- |
| isi halaman | `--z-base` | teks, kartu, peta, grafik |
| peta | `--z-map` | konteks tumpukan sendiri |
| kontrol peta | `--z-map-control` | tombol zoom, keterangan |
| dropdown halaman | `--z-dropdown` | select, popover, menu |
| navigasi lengket | `--z-sticky` | header + bar pemberitahuan |
| latar modal | `--z-modal-backdrop` | peredup seluruh layar |
| isi modal | `--z-modal` | palet pencarian, dialog |
| dropdown di modal | `--z-modal-dropdown` | select dari dalam modal |
| pemberitahuan | `--z-toast` | notifikasi sekilas |

Aturannya:

- ⛔ **Jangan menaikkan z-index satu komponen untuk menang dari komponen lain.**
  Kalau ada yang tertutup, berarti konteks tumpukannya salah tempat.
- **Setiap permukaan yang dirender di dalam pohon komponen bisa terkunci di
  konteks tumpukan leluhurnya.** Palet pencarian dulu tertimpa bar pemberitahuan
  bukan karena z-index-nya kecil, tapi karena ia anak dari `<header>` yang punya
  konteks tumpukan sendiri: di dalamnya, z-index berapa pun tidak menolong.
  Perbaikannya portal ke `<body>`.
- **Dropdown halaman sengaja di bawah navigasi lengket.** Daftar pilihan menutup
  diri saat halaman digulir, jadi tidak ada yang perlu menang dari header.
- **Konteks peta diisolasi** (`.explorer-map { isolation: isolate }`), sehingga
  angka internal Leaflet (200-1000) tidak pernah bertabrakan dengan lapisan
  aplikasi.
- Wadah modal memakai lapisan **peredup**, dan panelnya memakai lapisan **modal**:
  kalau keduanya bernomor di dalam wadah yang sama, peredupnya justru melukis di
  atas panel dan seluruh modal ikut teredupkan.

## 12. Daftar pilihan & permukaan kaca

- ⛔ **`<select>` bawaan tidak dipakai** untuk menu yang terlihat. Tampilannya
  ditentukan sistem operasi dan tidak bisa disetel dari CSS.
- Daftar pilihan memakai `ul[role=listbox]` + `aria-activedescendant`, **dirender
  lewat portal ke `<body>`** (bebas dari rantai konteks tumpukan dan dari
  `overflow: hidden` leluhur).
- **Menutup saat halaman digulir** (`capture: true`), bukan ikut menempel ke
  pemicunya. Gulir DI DALAM daftar tidak menutup. Fokus tidak dipindahkan saat
  penutupan karena gulir — memindahkannya menyentak pengguna.
- Ruang untuk membuka ke atas dihitung dengan mengurangkan area lengket dari
  penanda `data-sticky-overlay`; ⛔ daftar tidak boleh menutupi header.
- Saat menutup: `pointer-events: none` dipasang **segera** supaya sisa animasi
  tidak menangkap klik. Durasi: buka 160ms, tutup 120ms.
- **Permukaan kaca** memakai `background: rgb(... / 0.72)` + `backdrop-filter`,
  ⛔ bukan `opacity` pada elemennya (itu ikut memudarkan teks dan ikon).
- Dua kelompok kaca dan keduanya disengaja: popover peta hero (0,26 + 6px, titik
  peta harus tetap terlihat) dan dropdown (0,72 + 20px, keterbacaan menang).
- Wajib ada cadangan pekat di `@supports not (backdrop-filter)`.
- **Uji kacanya dengan piksel**: potong area yang sama saat permukaan terbuka dan
  tertutup, lalu bandingkan simpangan pikselnya. Simpangan yang tinggal seperempat
  atau lebih berarti benar tembus; mendekati nol berarti permukaannya pekat.

---

## 13. Peta interaktif (Leaflet): kestabilan interaksi

- **Penanda digambar sekali per proyek, lalu diselaraskan — bukan dibongkar dan
  dibuat ulang.** Yang mempertahankan identitas penanda adalah id proyek. Efek
  penyelaras TIDAK boleh punya `selectedProjectId` di daftar dependensinya:
  itulah yang dulu membuat satu klik membongkar 18 penanda, membuat penanda baru
  muncul di posisi yang dihitung saat peta masih bergerak (kedipan, penanda
  terlihat berpindah) dan penanda terpilih sesaat tampak membesar.
- **Ukuran penanda tetap.** Keadaan terpilih ditandai **cincin di luar penanda**
  (`circleMarker` tanpa isi), bukan radius yang diperbesar. Warna status penanda
  tidak pernah berubah demi menandai pilihan.
- ⛔ **Jangan pernah menganimasikan posisi/ukuran penanda lewat CSS.** Posisi
  penanda milik Leaflet. Yang boleh dianimasikan hanya atribut presentasi seperti
  `stroke-opacity` pada cincin. Tidak ada `transition: all`, dan tidak ada
  `transform` di elemen yang diposisikan Leaflet.
- **Callback disimpan di ref.** Kalau handler pilihan dipasang langsung ke
  penanda, identitas fungsi yang berubah membuat penanda dipasang ulang. Simpan
  di ref dan panggil dari sana.
- **Memilih proyek tidak mengubah zoom.** Kamera hanya digeser bila penanda atau
  popupnya keluar dari area yang terlihat. `fitBounds` hanya untuk tindakan yang
  disengaja: bingkai awal dan tombol "Semua proyek".
- **Satu sistem kamera saja.** `autoPan` popup dimatikan; kamera digerakkan satu
  tempat. Dua pengendali kamera menghasilkan peta yang mendarat di tempat salah.
- **Hitung pusat baru di ruang piksel absolut** (`project` / `unproject`),
  hubungannya pasti: titik di layar = piksel penanda - piksel pusat + setengah
  ukuran peta. ⛔ Jangan menebak arah `panBy`: pada dua percobaan, tanda yang
  ditebak salah dan penanda justru bergerak menjauh.
- **Area aman diturunkan dari ukuran popup yang sebenarnya** (diukur, bukan
  diperkirakan), dan popup dibatasi `maxWidth`/`maxHeight` mengikuti ukuran peta
  supaya di peta sempit popupnya masih punya ruang untuk masuk. Kotak area aman
  yang terbalik (batas atas di bawah batas bawah) harus dibatalkan, bukan
  diserahkan ke perhitungan.
- **Satu instance popup dipakai ulang** untuk semua proyek. Menutup dan membuka
  popup baru setiap kali menghasilkan popup bayangan yang saling menumpuk.
- **Pilihan yang menang adalah yang paling baru.** Popup ditutup pengguna → yang
  dihapus adalah pilihan yang identitasnya cocok saat itu (`current === id`), bukan
  nilai yang tertangkap saat popup lama dibuka.
- **Baris daftar yang terpilih digeser dengan `scrollTop` wadahnya**, bukan
  `scrollIntoView`. Yang terakhir bisa menggeser seluruh halaman dan memulai
  animasi baru setiap kali pilihan berubah. Hover dan terpilih harus terbaca
  berbeda (terpilih memakai garis aksen), kalau tidak akan terlihat seperti dua
  baris terpilih sekaligus.
- **Uji dengan interaksi cepat dan berulang.** Yang diukur: jumlah simpul penanda
  yang DIBUAT (harus nol), atribut `d` penanda sebelum/sesudah (harus identik),
  jumlah popup di DOM (maksimal satu), jumlah baris terpilih (tepat satu), dan
  apakah penanda + popup selalu masuk area peta untuk setiap proyek.

---

## 14. Menjaga agar perbaikan perilaku tidak jadi desain ulang

- **Perbaikan perilaku TIDAK boleh mengubah tampilan yang sudah disetujui.**
  Saat memperbaiki bug interaksi, hanya sentuh apa yang menyebabkan bug. Kalau
  sebuah gaya terpaksa berubah, tulis alasannya di laporan.
- **Jangan pernah mencabut kendali yang sudah ada sebagai efek samping
  refactor.** Sebelum menutup tugas yang menyentuh kamera/tata letak, periksa
  ulang bahwa tombol, tautan, dan label yang sudah ada masih ada dan berfungsi.
- **Pakai `git diff` sebelum menyimpulkan "tidak ada yang berubah"** — termasuk
  untuk berkas yang tidak sengaja tersentuh.
- **Jangan menyamakan hierarki visual dengan bobot huruf besar.** Judul 500,
  isi 400, angka 400-500, tombol/tautan 500. 600-700 hanya untuk penekanan yang
  benar-benar perlu. Huruf besar semua (`text-transform: uppercase`) bukan alat
  hierarki — pakai ukuran dan warna.

### CSS Leaflet: dua jebakan yang sudah pernah menggigit

1. **`@layer` kalah dari CSS tanpa layer.** Seluruh CSS aplikasi ada di
   `@layer base`, sedangkan CSS Leaflet (dari `leaflet/dist/leaflet.css`) tanpa
   layer. Aturan berlayer kalah dari aturan tanpa layer **berapa pun
   spesifisitasnya**. Karena itu semua penyesuaian ke elemen milik Leaflet
   dikumpulkan di bagian **"Penyesuaian Leaflet"** di akhir `globals.css`, DI LUAR
   `@layer`. ⛔ Jangan memindahkannya kembali ke dalam layer.
2. **Spesifisitas harus benar-benar lebih tinggi.** Leaflet memakai
   `.leaflet-container .leaflet-control-attribution` (dua kelas). Menulis
   `.map-canvas .leaflet-control-attribution` berbobot SAMA, jadi yang menang
   adalah yang urutannya belakangan — dan CSS Leaflet dimuat setelah CSS
   aplikasi. Karena itu selektornya digandakan jadi
   `.map-canvas.leaflet-container .leaflet-control-attribution`.

Selain itu: `.map-canvas` (elemen yang juga berkelas `.leaflet-container`) WAJIB
punya `isolation: isolate` — tanpa itu pane internal Leaflet (ubin 200, penanda
600, popup 700, kontrol 1000) lolos ke konteks tumpukan luar dan melukis di atas
tombol kontrol peta. Dan saat memindahkan blok CSS dengan skrip: **periksa baris
komentar yang jadi yatim** (`*/` tanpa pembuka) — pada percobaan pertama satu
baris yatim membunuh aturan `.map-canvas`, tinggi peta jadi 0, dan seluruh
bingkai peta salah tanpa satu pun galat konsol.

## 15. Alur kerja implementasi (wajib)

Telusur adalah **prototipe lomba**, bukan platform pemerintah berskala nasional.
Prioritaskan pengiriman fitur, kecepatan, kesederhanaan, dan kesiapan presentasi.

**Otonomi.** Untuk setiap tugas yang sudah disetujui:

- Baca kode dan dokumen yang relevan lebih dulu; pakai ulang komponen, util, dan
  arsitektur yang sudah ada.
- Kerjakan fiturnya sampai selesai. Temukan dan betulkan sendiri galat
  implementasinya: uji yang gagal, build yang rusak, integrasi, dan regresi.
- **Pastikan patch benar-benar masuk** dengan memeriksa sumber dan `git diff`,
  bukan dari "commit berhasil".
- Ulangi uji dan debug sampai fiturnya benar. **Jangan berhenti di "menemukan
  perbaikan yang bisa dilakukan".** Jangan minta pemilik menyampaikan laporan
  galat ke asisten lain. Jangan minta persetujuan untuk debug rutin, perbaikan
  dependensi yang kompatibel, atau keputusan implementasi yang masih di dalam
  lingkup yang disetujui.
- ⛔ Jangan menyembunyikan galat, mengarang hasil uji, melemahkan kontrol
  keamanan, menghapus fungsionalitas, atau melewati uji yang gagal demi
  mengklaim selesai.
- Kalau sebuah masalah memang butuh kredensial yang tidak ada, akses luar,
  operasi destruktif, perubahan arsitektur, atau keputusan pemilik: selesaikan
  dulu semua pekerjaan mandiri yang lain, lalu **minta intervensi minimum**.

**Sederhana.** Utamakan alur pengguna yang jelas, demonstrasi ujung-ke-ujung yang
berfungsi, aturan bisnis yang bisa dijelaskan, administrasi sederhana, dan
implementasi yang bisa dirawat. Hindari: rekayasa berlebihan, infrastruktur tak
perlu, arsitektur skala perusahaan, opsi konfigurasi berlebihan, dependensi
tambahan, alur yang sulit dijelaskan anggota tim non-teknis, **membuat "fase"
baru hanya untuk memperbaiki bug kecil**, dan memperluas lingkup tanpa manfaat
nyata bagi pengguna.

**Jangan merusak desain.** Pertahankan DESIGN.md, tipografi, perilaku responsif,
sistem tema, interaksi peta, dan beranda yang sudah disetujui. Halaman baru harus
terasa bagian dari produk yang sama, bukan templat asing.

**Syarat sebelum bilang selesai.** (1) verifikasi perilaku ujung-ke-ujung yang
sebenarnya; (2) betulkan galat dan regresi yang ditemukan; (3) jalankan uji, tsc,
lint, dan build produksi; (4) periksa tata letak ponsel dan desktop; (5) periksa
perubahan sumber akhir; (6) perbarui dokumentasi; (7) commit. Ringkas laporan
akhirnya — bukan audit teknis yang panjang. Laporkan penghalang hanya kalau
benar-benar tidak bisa diselesaikan sendiri.

## Disiplin commit (wajib)

- **Setiap perubahan, sekecil apa pun, di-commit DAN di-push ke GitHub** sebelum laporan
  disampaikan. Commit lokal saja tidak cukup: pekerjaan yang tidak ada di `origin` sama
  dengan belum selesai, dan deliverable lomba menunjuk ke repo GitHub.
- Pola yang benar: kerjakan → `npx vitest run` / `npx tsc --noEmit` → `git add -A` →
  `git commit` → `git push origin main` → baru lapor.
- Satu perubahan logis = satu commit; jangan menumpuk banyak perubahan dalam satu commit besar.
- Kalau push gagal (jaringan/kredensial), **sebutkan di laporan** sebagai belum terkirim —
  jangan diamkan.

## §16. Invarian panel admin (Fase 05)

- **Otorisasi di server, selalu.** Setiap halaman panel memanggil `wajibAdmin()` dari
  tata letak `(panel)`; setiap aksi tulis memanggil `wajibAdminAksi()` + `periksaCsrf()`.
  Menyembunyikan tombol di peramban bukan otorisasi.
- **Kata sandi tidak pernah lewat argumen perintah.** Provosining membaca masukan
  standar; argumen perintah tercatat di riwayat shell dan jurnal.
- **Tabel admin adalah milik identitas migrasi.** Peran runtime `telusur_app` hanya
  mendapat `SELECT, UPDATE` pada `admin_users`, dan `SELECT, INSERT, DELETE` pada
  `admin_sessions` dan `admin_login_attempts`. Membuat admin pertama HARUS memakai
  identitas pemilik, bukan peran runtime.
- **Tidak ada rute publik ke moderasi.** Panel hanya memanggil operasi Fase 04.
- **Angka pemantauan tidak pernah dihitung di peramban.** Aksi progres resmi memakai
  satu transaksi: simpan → audit → `hitungUlangDalamTransaksi`.
- **Kelompok rute `(publik)` memisahkan shell.** Jangan pindahkan halaman publik keluar
  dari kelompok itu tanpa memindahkan header/footer ke tata letak lain.
- **`/admin/bukti` adalah satu-satunya jalan bukti privat.** Syaratnya sesi sah +
  baris `report_photos` ada + jalur dari `evidenceFilePath`. Tanpa sesi → 404, bukan 401.

## Aturan tetap: daftar pilihan wajib komponen kustom

⛔ **JANGAN memakai `<select>` bawaan peramban sebagai antarmuka pilihan yang terlihat.**
Tampilan daftar `<select>` ditentukan sistem operasi, bukan aplikasi: di tema gelap daftarnya
tetap putih dengan sorotan biru sistem, dan tidak ada satu pun bagiannya yang bisa disetel dari
CSS. Karena itu seluruh aplikasi memakai komponen kustom di `src/components/ui/Select.tsx`.

Berlaku untuk **halaman publik maupun panel admin**, termasuk komponen baru di masa depan.

- **Varian yang dipakai:**
  - `Select` — pilihan tunggal biasa.
  - `compact` — varian ringkas untuk tempat sempit (mis. pemilih bulan/tahun di dalam kalender).
  - `layer="kalender"` — dipakai kalau daftarnya dibuka dari dalam popover lain. Select merender
    daftarnya lewat **portal ke `<body>`**, jadi nilainya harus lebih tinggi daripada popover
    induknya, dan popover induk WAJIB mengabaikan klik di dalam `.select-list`
    (`sasaran.closest(".select-list")`) supaya memilih opsi tidak ikut menutup popover-nya.
  - Pemicu tetap `<button>` dan daftarnya tetap `ul[role=listbox]` — ⛔ jangan menukarnya dengan
    `div` yang bisa diklik: itu menghapus seluruh perilaku papan tombol dan pembaca layar.
- **Semantik form tetap asli:** nilainya dikirim lewat `<input type="hidden">` atau state server,
  jadi nama field, format kirim, dan validasi server tidak berubah.
- **Menyimpan nilai yang perlu dikirim sebagai tanggal** tetap `YYYY-MM-DD`, terpisah dari tampilan
  Bahasa Indonesia (`18 Desember 2026`).
- Khusus menampilkan/menyembunyikan: kalau sebelumnya sebuah halaman memakai tautan atau radio
  (bukan `<select>`) dan tampilannya sudah benar, **jangan diganti** hanya demi keseragaman.

**Cara memeriksa tidak ada yang terlewat:** `grep -rn "<select" src --include=*.tsx` — kemunculan
yang sah hanyalah di dalam komentar penjelasan. Kalau ada elemen `<select>` sungguhan, itu utang
yang harus diselesaikan.
