import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';

let app: FastifyInstance & { db: Db };

beforeEach(async () => {
  // Fresh in-memory database per test: no shared state, no fixture cleanup.
  app = await buildApp({ db: openDb(':memory:'), serveWeb: false });
});

afterEach(async () => {
  await app.close();
  app.db.close();
});

const CHICKEN = {
  name: 'Chicken Breast',
  serving_label: 'breast',
  serving_grams: 172,
  kcal: 165,
  protein_g: 31,
  carb_g: 0,
  fat_g: 3.6,
  fiber_g: 0,
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

async function createFood(body: Record<string, unknown> = CHICKEN) {
  const res = await app.inject({ method: 'POST', url: '/api/foods', payload: body });
  expect(res.statusCode).toBe(201);
  return res.json();
}

async function logFood(foodId: number, grams: number, date = '2026-03-04', meal = 'lunch') {
  const res = await app.inject({
    method: 'POST',
    url: '/api/log',
    payload: { logged_on: date, meal, food_id: foodId, grams },
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}

function mealOf(day: Any, meal: string) {
  return day.meals.find((m: Any) => m.meal === meal);
}

describe('health', () => {
  it('reports applied migrations', async () => {
    const res = await app.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, db: 2 });
  });
});

describe('foods', () => {
  it('creates and reads back a food', async () => {
    const food = await createFood();
    expect(food).toMatchObject({ name: 'Chicken Breast', source: 'manual', is_archived: 0 });

    const list = await app.inject({ url: '/api/foods' });
    expect(list.json()).toHaveLength(1);
  });

  it('rejects a food with no serving size', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/foods',
      payload: { ...CHICKEN, serving_grams: 0 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('serving_grams');
  });

  it('rejects a nameless food', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/foods',
      payload: { ...CHICKEN, name: '  ' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('searches by name and by brand', async () => {
    await createFood();
    await createFood({ ...CHICKEN, name: 'Greek Yogurt', brand: 'Fage', serving_grams: 170 });

    const byName = await app.inject({ url: '/api/foods?q=yog' });
    expect(byName.json()).toHaveLength(1);

    const byBrand = await app.inject({ url: '/api/foods?q=fage' });
    expect(byBrand.json()).toHaveLength(1);
  });

  it('ranks frequently logged foods first', async () => {
    const rare = await createFood({ ...CHICKEN, name: 'Rare Food' });
    const often = await createFood({ ...CHICKEN, name: 'Daily Food' });
    await logFood(often.id, 100, '2026-03-01');
    await logFood(often.id, 100, '2026-03-02');
    await logFood(rare.id, 100, '2026-03-03');

    const res = await app.inject({ url: '/api/foods' });
    expect(res.json()[0].name).toBe('Daily Food');
  });

  /**
   * Regression: an inner join here hid every never-logged food, so a food you had just
   * created was missing from the very screen you created it from.
   */
  it('lists never-logged foods on the add screen, most-logged first', async () => {
    const brandNew = await createFood({ ...CHICKEN, name: 'Just Created' });
    const familiar = await createFood({ ...CHICKEN, name: 'Logged Before' });
    await logFood(familiar.id, 100, '2026-03-01');

    const res = await app.inject({ url: '/api/foods/frequent' });
    const names = res.json().map((f: Any) => f.name);
    expect(names).toEqual(['Logged Before', 'Just Created']);
    expect(brandNew.id).toBeDefined();
  });

  it('404s on a missing food', async () => {
    const res = await app.inject({ url: '/api/foods/999' });
    expect(res.statusCode).toBe(404);
  });

  it('hard-deletes an unused food but archives one with history', async () => {
    const unused = await createFood({ ...CHICKEN, name: 'Never Eaten' });
    const del = await app.inject({ method: 'DELETE', url: `/api/foods/${unused.id}` });
    expect(del.json()).toEqual({ deleted: true, archived: false });

    const used = await createFood({ ...CHICKEN, name: 'Eaten Once' });
    await logFood(used.id, 100);
    const del2 = await app.inject({ method: 'DELETE', url: `/api/foods/${used.id}` });
    expect(del2.json()).toEqual({ deleted: false, archived: true });

    // The log entry survives the archive.
    const day = await app.inject({ url: '/api/log?date=2026-03-04' });
    expect(day.json().totals.kcal).toBe(165);
  });
});

describe('food log', () => {
  it('scales macros by grams when logging', async () => {
    const food = await createFood();
    const day = await logFood(food.id, 200);
    expect(day.totals).toMatchObject({ kcal: 330, protein_g: 62, fat_g: 7.2 });
  });

  it('groups entries by meal', async () => {
    const food = await createFood();
    await logFood(food.id, 100, '2026-03-04', 'breakfast');
    await logFood(food.id, 100, '2026-03-04', 'dinner');

    const res = await app.inject({ url: '/api/log?date=2026-03-04' });
    const meals = Object.fromEntries(
      res.json().meals.map((m: Any) => [m.meal, m.totals.kcal]),
    );
    expect(meals).toEqual({ breakfast: 165, lunch: 0, dinner: 165, snack: 0 });
  });

  it('keeps days separate', async () => {
    const food = await createFood();
    await logFood(food.id, 100, '2026-03-04');
    await logFood(food.id, 300, '2026-03-05');

    const d1 = await app.inject({ url: '/api/log?date=2026-03-04' });
    const d2 = await app.inject({ url: '/api/log?date=2026-03-05' });
    expect(d1.json().totals.kcal).toBe(165);
    expect(d2.json().totals.kcal).toBe(495);
  });

  it('rejects an entry naming both a food and a recipe', async () => {
    const food = await createFood();
    const res = await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-04',
        meal: 'lunch',
        food_id: food.id,
        recipe_id: 1,
        grams: 100,
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a malformed date', async () => {
    const food = await createFood();
    const res = await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: { logged_on: '03/04/2026', meal: 'lunch', food_id: food.id, grams: 100 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('YYYY-MM-DD');
  });

  it('re-derives macros when the quantity is edited', async () => {
    const food = await createFood();
    const day = await logFood(food.id, 100);
    const entryId = mealOf(day, 'lunch').entries[0].id;

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/log/${entryId}`,
      payload: { grams: 250 },
    });
    expect(res.json().totals.kcal).toBe(412.5);
  });

  it('deletes an entry and updates the day total', async () => {
    const food = await createFood();
    const day = await logFood(food.id, 100);
    const entryId = mealOf(day, 'lunch').entries[0].id;

    const res = await app.inject({ method: 'DELETE', url: `/api/log/${entryId}` });
    expect(res.json().totals.kcal).toBe(0);
  });

  it('repeats a past entry onto another day', async () => {
    const food = await createFood();
    const day = await logFood(food.id, 140, '2026-03-04', 'breakfast');
    const entryId = mealOf(day, 'breakfast').entries[0].id;

    const res = await app.inject({
      method: 'POST',
      url: `/api/log/${entryId}/repeat`,
      payload: { date: '2026-03-09' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().date).toBe('2026-03-09');
    expect(res.json().totals.kcal).toBe(231);
  });
});

/**
 * The single most important guarantee in the schema. If this breaks, months of history
 * quietly change meaning the next time a food is corrected.
 */
describe('snapshot integrity', () => {
  it('leaves historical totals untouched when a food is later corrected', async () => {
    const food = await createFood();
    await logFood(food.id, 100, '2026-03-04');

    const before = (await app.inject({ url: '/api/log?date=2026-03-04' })).json();
    expect(before.totals.kcal).toBe(165);

    // Discover the label was wrong: it is actually 300 kcal per 100g.
    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/foods/${food.id}`,
      payload: { kcal: 300 },
    });
    expect(patch.json().kcal).toBe(300);

    const after = (await app.inject({ url: '/api/log?date=2026-03-04' })).json();
    expect(after.totals.kcal).toBe(165); // history is unchanged

    // ...but a NEW log of the same food uses the corrected value.
    const today = await logFood(food.id, 100, '2026-03-10');
    expect(today.totals.kcal).toBe(300);
  });

  it('keeps a log entry readable after its food is archived', async () => {
    const food = await createFood();
    await logFood(food.id, 100);
    await app.inject({
      method: 'PATCH',
      url: `/api/foods/${food.id}`,
      payload: { is_archived: 1 },
    });

    const day = (await app.inject({ url: '/api/log?date=2026-03-04' })).json();
    const entry = mealOf(day, 'lunch').entries[0];
    expect(entry.label).toBe('Chicken Breast');
    expect(entry.kcal).toBe(165);
  });
});

describe('targets', () => {
  it('reports remaining calories against the day target', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/targets',
      payload: {
        effective_from: '2026-01-01',
        kcal: 2200,
        protein_g: 180,
        carb_g: 200,
        fat_g: 70,
      },
    });
    const food = await createFood();
    const day = await logFood(food.id, 400);

    expect(day.target.kcal).toBe(2200);
    expect(day.progress.kcal.remaining).toBe(1540);
    expect(day.progress.protein_g.remaining).toBe(56);
  });

  /** A raise in June must not recolour May. */
  it('judges each day against the target in force at the time', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/targets',
      payload: {
        effective_from: '2026-01-01',
        kcal: 2000,
        protein_g: 150,
        carb_g: 200,
        fat_g: 60,
      },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/targets',
      payload: {
        effective_from: '2026-06-01',
        kcal: 2800,
        protein_g: 180,
        carb_g: 300,
        fat_g: 80,
      },
    });

    const may = (await app.inject({ url: '/api/log?date=2026-05-20' })).json();
    const june = (await app.inject({ url: '/api/log?date=2026-06-15' })).json();
    expect(may.target.kcal).toBe(2000);
    expect(june.target.kcal).toBe(2800);
  });

  it('revises rather than stacks when saved twice for one date', async () => {
    const payload = {
      effective_from: '2026-01-01',
      kcal: 2000,
      protein_g: 150,
      carb_g: 200,
      fat_g: 60,
    };
    await app.inject({ method: 'PUT', url: '/api/targets', payload });
    await app.inject({
      method: 'PUT',
      url: '/api/targets',
      payload: { ...payload, kcal: 2100 },
    });

    const all = (await app.inject({ url: '/api/targets' })).json();
    expect(all).toHaveLength(1);
    expect(all[0].kcal).toBe(2100);
  });

  it('reports a zero target before any has been set', async () => {
    const day = (await app.inject({ url: '/api/log?date=2026-03-04' })).json();
    expect(day.target.kcal).toBe(0);
    expect(day.progress.kcal.fraction).toBe(0);
  });
});

describe('settings', () => {
  it('defaults to imperial', async () => {
    const res = await app.inject({ url: '/api/settings' });
    expect(res.json()).toEqual({ units: 'imperial', week_starts_on: 'sunday' });
  });

  it('patches one key without disturbing the other', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { units: 'metric' },
    });
    expect(res.json()).toEqual({ units: 'metric', week_starts_on: 'sunday' });
  });

  it('rejects an unknown unit system', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { units: 'furlongs' },
    });
    expect(res.statusCode).toBe(400);
  });
});
