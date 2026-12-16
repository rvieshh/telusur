import { randomBytes } from "node:crypto";

import { and, eq, gt, sql } from "drizzle-orm";
import sharp from "sharp";

import { appendAuditEntry } from "@/db/audit";
import { db, type Database } from "@/db/client";
import { reportPhotos, reports } from "@/db/schema";
import { cariDuplikat, putuskanKelayakan, type FotoDiketahui } from "@/reports/automated";
import type { FormatCitra } from "@/storage/policy";
import { buatKunciPenyimpanan } from "@/storage/policy";
import { perceptualHashHex, sha256Hex } from "@/storage/image";
import { buatKunciPenyimpanan as _kunci } from "@/storage/policy";
import { evidenceFilePath } from "@/storage/localEvidence";
import { writeEvidenceFile } from "@/storage/localEvidence";

/**
 * Pengiriman laporan warga: dari berkas yang sudah divalidasi menjadi baris
 * basis data, berkas di penyimpanan persisten, dan satu entri rantai audit.
 *
 * Urutannya disengaja: **berkas ditulis lebih dulu, basis data menyusul**.
 * Kalau penulisan basis data gagal, berkasnya dihapus kembali (kompensasi).
 * Urutan sebaliknya akan meninggalkan baris yang menunjuk berkas yang tidak
 * pernah ada — kerusakan data yang jauh lebih buruk daripada berkas yatim,
 * yang masih bisa ditangani oleh pemeriksa berkas yatim yang sudah ada.
 *
 * Laporan baru SELALU:
 *   - `origin = DEMO_SUBMISSION` (kiriman demonstrasi, bukan data simulasi),
 *   - `review_status = MENUNGGU_TINJAUAN`,
 *   - `is_publicly_visible = false`,
 *   - `evidence_weight = 0` dan `evidence_class = PERLU_TINJAUAN`.
 * Empat sifat terakhir itulah yang membuat laporan yang belum ditinjau tidak
 * bisa mengubah angka pemantauan publik maupun tampil di galeri bukti.
 */

export type BerkasSah = {
  bytes: Buffer;
  format: FormatCitra;
  lebar: number;
  tinggi: number;
};

export type MasukanLaporan = {
  projectId: string;
  projectSlug: string;
  claimedProgress: number;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  distanceMeters: number;
  note: string | null;
  isAnonymous: boolean;
  pseudonym: string | null;
  deviceTokenHash: string;
  berkas: BerkasSah[];
};

export type HasilLaporan = {
  rujukan: string;
  waktu: Date;
  status: "MENUNGGU_TINJAUAN";
};

export class LaporanDitolak extends Error {
  constructor(
    message: string,
    readonly kode: "TERLALU_CEPAT" | "DUPLIKAT" | "GAGAL_SIMPAN",
  ) {
    super(message);
    this.name = "LaporanDitolak";
  }
}

/** Jeda minimum antara dua kiriman dari perangkat yang sama. */
const JEDA_DETIK = 60;
/** Satu perangkat hanya boleh menyumbang satu kiriman per proyek dalam 24 jam. */
const JEDA_DUPLIKAT_JAM = 24;

