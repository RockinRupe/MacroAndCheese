import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { parse } from '../errors.js';
import { targetInputSchema, todayStr, type MacroTarget } from '../shared.js';

const NO_TARGET: MacroTarget = { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 };

/**
 * The target in force on a given date: the most recent row at or before it.
 *
 * Targets are date-effective so that raising your calories in June does not retroactively
 * recolour every day in May as a failure — the history stays judged against what you were
 * actually aiming at.
 */
export function effectiveTarget(db: Db, date: string): MacroTarget {
  const row = db.get<MacroTarget>(
    `SELECT kcal, protein_g, carb_g, fat_g
       FROM targets
      WHERE effective_from <= ?
      ORDER BY effective_from DESC
      LIMIT 1`,
    [date],
  );
  return row ?? NO_TARGET;
}

export function targetRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/targets', async () =>
    db.all('SELECT * FROM targets ORDER BY effective_from DESC'),
  );

  app.get('/api/targets/effective', async (req) => {
    const { date } = req.query as { date?: string };
    return effectiveTarget(db, date ?? todayStr());
  });

  /** Upsert by date: saving twice on the same day revises rather than stacking rows. */
  app.put('/api/targets', async (req) => {
    const input = parse(targetInputSchema, req.body);
    db.run(
      `INSERT INTO targets (effective_from, kcal, protein_g, carb_g, fat_g)
       VALUES ($effective_from, $kcal, $protein_g, $carb_g, $fat_g)
       ON CONFLICT (effective_from) DO UPDATE SET
         kcal = excluded.kcal, protein_g = excluded.protein_g,
         carb_g = excluded.carb_g, fat_g = excluded.fat_g`,
      input,
    );
    return effectiveTarget(db, input.effective_from);
  });

  app.delete('/api/targets/:date', async (req) => {
    const { date } = req.params as { date: string };
    const { changes } = db.run('DELETE FROM targets WHERE effective_from = ?', [date]);
    return { deleted: changes };
  });
}
