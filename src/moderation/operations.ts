import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

import { appendAuditEntry } from "@/db/audit";
import { db } from "@/db/client";
import { reportPhotos, projects, statusLog } from "@/db/schema";
import { reports } from "@/db/schema";
import { hitungUlangDalamTransaksi, type HasilHitungUlang } from "@/engine/recalculate";

/**
 * Operasi moderasi, khusus sisi server.
 *
 * Berkas ini SENGAJA tidak disambungkan ke rute publik mana pun: sampai sistem
 * autentikasi admin ada, tidak boleh ada cara apa pun dari internet untuk
 * menyetujui atau menolak laporan orang lain. Dashboard admin nanti memanggil
 * fungsi-fungsi di sini dari server, bukan dari peramban pengunjung.
 *
 * Yang dijaga ketat:
 *   - hanya laporan berstatus MENUNGGU_TINJAUAN yang bisa dimoderasi;
 *   - penolakan WAJIB punya alasan;
 *   - moderasi ulang ditolak (tidak boleh ada efek dobel);
 *   - waktu moderasi dibuat server, dan identitas moderator dicatat;
 *   - bukti asli, progress yang dilaporkan, dan waktu kirim asli tidak diubah;
 *   - persetujuan TIDAK membuat laporan tidak layak menjadi berkontribusi:
 *     kelayakan tetap ditentukan validasi otomatis (`evidence_class = LAYAK`).
 */

export class ModerasiTidakSah extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModerasiTidakSah";
  }
}

export type RingkasLaporanMenunggu = {
  id: string;
  publicRef: string | null;
  projectSlug: string;
  projectName: string;
  claimedProgress: number;
  submittedAt: Date;
  distanceMeters: number | null;
  evidenceClass: string;
  evidenceWeight: number;
  isAnonymous: boolean;
  pseudonym: string | null;
  note: string | null;
  photoCount: number;
  validation: unknown;
};

export async function daftarMenungguTinjauan(batas = 50): Promise<RingkasLaporanMenunggu[]> {
  const baris = await db
    .select({
      id: reports.id,
      publicRef: reports.publicRef,
      projectSlug: projects.slug,
      projectName: projects.name,
      claimedProgress: reports.claimedProgress,
      submittedAt: reports.submittedAt,
      distanceMeters: reports.distanceMeters,
      evidenceClass: reports.evidenceClass,
      evidenceWeight: reports.evidenceWeight,
      isAnonymous: reports.isAnonymous,
      pseudonym: reports.pseudonym,
      note: reports.note,
      validationJson: reports.validationJson,
      photoCount: sql<number>`(select count(*)::int from report_photos p where p.report_id = ${reports.id})`,
    })
    .from(reports)
    .innerJoin(projects, eq(projects.id, reports.projectId))
    .where(eq(reports.reviewStatus, "MENUNGGU_TINJAUAN"))
    .orderBy(desc(reports.submittedAt))
    .limit(batas);

  return baris.map((item) => ({
    id: item.id,
    publicRef: item.publicRef,
    projectSlug: item.projectSlug,
    projectName: item.projectName,
    claimedProgress: item.claimedProgress,
    submittedAt: item.submittedAt,
    distanceMeters: item.distanceMeters,
    evidenceClass: String(item.evidenceClass),
    evidenceWeight: item.evidenceWeight,
    isAnonymous: item.isAnonymous,
    pseudonym: item.pseudonym,
    note: item.note,
    photoCount: item.photoCount,
    validation: item.validationJson,
  }));
}

/** Satu laporan lengkap dengan bukti dan hasil validasi otomatisnya. */
export async function detailLaporan(id: string) {
  const [baris] = await db
    .select({
      id: reports.id,
      publicRef: reports.publicRef,
      projectId: reports.projectId,
      projectSlug: projects.slug,
      projectName: projects.name,
      claimedProgress: reports.claimedProgress,
      latitude: reports.latitude,
      longitude: reports.longitude,
      distanceMeters: reports.distanceMeters,
      locationAccuracyMeters: reports.locationAccuracyMeters,
      submittedAt: reports.submittedAt,
      takenAt: reports.takenAt,
      note: reports.note,
      isAnonymous: reports.isAnonymous,
      pseudonym: reports.pseudonym,
      evidenceClass: reports.evidenceClass,
      evidenceWeight: reports.evidenceWeight,
      origin: reports.origin,
      reviewStatus: reports.reviewStatus,
      isPubliclyVisible: reports.isPubliclyVisible,
      moderatedAt: reports.moderatedAt,
      moderatedBy: reports.moderatedBy,
      moderationReason: reports.moderationReason,
      duplicateOfReportId: reports.duplicateOfReportId,
      validation: reports.validationJson,
    })
    .from(reports)
    .innerJoin(projects, eq(projects.id, reports.projectId))
    .where(eq(reports.id, id))
    .limit(1);

  if (baris === undefined) {
    return null;
  }

  const foto = await db
    .select({
      storageKey: reportPhotos.storageKey,
      byteSize: reportPhotos.byteSize,
      sha256Hash: reportPhotos.sha256Hash,
      perceptualHash: reportPhotos.perceptualHash,
    })
    .from(reportPhotos)
    .where(eq(reportPhotos.reportId, id));

  return { ...baris, foto };
}

export type HasilModerasi = {
  id: string;
  reviewStatus: "DISETUJUI" | "DITOLAK";
  moderatedAt: Date;
  moderatedBy: string;
  /** Diisi hanya kalau laporan benar-benar berkontribusi dan angkanya berubah. */
  hitungUlang: HasilHitungUlang | null;
  auditSequence: number;
};

