import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import {
  monitoringSnapshots,
  projectSources,
  projects,
  reportPhotos,
  reports,
  statusLog,
} from "@/db/schema";
import type { MonitoringFlag, MonitoringStatus, ProjectCategory } from "@/domain/types";
import type { ProjectListItem } from "@/projects/queries";

/**
 * Satu proyek lengkap untuk halaman detail.
 *
 * Semua angka di sini dibaca APA ADANYA dari basis data. Estimasi warga tidak
 * dihitung ulang di halaman: nilainya diambil dari snapshot mesin pemantauan,
 * supaya halaman detail tidak pernah menampilkan angka yang berbeda dari peta
 * dan ringkasan di beranda.
 */
export type ProjectDetail = {
  project: ProjectListItem & {
    contractor: string;
    fundingSource: string;
    description: string;
  };
  /** Waktu snapshot pemantauan terakhir dihitung. */
  computedAt: Date;
  /** Sumber data resmi yang tercatat untuk proyek ini. */
  sources: { name: string; url: string; status: string; verifiedAt: Date }[];
  /** Bukti warga yang boleh tampil publik, terbaru lebih dulu. */
  evidence: EvidenceItem[];
  /** Peristiwa publik dari rantai audit, terlama lebih dulu. */
  timeline: TimelineEvent[];
};

export type EvidenceItem = {
  reportId: string;
  storageKey: string;
  reportedProgress: number;
  submittedAt: Date;
  takenAt: Date | null;
  evidenceClass: string;
  origin: string;
  note: string | null;
  pseudonym: string | null;
  isAnonymous: boolean;
  distanceMeters: number | null;
};

export type TimelineEvent = {
  id: string;
  eventType: string;
  occurredAt: Date;
  /** Ringkasan yang AMAN ditampilkan publik, sudah dalam bahasa Indonesia. */
  detail: string | null;
};

/**
 * Kolom payload yang boleh tampil publik.
 *
 * Daftar putih, bukan daftar hitam: apa pun yang tidak disebut di sini tidak
 * pernah ikut ke halaman. Yang sengaja TIDAK masuk: hash entri/rantai, token
 * perangkat, koordinat presisi, catatan moderasi, dan seluruh identitas teknis.
 */
const PAYLOAD_PUBLIK: Record<string, string> = {
  name: "name",
  category: "category",
  kecamatan: "kecamatan",
  budgetAllocation: "budgetAllocation",
  officialProgress: "officialProgress",
  claimedProgress: "claimedProgress",
  sourceName: "sourceName",
  verificationStatus: "verificationStatus",
};

function ringkasPayload(eventType: string, payload: unknown): string | null {
  if (payload === null || typeof payload !== "object") {
    return null;
  }
  const data = payload as Record<string, unknown>;
  const bagian: string[] = [];

  if (eventType === "PROJECT_CREATED" && typeof data.officialProgress === "number") {
    bagian.push(`progres resmi awal ${data.officialProgress}%`);
  }
  if (eventType === "SOURCE_UPDATED" && typeof data.sourceName === "string") {
    bagian.push(`sumber: ${data.sourceName}`);
  }
  if (eventType === "REPORT_SUBMITTED" && typeof data.claimedProgress === "number") {
    bagian.push(`estimasi yang dilaporkan ${data.claimedProgress}%`);
  }

  // Kunci yang tidak dikenal tidak pernah ditampilkan, walau ada di payload.
  void PAYLOAD_PUBLIK;
  return bagian.length > 0 ? bagian.join(" · ") : null;
}

/**
 * Mengambil satu proyek beserta seluruh isi halaman detailnya.
 *
 * Mengembalikan null kalau slug tidak ada — pemanggil yang memutuskan
 * menampilkan halaman "tidak ditemukan", bukan fungsi ini.
 */
