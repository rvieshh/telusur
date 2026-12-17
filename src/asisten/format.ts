/**
 * Pengurai format jawaban asisten (tanpa JSX — sengaja dipisah).
 *
 * Model bahasa menjawab memakai penanda Markdown sederhana (`**tebal**`,
 * `*miring*`, `` `kode` ``, daftar bernomor, daftar butir). Sebelumnya teks itu
 * ditampilkan apa adanya sehingga penandanya ikut terbaca pengguna.
 *
 * Berkas ini hanya mengubah TEKS menjadi struktur; perenderannya ada di
 * `src/components/site/FormatJawaban.tsx`. Pemisahan ini bukan gaya-gayaan:
 * perender butuh JSX, sedangkan vitest proyek ini tidak mentransformasi JSX di
 * berkas `.tsx` yang diimpor langsung oleh uji — jadi logika yang perlu diuji
 * ditaruh di berkas `.ts` biasa.
 *
 * Sengaja TIDAK mendukung gambar, tabel, atau tautan dari model: tautan proyek
 * sudah disediakan terpisah oleh server sebagai daftar rujukan resmi.
 */

export type BagianTeks = { jenis: "teks" | "tebal" | "miring" | "kode"; isi: string };

export type BlokJawaban =
  | { jenis: "paragraf"; isi: BagianTeks[] }
  | { jenis: "daftar"; berurut: boolean; mulai: number; butir: BagianTeks[][] };

/** Penanda dalam satu baris: tebal, miring, dan kode. */
const POLA_DALAM_BARIS = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/;

/** Memecah satu baris menjadi potongan teks, tebal, miring, dan kode. */
export function pecahTeks(teks: string): BagianTeks[] {
  const hasil: BagianTeks[] = [];
  let sisa = teks;

  while (sisa !== "") {
    const cocok = POLA_DALAM_BARIS.exec(sisa);
    if (cocok === null) {
      hasil.push({ jenis: "teks", isi: sisa });
      break;
    }
    if (cocok.index > 0) {
      hasil.push({ jenis: "teks", isi: sisa.slice(0, cocok.index) });
    }

    const penanda = cocok[0];
    if (penanda.startsWith("**") && penanda.length > 4) {
      hasil.push({ jenis: "tebal", isi: penanda.slice(2, -2) });
    } else if (penanda.startsWith("`") && penanda.length > 2) {
      hasil.push({ jenis: "kode", isi: penanda.slice(1, -1) });
    } else if (penanda.length > 2) {
      hasil.push({ jenis: "miring", isi: penanda.slice(1, -1) });
    } else {
      // Penanda menggantung tanpa pasangan: biarkan sebagai teks biasa.
      hasil.push({ jenis: "teks", isi: penanda });
    }

    sisa = sisa.slice(cocok.index + penanda.length);
  }

  return hasil;
}

/** Memecah jawaban menjadi paragraf dan daftar. */
export function bagiBlok(teks: string): BlokJawaban[] {
  const blok: BlokJawaban[] = [];
  const baris = teks.replace(/\r/g, "").split("\n");

  let paragraf: string[] = [];
  let daftar: { berurut: boolean; mulai: number; butir: string[] } | null = null;

  const tutupParagraf = () => {
    if (paragraf.length === 0) return;
    blok.push({ jenis: "paragraf", isi: pecahTeks(paragraf.join(" ")) });
    paragraf = [];
  };

  const tutupDaftar = () => {
    if (daftar === null) return;
    blok.push({
      jenis: "daftar",
      berurut: daftar.berurut,
      mulai: daftar.mulai,
      butir: daftar.butir.map((b) => pecahTeks(b)),
    });
    daftar = null;
  };

  for (const barisMentah of baris) {
    const b = barisMentah.trim();

    if (b === "") {
      tutupParagraf();
      tutupDaftar();
      continue;
    }

    const butirNomor = /^(\d{1,3})[.)]\s+(.*)$/.exec(b);
    if (butirNomor !== null) {
      // `noUncheckedIndexedAccess` membuat grup tangkapan bertipe `string | undefined`,
      // jadi keberadaannya diperiksa eksplisit alih-alih di-assert.
      const nomorAwal = butirNomor[1];
      const isiButir = butirNomor[2];
      if (nomorAwal === undefined || isiButir === undefined) continue;
      tutupParagraf();
      if (daftar === null || !daftar.berurut) {
        tutupDaftar();
        daftar = { berurut: true, mulai: Number(nomorAwal), butir: [] };
      }
      daftar.butir.push(isiButir);
      continue;
    }

    const butirBulat = /^[-*\u2022]\s+(.*)$/.exec(b);
    if (butirBulat !== null) {
      const isiButir = butirBulat[1];
      if (isiButir === undefined) continue;
      tutupParagraf();
      if (daftar === null || daftar.berurut) {
        tutupDaftar();
        daftar = { berurut: false, mulai: 1, butir: [] };
      }
      daftar.butir.push(isiButir);
      continue;
    }

    // Judul Markdown (#, ##, ...) menjadi paragraf tebal: panel percakapan tidak
    // punya tingkat judul sendiri.
    const judul = /^#{1,4}\s+(.*)$/.exec(b);
    if (judul !== null) {
      const isiJudul = judul[1];
      if (isiJudul === undefined) continue;
      tutupParagraf();
      tutupDaftar();
      blok.push({ jenis: "paragraf", isi: [{ jenis: "tebal", isi: isiJudul }] });
      continue;
    }

    tutupDaftar();
    paragraf.push(b);
  }

  tutupParagraf();
  tutupDaftar();
  return blok;
}
