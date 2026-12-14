import { desc } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { monitoringSnapshots, projects } from "@/db/schema";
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
      })
      .from(projects)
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
    if (snapshot === undefined) {
      throw new Error(
        `Proyek ${project.slug} belum punya snapshot pemantauan. Jalankan "npm run db:seed".`,
      );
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
