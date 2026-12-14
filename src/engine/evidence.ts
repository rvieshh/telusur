import type { EvidenceClass } from "@/domain/types";

import { evidenceThresholds, evidenceWeights, monitoringThresholds } from "./thresholds";

export type ReportEvidenceInput = {
  hasPhoto: boolean;
  distanceMeters: number | null;
  takenAt: Date | null;
  isDuplicate: boolean;
};

/**
 * A report only becomes eligible evidence when it carries a photograph, a
 * capture time, a coordinate inside the project radius and no duplicate image.
 * Anything else is stored, shown in the gallery, and kept out of the
 * community progress estimate until an administrator reviews it.
 */
export function classifyEvidence(report: ReportEvidenceInput): EvidenceClass {
  if (!report.hasPhoto || report.isDuplicate) {
    return "LEMAH";
  }
  if (report.takenAt === null || report.distanceMeters === null) {
    return "PERLU_TINJAUAN";
  }
  if (report.distanceMeters > monitoringThresholds.eligibleRadiusMeters) {
    return "PERLU_TINJAUAN";
  }
  return "LAYAK";
}

export function locationWeight(distanceToProjectMeters: number): number {
  if (distanceToProjectMeters <= evidenceThresholds.fullLocationWeightRadiusMeters) {
    return evidenceWeights.withinFullRadius;
  }
  if (distanceToProjectMeters <= evidenceThresholds.highLocationWeightRadiusMeters) {
    return evidenceWeights.withinHighRadius;
  }
  return evidenceWeights.withinEligibleRadius;
}

export function recencyWeight(takenAt: Date, now: Date): number {
  const ageDays = Math.max(0, (now.getTime() - takenAt.getTime()) / 86_400_000);
  const decayed = 0.5 ** (ageDays / evidenceThresholds.recencyHalfLifeDays);
  return Math.max(evidenceThresholds.recencyWeightFloor, decayed);
}

export function evidenceWeight(
  report: { distanceMeters: number; takenAt: Date },
  now: Date,
): number {
  return roundToThreeDecimals(
    locationWeight(report.distanceMeters) * recencyWeight(report.takenAt, now),
  );
}

/**
 * Compares two 64-bit perceptual hashes written as hexadecimal strings.
 * SHA-256 answers "is this the same file"; this answers "is this the same
 * picture", and neither of them proves a photograph was taken where it claims.
 */
export function hammingDistance(perceptualHash: string, otherPerceptualHash: string): number {
  if (perceptualHash.length !== otherPerceptualHash.length) {
    throw new Error(
      `Perceptual hashes of different lengths: ${perceptualHash.length} and ${otherPerceptualHash.length}`,
    );
  }

  let differingBits = 0;
  for (let index = 0; index < perceptualHash.length; index += 1) {
    const left = Number.parseInt(perceptualHash[index] ?? "", 16);
    const right = Number.parseInt(otherPerceptualHash[index] ?? "", 16);
    let difference = left ^ right;
    while (difference > 0) {
      differingBits += difference & 1;
      difference >>= 1;
    }
  }
  return differingBits;
}

export function findDuplicatePhotoHash(
  perceptualHash: string,
  knownPerceptualHashes: string[],
): string | null {
  return (
    knownPerceptualHashes.find(
      (knownHash) =>
        hammingDistance(perceptualHash, knownHash) <= evidenceThresholds.duplicateHammingDistance,
    ) ?? null
  );
}

function roundToThreeDecimals(value: number): number {
  return Math.round(value * 1000) / 1000;
}
