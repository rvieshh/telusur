/**
 * Tambahan tipe untuk hal yang disediakan halaman ini sendiri.
 *
 * Stats bingkai hero dipublikasikan ke `window` supaya bisa dibaca alat ukur
 * dari luar (Playwright) tanpa harus menebak-nebak. Isinya bukan data
 * pengguna — hanya angka kinerja.
 */
declare global {
  interface Window {
    __heroFrameStats?: {
      scale: number;
      mode: string;
      particles: number;
    };
  }
}

export {};
