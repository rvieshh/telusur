/**
 * Ikon SVG sebaris (inline) untuk antarmuka Telusur.
 *
 * Sengaja digambar tangan sebagai jalur SVG, bukan emoji atau karakter Unicode:
 * emoji tampil berbeda di tiap sistem operasi, tidak bisa diatur ketebalan
 * garisnya, dan tidak ikut warna teks. Semua ikon di sini memakai `currentColor`
 * sehingga otomatis menyesuaikan tema terang maupun gelap, dan `aria-hidden`
 * karena maknanya selalu disampaikan oleh teks atau atribut aria elemen induknya.
 *
 * Ketebalan garis diseragamkan pada 1,7 dan ukuran bawaan 19px.
 */

type SifatIkon = {
  /** Ukuran sisi ikon dalam piksel. Bawaannya 19. */
  ukuran?: number;
};

const sifatUmum = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: "false" as const,
};

/** Mata terbuka — "kata sandi sedang terlihat". */
export function IkonMata({ ukuran = 19 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M2.6 12S6.1 5.6 12 5.6 21.4 12 21.4 12 17.9 18.4 12 18.4 2.6 12 2.6 12Z" />
      <circle cx="12" cy="12" r="3.15" />
    </svg>
  );
}

/** Mata tertutup — "kata sandi sedang disembunyikan". */
export function IkonMataTertutup({ ukuran = 19 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M2.6 12S6.1 5.6 12 5.6c1.7 0 3.2 0.6 4.4 1.5" />
      <path d="M19.3 8.4c1.3 1.4 2.1 2.9 2.1 3.6 0 0-3.5 6.4-9.4 6.4-1.4 0-2.6-0.4-3.7-1" />
      <path d="M9.9 9.9a3.15 3.15 0 0 0 4.3 4.3" />
      <path d="M3.6 3.6l16.8 16.8" />
    </svg>
  );
}

/** Panah ke kiri — tautan kembali. */
export function IkonPanahKiri({ ukuran = 16 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  );
}

