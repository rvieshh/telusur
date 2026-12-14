/**
 * Tambahan tipe untuk hal yang disediakan halaman ini sendiri.
 *
 * Stats peta hero dipublikasikan ke `window` supaya bisa dibaca alat ukur dari
 * luar (Playwright) tanpa harus menebak-nebak. Isinya bukan data pengguna —
 * hanya angka penggambaran peta.
 */
declare global {
  interface Window {
    __heroMapStats?: {
      /** Jumlah titik matriks yang tergambar. */
      particles: number;
      /** Jarak antar titik di layar, dalam piksel CSS. */
      spacing: number;
      mode: string;
    };
  }
}

export {};
