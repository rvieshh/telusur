import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { EvidenceClass } from "@/domain/types";
import { classifyEvidence, evidenceWeight, findDuplicatePhotoHash } from "@/engine/evidence";
import type { WeightedReport } from "@/engine/progress";
import type { Coordinates } from "@/lib/geo";
import { distanceMeters, offsetCoordinates } from "@/lib/geo";
import { hashDeviceToken } from "@/privacy/deviceToken";
import { perceptualHashHex, sha256Hex } from "@/storage/image";

import { renderDemoPhoto, reEncodePhoto, writeDemoPhoto } from "./demoPhotos";
import type { DemoProject } from "./demoData/fixtures";
import type * as schema from "./schema";
import { reportPhotos, reports } from "./schema";

export type InsertedReport = {
  reportId: string;
  claimedProgress: number;
  evidenceClass: EvidenceClass;
  distanceMeters: number | null;
  submittedAt: Date;
};

export type InsertedReports = {
  eligibleReports: WeightedReport[];
  reports: InsertedReport[];
};

const MILLISECONDS_PER_DAY = 86_400_000;

export async function insertDemoReports(
  transaction: PostgresJsDatabase<typeof schema>,
  project: DemoProject,
  projectId: string,
  projectCoordinate: Coordinates,
  demoNow: Date,
): Promise<InsertedReports> {
  const orderedReports = [...project.reports].sort(
    (left, right) => (right.ageDays ?? 9999) - (left.ageDays ?? 9999),
  );

  const knownPhotos: { perceptualHash: string; reportId: string }[] = [];
  const eligibleReports: WeightedReport[] = [];
  const insertedReports: InsertedReport[] = [];
  let previousPhotoBytes: Buffer | null = null;

  for (const [index, plan] of orderedReports.entries()) {
    const takenAt =
      plan.ageDays === null ? null : new Date(demoNow.getTime() - plan.ageDays * MILLISECONDS_PER_DAY);
    const submittedAt =
      takenAt === null
        ? new Date(demoNow.getTime() - MILLISECONDS_PER_DAY)
        : new Date(takenAt.getTime() + 2 * 3_600_000);
    const reportCoordinate =
      plan.offsetNorthMeters === null || plan.offsetEastMeters === null
        ? null
        : offsetCoordinates(projectCoordinate, plan.offsetNorthMeters, plan.offsetEastMeters);
    const distanceToProject =
      reportCoordinate === null ? null : distanceMeters(projectCoordinate, reportCoordinate);

    let photoBytes: Buffer | null = null;
    if (plan.photo === "single") {
      photoBytes = await renderDemoPhoto({
        projectName: project.name,
        claimedProgress: plan.claimedProgress,
        capturedAt: takenAt ?? demoNow,
        variant: index,
      });
    }
    if (plan.photo === "reEncodePrevious") {
      if (previousPhotoBytes === null) {
        throw new Error(
          `Report ${index + 1} of ${project.slug} re-encodes an earlier photo, but there is none`,
        );
      }
      photoBytes = await reEncodePhoto(previousPhotoBytes);
    }

    const perceptualHash = photoBytes === null ? null : await perceptualHashHex(photoBytes);
    const duplicatePhotoHash =
      perceptualHash === null
        ? null
        : findDuplicatePhotoHash(
            perceptualHash,
            knownPhotos.map((photo) => photo.perceptualHash),
          );
    const evidenceClass = classifyEvidence({
      hasPhoto: photoBytes !== null,
      distanceMeters: distanceToProject,
      takenAt,
      isDuplicate: duplicatePhotoHash !== null,
    });
    const weight =
      evidenceClass === "LAYAK" && distanceToProject !== null && takenAt !== null
        ? evidenceWeight({ distanceMeters: distanceToProject, takenAt }, demoNow)
        : 0;

    const [insertedReport] = await transaction
      .insert(reports)
      .values({
        projectId,
        claimedProgress: plan.claimedProgress,
        latitude: reportCoordinate?.latitude ?? null,
        longitude: reportCoordinate?.longitude ?? null,
        distanceMeters: distanceToProject,
        takenAt,
        note: plan.note,
        isAnonymous: plan.isAnonymous,
        pseudonym: plan.isAnonymous ? null : `Warga ${project.kecamatan} #${index + 1}`,
        evidenceClass,
        evidenceWeight: weight,
        duplicateOfReportId:
          duplicatePhotoHash === null
            ? null
            : (knownPhotos.find((photo) => photo.perceptualHash === duplicatePhotoHash)?.reportId ??
              null),
        deviceTokenHash: hashDeviceToken(plan.device),
        submittedAt,
      })
      .returning({ id: reports.id });

    if (insertedReport === undefined) {
      throw new Error(`Inserting a report for ${project.slug} returned no row`);
    }

    if (photoBytes !== null && perceptualHash !== null) {
      const storageKey = `demo/${project.slug}/${index + 1}.jpg`;
      await writeDemoPhoto(storageKey, photoBytes);
      await transaction.insert(reportPhotos).values({
        reportId: insertedReport.id,
        storageKey,
        byteSize: photoBytes.byteLength,
        sha256Hash: sha256Hex(photoBytes),
        perceptualHash,
        metadataJson: {
          source: "data simulasi Techcomfest 2027",
          generatedAt: demoNow.toISOString(),
          claimedProgress: plan.claimedProgress,
        },
      });
      knownPhotos.push({ perceptualHash, reportId: insertedReport.id });
      previousPhotoBytes = photoBytes;
    }

    if (evidenceClass === "LAYAK") {
      eligibleReports.push({
        claimedProgress: plan.claimedProgress,
        weight,
        deviceTokenHash: hashDeviceToken(plan.device),
      });
    }

    insertedReports.push({
      reportId: insertedReport.id,
      claimedProgress: plan.claimedProgress,
      evidenceClass,
      distanceMeters: distanceToProject,
      submittedAt,
    });
  }

  return { eligibleReports, reports: insertedReports };
}
