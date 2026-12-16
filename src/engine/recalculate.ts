import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { appendAuditEntry } from "@/db/audit";
import { db } from "@/db/client";
import { monitoringSnapshots, projects, reports } from "@/db/schema";
import type * as schema from "@/db/schema";
import { evaluateMonitoring } from "@/engine/monitoring";
import { calculateExpectedProgress } from "@/engine/schedule";
import type { WeightedReport } from "@/engine/progress";
import type { MonitoringFlag, MonitoringStatus } from "@/domain/types";

/**
 * Hitung ulang pemantauan satu proyek.
 *
 * Satu sumber kebenaran: laporan yang boleh berkontribusi adalah yang
 * **disetujui moderator** DAN **layak menurut validasi otomatis** DAN berbobot
 * lebih dari nol. Laporan yang menunggu tinjauan, ditolak, atau tidak layak
 * tidak pernah masuk perhitungan — jadi kiriman baru tidak bisa mengubah angka
 * publik sebelum ada keputusan.
 *
 * Snapshot baru HANYA ditulis kalau ada perubahan yang berarti: klasifikasi,
 * estimasi warga, selisih, bendera, atau jumlah laporan/perangkat. Kalau tidak
 * ada yang berubah, tidak ada baris baru dan tidak ada entri audit — supaya
 * riwayat tidak penuh kejadian kosong.
 */

export type RingkasSnapshot = {
  status: MonitoringStatus;
  communityProgress: number | null;
  progressGap: number | null;
  flags: MonitoringFlag[];
  eligibleReportCount: number;
  eligibleDeviceCount: number;
  explanation: string;
  computedAt: Date;
};

export type HasilHitungUlang = {
  projectId: string;
  berubah: boolean;
  sebelumnya: RingkasSnapshot | null;
  sekarang: RingkasSnapshot;
  snapshotId: string | null;
  /** Urutan entri audit baru, kalau memang ada perubahan. */
  auditSequence: number | null;
};

function ringkas(row: {
  status: string;
  communityProgress: number | null;
  progressGap: number | null;
  flags: string[];
  eligibleReportCount: number;
  eligibleDeviceCount: number;
  explanation: string;
  computedAt: Date;
}): RingkasSnapshot {
  return {
    // Nilai dari kolom enum/text dikembalikan sebagai string; bentuknya dijaga
    // oleh enum di basis data, jadi di sini hanya ditegaskan tipenya.
    status: row.status as MonitoringStatus,
    flags: row.flags as MonitoringFlag[],
    communityProgress: row.communityProgress,
    progressGap: row.progressGap,
    eligibleReportCount: row.eligibleReportCount,
    eligibleDeviceCount: row.eligibleDeviceCount,
    explanation: row.explanation,
    computedAt: row.computedAt,
  };
}

function berbeda(a: RingkasSnapshot | null, b: RingkasSnapshot): boolean {
  if (a === null) {
    return true;
  }
  return (
    a.status !== b.status ||
    a.communityProgress !== b.communityProgress ||
    a.progressGap !== b.progressGap ||
    a.eligibleReportCount !== b.eligibleReportCount ||
    a.eligibleDeviceCount !== b.eligibleDeviceCount ||
    a.flags.join(",") !== b.flags.join(",")
  );
}

/** Inti perhitungan, tanpa membuka transaksi sendiri — bisa dipakai moderasi. */
export async function hitungUlangDalamTransaksi(
  tx: PostgresJsDatabase<typeof schema>,
  projectId: string,
  saat = new Date(),
): Promise<HasilHitungUlang> {
  // Kunci yang sama dengan yang dipakai pengiriman laporan: satu proyek
  // dihitung/ditulis satu per satu, tidak ada dua proses yang saling menimpa.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${projectId}))`);

  const [proyek] = await tx
    .select({
      id: projects.id,
      officialProgress: projects.officialProgress,
      startDate: projects.startDate,
      endDate: projects.endDate,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (proyek === undefined) {
    throw new Error(`Proyek ${projectId} tidak ditemukan.`);
  }

  const barisLayak = await tx
    .select({
      claimedProgress: reports.claimedProgress,
      evidenceWeight: reports.evidenceWeight,
      deviceTokenHash: reports.deviceTokenHash,
    })
    .from(reports)
    .where(
      and(
        eq(reports.projectId, projectId),
        eq(reports.reviewStatus, "DISETUJUI"),
        eq(reports.evidenceClass, "LAYAK"),
        gt(reports.evidenceWeight, 0),
      ),
    );

  const eligibleReports: WeightedReport[] = barisLayak.map((baris) => ({
    claimedProgress: baris.claimedProgress,
    weight: baris.evidenceWeight,
    deviceTokenHash: baris.deviceTokenHash,
  }));

  const expectedProgress = calculateExpectedProgress(proyek.startDate, proyek.endDate, saat);
  const hasil = evaluateMonitoring({
    officialProgress: proyek.officialProgress,
    expectedProgress,
    endDate: proyek.endDate,
    now: saat,
    eligibleReports,
  });

  const [terakhir] = await tx
    .select()
    .from(monitoringSnapshots)
    .where(eq(monitoringSnapshots.projectId, projectId))
    .orderBy(desc(monitoringSnapshots.computedAt))
    .limit(1);

  const sebelumnya = terakhir === undefined ? null : ringkas(terakhir);
  const sekarang: RingkasSnapshot = {
    status: hasil.status,
    communityProgress: hasil.communityProgress,
    progressGap: hasil.progressGap,
    flags: hasil.flags,
    eligibleReportCount: hasil.eligibleReportCount,
    eligibleDeviceCount: hasil.eligibleDeviceCount,
    explanation: hasil.explanation,
    computedAt: saat,
  };

  if (!berbeda(sebelumnya, sekarang)) {
    return {
      projectId,
      berubah: false,
      sebelumnya,
      sekarang: { ...sekarang, computedAt: sebelumnya?.computedAt ?? saat },
      snapshotId: null,
      auditSequence: null,
    };
  }

  const [snapshot] = await tx
    .insert(monitoringSnapshots)
    .values({
      projectId,
      officialProgress: proyek.officialProgress,
      expectedProgress,
      communityProgress: hasil.communityProgress,
      progressGap: hasil.progressGap,
      status: hasil.status,
      eligibleReportCount: hasil.eligibleReportCount,
      eligibleDeviceCount: hasil.eligibleDeviceCount,
      flags: hasil.flags,
      explanation: hasil.explanation,
      computedAt: saat,
    })
    .returning({ id: monitoringSnapshots.id });

  const audit = await appendAuditEntry(tx, {
    projectId,
    eventType: "STATUS_CHANGED",
    payload: {
      status: hasil.status,
      communityProgress: hasil.communityProgress,
      progressGap: hasil.progressGap,
      eligibleReportCount: hasil.eligibleReportCount,
      eligibleDeviceCount: hasil.eligibleDeviceCount,
      flags: hasil.flags,
      perubahanDari: sebelumnya?.status ?? null,
    },
    createdAt: saat,
  });

  return {
    projectId,
    berubah: true,
    sebelumnya,
    sekarang,
    snapshotId: snapshot?.id ?? null,
    auditSequence: audit.sequence,
  };
}

/** Versi mandiri: membuka transaksinya sendiri. */
export async function hitungUlangProyek(projectId: string, saat = new Date()): Promise<HasilHitungUlang> {
  return db.transaction(async (tx) => hitungUlangDalamTransaksi(tx, projectId, saat));
}
