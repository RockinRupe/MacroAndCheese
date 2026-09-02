import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { badRequest, notFound, parse } from '../errors.js';
import {
  logEntryInputSchema,
  logEntryPatchSchema,
  scaleMacros,
  scaleMacrosRaw,
  sumMacros,
  progressAgainst,
  MEALS,
  todayStr,
  type Macros,
  type Meal,
} from '../shared.js';
import { effectiveTarget } from './targets.js';

interface LogRow extends Macros {
  id: number;
  logged_on: string;
  meal: Meal;
  food_id: number | null;
  recipe_id: number | null;
  label: string;
  grams: number;
  note: string | null;
  serving_label: string | null;
  serving_grams: number | null;
}

/**
 * Resolve what is being logged into per-100g macros plus a display label.
 *
 * A recipe is treated exactly like a food: its per-100g macros are its component totals
 * divided by its total weight. That keeps one rule ("everything is per 100g") rather than
 * a second code path for composite items.
 */
function resolveSubject(
  db: Db,
  foodId: number | null | undefined,
  recipeId: number | null | undefined,
): { label: string; per100g: Macros } {
  if (foodId != null) {
    const food = db.get<{ name: string; brand: string | null } & Macros>(
      `SELECT name, brand, kcal, protein_g, carb_g, fat_g, fiber_g FROM foods WHERE id = ?`,
      [foodId],
    );
    if (!food) throw notFound('food');
    return {
      label: food.brand ? `${food.name} (${food.brand})` : food.name,
      per100g: {
        kcal: food.kcal,
        protein_g: food.protein_g,
        carb_g: food.carb_g,
        fat_g: food.fat_g,
        fiber_g: food.fiber_g,
      },
    };
  }

  if (recipeId == null) throw badRequest('provide exactly one of food_id or recipe_id');

  const recipe = db.get<{ name: string }>('SELECT name FROM recipes WHERE id = ?', [recipeId]);
  if (!recipe) throw notFound('recipe');

  const items = db.all<{ grams: number } & Macros>(
    `SELECT ri.grams, f.kcal, f.protein_g, f.carb_g, f.fat_g, f.fiber_g
       FROM recipe_items ri JOIN foods f ON f.id = ri.food_id
      WHERE ri.recipe_id = ?`,
    [recipeId],
  );
  if (items.length === 0) throw badRequest('recipe has no ingredients');

  // Unrounded throughout: this per-100g figure is an intermediate that gets scaled again
  // by the logged weight, and rounding it here would drift from the recipe screen.
  const totalGrams = items.reduce((sum, i) => sum + i.grams, 0);
  const totals = sumMacros(items.map((i) => scaleMacrosRaw(i, i.grams)));
  return { label: recipe.name, per100g: scaleMacrosRaw(totals, (100 / totalGrams) * 100) };
}

function macrosOf(row: Macros): Macros {
  return {
    kcal: row.kcal,
    protein_g: row.protein_g,
    carb_g: row.carb_g,
    fat_g: row.fat_g,
    fiber_g: row.fiber_g,
  };
}

export function dayLog(db: Db, date: string) {
  const entries = db.all<LogRow>(
    `SELECT l.id, l.logged_on, l.meal, l.food_id, l.recipe_id, l.label, l.grams,
            l.kcal, l.protein_g, l.carb_g, l.fat_g, l.fiber_g, l.note,
            f.serving_label, f.serving_grams
       FROM food_log l
       LEFT JOIN foods f ON f.id = l.food_id
      WHERE l.logged_on = ?
      ORDER BY l.created_at ASC, l.id ASC`,
    [date],
  );

  const totals = sumMacros(entries.map(macrosOf));
  const target = effectiveTarget(db, date);

  const meals = MEALS.map((meal) => {
    const items = entries.filter((e) => e.meal === meal);
    return { meal, entries: items, totals: sumMacros(items.map(macrosOf)) };
  });

  return {
    date,
    meals,
    totals,
    target,
    progress: progressAgainst(totals, target),
  };
}

