import { describe, expect, it } from "vitest";

import { calculateExpectedProgress } from "./schedule";

const startDate = new Date("2026-06-01T00:00:00.000Z");
const endDate = new Date("2026-12-01T00:00:00.000Z");

describe("calculateExpectedProgress", () => {
  it("nol persen pada hari pertama", () => {
    expect(calculateExpectedProgress(startDate, endDate, startDate)).toBe(0);
  });

  it("sekitar lima puluh persen di tengah jadwal", () => {
    expect(calculateExpectedProgress(startDate, endDate, new Date("2026-09-01T00:00:00.000Z"))).toBe(
      50,
    );
  });

  it("berhenti di seratus persen setelah tenggat lewat", () => {
    expect(calculateExpectedProgress(startDate, endDate, new Date("2027-03-01T00:00:00.000Z"))).toBe(
      100,
    );
  });

  it("menolak rentang jadwal yang tidak valid", () => {
    expect(() => calculateExpectedProgress(endDate, startDate, startDate)).toThrow(/start date/);
  });
});
