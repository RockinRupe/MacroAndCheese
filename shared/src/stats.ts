// Series math shared by server and web: the bodyweight trend line and weekly averages.

/**
 * Exponential moving average over a dated series.
 *
 * Bodyweight swings several pounds a day on water alone; the raw line is mostly noise
 * and reading it as progress (or failure) is the single most common way people
 * misjudge a diet. `span` is the conventional N-day span, converted to the standard
 * alpha = 2/(N+1).
 *
 * Gaps are not interpolated: the EMA advances one step per PRESENT observation, so a
 * week of missed weigh-ins does not drag the line toward stale data.
 */
export function ema<T>(
  series: readonly T[],
  value: (item: T) => number,
  span = 7,
): number[] {
  const alpha = 2 / (span + 1);
  const out: number[] = [];
  let prev: number | null = null;
  for (const item of series) {
    const v = value(item);
    prev = prev === null ? v : alpha * v + (1 - alpha) * prev;
    out.push(Math.round(prev * 100) / 100);
  }
  return out;
}

/** Mean of a numeric series; null for an empty one rather than NaN. */
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}
