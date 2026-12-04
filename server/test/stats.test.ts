import { describe, expect, it } from 'vitest';
import { ema, mean } from '../src/shared.js';

describe('ema', () => {
  it('starts at the first observation', () => {
    expect(ema([180, 181, 179], (v) => v)[0]).toBe(180);
  });

  it('smooths a noisy weight series toward the trend', () => {
    // Daily water swing around a flat 180 lb: the EMA should stay near 180 while the
    // raw series jumps 4 lb day to day.
    const raw = [180, 184, 178, 182, 179, 181, 180];
    const smooth = ema(raw, (v) => v, 7);
    const last = smooth[smooth.length - 1]!;
    expect(last).toBeGreaterThan(179);
    expect(last).toBeLessThan(181.5);
  });

  it('matches a hand-computed 3-day span', () => {
    // alpha = 2/(3+1) = 0.5 -> [10, 15, 22.5]
    expect(ema([10, 20, 30], (v) => v, 3)).toEqual([10, 15, 22.5]);
  });

  it('returns nothing for an empty series', () => {
    expect(ema([], (v: number) => v)).toEqual([]);
  });
});

describe('mean', () => {
  it('is null for an empty series rather than NaN', () => {
    expect(mean([])).toBeNull();
  });

  it('rounds to two places', () => {
    expect(mean([1, 2, 2])).toBe(1.67);
  });
});
