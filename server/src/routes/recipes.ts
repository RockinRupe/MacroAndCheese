import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { notFound, parse } from '../errors.js';
import {
  recipeInputSchema,
  scaleMacros,
  scaleMacrosRaw,
  sumMacros,
  type Macros,
} from '../shared.js';

interface RecipeRow {
  id: number;
  name: string;
  note: string | null;
  servings: number;
  is_archived: 0 | 1;
  created_at: string;
}

interface ItemRow extends Macros {
  id: number;
  food_id: number;
  grams: number;
  name: string;
  brand: string | null;
}

/**
 * Totals are computed on READ, never stored.
 *
 * That is the opposite of the food_log snapshot rule, and deliberately so: a recipe is a
 * living definition, so correcting an ingredient should fix the recipe everywhere. The
 * days you already logged keep their own snapshots regardless.
 */
export function getRecipe(db: Db, id: number) {
  const recipe = db.get<RecipeRow>('SELECT * FROM recipes WHERE id = ?', [id]);
  if (!recipe) throw notFound('recipe');

  const items = db.all<ItemRow>(
    `SELECT ri.id, ri.food_id, ri.grams, f.name, f.brand,
            f.kcal, f.protein_g, f.carb_g, f.fat_g, f.fiber_g
       FROM recipe_items ri
       JOIN foods f ON f.id = ri.food_id
      WHERE ri.recipe_id = ?
      ORDER BY ri.id ASC`,
    [id],
  );

  const totalGrams = items.reduce((sum, i) => sum + i.grams, 0);
  const totals = sumMacros(items.map((i) => scaleMacrosRaw(i, i.grams)));
  const servings = recipe.servings || 1;

  return {
    ...recipe,
    items: items.map((i) => ({
      id: i.id,
      food_id: i.food_id,
      name: i.name,
      brand: i.brand,
      grams: i.grams,
      ...scaleMacros(i, i.grams),
    })),
    total_grams: Math.round(totalGrams * 10) / 10,
    totals,
    per_serving: {
      grams: Math.round((totalGrams / servings) * 10) / 10,
      // scaleMacros(x, 100/n) == x/n, since it divides by 100 internally.
      ...scaleMacros(totals, 100 / servings),
    },
  };
}

export function recipeRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/recipes', async () => {
    const rows = db.all<RecipeRow>(
      'SELECT id FROM recipes WHERE is_archived = 0 ORDER BY name COLLATE NOCASE',
    );
    return rows.map((r) => getRecipe(db, r.id));
  });

  app.get('/api/recipes/:id', async (req) => {
    const { id } = req.params as { id: string };
    return getRecipe(db, Number(id));
  });

  app.post('/api/recipes', async (req, reply) => {
    const input = parse(recipeInputSchema, req.body);
    const id = db.tx(() => {
      const { lastInsertRowid } = db.run(
        `INSERT INTO recipes (name, note, servings) VALUES ($name, $note, $servings)`,
        { name: input.name, note: input.note ?? null, servings: input.servings },
      );
      for (const item of input.items) {
        db.run(
          'INSERT INTO recipe_items (recipe_id, food_id, grams) VALUES (?, ?, ?)',
          [lastInsertRowid, item.food_id, item.grams],
        );
      }
      return lastInsertRowid;
    });
    reply.status(201);
    return getRecipe(db, id);
  });

  /** Ingredients are replaced wholesale — simpler than diffing, and the lists are short. */
  app.put('/api/recipes/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const input = parse(recipeInputSchema, req.body);
    getRecipe(db, id);

    db.tx(() => {
      db.run(
        'UPDATE recipes SET name = $name, note = $note, servings = $servings WHERE id = $id',
        { id, name: input.name, note: input.note ?? null, servings: input.servings },
      );
      db.run('DELETE FROM recipe_items WHERE recipe_id = ?', [id]);
      for (const item of input.items) {
        db.run('INSERT INTO recipe_items (recipe_id, food_id, grams) VALUES (?, ?, ?)', [
          id,
          item.food_id,
          item.grams,
        ]);
      }
    });
    return getRecipe(db, id);
  });

  app.delete('/api/recipes/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    getRecipe(db, id);
    const logged = db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM food_log WHERE recipe_id = ?',
      [id],
    );
    if ((logged?.n ?? 0) > 0) {
      db.run('UPDATE recipes SET is_archived = 1 WHERE id = ?', [id]);
      return { deleted: false, archived: true };
    }
    db.run('DELETE FROM recipes WHERE id = ?', [id]);
    return { deleted: true, archived: false };
  });
}