async function ambilUntukModerasi(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  id: string,
) {
  const [baris] = await tx
    .select({
      id: reports.id,
      projectId: reports.projectId,
      reviewStatus: reports.reviewStatus,
      evidenceClass: reports.evidenceClass,
      evidenceWeight: reports.evidenceWeight,
      publicRef: reports.publicRef,
      claimedProgress: reports.claimedProgress,
      isAnonymous: reports.isAnonymous,
    })
    .from(reports)
    .where(eq(reports.id, id))
    .limit(1);

  if (baris === undefined) {
    throw new ModerasiTidakSah(`Laporan ${id} tidak ditemukan.`);
  }
  if (baris.reviewStatus !== "MENUNGGU_TINJAUAN") {
    throw new ModerasiTidakSah(
      `Laporan ini sudah dimoderasi (status sekarang: ${baris.reviewStatus}). Muat ulang daftar sebelum memutuskan lagi.`,
    );
  }
  return baris;
}

export async function setujuiLaporan(
  id: string,
  { oleh }: { oleh: string },
): Promise<HasilModerasi> {
  if (oleh.trim() === "") {
    throw new ModerasiTidakSah("Identitas moderator wajib diisi.");
  }

  return db.transaction(async (tx) => {
    const baris = await ambilUntukModerasi(tx, id);
    const waktu = new Date();

    await tx
      .update(reports)
      .set({
        reviewStatus: "DISETUJUI",
        moderatedAt: waktu,
        moderatedBy: oleh,
        // Kebijakan visibilitas publik: hanya bukti yang disetujui moderator
        // yang boleh tampil di galeri publik.
        isPubliclyVisible: true,
      })
      .where(eq(reports.id, id));

    const audit = await appendAuditEntry(tx, {
      projectId: baris.projectId,
      eventType: "REPORT_APPROVED",
      payload: {
        reportRef: baris.publicRef,
        claimedProgress: baris.claimedProgress,
        evidenceClass: baris.evidenceClass,
        evidenceWeightPermille: Math.round(baris.evidenceWeight * 1000),
        moderator: oleh,
      },
      createdAt: waktu,
    });

    /*
     * Hitung ulang HANYA kalau laporan ini benar-benar memenuhi syarat
     * kontribusi. Laporan yang disetujui tapi tidak layak tetap disetujui,
     * tetapi tidak mengubah angka publik — dan karena itu tidak perlu
     * perhitungan baru.
     */
    const berkontribusi = baris.evidenceClass === "LAYAK" && baris.evidenceWeight > 0;
    const hitungUlang = berkontribusi ? await hitungUlangDalamTransaksi(tx, baris.projectId, waktu) : null;

    return {
      id,
      reviewStatus: "DISETUJUI" as const,
      moderatedAt: waktu,
      moderatedBy: oleh,
      hitungUlang,
      auditSequence: audit.sequence,
    };
  });
}

export async function tolakLaporan(
  id: string,
  { oleh, alasan }: { oleh: string; alasan: string },
): Promise<HasilModerasi> {
  if (oleh.trim() === "") {
    throw new ModerasiTidakSah("Identitas moderator wajib diisi.");
  }
  const bersih = alasan.trim();
  if (bersih.length < 10) {
    throw new ModerasiTidakSah("Alasan penolakan wajib diisi, minimal 10 karakter, supaya keputusannya bisa dipertanggungjawabkan.");
  }
  if (bersih.length > 500) {
    throw new ModerasiTidakSah("Alasan penolakan maksimal 500 karakter.");
  }

  return db.transaction(async (tx) => {
    const baris = await ambilUntukModerasi(tx, id);
    const waktu = new Date();

    await tx
      .update(reports)
      .set({
        reviewStatus: "DITOLAK",
        moderatedAt: waktu,
        moderatedBy: oleh,
        moderationReason: bersih,
        // Laporan yang ditolak tidak pernah tayang.
        isPubliclyVisible: false,
      })
      .where(eq(reports.id, id));

    const audit = await appendAuditEntry(tx, {
      projectId: baris.projectId,
      eventType: "REPORT_REJECTED",
      payload: {
        reportRef: baris.publicRef,
        reason: bersih,
        evidenceClass: baris.evidenceClass,
        moderator: oleh,
      },
      createdAt: waktu,
    });

    /*
     * Laporan yang ditolak tidak pernah berkontribusi, jadi tidak ada angka
     * publik yang perlu dihitung ulang — kecuali kalau laporan itu sebelumnya
     * pernah berkontribusi. Karena moderasi hanya boleh sekali dari status
     * MENUNGGU_TINJAUAN, itu tidak mungkin terjadi di sini.
     */
    return {
      id,
      reviewStatus: "DITOLAK" as const,
      moderatedAt: waktu,
      moderatedBy: oleh,
      hitungUlang: null,
      auditSequence: audit.sequence,
    };
  });
}

/** Riwayat keputusan moderasi, dibaca dari rantai audit (append-only). */
export async function riwayatModerasi(projectId: string) {
  const baris = await db
    .select({
      sequence: statusLog.sequence,
      eventType: statusLog.eventType,
      payload: statusLog.payload,
      createdAt: statusLog.createdAt,
    })
    .from(statusLog)
    .where(
      and(
        eq(statusLog.projectId, projectId),
        isNotNull(statusLog.payload),
      ),
    )
    .orderBy(desc(statusLog.sequence))
    .limit(100);

  return baris.filter(
    (item) => item.eventType === "REPORT_APPROVED" || item.eventType === "REPORT_REJECTED",
  );
}
