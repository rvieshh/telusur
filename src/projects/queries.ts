import { desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { monitoringSnapshots, projects, reports } from "@/db/schema";
import type { MonitoringFlag, MonitoringStatus, ProjectCategory } from "@/domain/types";

export type ProjectListItem = {
  id: string;
  slug: string;
  name: string;
  category: ProjectCategory;
  kecamatan: string;
  desa: string;
  latitude: number;
  longitude: number;
  budgetAllocation: number;
  paymentRealization: number;
  officialProgress: number;
  startDate: Date;
  endDate: Date;
  status: MonitoringStatus;
  communityProgress: number | null;
  progressGap: number | null;
  eligibleReportCount: number;
  eligibleDeviceCount: number;
  flags: MonitoringFlag[];
  explanation: string;
  computedAt: Date;
  /** Dipakai pencarian global; bukan bagian dari tampilan kartu proyek. */
  contractor: string;
  /** NULL = proyek aktif. Terisi = diarsipkan (tidak tampil di publik). */
  archivedAt: Date | null;
  /** Penanggung jawab & pelaksana, dipakai panel admin saat menyunting. */
  fundingSource: string;
  description: string;
};

const monitoringFlagsSchema = z.array(z.enum(["MOLOR", "KLAIM_SELESAI_MERAGUKAN"]));

/**
 * Daftar proyek beserta status pemantauan terakhirnya.
 *
 * Diambil dengan dua kueri sederhana lalu digabung di memori, bukan satu kueri
 * dengan join lateral: jumlah proyeknya puluhan, dan dua kueri lurus lebih
 * mudah dibaca serta diperiksa daripada satu kueri bersarang.
 */
export async function listProjects(): Promise<ProjectListItem[]> {
  return ambilProyek(false);
}

/**
 * Daftar proyek untuk panel admin: TERMASUK yang sudah diarsipkan, supaya
 * administrator bisa memulihkannya. Urutannya aktif lebih dulu, lalu arsip.
 */
export async function listProjectsAdmin(): Promise<ProjectListItem[]> {
  const semua = await ambilProyek(true);
  return [...semua].sort((a, b) => {
    if ((a.archivedAt === null) !== (b.archivedAt === null)) {
      return a.archivedAt === null ? -1 : 1;
    }
    return a.name.localeCompare(b.name, "id");
  });
}

async function ambilProyek(sertakanArsip: boolean): Promise<ProjectListItem[]> {
  const [projectRows, snapshotRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        slug: projects.slug,
        name: projects.name,
        category: projects.category,
        kecamatan: projects.kecamatan,
        desa: projects.desa,
        latitude: projects.latitude,
        longitude: projects.longitude,
        budgetAllocation: projects.budgetAllocation,
        paymentRealization: projects.paymentRealization,
        officialProgress: projects.officialProgress,
        startDate: projects.startDate,
        endDate: projects.endDate,
        contractor: projects.contractor,
        fundingSource: projects.fundingSource,
        description: projects.description,
        archivedAt: projects.archivedAt,
      })
      .from(projects)
      .where(sertakanArsip ? undefined : isNull(projects.archivedAt))
      .orderBy(projects.name),
    db
      .selectDistinctOn([monitoringSnapshots.projectId], {
        projectId: monitoringSnapshots.projectId,
        status: monitoringSnapshots.status,
        communityProgress: monitoringSnapshots.communityProgress,
        progressGap: monitoringSnapshots.progressGap,
        eligibleReportCount: monitoringSnapshots.eligibleReportCount,
        eligibleDeviceCount: monitoringSnapshots.eligibleDeviceCount,
        flags: monitoringSnapshots.flags,
        explanation: monitoringSnapshots.explanation,
        computedAt: monitoringSnapshots.computedAt,
      })
      .from(monitoringSnapshots)
      .orderBy(monitoringSnapshots.projectId, desc(monitoringSnapshots.computedAt)),
  ]);

  const latestSnapshotByProject = new Map(
    snapshotRows.map((snapshot) => [snapshot.projectId, snapshot]),
  );

  return projectRows.map((project) => {
    const snapshot = latestSnapshotByProject.get(project.id);
    /*
     * Proyek yang baru dibuat administrator belum punya snapshot pemantauan.
     * Sebelumnya keadaan itu melempar galat dan bisa mematikan beranda; sekarang
     * ditampilkan apa adanya sebagai "menunggu verifikasi" tanpa angka warga.
     * Ini satu-satunya nilai yang dibuat aplikasi di sini — dan bukan angka
     * pemantauan: status, estimasi warga, dan selisih tetap hanya lahir dari
     * mesin pemantauan.
     */
    if (snapshot === undefined) {
      return {
        ...project,
        status: "MENUNGGU_VERIFIKASI" as MonitoringStatus,
        communityProgress: null,
        progressGap: null,
        eligibleReportCount: 0,
        eligibleDeviceCount: 0,
        flags: [] as MonitoringFlag[],
        explanation:
          "Proyek ini belum punya hasil pemantauan. Angka pemantauan pertama muncul setelah ada laporan warga yang layak dan disetujui.",
        computedAt: project.startDate,
      };
    }
    return {
      ...project,
      status: snapshot.status,
      communityProgress: snapshot.communityProgress,
      progressGap: snapshot.progressGap,
      eligibleReportCount: snapshot.eligibleReportCount,
      eligibleDeviceCount: snapshot.eligibleDeviceCount,
      flags: monitoringFlagsSchema.parse(snapshot.flags),
      explanation: snapshot.explanation,
      computedAt: snapshot.computedAt,
    };
  });
}