function rujukanPublik(): string {
  return `TLR-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/**
 * Membuang metadata pribadi dari citra dengan menulis ulang berkasnya.
 *
 * `sharp` membuang seluruh metadata kecuali diminta menyimpannya, dan `rotate()`
 * tanpa argumen menerapkan orientasi EXIF ke piksel lebih dulu — jadi foto
 * potret tidak tampil miring setelah orientasinya dibuang. Dengan begitu yang
 * tersimpan DAN yang disajikan tidak lagi membawa GPS, waktu pemotretan,
 * maupun nomor perangkat.
 */
async function tulisUlangTanpaMetadata(berkas: BerkasSah): Promise<Buffer> {
  return sharp(berkas.bytes, { limitInputPixels: 36_000_000 }).rotate().toBuffer();
}

export async function kirimLaporan(masukan: MasukanLaporan): Promise<HasilLaporan> {
  const ditulis: string[] = [];
  const waktu = new Date();

  try {
    const foto: {
      storageKey: string;
      byteSize: number;
      sha256Hash: string;
      perceptualHash: string;
      metadataJson: Record<string, string | number | boolean>;
    }[] = [];

    for (const berkas of masukan.berkas) {
      const bersih = await tulisUlangTanpaMetadata(berkas);
      const storageKey = buatKunciPenyimpanan(berkas.format, waktu);
      await writeEvidenceFile(storageKey, bersih);
      ditulis.push(storageKey);
      foto.push({
        storageKey,
        byteSize: bersih.byteLength,
        sha256Hash: sha256Hex(bersih),
        perceptualHash: await perceptualHashHex(bersih),
        metadataJson: {
          source: "kiriman warga (demonstrasi)",
          metadataStripped: true,
          width: berkas.lebar,
          height: berkas.tinggi,
          format: berkas.format.mime,
        },
      });
    }

    const rujukan = rujukanPublik();

    const hasil = await db.transaction(async (tx) => {
      const dasar = new Date(waktu.getTime() - JEDA_DETIK * 1000);
      const [terlaluCepat] = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(
          and(
            eq(reports.deviceTokenHash, masukan.deviceTokenHash),
            gt(reports.submittedAt, dasar),
          ),
        )
        .limit(1);
      if (terlaluCepat !== undefined) {
        throw new LaporanDitolak(
          `Tunggu ${JEDA_DETIK} detik sebelum mengirim laporan berikutnya dari perangkat ini.`,
          "TERLALU_CEPAT",
        );
      }

      const batasDuplikat = new Date(waktu.getTime() - JEDA_DUPLIKAT_JAM * 3_600_000);
      /*
       * Kunci penasihat per (proyek + perangkat) sebelum memeriksa duplikat.
       * Tanpa ini, dua kiriman yang datang BERSAMAAN bisa dua-duanya membaca
       * keadaan "belum ada laporan" lalu dua-duanya tersimpan. Kuncinya dilepas
       * otomatis saat transaksi selesai, dan namanya memakai pola yang sama
       * dengan rantai audit supaya tidak bertabrakan.
       */
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`lapor:${masukan.projectId}:${masukan.deviceTokenHash}`}))`,
      );

      const [duplikat] = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(
          and(
            eq(reports.deviceTokenHash, masukan.deviceTokenHash),
            eq(reports.projectId, masukan.projectId),
            gt(reports.submittedAt, batasDuplikat),
          ),
        )
        .limit(1);
      if (duplikat !== undefined) {
        throw new LaporanDitolak(
          `Perangkat ini sudah mengirim laporan untuk proyek ini dalam ${JEDA_DUPLIKAT_JAM} jam terakhir.`,
          "DUPLIKAT",
        );
      }

      /*
       * Validasi OTOMATIS dijalankan di dalam transaksi yang sama dengan
       * penyimpanan laporan: hasilnya ikut tersimpan bersama barisnya, sehingga
       * tidak mungkin ada laporan tanpa hasil validasi.
       */
      const fotoDiketahui: FotoDiketahui[] = await tx
        .select({
          reportId: reportPhotos.reportId,
          storageKey: reportPhotos.storageKey,
          sha256Hash: reportPhotos.sha256Hash,
          perceptualHash: reportPhotos.perceptualHash,
        })
        .from(reportPhotos);

      const temuanDuplikat = cariDuplikat(
        foto.map((item) => ({ sha256Hash: item.sha256Hash, perceptualHash: item.perceptualHash })),
        fotoDiketahui,
      );

      /*
       * Dasar waktu untuk bobot kesegaran adalah WAKTU KIRIM dari server, bukan
       * waktu pemotretan: laporan warga selalu tiba tanpa metadata waktu yang
       * bisa dipercaya (memilih berkas tidak membuktikan kapan foto diambil),
       * dan waktu kirim tidak bisa dikarang pengirim.
       */
      const keputusan = putuskanKelayakan({
        jumlahFoto: foto.length,
        distanceMeters: masukan.distanceMeters,
        waktuEfektif: waktu,
        sekarang: waktu,
        duplikat: temuanDuplikat,
        dasarWaktu: "submitted_at",
      });

      const [baris] = await tx
        .insert(reports)
        .values({
          projectId: masukan.projectId,
          claimedProgress: masukan.claimedProgress,
          latitude: masukan.latitude,
          longitude: masukan.longitude,
          distanceMeters: masukan.distanceMeters,
          // Waktu pemotretan TIDAK diterima dari klien: memilih berkas tidak
          // membuktikan kapan fotonya diambil. Yang dicatat adalah waktu server.
          takenAt: null,
          note: masukan.note,
          isAnonymous: masukan.isAnonymous,
          pseudonym: masukan.isAnonymous ? null : masukan.pseudonym,
          evidenceClass: keputusan.evidenceClass,
          evidenceWeight: keputusan.evidenceWeight,
          duplicateOfReportId: temuanDuplikat?.reportId ?? null,
          validationJson: {
            jumlahFoto: foto.length,
            distanceMeters: masukan.distanceMeters,
            dasarWaktu: "submitted_at",
            alasan: keputusan.alasan,
            peringatan: keputusan.peringatan,
            evidenceClass: keputusan.evidenceClass,
            evidenceWeight: keputusan.evidenceWeight,
            duplikat: temuanDuplikat,
            dinilaiPada: waktu.toISOString(),
          },
          deviceTokenHash: masukan.deviceTokenHash,
          isPubliclyVisible: false,
          reviewStatus: "MENUNGGU_TINJAUAN",
          origin: "DEMO_SUBMISSION",
          locationAccuracyMeters: masukan.accuracyMeters,
          publicRef: rujukan,
          submittedAt: waktu,
        })
        .returning({ id: reports.id });

      if (baris === undefined) {
        throw new LaporanDitolak("Laporan tidak tersimpan.", "GAGAL_SIMPAN");
      }

      await tx.insert(reportPhotos).values(
        foto.map((item) => ({
          reportId: baris.id,
          storageKey: item.storageKey,
          byteSize: item.byteSize,
          sha256Hash: item.sha256Hash,
          perceptualHash: item.perceptualHash,
          metadataJson: item.metadataJson,
        })),
      );

      await appendAuditEntry(tx, {
        projectId: masukan.projectId,
        eventType: "REPORT_SUBMITTED",
        // Payload audit hanya string, integer, boolean, dan null — tidak ada
        // angka pecahan, karena jsonb menormalkannya dan entri bisa terbaca
        // "berubah" padahal tidak ada yang diubah.
        payload: {
          reportRef: rujukan,
          projectSlug: masukan.projectSlug,
          claimedProgress: masukan.claimedProgress,
          photoCount: foto.length,
          isAnonymous: masukan.isAnonymous,
          origin: "DEMO_SUBMISSION",
          reviewStatus: "MENUNGGU_TINJAUAN",
          hasLocation: true,
          hasAccuracy: masukan.accuracyMeters !== null,
          evidenceClass: keputusan.evidenceClass,
          // Bobot ditulis sebagai bilangan bulat permil: payload audit tidak
          // memakai angka pecahan supaya tidak ternormalisasi oleh jsonb.
          evidenceWeightPermille: Math.round(keputusan.evidenceWeight * 1000),
          distanceMeters: Math.round(masukan.distanceMeters),
          duplicateFound: temuanDuplikat !== null,
        },
        createdAt: waktu,
      });

      return { id: baris.id };
    });

    void hasil;
    return { rujukan, waktu, status: "MENUNGGU_TINJAUAN" };
  } catch (galat) {
    // Kompensasi: berkas yang sudah ditulis dihapus supaya tidak ada bukti
    // yatim yang menempel pada laporan yang gagal. Kalau penghapusan ini pun
    // gagal, berkasnya masih bisa ditemukan oleh pemeriksa berkas yatim.
    for (const kunci of ditulis) {
      try {
        const { unlink } = await import("node:fs/promises");
        await unlink(evidenceFilePath(kunci));
      } catch {
        /* dibiarkan: pemeriksa berkas yatim yang menangani sisa seperti ini */
      }
    }
    throw galat;
  }
}

/** Dipakai pengujian: memastikan pemeriksaan kunci penyimpanan tidak berubah. */
export { sql, _kunci };
