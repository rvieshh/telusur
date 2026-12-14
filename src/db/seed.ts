import { rm } from "node:fs/promises";

import { configuration } from "@/config";
import { evaluateMonitoring } from "@/engine/monitoring";
import { calculateExpectedProgress } from "@/engine/schedule";
import { offsetCoordinates } from "@/lib/geo";

import { appendAuditEntry } from "./audit";
import { db, queryClient } from "./client";
import { demoKecamatan, type DemoProject } from "./demoData/fixtures";
import { projectsPartOne } from "./demoData/projectsPartOne";
import { projectsPartThree } from "./demoData/projectsPartThree";
import { projectsPartTwo } from "./demoData/projectsPartTwo";
import { truncateDemoData } from "./reset";
import { monitoringSnapshots, projectSources, projects } from "./schema";
import { insertDemoReports } from "./seedReports";

const DEMO_NOW = new Date("2026-12-13T04:00:00.000Z");
const DEMO_SOURCE_NAME = "Data simulasi Techcomfest 2027";
const DEMO_SOURCE_URL = "https://techcomfest.ukmpcc.org";
const MILLISECONDS_PER_DAY = 86_400_000;

const demoProjects: DemoProject[] = [
  ...projectsPartOne,
  ...projectsPartTwo,
  ...projectsPartThree,
];

async function seed(): Promise<void> {
  await truncateDemoData();
  await rm(configuration.EVIDENCE_STORAGE_DIRECTORY, { recursive: true, force: true });

  const statusCounts = new Map<string, number>();

  for (const [projectIndex, project] of demoProjects.entries()) {
    await db.transaction(async (transaction) => {
      const kecamatanCenter = demoKecamatan[project.kecamatan];
      const projectCoordinate = offsetCoordinates(
        kecamatanCenter,
        project.offsetNorthMeters,
        project.offsetEastMeters,
      );
      const startDate = new Date(`${project.startDate}T00:00:00.000Z`);
      const endDate = new Date(`${project.endDate}T00:00:00.000Z`);
      const projectCreatedAt = new Date(startDate.getTime() - 7 * MILLISECONDS_PER_DAY);

      const [insertedProject] = await transaction
        .insert(projects)
        .values({
          slug: project.slug,
          name: project.name,
          category: project.category,
          kecamatan: project.kecamatan,
          desa: project.desa,
          latitude: projectCoordinate.latitude,
          longitude: projectCoordinate.longitude,
          budgetAllocation: project.budgetAllocation,
          paymentRealization: project.paymentRealization,
          contractor: project.contractor,
          fundingSource: project.fundingSource,
          startDate,
          endDate,
          officialProgress: project.officialProgress,
          description: project.description,
          createdAt: projectCreatedAt,
          updatedAt: projectCreatedAt,
        })
        .returning({ id: projects.id });

      if (insertedProject === undefined) {
        throw new Error(`Inserting project ${project.slug} returned no row`);
      }
      const projectId = insertedProject.id;

      await transaction.insert(projectSources).values({
        projectId,
        sourceName: DEMO_SOURCE_NAME,
        sourceUrl: DEMO_SOURCE_URL,
        publishedAt: projectCreatedAt,
        lastVerifiedAt: DEMO_NOW,
        verificationStatus: "SIMULASI",
      });

      await appendAuditEntry(transaction, {
        projectId,
        eventType: "PROJECT_CREATED",
        payload: {
          slug: project.slug,
          name: project.name,
          category: project.category,
          kecamatan: project.kecamatan,
          budgetAllocation: project.budgetAllocation,
          officialProgress: project.officialProgress,
        },
        createdAt: projectCreatedAt,
      });

      await appendAuditEntry(transaction, {
        projectId,
        eventType: "SOURCE_UPDATED",
        payload: {
          sourceName: DEMO_SOURCE_NAME,
          sourceUrl: DEMO_SOURCE_URL,
          verificationStatus: "SIMULASI",
        },
        createdAt: new Date(projectCreatedAt.getTime() + 1000),
      });

      const insertedReports = await insertDemoReports(
        transaction,
        project,
        projectId,
        projectCoordinate,
        DEMO_NOW,
      );

      for (const report of insertedReports.reports) {
        await appendAuditEntry(transaction, {
          projectId,
          eventType: "REPORT_SUBMITTED",
          payload: {
            reportId: report.reportId,
            claimedProgress: report.claimedProgress,
            evidenceClass: report.evidenceClass,
            distanceMeters: report.distanceMeters,
          },
          createdAt: report.submittedAt,
        });
      }

      const expectedProgress = calculateExpectedProgress(startDate, endDate, DEMO_NOW);
      const monitoring = evaluateMonitoring({
        officialProgress: project.officialProgress,
        expectedProgress,
        endDate,
        now: DEMO_NOW,
        eligibleReports: insertedReports.eligibleReports,
      });

      await transaction.insert(monitoringSnapshots).values({
        projectId,
        officialProgress: project.officialProgress,
        expectedProgress,
        communityProgress: monitoring.communityProgress,
        progressGap: monitoring.progressGap,
        status: monitoring.status,
        eligibleReportCount: monitoring.eligibleReportCount,
        eligibleDeviceCount: monitoring.eligibleDeviceCount,
        flags: monitoring.flags,
        explanation: monitoring.explanation,
        computedAt: DEMO_NOW,
      });

      await appendAuditEntry(transaction, {
        projectId,
        eventType: "STATUS_CHANGED",
        payload: {
          status: monitoring.status,
          communityProgress: monitoring.communityProgress,
          progressGap: monitoring.progressGap,
          eligibleReportCount: monitoring.eligibleReportCount,
          eligibleDeviceCount: monitoring.eligibleDeviceCount,
          flags: monitoring.flags,
        },
        createdAt: new Date(DEMO_NOW.getTime() + projectIndex * 60_000),
      });

      statusCounts.set(monitoring.status, (statusCounts.get(monitoring.status) ?? 0) + 1);
    });
  }

  console.log(`Seed selesai: ${demoProjects.length} proyek demo (data simulasi).`);
  for (const [status, count] of statusCounts) {
    console.log(`  ${status}: ${count} proyek`);
  }
  await queryClient.end();
}

seed().catch(async (error: unknown) => {
  console.error("Seed gagal:", error);
  await queryClient.end();
  process.exitCode = 1;
});