export function logRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/log', async (req) => {
    const { date } = req.query as { date?: string };
    return dayLog(db, date ?? todayStr());
  });

  app.post('/api/log', async (req, reply) => {
    const input = parse(logEntryInputSchema, req.body);
    const { label, per100g } = resolveSubject(db, input.food_id, input.recipe_id);
    const macros = scaleMacros(per100g, input.grams);

    const { lastInsertRowid } = db.run(
      `INSERT INTO food_log (logged_on, meal, food_id, recipe_id, label, grams,
                             kcal, protein_g, carb_g, fat_g, fiber_g, note)
       VALUES ($logged_on, $meal, $food_id, $recipe_id, $label, $grams,
               $kcal, $protein_g, $carb_g, $fat_g, $fiber_g, $note)`,
      {
        logged_on: input.logged_on,
        meal: input.meal,
        food_id: input.food_id ?? null,
        recipe_id: input.recipe_id ?? null,
        label,
        grams: input.grams,
        ...macros,
        note: input.note ?? null,
      },
    );

    reply.status(201);
    return { id: lastInsertRowid, ...dayLog(db, input.logged_on) };
  });

  /**
   * Changing the quantity re-derives macros from the CURRENT food definition. That is the
   * right call for an edit-in-place (you are restating what you ate), unlike a historical
   * row you never touch, which keeps its original snapshot forever.
   */
  app.patch('/api/log/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const patch = parse(logEntryPatchSchema, req.body);
    const row = db.get<LogRow>('SELECT * FROM food_log WHERE id = ?', [id]);
    if (!row) throw notFound('log entry');

    const grams = patch.grams ?? row.grams;
    const macros =
      patch.grams !== undefined
        ? scaleMacros(resolveSubject(db, row.food_id, row.recipe_id).per100g, grams)
        : macrosOf(row);

    db.run(
      `UPDATE food_log
          SET meal = $meal, grams = $grams, note = $note,
              kcal = $kcal, protein_g = $protein_g, carb_g = $carb_g,
              fat_g = $fat_g, fiber_g = $fiber_g
        WHERE id = $id`,
      {
        id,
        meal: patch.meal ?? row.meal,
        grams,
        note: patch.note === undefined ? row.note : (patch.note ?? null),
        ...macros,
      },
    );
    return dayLog(db, row.logged_on);
  });

  app.delete('/api/log/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const row = db.get<{ logged_on: string }>(
      'SELECT logged_on FROM food_log WHERE id = ?',
      [id],
    );
    if (!row) throw notFound('log entry');
    db.run('DELETE FROM food_log WHERE id = ?', [id]);
    return dayLog(db, row.logged_on);
  });

  /** Re-log a past entry onto another day — the "I eat this every morning" path. */
  app.post('/api/log/:id/repeat', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const { date, meal } = req.body as { date?: string; meal?: Meal };
    const row = db.get<LogRow>('SELECT * FROM food_log WHERE id = ?', [id]);
    if (!row) throw notFound('log entry');

    const target = date ?? todayStr();
    const { label, per100g } = resolveSubject(db, row.food_id, row.recipe_id);
    const macros = scaleMacros(per100g, row.grams);

    db.run(
      `INSERT INTO food_log (logged_on, meal, food_id, recipe_id, label, grams,
                             kcal, protein_g, carb_g, fat_g, fiber_g)
       VALUES ($logged_on, $meal, $food_id, $recipe_id, $label, $grams,
               $kcal, $protein_g, $carb_g, $fat_g, $fiber_g)`,
      {
        logged_on: target,
        meal: meal ?? row.meal,
        food_id: row.food_id,
        recipe_id: row.recipe_id,
        label,
        grams: row.grams,
        ...macros,
      },
    );
    reply.status(201);
    return dayLog(db, target);
  });
}
