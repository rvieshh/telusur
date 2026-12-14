import { describe, expect, it } from "vitest";

import { calculateCommunityProgress } from "./progress";

describe("calculateCommunityProgress", () => {
  it("mengembalikan null ketika tidak ada laporan layak", () => {
    const result = calculateCommunityProgress([]);

    expect(result.weightedAverage).toBeNull();
    expect(result.eligibleReportCount).toBe(0);
    expect(result.eligibleDeviceCount).toBe(0);
  });

  it("membobotkan laporan, bukan merata-ratakannya", () => {
    const result = calculateCommunityProgress([
      { claimedProgress: 20, weight: 1, deviceTokenHash: "device-a" },
      { claimedProgress: 80, weight: 0.2, deviceTokenHash: "device-b" },
    ]);

    expect(result.weightedAverage).toBe(30);
  });

  it("menghitung perangkat unik, bukan jumlah laporan", () => {
    const result = calculateCommunityProgress([
      { claimedProgress: 30, weight: 1, deviceTokenHash: "device-a" },
      { claimedProgress: 32, weight: 1, deviceTokenHash: "device-a" },
      { claimedProgress: 28, weight: 1, deviceTokenHash: "device-b" },
    ]);

    expect(result.eligibleReportCount).toBe(3);
    expect(result.eligibleDeviceCount).toBe(2);
  });
});
