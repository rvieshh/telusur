import { z } from "zod";

/**
 * Validasi sisi server untuk kiriman laporan warga.
 *
 * Berkas ini SENGAJA murni: tidak menyentuh basis data, berkas, atau jaringan.
 * Semua aturan yang bisa diuji tanpa infrastruktur ada di sini, sehingga bisa
 * diuji cepat dan sehingga server tidak pernah bergantung pada validasi
 * peramban — peramban bisa saja versi lama, atau dimatikan sama sekali.
 */

/** Batas panjang catatan. Dipakai juga oleh antarmuka supaya angkanya satu sumber. */
export const BATAS_CATATAN = 500;

/** Batas panjang nama tampilan publik untuk laporan non-anonim. */
export const BATAS_NAMA_TAMPILAN = 40;

/** Rentang koordinat yang sah untuk seluruh bumi. */
const LATITUDE_MIN = -90;
const LATITUDE_MAX = 90;
const LONGITUDE_MIN = -180;
const LONGITUDE_MAX = 180;

export type HasilValidasi<T> =
  | { sah: true; nilai: T }
  | { sah: false; pesan: string };

function gagal<T>(pesan: string): HasilValidasi<T> {
  return { sah: false, pesan };
}

/**
 * Progress yang dilaporkan: bilangan bulat 0–100.
 *
 * Nilai kosong DITOLAK, bukan dianggap 0. Slider yang belum disentuh tidak
 * boleh diam-diam terkirim sebagai "belum dimulai".
 */
export function periksaProgress(masukan: FormDataEntryValue | null): HasilValidasi<number> {
  if (masukan === null || typeof masukan !== "string" || masukan.trim() === "") {
    return gagal("Pilih perkiraan progress pembangunan terlebih dahulu.");
  }
  const nilai = Number(masukan);
  if (!Number.isFinite(nilai) || !Number.isInteger(nilai)) {
    return gagal("Progress harus berupa angka bulat 0 sampai 100.");
  }
  if (nilai < 0 || nilai > 100) {
    return gagal("Progress harus berada di antara 0 dan 100.");
  }
  return { sah: true, nilai };
}

/** Koordinat: wajib, angka, dalam rentang bumi. */
export function periksaKoordinat(
  latitude: FormDataEntryValue | null,
  longitude: FormDataEntryValue | null,
): HasilValidasi<{ latitude: number; longitude: number }> {
  if (latitude === null || longitude === null) {
    return gagal(
      "Lokasi wajib diambil sebelum mengirim laporan. Tekan “Ambil Lokasi Saya” dan izinkan akses lokasi.",
    );
  }
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return gagal("Koordinat lokasi tidak berbentuk angka.");
  }
  if (lat < LATITUDE_MIN || lat > LATITUDE_MAX || lon < LONGITUDE_MIN || lon > LONGITUDE_MAX) {
    return gagal("Koordinat lokasi berada di luar rentang yang masuk akal.");
  }
  return { sah: true, nilai: { latitude: lat, longitude: lon } };
}

/**
 * Ketelitian lokasi dari perangkat: opsional, tapi kalau ada harus masuk akal.
 * Nilai negatif atau tak terbatas ditolak — itu tanda data rusak, bukan data.
 */
export function periksaKetelitian(masukan: FormDataEntryValue | null): HasilValidasi<number | null> {
  if (masukan === null || typeof masukan !== "string" || masukan.trim() === "") {
    return { sah: true, nilai: null };
  }
  const nilai = Number(masukan);
  if (!Number.isFinite(nilai) || nilai < 0 || nilai > 100_000) {
    return gagal("Nilai ketelitian lokasi tidak wajar.");
  }
  return { sah: true, nilai };
}

/** Catatan: opsional. Isinya diperlakukan sebagai teks biasa, tidak pernah HTML. */
export function periksaCatatan(masukan: FormDataEntryValue | null): HasilValidasi<string | null> {
  if (masukan === null || typeof masukan !== "string") {
    return { sah: true, nilai: null };
  }
  const teks = masukan.trim();
  if (teks === "") {
    return { sah: true, nilai: null };
  }
  if (teks.length > BATAS_CATATAN) {
    return gagal(`Catatan terlalu panjang: maksimal ${BATAS_CATATAN} karakter.`);
  }
  // Karakter kontrol dibuang: tidak ada gunanya di catatan, dan bisa merusak
  // tampilan linimasa atau berkas ekspor di kemudian hari.
  const bersih = teks.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return { sah: true, nilai: bersih === "" ? null : bersih };
}

/** Nama tampilan publik: hanya dipakai kalau pelapor memilih non-anonim. */
export function periksaNamaTampilan(
  masukan: FormDataEntryValue | null,
  isAnonymous: boolean,
): HasilValidasi<string | null> {
  if (isAnonymous) {
    return { sah: true, nilai: null };
  }
  if (masukan === null || typeof masukan !== "string") {
    return { sah: true, nilai: null };
  }
  const teks = masukan.trim();
  if (teks === "") {
    return { sah: true, nilai: null };
  }
  if (teks.length > BATAS_NAMA_TAMPILAN) {
    return gagal(`Nama tampilan maksimal ${BATAS_NAMA_TAMPILAN} karakter.`);
  }
  return { sah: true, nilai: teks.replace(/\s+/g, " ") };
}

/** Pernyataan pelapor. Wajib: tanpa itu laporan tidak boleh terkirim. */
export function periksaPernyataan(masukan: FormDataEntryValue | null): HasilValidasi<true> {
  if (masukan !== "ya") {
    return gagal(
      "Centang pernyataan bahwa laporan ini berisi pengamatan Anda sendiri dan akan ditinjau sebelum tayang.",
    );
  }
  return { sah: true, nilai: true };
}

/**
 * Jumlah foto.
 *
 * Minimal satu dan maksimal sesuai kebijakan penyimpanan yang sudah berlaku
 * (`EVIDENCE_MAX_PER_REPORT`, bawaannya 3).
 */
export function periksaJumlahFoto(jumlah: number, batas: number): HasilValidasi<number> {
  if (jumlah < 1) {
    return gagal("Sertakan minimal satu foto kondisi lapangan.");
  }
  if (jumlah > batas) {
    return gagal(`Jumlah foto melebihi batas ${batas} foto per laporan.`);
  }
  return { sah: true, nilai: jumlah };
}

/** Skema parameter yang datang sebagai teks biasa (bukan berkas). */
export const skemaParamTeks = z.object({
  projectSlug: z.string().min(1).max(120),
});

/**
 * Verifikasi asal permintaan yang ringan.
 *
 * Bukan pengaman utama — pengaman utamanya adalah validasi nilai, peran basis
 * data terbatas, dan cookie perangkat. Ini hanya menutup kasus paling murah:
 * halaman lain yang mengirim formulir ke API kita dari peramban pengunjung.
 */
export function asalDiizinkan(origin: string | null, secFetchSite: string | null, host: string | null): boolean {
  if (host === null) {
    return false;
  }
  if (secFetchSite !== null && secFetchSite !== "same-origin" && secFetchSite !== "same-site") {
    return false;
  }
  if (origin === null) {
    // Tanpa header Origin: permintaan dari alat non-peramban (mis. pengujian).
    // Diterima, karena validasi nilai tetap berjalan penuh.
    return true;
  }
  try {
    const asal = new URL(origin);
    return asal.host === host;
  } catch {
    return false;
  }
}