/** Panah ke kanan — penanda bahwa baris saran bisa diklik. */
export function IkonPanahKanan({ ukuran = 16 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Percikan — penanda identitas asisten. */
export function IkonAsisten({ ukuran = 20 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M12 3.4l1.9 5.1 5.1 1.9-5.1 1.9L12 17.4l-1.9-5.1L5 10.4l5.1-1.9L12 3.4Z" />
      <path d="M18.4 15.6l.75 2 2 .75-2 .75-.75 2-.75-2-2-.75 2-.75.75-2Z" />
    </svg>
  );
}

/** Silang — menutup panel. */
export function IkonTutup({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

/** Percakapan baru — gelembung dengan tanda tambah. */
export function IkonPercakapanBaru({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M20 13.5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.2V6.5A2.5 2.5 0 0 1 7.5 4h10A2.5 2.5 0 0 1 20 6.5v7Z" />
      <path d="M12 8.2v5.2" />
      <path d="M9.4 10.8h5.2" />
    </svg>
  );
}

/** Panah ke atas — mengirim pesan. */
export function IkonKirim({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum} strokeWidth={2}>
      <path d="M12 19V5" />
      <path d="M6 11l6-6 6 6" />
    </svg>
  );
}

/** Segitiga peringatan — saran tentang proyek berstatus anomali. */
export function IkonPeringatan({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M10.6 4.3 3.4 17a1.6 1.6 0 0 0 1.4 2.4h14.4a1.6 1.6 0 0 0 1.4-2.4L13.4 4.3a1.6 1.6 0 0 0-2.8 0Z" />
      <path d="M12 9.4v4" />
      <path d="M12 16.4h.01" />
    </svg>
  );
}

/** Lingkaran informasi — saran tentang arti status. */
export function IkonInfo({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 11.2v5" />
      <path d="M12 8.1h.01" />
    </svg>
  );
}

/** Kamera — saran tentang cara melaporkan kondisi. */
export function IkonKamera({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M4 8.6A2.4 2.4 0 0 1 6.4 6.2h1.3l1-1.6a1.2 1.2 0 0 1 1-.6h4.6a1.2 1.2 0 0 1 1 .6l1 1.6h1.3A2.4 2.4 0 0 1 20 8.6v8.2a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 16.8V8.6Z" />
      <circle cx="12" cy="12.6" r="3" />
    </svg>
  );
}

/** Diagram batang — saran tentang perbandingan progres. */
export function IkonBanding({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M4 20h16" />
      <path d="M8 20V11.5" />
      <path d="M12 20V7" />
      <path d="M16 20v-6" />
    </svg>
  );
}

/** Dua lembar bertumpuk — menyalin jawaban. */
export function IkonSalin({ ukuran = 16 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="9" y="9" width="11" height="11" rx="2.2" />
      <path d="M15 5.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 5.5 15" />
    </svg>
  );
}

/** Panah melingkar — meminta jawaban baru. */
export function IkonUlang({ ukuran = 16 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M20 11.5a8 8 0 1 0-2.6 6.1" />
      <path d="M20 5.5v6h-6" />
    </svg>
  );
}

/** Foto dengan tanda tambah — menambahkan bukti kondisi lapangan. */
export function IkonTambahFoto({ ukuran = 19 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="3" y="5" width="18" height="14" rx="2.4" />
      <path d="M3.5 16.5l4.3-4a2 2 0 0 1 2.7 0l3.4 3.2" />
      <path d="M15.5 15.2l1.6-1.5a2 2 0 0 1 2.7 0l1.4 1.3" />
      <circle cx="9" cy="10" r="1.4" />
      <path d="M12 2.2v4.6M9.7 4.5h4.6" />
    </svg>
  );
}

/** Tumpukan gambar — memilih dari galeri perangkat. */
export function IkonGaleri({ ukuran = 19 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="3" y="6" width="15" height="12" rx="2.2" />
      <path d="M6 3.4h12.5A2.5 2.5 0 0 1 21 5.9v9.6" />
      <path d="M3.6 15.6l3.6-3.3a1.8 1.8 0 0 1 2.4 0l3 2.8" />
      <circle cx="7.6" cy="10.2" r="1.2" />
    </svg>
  );
}

/** Silang tipis — membuang satu butir, berbeda dari IkonTutup yang menutup lapisan. */
export function IkonSilang({ ukuran = 15 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

/** Pin lokasi — mengambil titik pelapor. */
export function IkonLokasi({ ukuran = 19 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M12 21.2s6.6-5.4 6.6-10.4a6.6 6.6 0 1 0-13.2 0c0 5 6.6 10.4 6.6 10.4z" />
      <circle cx="12" cy="10.5" r="2.4" />
    </svg>
  );
}

/** Kaca pembesar — mencari proyek. */
export function IkonCari({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <circle cx="10.8" cy="10.8" r="6.4" />
      <path d="M15.6 15.6L20.5 20.5" />
    </svg>
  );
}

/** Centang — menandai langkah ringkasan yang sudah lengkap. */
export function IkonCentang({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M5 12.8l4.6 4.4L19 6.6" />
    </svg>
  );
}

/** Perisai bercentang — pemeriksaan keamanan dan peninjauan manusia. */
export function IkonPerisai({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M12 3.4l6.8 2.4v5.4c0 4.3-2.8 7.6-6.8 9.2-4-1.6-6.8-4.9-6.8-9.2V5.8z" />
      <path d="M8.9 11.9l2.2 2.1 4-4.3" />
    </svg>
  );
}

/** Persentase — menandai langkah perkiraan progress di ringkasan. */
export function IkonPersen({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M6 18L18 6" />
      <circle cx="7.4" cy="7.4" r="2.6" />
      <circle cx="16.6" cy="16.6" r="2.6" />
    </svg>
  );
}

/** Kotak-kotak ringkasan — butir pertama navigasi panel. */
export function IkonRingkasan({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

/** Map lipat — kelola proyek. */
export function IkonProyek({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M3.5 7.2A2 2 0 0 1 5.5 5.2h3.3l2 2.2h7.7a2 2 0 0 1 2 2v7.4a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" />
    </svg>
  );
}

/** Lembar dengan tanda centang — laporan warga. */
export function IkonLaporan({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M6.5 3.5h7.2L19 9v10.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-14A1.5 1.5 0 0 1 6.5 3.5z" />
      <path d="M13.5 3.6V9H19" />
      <path d="M8.8 15.2l2 2 3.6-3.9" />
    </svg>
  );
}

/** Jam dengan panah balik — riwayat aktivitas. */
export function IkonRiwayat({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1" />
      <path d="M3.4 4.4v5h5" />
      <path d="M12 8.2V12l2.8 1.7" />
    </svg>
  );
}

/** Tiga garis — membuka laci navigasi di layar sempit. */
export function IkonMenu({ ukuran = 18 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

/** Pintu dengan panah keluar — keluar dari panel. */
export function IkonKeluar({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M14.5 4.5h3A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5h-3" />
      <path d="M10 8.2L6.2 12l3.8 3.8" />
      <path d="M6.4 12H15" />
    </svg>
  );
}

/** Kalender — memicu pemilih tanggal. */
export function IkonKalender({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.4" />
      <path d="M3.6 9.6h16.8M8 3.6v3M16 3.6v3" />
      <path d="M7.6 13.4h2M11 13.4h2M14.4 13.4h2M7.6 16.8h2M11 16.8h2" />
    </svg>
  );
}

/** Bidang dengan garis — menutup sisi panel agar isi lebih lega. */
export function IkonSisi({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.4" />
      <path d="M9.5 4.6v14.8" />
    </svg>
  );
}

/** Panah ke atas — mengirim pesan dari komposer asisten. */
export function IkonPanahAtas({ ukuran = 17 }: SifatIkon) {
  return (
    <svg viewBox="0 0 24 24" width={ukuran} height={ukuran} {...sifatUmum}>
      <path d="M12 19.5V5.2" />
      <path d="M6.2 11l5.8-5.8 5.8 5.8" />
    </svg>
  );
}
