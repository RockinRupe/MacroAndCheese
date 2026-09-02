import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';

let app: FastifyInstance & { db: Db };

beforeEach(async () => {
  app = await buildApp({ db: openDb(':memory:'), serveWeb: false });
});

afterEach(async () => {
  await app.close();
  app.db.close();
});

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** Per-100g definitions, chosen so the expected totals are checkable by hand. */
const OATS = {
  name: 'Oats',
  serving_label: 'cup',
  serving_grams: 80,
  kcal: 380,
  protein_g: 13,
  carb_g: 67,
  fat_g: 7,
  fiber_g: 10,
};
const WHEY = {
  name: 'Whey Protein',
  serving_label: 'scoop',
  serving_grams: 30,
  kcal: 400,
  protein_g: 80,
  carb_g: 8,
  fat_g: 5,
  fiber_g: 0,
};

async function food(body: Record<string, unknown>) {
  const res = await app.inject({ method: 'POST', url: '/api/foods', payload: body });
  expect(res.statusCode).toBe(201);
  return res.json();
}

/** 100 g oats + 50 g whey = 380 + 200 = 580 kcal, 13 + 40 = 53 g protein. */
async function makeRecipe(servings = 2) {
  const oats = await food(OATS);
  const whey = await food(WHEY);
  const res = await app.inject({
    method: 'POST',
    url: '/api/recipes',
    payload: {
      name: 'Morning Oats',
      servings,
      items: [
        { food_id: oats.id, grams: 100 },
        { food_id: whey.id, grams: 50 },
      ],
    },
  });
  expect(res.statusCode).toBe(201);
  return { recipe: res.json(), oats, whey };
}

describe('recipes', () => {
  it('totals its ingredients', async () => {
    const { recipe } = await makeRecipe();
    expect(recipe.total_grams).toBe(150);
    expect(recipe.totals).toMatchObject({ kcal: 580, protein_g: 53, carb_g: 71, fat_g: 9.5 });
  });

  it('divides totals across servings', async () => {
    const { recipe } = await makeRecipe(2);
    expect(recipe.per_serving.grams).toBe(75);
    expect(recipe.per_serving.kcal).toBe(290);
    expect(recipe.per_serving.protein_g).toBe(26.5);
  });

  it('rejects a recipe with no ingredients', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/recipes',
      payload: { name: 'Empty', servings: 1, items: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  /**
   * The deliberate opposite of the food_log snapshot rule: a recipe is a living
   * definition, so fixing an ingredient must fix the recipe.
   */
  it('reflects a corrected ingredient immediately', async () => {
    const { recipe, oats } = await makeRecipe();
    await app.inject({
      method: 'PATCH',
      url: `/api/foods/${oats.id}`,
      payload: { kcal: 400 },
    });

    const after = (await app.inject({ url: `/api/recipes/${recipe.id}` })).json();
    expect(after.totals.kcal).toBe(600); // 400 + 200
  });

  it('logs a recipe by weight, scaling it like any other food', async () => {
    const { recipe } = await makeRecipe();
    // The whole 150 g batch: 580 kcal.
    const res = await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-04',
        meal: 'breakfast',
        recipe_id: recipe.id,
        grams: 150,
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().totals.kcal).toBeCloseTo(580, 0);

    // Half the batch: half the calories.
    const half = await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-05',
        meal: 'breakfast',
        recipe_id: recipe.id,
        grams: 75,
      },
    });
    expect(half.json().totals.kcal).toBeCloseTo(290, 0);
  });

  it('keeps a logged recipe entry intact after the recipe changes', async () => {
    const { recipe, oats } = await makeRecipe();
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-04',
        meal: 'breakfast',
        recipe_id: recipe.id,
        grams: 150,
      },
    });

    await app.inject({
      method: 'PATCH',
      url: `/api/foods/${oats.id}`,
      payload: { kcal: 1000 },
    });

    const day = (await app.inject({ url: '/api/log?date=2026-03-04' })).json();
    expect(day.totals.kcal).toBeCloseTo(580, 0); // snapshot, not recomputed
  });

  it('archives a recipe that has been logged, deletes one that has not', async () => {
    const { recipe } = await makeRecipe();
    const del = await app.inject({ method: 'DELETE', url: `/api/recipes/${recipe.id}` });
    expect(del.json()).toEqual({ deleted: true, archived: false });

    const { recipe: second } = await makeRecipe();
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-04',
        meal: 'lunch',
        recipe_id: second.id,
        grams: 100,
      },
    });
    const del2 = await app.inject({ method: 'DELETE', url: `/api/recipes/${second.id}` });
    expect(del2.json()).toEqual({ deleted: false, archived: true });
  });

  it('replaces ingredients wholesale on update', async () => {
    const { recipe, oats } = await makeRecipe();
    const res = await app.inject({
      method: 'PUT',
      url: `/api/recipes/${recipe.id}`,
      payload: {
        name: 'Just Oats',
        servings: 1,
        items: [{ food_id: oats.id, grams: 100 }],
      },
    });
    const body = res.json();
    expect(body.name).toBe('Just Oats');
    expect(body.items).toHaveLength(1);
    expect(body.totals.kcal).toBe(380);
  });

  /**
   * Regression: rounding the recipe's per-100g intermediate made the log disagree with
   * the recipe screen by 0.1 g of fat — tiny, but it reads as a bug when you notice it.
   */
  it('logs exactly what the recipe screen shows per serving', async () => {
    const { recipe } = await makeRecipe(2);
    const res = await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-04',
        meal: 'breakfast',
        recipe_id: recipe.id,
        grams: recipe.per_serving.grams,
      },
    });
    const entry = res.json().meals.find((m: Any) => m.meal === 'breakfast').entries[0];

    for (const key of ['kcal', 'protein_g', 'carb_g', 'fat_g', 'fiber_g'] as const) {
      expect(entry[key]).toBe(recipe.per_serving[key]);
    }
  });

  it('404s on a missing recipe', async () => {
    const res = await app.inject({ url: '/api/recipes/999' });
    expect(res.statusCode).toBe(404);
  });
});

describe('usda', () => {
  it('reports that no API key is configured', async () => {
    const res = await app.inject({ url: '/api/foods/usda/status' });
    expect(res.json()).toEqual({ configured: false });
  });

  it('explains how to get a key rather than failing opaquely', async () => {
    const res = await app.inject({ url: '/api/foods/usda?q=chicken' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('fdc.nal.usda.gov');
  });

  it('returns an empty list for an empty query without needing a key', async () => {
    const res = await app.inject({ url: '/api/foods/usda?q=' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it('stores a key and reports it configured, without echoing it back', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/api/settings/usda-key',
      payload: { key: 'secret-key-value' },
    });
    expect(put.json()).toEqual({ configured: true });

    const status = await app.inject({ url: '/api/foods/usda/status' });
    expect(status.json()).toEqual({ configured: true });

    // The key must never come back out through the settings endpoint.
    const settings = await app.inject({ url: '/api/settings' });
    expect(JSON.stringify(settings.json())).not.toContain('secret-key-value');
  });

  it('clears the key when given an empty value', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/usda-key',
      payload: { key: 'abc' },
    });
    const cleared = await app.inject({
      method: 'PUT',
      url: '/api/settings/usda-key',
      payload: { key: '' },
    });
    expect(cleared.json()).toEqual({ configured: false });
  });

  it('does not treat the stored key as a settings field', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/usda-key',
      payload: { key: 'abc' },
    });
    const settings = (await app.inject({ url: '/api/settings' })).json() as Any;
    expect(Object.keys(settings).sort()).toEqual(['units', 'week_starts_on']);
  });
});
