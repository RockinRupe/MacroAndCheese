import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { badRequest, notFound, parse } from '../errors.js';
import { foodInputSchema, foodPatchSchema, type Food } from '../shared.js';
import { fetchUsdaFood, searchUsda, usdaKey } from '../usda.js';

const FOOD_COLUMNS = `id, name, brand, serving_label, serving_grams,
  kcal, protein_g, carb_g, fat_g, fiber_g, source, fdc_id, is_archived, created_at`;

export function getFood(db: Db, id: number): Food {
  const row = db.get<Food>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE id = ?`, [id]);
  if (!row) throw notFound('food');
  return row;
}

export function foodRoutes(app: FastifyInstance, db: Db) {
  /**
   * Library search. Ranked by how often you have actually logged the food, because the
   * thing you eat every morning should be the first hit for "eg" — alphabetical order is
   * useless once the library has a few hundred rows.
   */
  app.get('/api/foods', async (req) => {
    const { q, include_archived } = req.query as { q?: string; include_archived?: string };
    const archived = include_archived === '1';

    const where: string[] = [];
    const params: Record<string, string | number> = {};
    if (!archived) where.push('f.is_archived = 0');
    if (q?.trim()) {
      where.push("(f.name LIKE $q OR IFNULL(f.brand, '') LIKE $q)");
      params.q = `%${q.trim()}%`;
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    return db.all(
      `SELECT ${FOOD_COLUMNS.split(',').map((c) => `f.${c.trim()}`).join(', ')},
              COUNT(l.id) AS log_count,
              MAX(l.logged_on) AS last_logged_on
         FROM foods f
         LEFT JOIN food_log l ON l.food_id = f.id
         ${whereSql}
        GROUP BY f.id
        ORDER BY log_count DESC, last_logged_on DESC, f.name COLLATE NOCASE ASC
        LIMIT 200`,
      Object.keys(params).length ? params : undefined,
    );
  });

  /**
   * What the add-food screen shows before you type anything: most-logged first, then the
   * rest of the library newest-first.
   *
   * The LEFT JOIN matters — an inner join hides every food you have never logged, which
   * means a food you just created does not appear on the screen you created it from.
   */
  app.get('/api/foods/frequent', async (req) => {
    const { limit } = req.query as { limit?: string };
    const n = Math.min(Number(limit) || 20, 100);
    return db.all(
      `SELECT ${FOOD_COLUMNS.split(',').map((c) => `f.${c.trim()}`).join(', ')},
              COUNT(l.id) AS log_count,
              MAX(l.logged_on) AS last_logged_on
         FROM foods f
         LEFT JOIN food_log l ON l.food_id = f.id
        WHERE f.is_archived = 0
        GROUP BY f.id
        ORDER BY log_count DESC, last_logged_on DESC, f.created_at DESC
        LIMIT ?`,
      [n],
    );
  });

  /* ------------------------------------------------------- USDA lookup */

  app.get('/api/foods/usda', async (req) => {
    const { q } = req.query as { q?: string };
    if (!q?.trim()) return [];
    const hits = await searchUsda(db, q.trim());
    // Flag the ones already imported so the UI can offer "log it" instead of "import".
    const known = new Set(
      db
        .all<{ fdc_id: string }>('SELECT fdc_id FROM foods WHERE fdc_id IS NOT NULL')
        .map((r) => r.fdc_id),
    );
    return hits.map((h) => ({ ...h, imported: known.has(h.fdc_id) }));
  });

  app.get('/api/foods/usda/status', async () => ({ configured: usdaKey(db) !== null }));

  /**
   * Import a USDA result into the library. Idempotent on fdc_id: importing the same food
   * twice returns the existing row rather than creating a duplicate you would then have
   * to pick between every time you search.
   */
  app.post('/api/foods/import-usda', async (req, reply) => {
    const { fdc_id } = req.body as { fdc_id?: string };
    if (!fdc_id) throw badRequest('fdc_id is required');

    const existing = db.get<Food>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE fdc_id = ?`, [
      String(fdc_id),
    ]);
    if (existing) {
      // Un-archive on re-import: asking for it again means you want it back.
      if (existing.is_archived) {
        db.run('UPDATE foods SET is_archived = 0 WHERE id = ?', [existing.id]);
        return getFood(db, existing.id);
      }
      return existing;
    }

    const hit = await fetchUsdaFood(db, String(fdc_id));
    const { lastInsertRowid } = db.run(
      `INSERT INTO foods (name, brand, serving_label, serving_grams,
                          kcal, protein_g, carb_g, fat_g, fiber_g, source, fdc_id)
       VALUES ($name, $brand, $serving_label, $serving_grams,
               $kcal, $protein_g, $carb_g, $fat_g, $fiber_g, 'usda', $fdc_id)`,
      {
        name: hit.name,
        brand: hit.brand,
        serving_label: hit.serving_label,
        serving_grams: hit.serving_grams,
        kcal: hit.kcal,
        protein_g: hit.protein_g,
        carb_g: hit.carb_g,
        fat_g: hit.fat_g,
        fiber_g: hit.fiber_g,
        fdc_id: hit.fdc_id,
      },
    );
    reply.status(201);
    return getFood(db, lastInsertRowid);
  });

  app.get('/api/foods/:id', async (req) => {
    const { id } = req.params as { id: string };
    return getFood(db, Number(id));
  });

  app.post('/api/foods', async (req, reply) => {
    const input = parse(foodInputSchema, req.body);
    const { lastInsertRowid } = db.run(
      `INSERT INTO foods (name, brand, serving_label, serving_grams,
                          kcal, protein_g, carb_g, fat_g, fiber_g, source)
       VALUES ($name, $brand, $serving_label, $serving_grams,
               $kcal, $protein_g, $carb_g, $fat_g, $fiber_g, 'manual')`,
      {
        name: input.name,
        brand: input.brand ?? null,
        serving_label: input.serving_label,
        serving_grams: input.serving_grams,
        kcal: input.kcal,
        protein_g: input.protein_g,
        carb_g: input.carb_g,
        fat_g: input.fat_g,
        fiber_g: input.fiber_g,
      },
    );
    reply.status(201);
    return getFood(db, lastInsertRowid);
  });

  /**
   * Editing a food changes it for FUTURE logs only. Existing food_log rows keep the
   * macros they were logged with — see the snapshot columns in 001_init.sql.
   */
  app.patch('/api/foods/:id', async (req) => {
    const { id } = req.params as { id: string };
    const patch = parse(foodPatchSchema, req.body);
    const existing = getFood(db, Number(id));

    const fields = Object.keys(patch);
    if (fields.length === 0) return existing;

    const assignments = fields.map((f) => `${f} = $${f}`).join(', ');
    db.run(`UPDATE foods SET ${assignments} WHERE id = $id`, {
      ...(patch as Record<string, string | number>),
      id: Number(id),
    });
    return getFood(db, Number(id));
  });

  /**
   * Archive rather than delete when the food has history: a hard delete would orphan the
   * log rows that reference it. A never-logged food is safe to remove outright.
   */
  app.delete('/api/foods/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    getFood(db, id);
    const used = db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM food_log WHERE food_id = ?',
      [id],
    );
    const inRecipe = db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM recipe_items WHERE food_id = ?',
      [id],
    );
    if ((used?.n ?? 0) > 0 || (inRecipe?.n ?? 0) > 0) {
      db.run('UPDATE foods SET is_archived = 1 WHERE id = ?', [id]);
      return { deleted: false, archived: true };
    }
    db.run('DELETE FROM foods WHERE id = ?', [id]);
    return { deleted: true, archived: false };
  });
}
