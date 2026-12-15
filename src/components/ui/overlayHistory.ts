"use client";

/**
 * Riwayat untuk lapisan penghalang (palet pencarian, menu navigasi).
 *
 * Masalah yang diselesaikan: menekan tombol Back bawaan peramban atau sistem
 * saat palet pencarian terbuka MENINGGALKAN halaman, padahal yang diharapkan
 * paletnya menutup. Perbaikannya bukan menahan tombol Back, melainkan
 * menyisipkan SATU entri riwayat sementara saat lapisan dibuka, lalu
 * mengonsumsinya saat lapisan ditutup.
 *
 * Beberapa keputusan yang menentukan:
 *
 *  - Keadaan lapisan disimpan di `history.state`, BUKAN di hash URL. Mengubah
 *    hash akan menggeser posisi gulir dan merusak jangkar bagian.
 *  - URL tidak disentuh sama sekali (`pushState(…, "")`): rute, parameter, dan
 *    hash tetap persis seperti sebelumnya.
 *  - Hanya SATU entri yang boleh hidup. Kalau lapisan kedua dibuka sementara
 *    entri sudah ada (mis. menu ponsel masih terbuka lalu palet dibuka), entri
 *    itu DIPAKAI ULANG, bukan ditambah. Tanpa aturan ini akan tersisa entri
 *    yatim, dan pengguna harus menekan Back beberapa kali untuk keluar.
 *  - Tumpukan pelapis, bukan satu penanda global: kalau ada dua lapisan
 *    penghalang hidup, Back hanya menutup yang paling atas.
 *  - `history.back()` hanya dipanggil kalau entri yang berlaku memang milik
 *    lapisan itu. Kalau bukan, lapisan ditutup tanpa menyentuh riwayat — supaya
 *    penutupan tidak pernah "membawa pergi" halaman.
 */

type Lapisan = { token: string; tutup: () => void; gulir: number };

const KUNCI = "telusurLapisan";

const tumpukan: Lapisan[] = [];
let urutan = 0;
let pendengarSiap = false;
/** Token yang penutupannya kita mulai sendiri, supaya popstate-nya diabaikan. */
let abaikanPopstate: string | null = null;

function keadaanSekarang(): Record<string, unknown> {
  const state = window.history.state;
  return typeof state === "object" && state !== null ? (state as Record<string, unknown>) : {};
}

function tokenSekarang(): unknown {
  return keadaanSekarang()[KUNCI];
}

function onPopstate() {
  if (abaikanPopstate !== null) {
    abaikanPopstate = null;
    return;
  }
  const atas = tumpukan[tumpukan.length - 1];
  if (atas === undefined) {
    return;
  }
  /* Entri milik lapisan atas sudah keluar dari riwayat: tutup lapisan itu,
     dan hanya itu. */
  if (tokenSekarang() !== atas.token) {
    tumpukan.pop();
    atas.tutup();
    /*
     * Peramban memulihkan posisi gulir per entri riwayat, dan itu terjadi
     * SEBELUM baris ini berjalan — jadi halaman terlihat melompat ke posisi
     * lama. Kembalikan ke posisi yang terlihat sebelum lapisan dibuka.
     * Dua bingkai: satu untuk menggabungkan dengan perubahan tata letak,
     * satu lagi untuk menimpa pemulihan bawaan yang datang setelahnya.
     */
    const tujuan = atas.gulir;
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: tujuan })));
  }
}

function siapkanPendengar() {
  if (pendengarSiap) {
    return;
  }
  window.addEventListener("popstate", onPopstate);
  pendengarSiap = true;
}

/**
 * Daftarkan sebuah lapisan penghalang sebagai terbuka. Mengembalikan fungsi
 * untuk melepas pendaftarannya (dipanggil saat komponen dibongkar).
 */
export function bukaLapisan(tutup: () => void): () => void {
  siapkanPendengar();

  const ada = tokenSekarang();
  const pakaiUlang = typeof ada === "string" ? ada : null;
  const token = pakaiUlang ?? `lapisan-${(urutan += 1)}`;

  if (pakaiUlang === null) {
    window.history.pushState({ ...keadaanSekarang(), [KUNCI]: token }, "");
  }

  const lapisan: Lapisan = { token, tutup, gulir: Math.round(window.scrollY) };
  tumpukan.push(lapisan);

  /*
   * Peramban memulihkan posisi gulir PER ENTRI riwayat. Karena kita menyisipkan
   * entri saat lapisan dibuka, keluar dari entri itu akan mengembalikan gulir
   * ke posisi yang tersimpan beberapa saat sebelumnya — halaman terlihat
   * melompat. Selama ada lapisan hidup, pemulihan otomatis dimatikan supaya
   * posisi yang terlihat tetap; dikembalikan ke "auto" setelah lapisan habis.
   */
  const pemulihanSebelum = window.history.scrollRestoration;
  window.history.scrollRestoration = "manual";

  return () => {
    const posisi = tumpukan.indexOf(lapisan);
    if (posisi >= 0) {
      tumpukan.splice(posisi, 1);
    }
    /* Entri hanya dikonsumsi kalau ia memang entri yang berlaku sekarang.
       Kalau bukan (mis. lapisan lain sudah menumpuk di atasnya), biarkan:
       menekan Back tetap menutup lapisan paling atas lebih dulu. */
    if (tumpukan.length === 0) {
      window.history.scrollRestoration = pemulihanSebelum ?? "auto";
    }
    const masihDipakai = tumpukan.some((l) => l.token === token);
    if (tokenSekarang() === token && !masihDipakai) {
      abaikanPopstate = token;
      window.history.back();
    }
  };
}
