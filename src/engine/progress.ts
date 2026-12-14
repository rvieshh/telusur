export type WeightedReport = {
  claimedProgress: number;
  weight: number;
  deviceTokenHash: string;
};

export type CommunityProgress = {
  /** Weighted average of eligible reports, or null when there are none. */
  weightedAverage: number | null;
  eligibleReportCount: number;
  eligibleDeviceCount: number;
};

/**
 * Evidence is weighted, never counted equally: a photograph taken at the
 * project two days ago carries more than one taken two kilometres away last
 * year, and reports from the same device are not independent observations.
 */
export function calculateCommunityProgress(reports: WeightedReport[]): CommunityProgress {
  const deviceHashes = new Set(reports.map((report) => report.deviceTokenHash));

  if (reports.length === 0) {
    return { weightedAverage: null, eligibleReportCount: 0, eligibleDeviceCount: 0 };
  }

  const totalWeight = reports.reduce((sum, report) => sum + report.weight, 0);
  const weightedProgress = reports.reduce(
    (sum, report) => sum + report.weight * report.claimedProgress,
    0,
  );

  return {
    weightedAverage: Math.round((weightedProgress / totalWeight) * 10) / 10,
    eligibleReportCount: reports.length,
    eligibleDeviceCount: deviceHashes.size,
  };
}
