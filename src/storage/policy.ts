import { randomUUID } from "node:crypto";
import { mkdir, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { configuration } from "@/config";
import { evidenceFilePath } from "@/storage/localEvidence";

/**
 * Kontrak penyimpanan bukti: apa yang boleh masuk, dan bagaimana berkas
 * dirapikan.
 *
 * Dua kelompok, sengaja dalam satu berkas supaya aturan "apa yang sah" dan
 * "apa yang dibersihkan" tidak pernah terpisah:
 *
 *  1. Pemeriksaan unggahan (dipakai alur pengiriman laporan di fase berikutnya).
 *  2. Pemeriksaan kesehatan penyimpanan & pembersihan berkas.
 *
 * Bentuk berkas ditentukan dari ISI berkas (magic bytes), bukan dari ekstensi
 * atau jenis MIME yang dikirim peramban — keduanya berasal dari klien dan bisa
 * diklaim apa saja.
 *
 * ⛔ Modul ini TIDAK menghapus bukti yang sudah diterima. Pembersihan hanya
 * menyentuh berkas yang tidak punya baris rujukan, dan itu pun harus diminta
 * secara eksplisit (`--hapus`).
 */

/* ── 1. Pemeriksaan unggahan ───────────────────────────────────────────── */

export type FormatCitra = { mime: string; ekstensi: string; cocok: (b: Buffer) => boolean };

function mulai(bytes: Buffer, tanda: number[], geser = 0): boolean {
  if (bytes.length < geser + tanda.length) {
    return false;
  }
  return tanda.every((b, i) => bytes[geser + i] === b);
}

export const FORMAT_DIIZINKAN: FormatCitra[] = [
  {
    mime: "image/jpeg",
    ekstensi: "jpg",
    cocok: (b) => mulai(b, [0xff, 0xd8, 0xff]),
  },
  {
    mime: "image/png",
    ekstensi: "png",
    cocok: (b) => mulai(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    mime: "image/webp",
    ekstensi: "webp",
    // "RIFF" di awal, "WEBP" di offset 8.
    cocok: (b) => mulai(b, [0x52, 0x49, 0x46, 0x46]) && mulai(b, [0x57, 0x45, 0x42, 0x50], 8),
  },
];

/** Jenis citra menurut isi berkasnya, atau null kalau tidak dikenali. */
export function kenaliJenisCitra(bytes: Buffer): FormatCitra | null {
  return FORMAT_DIIZINKAN.find((format) => format.cocok(bytes)) ?? null;
}

export type HasilPemeriksaan =
  | { sah: true; format: FormatCitra; lebar: number; tinggi: number }
  | { sah: false; alasan: string };

/**
 * Pemeriksaan satu berkas sebelum disimpan.
 *
 * Urutannya disengaja: ukuran dulu (paling murah), lalu jenis dari isi berkas,
 * baru dimensi (butuh mendekode gambar). `jumlahTersimpan` dipakai untuk batas
 * jumlah foto per laporan.
 */
export async function periksaBerkasUnggahan(
  bytes: Buffer,
  jumlahTersimpan = 0,
): Promise<HasilPemeriksaan> {
  if (bytes.length === 0) {
    return { sah: false, alasan: "berkas kosong" };
  }
  if (jumlahTersimpan >= configuration.EVIDENCE_MAX_PER_REPORT) {
    return {
      sah: false,
      alasan: `jumlah foto per laporan sudah mencapai batas ${configuration.EVIDENCE_MAX_PER_REPORT}`,
    };
  }
  if (bytes.length > configuration.EVIDENCE_MAX_BYTES) {
    const mb = (configuration.EVIDENCE_MAX_BYTES / 1024 / 1024).toFixed(1).replace(".", ",");
    return { sah: false, alasan: `ukuran melebihi batas ${mb} MB` };
  }

  const format = kenaliJenisCitra(bytes);
  if (format === null) {
    return { sah: false, alasan: "isi berkas bukan JPEG, PNG, atau WebP" };
  }

  let lebar: number;
  let tinggi: number;
  try {
    const meta = await sharp(bytes, { limitInputPixels: configuration.EVIDENCE_MAX_PIXELS }).metadata();
    if (meta.width === undefined || meta.height === undefined) {
      return { sah: false, alasan: "dimensi gambar tidak terbaca" };
    }
    lebar = meta.width;
    tinggi = meta.height;
  } catch {
    /* sharp menolak berkas yang rusak ATAU yang melewati batas piksel. Keduanya
       berarti berkas ini tidak boleh disimpan. */
    return { sah: false, alasan: "gambar tidak dapat dibaca atau melewati batas dimensi" };
  }

  if (lebar * tinggi > configuration.EVIDENCE_MAX_PIXELS) {
    return {
      sah: false,
      alasan: `dimensi ${lebar}×${tinggi} melewati batas ${configuration.EVIDENCE_MAX_PIXELS} piksel`,
    };
  }

  return { sah: true, format, lebar, tinggi };
}

/**
 * Kunci penyimpanan dibuat server: satu folder per bulan, nama acak.
 *
 * Nama kiriman pengguna tidak pernah menyentuh jalur berkas, jadi tidak ada
 * teks dari luar yang bisa menimbulkan `..`, garis miring, atau nama kosong.
 */
export function buatKunciPenyimpanan(format: FormatCitra, saat = new Date()): string {
  const bulan = `${saat.getUTCFullYear()}-${String(saat.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${bulan}/${randomUUID()}.${format.ekstensi}`;
}

/* ── 2. Kesehatan penyimpanan & pembersihan ────────────────────────────── */

export type KesehatanPenyimpanan = {
  totalBaris: number;
  totalBerkas: number;
  /** Baris yang berkasnya tidak ada di disk. */
  hilang: string[];
  /** Kunci penyimpanan yang tidak dirujuk baris mana pun. */
  yatim: string[];
  /** Berkas yatim yang masih dalam masa tenggang, belum diusulkan hapus. */
  dalamTenggang: string[];
};

/**
 * Membandingkan baris basis data dengan isi direktori.
 *
 * Dua arah selalu diperiksa: baris tanpa berkas (hilang) dan berkas tanpa baris
 * (yatim). Arah pertama adalah masalah serius; arah kedua biasanya sisa unggahan
 * yang gagal, dan itulah yang boleh dibersihkan.
 */
export async function periksaKesehatanPenyimpanan(
  kunciDariBasisData: string[],
  sekarang = new Date(),
): Promise<KesehatanPenyimpanan> {
  const akar = configuration.EVIDENCE_STORAGE_DIRECTORY;
  const baris = new Set(kunciDariBasisData);

  const berkas: { kunci: string; waktu: number }[] = [];
  async function telusuri(folder: string, awalan: string): Promise<void> {
    let isi;
    try {
      isi = await readdir(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entri of isi) {
      const kunci = awalan === "" ? entri.name : `${awalan}/${entri.name}`;
      if (entri.isDirectory()) {
        await telusuri(path.join(folder, entri.name), kunci);
        continue;
      }
      const info = await stat(path.join(folder, entri.name));
      berkas.push({ kunci, waktu: info.mtimeMs });
    }
  }
  await telusuri(akar, "");

  const adaDiDisk = new Set(berkas.map((b) => b.kunci));
  const hilang = kunciDariBasisData.filter((kunci) => !adaDiDisk.has(kunci));
  const yatim: string[] = [];
  const dalamTenggang: string[] = [];
  const batas = sekarang.getTime() - configuration.EVIDENCE_GRACE_HOURS * 3_600_000;

  for (const item of berkas) {
    if (baris.has(item.kunci)) {
      continue;
    }
    if (item.waktu > batas) {
      dalamTenggang.push(item.kunci);
    } else {
      yatim.push(item.kunci);
    }
  }

  return {
    totalBaris: baris.size,
    totalBerkas: berkas.length,
    hilang,
    yatim,
    dalamTenggang,
  };
}

/**
 * Menghapus berkas yatim. Tanpa `hapus: true` fungsi ini hanya melaporkan.
 * ⛔ Bukti yang masih dirujuk baris tidak pernah masuk daftar hapus.
 */
export async function bersihkanBerkasYatim(
  yatim: string[],
  { hapus = false }: { hapus?: boolean } = {},
): Promise<{ dihapus: string[]; gagal: string[] }> {
  if (!hapus) {
    return { dihapus: [], gagal: [] };
  }
  const dihapus: string[] = [];
  const gagal: string[] = [];
  for (const kunci of yatim) {
    try {
      await unlink(evidenceFilePath(kunci));
      dihapus.push(kunci);
    } catch {
      gagal.push(kunci);
    }
  }
  return { dihapus, gagal };
}

/** Menyiapkan direktori penyimpanan bila belum ada (dipakai saat mulai). */
export async function siapkanDirektoriBukti(): Promise<string> {
  const akar = configuration.EVIDENCE_STORAGE_DIRECTORY;
  await mkdir(akar, { recursive: true, mode: 0o750 });
  return akar;
}
