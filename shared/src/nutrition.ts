/**
 * All macro arithmetic lives here and is imported by BOTH the server and the web app,
 * so the two can never disagree about a daily total.
 *
 * Storage rule, applied everywhere without exception: a food's macros are stored
 * PER 100 GRAMS. A serving is expressed as `serving_grams`. Nothing anywhere stores
 * "per serving" values.
 */

export interface Macros {
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  fiber_g: number;
}

export const ZERO_MACROS: Macros = {
  kcal: 0,
  protein_g: 0,
  carb_g: 0,
  fat_g: 0,
  fiber_g: 0,
};

export const MACRO_KEYS = [
  'kcal',
  'protein_g',
  'carb_g',
  'fat_g',
  'fiber_g',
] as const satisfies readonly (keyof Macros)[];

/**
 * Round to 1dp. Keeps stored snapshots from accumulating float noise.
 *
 * The epsilon is not decoration. Two arithmetically identical routes to the same value can
 * land on either side of a .x5 boundary in binary floating point — 9.5/150*100*0.75 is
 * 4.749999999999999, not 4.75 — which made a recipe's per-serving fat read 4.8 on one
 * screen and 4.7 on another. At 1e-9 the nudge is far below any real nutrition figure, so
 * it only ever rescues a value that was meant to be exactly on the boundary.
 */
const ROUNDING_EPSILON = 1e-9;

export function round1(n: number): number {
  return Math.round((n + Math.sign(n) * ROUNDING_EPSILON) * 10) / 10;
}

/**
 * Scale without rounding — for INTERMEDIATE values only, e.g. deriving a recipe's
 * per-100g figure before it is scaled again. Rounding twice makes the recipe screen and
 * the log disagree by a tenth of a gram, which is small but visible and looks like a bug.
 */
export function scaleMacrosRaw(per100g: Macros, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: per100g.kcal * f,
    protein_g: per100g.protein_g * f,
    carb_g: per100g.carb_g * f,
    fat_g: per100g.fat_g * f,
    fiber_g: per100g.fiber_g * f,
  };
}

/** Scale per-100g macros to an arbitrary gram amount, rounded for storage/display. */
export function scaleMacros(per100g: Macros, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: round1(per100g.kcal * f),
    protein_g: round1(per100g.protein_g * f),
    carb_g: round1(per100g.carb_g * f),
    fat_g: round1(per100g.fat_g * f),
    fiber_g: round1(per100g.fiber_g * f),
  };
}

/** Convert a serving count into grams for a food with a known serving size. */
export function servingsToGrams(servings: number, servingGrams: number): number {
  return round1(servings * servingGrams);
}

/** Convert grams back into a serving count, for display. */
export function gramsToServings(grams: number, servingGrams: number): number {
  if (!servingGrams) return 0;
  return Math.round((grams / servingGrams) * 100) / 100;
}

export function sumMacros(items: readonly Partial<Macros>[]): Macros {
  const total = { ...ZERO_MACROS };
  for (const item of items) {
    for (const key of MACRO_KEYS) {
      total[key] += item[key] ?? 0;
    }
  }
  for (const key of MACRO_KEYS) {
    total[key] = round1(total[key]);
  }
  return total;
}

/**
 * Calories implied by the macros themselves (4/4/9). Useful for sanity-checking a
 * hand-entered food where the label's kcal and macros disagree.
 */
export function kcalFromMacros(m: Pick<Macros, 'protein_g' | 'carb_g' | 'fat_g'>): number {
  return round1(m.protein_g * 4 + m.carb_g * 4 + m.fat_g * 9);
}

export interface MacroTarget {
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
}

export interface TargetProgress {
  consumed: number;
  target: number;
  remaining: number;
  /** 0..1, clamped for bar rendering. `over` reports the uncapped case. */
  fraction: number;
  over: boolean;
}

export function progress(consumed: number, target: number): TargetProgress {
  const safeTarget = target > 0 ? target : 0;
  const remaining = round1(safeTarget - consumed);
  const raw = safeTarget > 0 ? consumed / safeTarget : 0;
  return {
    consumed: round1(consumed),
    target: safeTarget,
    remaining,
    fraction: Math.max(0, Math.min(1, raw)),
    over: safeTarget > 0 && consumed > safeTarget,
  };
}

export function progressAgainst(
  totals: Macros,
  target: MacroTarget,
): Record<keyof MacroTarget, TargetProgress> {
  return {
    kcal: progress(totals.kcal, target.kcal),
    protein_g: progress(totals.protein_g, target.protein_g),
    carb_g: progress(totals.carb_g, target.carb_g),
    fat_g: progress(totals.fat_g, target.fat_g),
  };
}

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
