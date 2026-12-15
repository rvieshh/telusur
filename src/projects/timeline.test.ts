import { describe, expect, it } from "vitest";

import { timelineHintFor, timelineLabelFallback, timelineLabelFor } from "@/projects/timeline";

/**
 * Halaman detail menampilkan linimasa dari log audit. Uji ini menjaga supaya
 * setiap jenis peristiwa yang benar-benar ada di basis data punya kalimat
 * Indonesia, dan supaya peristiwa baru yang belum dikenal tidak pernah
 * ditampilkan sebagai istilah teknis.
 */
describe("label peristiwa linimasa", () => {
  const jenisDikenal = [
    "PROJECT_CREATED",
    "SOURCE_UPDATED",
    "REPORT_SUBMITTED",
    "REPORT_HIDDEN",
    "REPORT_RESTORED",
    "STATUS_CHANGED",
  ];

  it("menerjemahkan setiap jenis peristiwa yang ada di basis data", () => {
    for (const jenis of jenisDikenal) {
      const label = timelineLabelFor(jenis);
      expect(label).not.toBe(timelineLabelFallback);
      expect(label.length).toBeGreaterThan(10);
      // Label publik tidak boleh membocorkan nama kolom atau istilah teknis.
      expect(label).not.toMatch(/[a-z]+_[a-z]+/);
      expect(label.toLowerCase()).not.toContain("hash");
    }
  });

  it("tidak pernah menampilkan jenis peristiwa mentah", () => {
    const label = timelineLabelFor("EVENT_YANG_BELUM_DIKENAL");
    expect(label).toBe(timelineLabelFallback);
    expect(label).not.toContain("_");
  });

  it("keterangan singkat menjelaskan perubahan tanpa istilah teknis", () => {
    for (const jenis of jenisDikenal) {
      const hint = timelineHintFor(jenis);
      expect(hint).not.toBeNull();
      expect(hint ?? "").not.toMatch(/[a-z]+_[a-z]+/);
      expect(hint ?? "").not.toMatch(/token|hash|uuid|device/i);
    }
    expect(timelineHintFor("TIDAK_DIKENAL")).toBeNull();
  });
});
