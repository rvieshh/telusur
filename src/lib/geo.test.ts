import { describe, expect, it } from "vitest";

import { distanceMeters } from "./geo";

const simpangLima = { latitude: -6.966667, longitude: 110.416664 };

describe("distanceMeters", () => {
  it("mengembalikan 0 untuk koordinat yang sama", () => {
    expect(distanceMeters(simpangLima, simpangLima)).toBe(0);
  });

  it("mengukur sekitar 111 km untuk perbedaan satu derajat garis lintang", () => {
    const oneDegreeNorth = { latitude: simpangLima.latitude + 1, longitude: simpangLima.longitude };
    const measured = distanceMeters(simpangLima, oneDegreeNorth);

    expect(measured).toBeGreaterThan(110_000);
    expect(measured).toBeLessThan(112_000);
  });

  it("simetris pada kedua arah", () => {
    const projectPoint = { latitude: -6.9751, longitude: 110.4093 };

    expect(distanceMeters(simpangLima, projectPoint)).toBeCloseTo(
      distanceMeters(projectPoint, simpangLima),
      6,
    );
  });
});
