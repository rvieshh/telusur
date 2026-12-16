import type { EvidenceClass } from "@/domain/types";
import { classifyEvidence, evidenceWeight, findDuplicatePhotoHash, hammingDistance } from "@/engine/evidence";
import { evidenceThresholds, monitoringThresholds } from "@/engine/thresholds";

/**
 * Validasi OTOMATIS untuk kiriman warga.
 *
 * Berkas ini memisahkan dua hal yang gampang tercampur:
 *   1. keputusan kelayakan — MURNI, bisa diuji tanpa basis data;
 *   2. pengumpulan bukti pendukung (foto, jarak, duplikat) — membaca basis data.
 *
 * Hasilnya disimpan di `reports.validation_json` supaya dashboard admin nanti
 * bisa menampilkan alasan yang bisa dibaca manusia, bukan galat teknis.
 *
 * ⛔ Validasi otomatis TIDAK menyetujui laporan. Ia hanya menghasilkan kelas
 * bukti dan alasan. Persetujuan tetap keputusan moderator, dan moderator pun
 * tidak bisa membuat laporan tidak layak menjadi layak.
 */

export type TemuanDuplikat = {
  jenis: "PERSIS" | "MIRIP";
  reportId: string;
  jarakBit: number;
};

export type RingkasanValidasi = {
  jumlahFoto: number;
  distanceMeters: number | null;
  /** Waktu yang dipakai untuk bobot kesegaran — selalu waktu sisi server. */
  waktuEfektif: string;
  dasarWaktu: "submitted_at" | "taken_at";
  umurHari: number;
  lokasiDalamRadius: boolean;
  radiusMeter: number;
  duplikat: TemuanDuplikat | null;
  /** Alasan berbahasa Indonesia yang bisa langsung ditampilkan ke moderator. */
  alasan: string[];
  peringatan: string[];
};

export type HasilValidasiOtomatis = {
  evidenceClass: EvidenceClass;
  evidenceWeight: number;
  duplicateOfReportId: string | null;
  validation: RingkasanValidasi;
};

/** Keputusan kelayakan — murni, tanpa basis data, tanpa jam dinding. */
export function putuskanKelayakan(masukan: {
  jumlahFoto: number;
  distanceMeters: number | null;
  waktuEfektif: Date;
  sekarang: Date;
  duplikat: TemuanDuplikat | null;
  dasarWaktu: "submitted_at" | "taken_at";
}): { evidenceClass: EvidenceClass; evidenceWeight: number; alasan: string[]; peringatan: string[] } {
  const alasan: string[] = [];
  const peringatan: string[] = [];

  const kelas = classifyEvidence({
    hasPhoto: masukan.jumlahFoto > 0,
    distanceMeters: masukan.distanceMeters,
    takenAt: masukan.waktuEfektif,
    isDuplicate: masukan.duplikat !== null,
  });

  if (masukan.jumlahFoto === 0) {
    alasan.push("Tidak ada foto bukti yang tersimpan bersama laporan ini.");
  } else {
    alasan.push(`${masukan.jumlahFoto} foto tersimpan dan lolos pemeriksaan jenis, ukuran, dan dimensi.`);
  }

  if (masukan.duplikat !== null) {
    alasan.push(
      masukan.duplikat.jenis === "PERSIS"
        ? "Foto ini identik byte-per-byte dengan bukti pada laporan lain, jadi tidak dihitung sebagai bukti baru."
        : `Foto ini mirip bukti pada laporan lain (beda ${masukan.duplikat.jarakBit} bit pada hash perseptual, ambang ${evidenceThresholds.duplicateHammingDistance} bit). Bukti duplikat tidak dihitung dua kali.`,
    );
    peringatan.push("Ada indikasi foto yang sama dikirim lebih dari sekali. Ini indikasi untuk ditinjau, bukan bukti kecurangan.");
  }

  if (masukan.distanceMeters === null) {
    alasan.push("Jarak lokasi laporan ke proyek tidak tersedia, jadi kelayakan bukti belum bisa dinilai.");
  } else if (masukan.distanceMeters > monitoringThresholds.eligibleRadiusMeters) {
    alasan.push(
      `Lokasi laporan berjarak ${Math.round(masukan.distanceMeters)} m dari titik proyek, di luar radius bukti lapangan ${monitoringThresholds.eligibleRadiusMeters} m.`,
    );
  } else {
    alasan.push(
      `Lokasi laporan berjarak ${Math.round(masukan.distanceMeters)} m dari titik proyek, di dalam radius bukti lapangan ${monitoringThresholds.eligibleRadiusMeters} m.`,
    );
  }

  const umurHari = Math.max(0, Math.round((masukan.sekarang.getTime() - masukan.waktuEfektif.getTime()) / 86_400_000));
  if (masukan.dasarWaktu === "submitted_at") {
    peringatan.push(
      "Waktu pemotretan tidak tersedia — memilih berkas tidak membuktikan kapan foto diambil. Bobot kesegaran memakai waktu kirim yang dicatat server.",
    );
  } else {
    alasan.push("Waktu pemotretan tersedia dari metadata dan dipakai sebagai dasar bobot kesegaran.");
  }

  const bobot =
    kelas === "LAYAK" && masukan.distanceMeters !== null
      ? evidenceWeight({ distanceMeters: masukan.distanceMeters, takenAt: masukan.waktuEfektif }, masukan.sekarang)
      : 0;

  alasan.push(
    kelas === "LAYAK"
      ? `Bukti dinilai LAYAK dengan bobot ${bobot.toFixed(3).replace(".", ",")} (jarak, kesegaran ${umurHari} hari).`
      : `Bukti belum memenuhi syarat kontribusi pemantauan (kelas ${kelas}), jadi bobotnya 0 sampai ditinjau.`,
  );

  return { evidenceClass: kelas, evidenceWeight: bobot, alasan, peringatan };
}

export type FotoDiketahui = {
  reportId: string;
  storageKey: string;
  sha256Hash: string;
  perceptualHash: string;
};

/**
 * Mencari duplikat di antara foto yang sudah tersimpan.
 *
 * Dua tingkat, sesuai metodologi yang sudah berlaku: hash SHA-256 untuk berkas
 * yang PERSIS sama, dan ambang jarak Hamming 5 bit untuk gambar yang mirip.
 * Keduanya indikasi yang perlu ditinjau, bukan bukti kecurangan.
 */
export function cariDuplikat(
  fotoBaru: { sha256Hash: string; perceptualHash: string }[],
  fotoDiketahui: FotoDiketahui[],
): TemuanDuplikat | null {
  for (const baru of fotoBaru) {
    const persis = fotoDiketahui.find((lama) => lama.sha256Hash === baru.sha256Hash);
    if (persis !== undefined) {
      return { jenis: "PERSIS", reportId: persis.reportId, jarakBit: 0 };
    }
  }

  for (const baru of fotoBaru) {
    const mirip = findDuplicatePhotoHash(
      baru.perceptualHash,
      fotoDiketahui.map((lama) => lama.perceptualHash),
    );
    if (mirip !== null) {
      const asal = fotoDiketahui.find((lama) => lama.perceptualHash === mirip);
      if (asal !== undefined) {
        return {
          jenis: "MIRIP",
          reportId: asal.reportId,
          jarakBit: hammingDistance(baru.perceptualHash, mirip),
        };
      }
    }
  }

  return null;
}
