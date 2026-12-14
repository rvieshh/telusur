import { describe, expect, it } from "vitest";

import { evaluateMonitoring, type MonitoringInput } from "./monitoring";

const now = new Date("2026-12-13T04:00:00.000Z");
const endDate = new Date("2027-03-31T00:00:00.000Z");

function buildInput(overrides: Partial<MonitoringInput> = {}): MonitoringInput {
  return {
    officialProgress: 80,
    expectedProgress: 60,
    endDate,
    now,
    eligibleReports: [
      { claimedProgress: 30, weight: 1, deviceTokenHash: "device-a" },
      { claimedProgress: 26, weight: 0.7, deviceTokenHash: "device-b" },
      { claimedProgress: 28, weight: 0.4, deviceTokenHash: "device-c" },
    ],
    ...overrides,
  };
}

describe("evaluateMonitoring", () => {
  it("menandai proyek demo utama sebagai ANOMALI ketika selisihnya lebih dari 30 poin", () => {
    const result = evaluateMonitoring(buildInput());

    expect(result.communityProgress).toBe(28.3);
    expect(result.progressGap).toBe(51.7);
    expect(result.status).toBe("ANOMALI");
    expect(result.eligibleDeviceCount).toBe(3);
  });

  it("menahan status selama bukti belum mencukupi", () => {
    const result = evaluateMonitoring(
      buildInput({
        eligibleReports: [{ claimedProgress: 5, weight: 1, deviceTokenHash: "device-a" }],
      }),
    );

    expect(result.status).toBe("MENUNGGU_VERIFIKASI");
    expect(result.explanation).toContain("bukti belum mencukupi");
  });

  it("tidak menghitung perangkat yang sama sebagai dua pengamatan", () => {
    const result = evaluateMonitoring(
      buildInput({
        eligibleReports: [
          { claimedProgress: 10, weight: 1, deviceTokenHash: "device-a" },
          { claimedProgress: 12, weight: 1, deviceTokenHash: "device-a" },
        ],
      }),
    );

    expect(result.eligibleDeviceCount).toBe(1);
    expect(result.status).toBe("MENUNGGU_VERIFIKASI");
  });

  it("menandai WAJAR ketika selisih di bawah 15 poin", () => {
    const result = evaluateMonitoring(
      buildInput({ officialProgress: 40, expectedProgress: 38 }),
    );

    expect(result.status).toBe("WAJAR");
    expect(result.flags).toEqual([]);
  });

  it("menandai WASPADA pada selisih 15 sampai 30 poin", () => {
    const result = evaluateMonitoring(
      buildInput({ officialProgress: 50, expectedProgress: 48 }),
    );

    expect(result.status).toBe("WASPADA");
  });

  it("memakai selisih absolut sehingga pengamatan warga yang lebih tinggi ikut dinilai", () => {
    const result = evaluateMonitoring(
      buildInput({
        officialProgress: 40,
        expectedProgress: 40,
        eligibleReports: [
          { claimedProgress: 88, weight: 1, deviceTokenHash: "device-a" },
          { claimedProgress: 90, weight: 1, deviceTokenHash: "device-b" },
        ],
      }),
    );

    expect(result.status).toBe("ANOMALI");
    expect(result.progressGap).toBe(-49);
    expect(result.explanation).toContain("Pengamatan warga lebih tinggi");
  });

  it("menandai KLAIM_SELESAI_MERAGUKAN ketika resmi 100% sementara bukti warga jauh lebih rendah", () => {
    const result = evaluateMonitoring(
      buildInput({
        officialProgress: 100,
        expectedProgress: 100,
        eligibleReports: [
          { claimedProgress: 40, weight: 1, deviceTokenHash: "device-a" },
          { claimedProgress: 44, weight: 1, deviceTokenHash: "device-b" },
        ],
      }),
    );

    expect(result.flags).toContain("KLAIM_SELESAI_MERAGUKAN");
  });

  it("tidak menuduh klaim selesai palsu dari satu laporan saja", () => {
    const result = evaluateMonitoring(
      buildInput({
        officialProgress: 100,
        expectedProgress: 100,
        eligibleReports: [{ claimedProgress: 20, weight: 1, deviceTokenHash: "device-a" }],
      }),
    );

    expect(result.flags).not.toContain("KLAIM_SELESAI_MERAGUKAN");
  });

  it("menandai MOLOR ketika tenggat rencana sudah lewat dan proyek belum selesai", () => {
    const result = evaluateMonitoring(
      buildInput({
        officialProgress: 82,
        expectedProgress: 100,
        endDate: new Date("2026-11-30T00:00:00.000Z"),
      }),
    );

    expect(result.flags).toContain("MOLOR");
  });

  it("tidak menandai MOLOR untuk proyek yang sudah selesai 100%", () => {
    const result = evaluateMonitoring(
      buildInput({
        officialProgress: 100,
        expectedProgress: 100,
        endDate: new Date("2026-11-30T00:00:00.000Z"),
      }),
    );

    expect(result.flags).not.toContain("MOLOR");
  });

  it("menyebut status sebagai indikator pemantauan, bukan kesimpulan hukum", () => {
    const result = evaluateMonitoring(buildInput());

    expect(result.explanation).toContain("bukan kesimpulan hukum");
  });

  it("tidak menyebut korupsi dalam penjelasan", () => {
    const result = evaluateMonitoring(buildInput());

    expect(result.explanation.toLowerCase()).not.toContain("korupsi");
  });
});
