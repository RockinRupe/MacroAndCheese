import { HttpError } from './errors.js';
import type { Db } from './db.js';
import { round1 } from './shared.js';

/**
 * USDA FoodData Central lookup, used to seed the food library instead of typing labels.
 *
 * The one thing that matters here: FDC reports `foodNutrients` amounts PER 100 G for every
 * data type, including Branded (whose `labelNutrients` block is the per-serving one). We
 * read only `foodNutrients`, which lands exactly on this app's per-100g storage rule with
 * no conversion — and no chance of silently importing per-serving numbers as per-100g.
 */

const BASE = 'https://api.nal.usda.gov/fdc/v1';

// FDC nutrient numbers. Stable identifiers; the display names are not.
const NUTRIENT = {
  kcal: '208',
  protein_g: '203',
  fat_g: '204',
  carb_g: '205',
  fiber_g: '291',
} as const;

export interface UsdaHit {
  fdc_id: string;
  name: string;
  brand: string | null;
  data_type: string;
  serving_grams: number;
  serving_label: string;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  fiber_g: number;
}

interface FdcNutrient {
  nutrientNumber?: string;
  value?: number;
  amount?: number;
  nutrient?: { number?: string };
}

interface FdcFood {
  fdcId: number;
  description?: string;
  brandName?: string;
  brandOwner?: string;
  dataType?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: FdcNutrient[];
}

/**
 * The key can come from the environment or from Settings, so it can be entered on the
 * phone without editing a file on the PC.
 */
export function usdaKey(db: Db): string | null {
  const fromEnv = process.env.USDA_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  const row = db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    'usda_api_key',
  ]);
  return row?.value?.trim() || null;
}

function requireKey(db: Db): string {
  const key = usdaKey(db);
  if (!key) {
    throw new HttpError(
      400,
      'No USDA API key set. Get a free one at fdc.nal.usda.gov/api-key-signup and add it in Settings.',
    );
  }
  return key;
}

function nutrient(food: FdcFood, number: string): number {
  const match = food.foodNutrients?.find(
    (n) => (n.nutrientNumber ?? n.nutrient?.number) === number,
  );
  const value = match?.value ?? match?.amount ?? 0;
  return Number.isFinite(value) ? round1(value) : 0;
}

/**
 * Serving size in grams. FDC gives it in g or ml for branded items; ml is treated as
 * grams, which is right for water-like foods and close enough for the rest. Anything
 * else falls back to 100 g, which is always a valid serving under the per-100g rule.
 */
function servingGrams(food: FdcFood): number {
  const unit = food.servingSizeUnit?.toLowerCase();
  if (food.servingSize && (unit === 'g' || unit === 'ml' || unit === 'grm')) {
    return round1(food.servingSize);
  }
  return 100;
}

function servingLabel(food: FdcFood): string {
  const household = food.householdServingFullText?.trim();
  if (household && household.length <= 60) return household;
  return servingGrams(food) === 100 ? '100 g' : 'serving';
}

function toHit(food: FdcFood): UsdaHit {
  const brand = (food.brandName ?? food.brandOwner ?? '').trim();
  return {
    fdc_id: String(food.fdcId),
    name: (food.description ?? 'Unknown').trim(),
    brand: brand || null,
    data_type: food.dataType ?? 'unknown',
    serving_grams: servingGrams(food),
    serving_label: servingLabel(food),
    kcal: nutrient(food, NUTRIENT.kcal),
    protein_g: nutrient(food, NUTRIENT.protein_g),
    carb_g: nutrient(food, NUTRIENT.carb_g),
    fat_g: nutrient(food, NUTRIENT.fat_g),
    fiber_g: nutrient(food, NUTRIENT.fiber_g),
  };
}

async function fdcFetch<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new HttpError(503, 'Could not reach USDA FoodData Central.');
  }
  if (res.status === 403) throw new HttpError(400, 'USDA rejected the API key.');
  if (res.status === 429) {
    throw new HttpError(429, 'USDA rate limit reached — try again in a minute.');
  }
  if (!res.ok) throw new HttpError(502, `USDA returned ${res.status}.`);
  return (await res.json()) as T;
}

export async function searchUsda(db: Db, query: string): Promise<UsdaHit[]> {
  const key = requireKey(db);
  const url =
    `${BASE}/foods/search?api_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}&pageSize=25` +
    // Foundation and SR Legacy are whole foods with reliable data; Branded covers packaged.
    `&dataType=${encodeURIComponent('Foundation,SR Legacy,Branded')}`;

  const body = await fdcFetch<{ foods?: FdcFood[] }>(url);
  return (body.foods ?? [])
    .map(toHit)
    // A row with no calories is a data gap, not a food you can log against a target.
    .filter((h) => h.kcal > 0 || h.protein_g > 0 || h.carb_g > 0 || h.fat_g > 0);
}

export async function fetchUsdaFood(db: Db, fdcId: string): Promise<UsdaHit> {
  const key = requireKey(db);
  const food = await fdcFetch<FdcFood>(
    `${BASE}/food/${encodeURIComponent(fdcId)}?api_key=${encodeURIComponent(key)}`,
  );
  if (!food?.fdcId) throw new HttpError(404, 'That USDA food was not found.');
  return toHit(food);
}