export async function loadProjectDetail(slug: string): Promise<ProjectDetail | null> {
  const [projectRow] = await db
    .select()
    .from(projects)
    // Proyek yang diarsipkan tidak punya halaman publik: dijawab 404 yang sama
    // seperti slug yang tidak ada, jadi arsipnya tidak bisa ditebak dari luar.
    .where(and(eq(projects.slug, slug), isNull(projects.archivedAt)))
    .limit(1);

  if (projectRow === undefined) {
    return null;
  }

  const [snapshotRow] = await db
    .select()
    .from(monitoringSnapshots)
    .where(eq(monitoringSnapshots.projectId, projectRow.id))
    .orderBy(desc(monitoringSnapshots.computedAt))
    .limit(1);

  /*
   * Proyek yang baru dibuat administrator belum punya snapshot pemantauan.
   * Sebelumnya keadaan itu MELEMPAR galat dan mematikan halaman publiknya
   * (HTTP 500). Sekarang dipakai keadaan awal "menunggu verifikasi" tanpa angka
   * warga — ⛔ bukan angka yang dikarang: estimasi warga, selisih, dan status
   * tetap hanya lahir dari mesin pemantauan saat ada bukti layak yang disetujui.
   */
  const snapshotTerpakai: NonNullable<typeof snapshotRow> =
    snapshotRow ??
    ({
      status: "MENUNGGU_VERIFIKASI",
      communityProgress: null,
      progressGap: null,
      eligibleReportCount: 0,
      eligibleDeviceCount: 0,
      flags: [],
      explanation:
        "Proyek ini belum punya hasil pemantauan. Angka pemantauan pertama muncul setelah ada laporan warga yang layak dan disetujui.",
      computedAt: projectRow.startDate,
    } as unknown as NonNullable<typeof snapshotRow>);

  /*
   * Kebijakan visibilitas publik, ditulis eksplisit di sini dan di rute
   * pengambilan berkas: hanya laporan dengan `is_publicly_visible = true`.
   * Unggahan baru TIDAK otomatis publik — nilainya ditentukan saat laporan
   * diproses, bukan diwariskan dari kode ini.
   */
  const reportRows = await db
    .select({
      id: reports.id,
      claimedProgress: reports.claimedProgress,
      submittedAt: reports.submittedAt,
      takenAt: reports.takenAt,
      evidenceClass: reports.evidenceClass,
      origin: reports.origin,
      note: reports.note,
      pseudonym: reports.pseudonym,
      isAnonymous: reports.isAnonymous,
      distanceMeters: reports.distanceMeters,
    })
    .from(reports)
    .where(and(eq(reports.projectId, projectRow.id), eq(reports.isPubliclyVisible, true)))
    .orderBy(desc(reports.submittedAt));

  const reportIds = reportRows.map((row) => row.id);
  const photoRows =
    reportIds.length === 0
      ? []
      : await db
          .select({
            reportId: reportPhotos.reportId,
            storageKey: reportPhotos.storageKey,
          })
          .from(reportPhotos)
          .where(inArray(reportPhotos.reportId, reportIds));

  const fotoPerLaporan = new Map<string, string[]>();
  for (const foto of photoRows) {
    const daftar = fotoPerLaporan.get(foto.reportId) ?? [];
    daftar.push(foto.storageKey);
    fotoPerLaporan.set(foto.reportId, daftar);
  }

  const evidence: EvidenceItem[] = [];
  for (const row of reportRows) {
    for (const storageKey of fotoPerLaporan.get(row.id) ?? []) {
      evidence.push({
        reportId: row.id,
        storageKey,
        reportedProgress: row.claimedProgress,
        submittedAt: row.submittedAt,
        takenAt: row.takenAt,
        evidenceClass: String(row.evidenceClass),
        origin: row.origin,
        note: row.note,
        pseudonym: row.pseudonym,
        isAnonymous: row.isAnonymous,
        distanceMeters: row.distanceMeters,
      });
    }
  }

  const sourceRows = await db
    .select({
      name: projectSources.sourceName,
      url: projectSources.sourceUrl,
      status: projectSources.verificationStatus,
      verifiedAt: projectSources.lastVerifiedAt,
    })
    .from(projectSources)
    .where(eq(projectSources.projectId, projectRow.id))
    .orderBy(desc(projectSources.lastVerifiedAt));

  // ⛔ Hanya kolom yang aman. Hash rantai tidak pernah diambil dari basis data
  // untuk halaman ini — bukan sekadar tidak ditampilkan.
  const eventRows = await db
    .select({
      id: statusLog.id,
      eventType: statusLog.eventType,
      payload: statusLog.payload,
      createdAt: statusLog.createdAt,
    })
    .from(statusLog)
    .where(eq(statusLog.projectId, projectRow.id))
    .orderBy(asc(statusLog.sequence));

  return {
    project: {
      /*
       * Bidang arsip selalu null di halaman publik: proyek yang diarsipkan
       * sudah dijawab 404 oleh kueri di atas, jadi tidak pernah sampai ke sini.
       */
      archivedAt: null,
      id: projectRow.id,
      slug: projectRow.slug,
      name: projectRow.name,
      category: projectRow.category as ProjectCategory,
      kecamatan: projectRow.kecamatan,
      desa: projectRow.desa,
      latitude: projectRow.latitude,
      longitude: projectRow.longitude,
      budgetAllocation: projectRow.budgetAllocation,
      paymentRealization: projectRow.paymentRealization,
      officialProgress: projectRow.officialProgress,
      startDate: projectRow.startDate,
      endDate: projectRow.endDate,
      contractor: projectRow.contractor,
      fundingSource: projectRow.fundingSource,
      description: projectRow.description,
      status: snapshotTerpakai.status as MonitoringStatus,
      communityProgress: snapshotTerpakai.communityProgress,
      progressGap: snapshotTerpakai.progressGap,
      eligibleReportCount: snapshotTerpakai.eligibleReportCount,
      eligibleDeviceCount: snapshotTerpakai.eligibleDeviceCount,
      flags: snapshotTerpakai.flags as MonitoringFlag[],
      explanation: snapshotTerpakai.explanation,
      computedAt: snapshotTerpakai.computedAt,
    },
    computedAt: snapshotTerpakai.computedAt,
    sources: sourceRows.map((row) => ({
      name: row.name,
      url: row.url,
      status: String(row.status),
      verifiedAt: row.verifiedAt,
    })),
    evidence,
    timeline: eventRows.map((row) => ({
      id: row.id,
      eventType: String(row.eventType),
      occurredAt: row.createdAt,
      detail: ringkasPayload(String(row.eventType), row.payload),
    })),
  };
}

/** Semua slug yang ada — dipakai halaman detail untuk prarerender opsional. */
export async function listProjectSlugs(): Promise<string[]> {
  const rows = await db.select({ slug: projects.slug }).from(projects);
  return rows.map((row) => row.slug);
}