/**
 * Satu laporan yang dipakai sebagai contoh pada bagian "Cara Telusur bekerja".
 * Nilainya dibaca apa adanya dari basis data; tidak ada angka yang dikarang.
 */
export type DemoReport = {
  claimedProgress: number;
  distanceMeters: number | null;
  takenAt: Date | null;
  evidenceClass: string;
  evidenceWeight: number;
  isAnonymous: boolean;
  /** Awalan hash perangkat, bukan tokennya. */
  deviceRef: string;
  /**
   * Usia laporan saat halaman dibuat, dalam hari. Dihitung di server, bukan di
   * peramban: kalau dihitung di peramban, angkanya bisa berbeda antara render
   * server dan render klien.
   */
  ageDays: number | null;
};

export type DemoCase = {
  project: ProjectListItem;
  laporan: DemoReport[];
};

/**
 * Contoh tunggal untuk seluruh tahap bagian 05.
 *
 * Dipilih secara pasti, bukan manual: proyek dengan selisih terjauh yang
 * berstatus ANOMALI dan punya minimal dua laporan layak. Dengan begitu tahap
 * 01, 02, 03, dan 04 bercerita tentang proyek yang sama, dan angka estimasi
 * warga di tahap 03 sama dengan yang dipakai tahap 04.
 *
 * Hanya membaca. Tidak ada perhitungan pemantauan yang diubah.
 */
export async function loadDemonstrationCase(): Promise<DemoCase | null> {
  const semua = await listProjects();
  const kandidat = semua
    .filter((p) => p.status === "ANOMALI" && p.eligibleReportCount >= 2 && p.progressGap !== null)
    .sort((a, b) => (b.progressGap ?? 0) - (a.progressGap ?? 0))[0];

  if (kandidat === undefined) {
    return null;
  }

  const rows = await db
    .select({
      claimedProgress: reports.claimedProgress,
      distanceMeters: reports.distanceMeters,
      takenAt: reports.takenAt,
      evidenceClass: reports.evidenceClass,
      evidenceWeight: reports.evidenceWeight,
      isAnonymous: reports.isAnonymous,
      deviceTokenHash: reports.deviceTokenHash,
    })
    .from(reports)
    .where(eq(reports.projectId, kandidat.id))
    .orderBy(desc(reports.evidenceWeight));

  return {
    project: kandidat,
    laporan: rows
      .filter((row) => row.evidenceClass === "LAYAK")
      .map((row) => ({
        claimedProgress: row.claimedProgress,
        distanceMeters: row.distanceMeters,
        takenAt: row.takenAt,
        evidenceClass: String(row.evidenceClass),
        evidenceWeight: row.evidenceWeight,
        isAnonymous: row.isAnonymous,
        deviceRef: row.deviceTokenHash.slice(0, 6),
        ageDays:
          row.takenAt === null
            ? null
            : Math.max(0, Math.round((Date.now() - row.takenAt.getTime()) / 86_400_000)),
      })),
  };
}
