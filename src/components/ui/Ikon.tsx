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
