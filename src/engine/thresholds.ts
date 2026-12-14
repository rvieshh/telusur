/**
 * Demonstration parameters for the monitoring engine. They are starting
 * assumptions chosen for this prototype, not statistically validated values,
 * and every one of them is explained on the Methodology page.
 */
export const monitoringThresholds = {
  /** Progress gap below this many percentage points is considered within tolerance. */
  waspadaGapPercentagePoints: 15,
  /** Progress gap above this many percentage points is reported as an anomaly indication. */
  anomaliGapPercentagePoints: 30,
  /** Distinct reporting devices required before a monitoring status is assigned. */
  minimumEligibleDevices: 2,
  /** Distance from the project coordinate within which a report counts as field evidence. */
  eligibleRadiusMeters: 2000,
  /** Official progress this far behind the scheduled expectation raises the MOLOR flag. */
  scheduleLagPercentagePoints: 20,
  /** Community estimate below this while official progress claims 100% raises a completion claim flag. */
  communityEstimateCeilingForCompletionClaim: 85,
} as const;

export const evidenceThresholds = {
  /** A photograph taken this close to the project coordinate carries full location weight. */
  fullLocationWeightRadiusMeters: 150,
  highLocationWeightRadiusMeters: 500,
  /** Perceptual hash distance at or below which two photographs count as the same picture. */
  duplicateHammingDistance: 5,
  /** Days after which a report's recency weight falls to half. */
  recencyHalfLifeDays: 90,
  /** Recency weight never drops below this, so old evidence still counts for something. */
  recencyWeightFloor: 0.3,
} as const;

export const evidenceWeights = {
  withinFullRadius: 1,
  withinHighRadius: 0.7,
  withinEligibleRadius: 0.4,
} as const;
