/**
 * Physical progress a project should have reached today if the work had run
 * evenly between its start and end date. Used only as a reference point: real
 * construction is not linear, so a lag is a prompt to look, not a verdict.
 */
export function calculateExpectedProgress(
  startDate: Date,
  endDate: Date,
  now: Date,
): number {
  const totalMilliseconds = endDate.getTime() - startDate.getTime();
  if (totalMilliseconds <= 0) {
    throw new Error("Project end date must be later than its start date");
  }

  const elapsedMilliseconds = now.getTime() - startDate.getTime();
  const elapsedRatio = Math.min(1, Math.max(0, elapsedMilliseconds / totalMilliseconds));
  return Math.round(elapsedRatio * 100);
}
