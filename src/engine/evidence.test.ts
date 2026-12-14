import { describe, expect, it } from "vitest";

import {
  classifyEvidence,
  evidenceWeight,
  hammingDistance,
  locationWeight,
  recencyWeight,
} from "./evidence";

const recentCapture = new Date("2026-12-01T04:00:00.000Z");
const now = new Date("2026-12-13T04:00:00.000Z");

describe("classifyEvidence", () => {
  const cases: Array<{
    label: string;
    report: Parameters<typeof classifyEvidence>[0];
    expected: string;
  }> = [
    {
      label: "foto lengkap dengan waktu dan koordinat di dalam radius",
      report: { hasPhoto: true, distanceMeters: 120, takenAt: recentCapture, isDuplicate: false },
      expected: "LAYAK",
    },
    {
      label: "tanpa foto",
      report: { hasPhoto: false, distanceMeters: 120, takenAt: recentCapture, isDuplicate: false },
      expected: "LEMAH",
    },
    {
      label: "foto duplikat dari laporan lain",
      report: { hasPhoto: true, distanceMeters: 120, takenAt: recentCapture, isDuplicate: true },
      expected: "LEMAH",
    },
    {
      label: "tanpa metadata waktu",
      report: { hasPhoto: true, distanceMeters: 120, takenAt: null, isDuplicate: false },
      expected: "PERLU_TINJAUAN",
    },
    {
      label: "tanpa koordinat",
      report: { hasPhoto: true, distanceMeters: null, takenAt: recentCapture, isDuplicate: false },
      expected: "PERLU_TINJAUAN",
    },
    {
      label: "koordinat di luar radius proyek",
      report: { hasPhoto: true, distanceMeters: 4200, takenAt: recentCapture, isDuplicate: false },
      expected: "PERLU_TINJAUAN",
    },
  ];

  for (const testCase of cases) {
    it(`klasifikasi ${testCase.label} sebagai ${testCase.expected}`, () => {
      expect(classifyEvidence(testCase.report)).toBe(testCase.expected);
    });
  }
});

describe("locationWeight", () => {
  it("memberi bobot penuh di dalam 150 meter", () => {
    expect(locationWeight(0)).toBe(1);
    expect(locationWeight(150)).toBe(1);
  });

  it("menurunkan bobot setelah 150 meter dan setelah 500 meter", () => {
    expect(locationWeight(151)).toBe(0.7);
    expect(locationWeight(500)).toBe(0.7);
    expect(locationWeight(501)).toBe(0.4);
  });
});

describe("recencyWeight", () => {
  it("memberi bobot lebih tinggi untuk bukti yang lebih baru", () => {
    const freshReport = recencyWeight(new Date("2026-12-12T04:00:00.000Z"), now);
    const oldReport = recencyWeight(new Date("2026-03-12T04:00:00.000Z"), now);

    expect(freshReport).toBeGreaterThan(oldReport);
  });

  it("tidak pernah turun di bawah batas bawah", () => {
    const ancientReport = recencyWeight(new Date("2016-01-01T00:00:00.000Z"), now);
    expect(ancientReport).toBe(0.3);
  });
});

describe("evidenceWeight", () => {
  it("menggabungkan bobot lokasi dan kebaruan", () => {
    const weight = evidenceWeight({ distanceMeters: 100, takenAt: recentCapture }, now);

    expect(weight).toBeGreaterThan(0.9);
    expect(weight).toBeLessThanOrEqual(1);
  });
});

describe("hammingDistance", () => {
  it("mengembalikan 0 untuk hash yang identik", () => {
    expect(hammingDistance("a1b2c3d4e5f60718", "a1b2c3d4e5f60718")).toBe(0);
  });

  it("menghitung jumlah bit yang berbeda", () => {
    expect(hammingDistance("0000000000000000", "000000000000000f")).toBe(4);
    expect(hammingDistance("0000000000000000", "ffffffffffffffff")).toBe(64);
  });

  it("menolak perbandingan hash dengan panjang berbeda", () => {
    expect(() => hammingDistance("ab", "abcd")).toThrow(/different lengths/);
  });
});
