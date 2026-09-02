import { describe, expect, it } from 'vitest';
import {
  scaleMacros, sumMacros, kcalFromMacros, ema, progress, progressAgainst,
  servingsToGrams, gramsToServings, round1, ZERO_MACROS,
} from '../src/shared.js';

const chicken = { kcal: 165, protein_g: 31, carb_g: 0, fat_g: 3.6, fiber_g: 0 };

describe('scaleMacros', () => {
  it('returns the per-100g values unchanged at exactly 100g', () => {
    expect(scaleMacros(chicken, 100)).toEqual(chicken);
  });

  it('scales linearly', () => {
    expect(scaleMacros(chicken, 200)).toEqual({
      kcal: 330, protein_g: 62, carb_g: 0, fat_g: 7.2, fiber_g: 0,
    });
    expect(scaleMacros(chicken, 50)).toEqual({
      kcal: 82.5, protein_g: 15.5, carb_g: 0, fat_g: 1.8, fiber_g: 0,
    });
  });

  it('handles a non-round gram amount without float noise', () => {
    // 165 * 1.73 = 285.45 -> 285.5, not 285.45000000000005
    expect(scaleMacros(chicken, 173).kcal).toBe(285.5);
  });

  it('is zero at zero grams', () => {
    expect(scaleMacros(chicken, 0)).toEqual(ZERO_MACROS);
  });
});

describe('round1', () => {
  it('rounds a half up', () => {
    expect(round1(4.75)).toBe(4.8);
    expect(round1(0.05)).toBe(0.1);
  });

  it('rounds a value that float arithmetic left just under a half', () => {
    // The exact chain that made a recipe read 4.8 on one screen and 4.7 on another:
    // 9.5 g of fat in a 150 g batch, expressed per 100 g, then scaled to a 75 g serving.
    const per100g = 9.5 * (((100 / 150) * 100) / 100); // 6.3333333333333321
    const perServing = per100g * (75 / 100); // 4.7499999999999991, NOT 4.75
    expect(perServing).toBeLessThan(4.75); // precondition: float really does land under
    expect(Math.round(perServing * 10) / 10).toBe(4.7); // what naive rounding gives
    expect(round1(perServing)).toBe(4.8); // ...and what it should give
  });

  it('leaves a genuinely smaller value alone', () => {
    expect(round1(4.7499)).toBe(4.7);
  });

  it('handles negatives symmetrically', () => {
    expect(round1(-4.75)).toBe(-4.8);
  });
});

describe('serving conversion', () => {
  it('round-trips servings through grams', () => {
    const grams = servingsToGrams(2.5, 28);
    expect(grams).toBe(70);
    expect(gramsToServings(grams, 28)).toBe(2.5);
  });

  it('does not divide by zero for a food with no serving size', () => {
    expect(gramsToServings(100, 0)).toBe(0);
  });
});

describe('sumMacros', () => {
  it('totals a mixed day', () => {
    const day = [
      scaleMacros(chicken, 150),
      { kcal: 200, protein_g: 5, carb_g: 40, fat_g: 2, fiber_g: 6 },
      { kcal: 95, protein_g: 0.5, carb_g: 25, fat_g: 0.3, fiber_g: 4.4 },
    ];
    expect(sumMacros(day)).toEqual({
      kcal: 542.5, protein_g: 52, carb_g: 65, fat_g: 7.7, fiber_g: 10.4,
    });
  });

  it('treats missing keys as zero rather than NaN', () => {
    expect(sumMacros([{ kcal: 10 }, { protein_g: 3 }])).toEqual({
      kcal: 10, protein_g: 3, carb_g: 0, fat_g: 0, fiber_g: 0,
    });
  });

  it('is zero for an empty day', () => {
    expect(sumMacros([])).toEqual(ZERO_MACROS);
  });
});

describe('kcalFromMacros', () => {
  it('applies 4/4/9', () => {
    expect(kcalFromMacros({ protein_g: 31, carb_g: 0, fat_g: 3.6 })).toBe(156.4);
  });
});

describe('progress', () => {
  it('reports remaining calories against a target', () => {
    const p = progress(1800, 2200);
    expect(p.remaining).toBe(400);
    expect(p.over).toBe(false);
    expect(p.fraction).toBeCloseTo(0.818, 3);
  });

  it('clamps the bar fraction but still flags going over', () => {
    const p = progress(2500, 2000);
    expect(p.remaining).toBe(-500);
    expect(p.fraction).toBe(1);
    expect(p.over).toBe(true);
  });

  it('does not divide by zero when no target is set', () => {
    const p = progress(1500, 0);
    expect(p.fraction).toBe(0);
    expect(p.over).toBe(false);
  });

  it('covers every macro', () => {
    const totals = { kcal: 1000, protein_g: 80, carb_g: 90, fat_g: 30, fiber_g: 12 };
    const out = progressAgainst(totals, { kcal: 2000, protein_g: 160, carb_g: 180, fat_g: 60 });
    expect(out.protein_g.remaining).toBe(80);
    expect(out.fat_g.fraction).toBe(0.5);
  });
});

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
