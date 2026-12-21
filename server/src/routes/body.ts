import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { notFound, parse } from '../errors.js';
import {
  ema,
  mean,
  measurementDayInputSchema,
  measurementInputSchema,
  summarizeMeasurements,
  weightInputSchema,
  type MeasurementRow,
  addDays,
  todayStr,
} from '../shared.js';

interface WeightRow {
  id: number;
  logged_on: string;
  logged_time: string | null;
  scale: string | null;
  weight_kg: number;
  bodyfat_pct: number | null;
  note: string | null;
}

/**
 * Weight history with a smoothed trend alongside the raw readings.
 *
 * The raw line is mostly water: it swings a couple of kilos day to day, and reading those
 * swings as progress (or as failure) is the most common way people misjudge a diet. The
 * EMA is the line worth looking at, so the API always returns it rather than leaving each
 * client to invent its own smoothing.
 */
export function weightSeries(db: Db, from?: string, to?: string) {
  const rows = db.all<WeightRow>(
    `SELECT * FROM weight_log
      WHERE logged_on >= $from AND logged_on <= $to
      ORDER BY logged_on ASC`,
    { from: from ?? '0000-01-01', to: to ?? '9999-12-31' },
  );

  const trend = ema(rows, (r) => r.weight_kg, 7);
  const points = rows.map((r, i) => ({ ...r, trend_kg: trend[i] ?? r.weight_kg }));

  const latest = points.at(-1) ?? null;
  const first = points[0] ?? null;

  return {
    points,
    latest,
    // Change measured trend-to-trend, not reading-to-reading: comparing two single
    // weigh-ins mostly compares how much water each day happened to hold.
    change_kg:
      latest && first ? Math.round((latest.trend_kg - first.trend_kg) * 100) / 100 : null,
    average_kg: mean(rows.map((r) => r.weight_kg)),
  };
}

export function measurementSummary(db: Db) {
  return summarizeMeasurements(
    db.all<MeasurementRow>('SELECT logged_on, site, value_cm FROM measurements'),
  );
}

export function bodyRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/weight', async (req) => {
    const { from, to, days } = req.query as { from?: string; to?: string; days?: string };
    const window = Number(days);
    const start =
      from ?? (Number.isFinite(window) && window > 0 ? addDays(todayStr(), -window) : undefined);
    return weightSeries(db, start, to);
  });

  /**
   * Scale names already used, most recently used first, so the picker leads with the one
   * you are probably standing on.
   */
  app.get('/api/weight/scales', async () =>
    db
      .all<{ scale: string }>(
        `SELECT scale FROM weight_log
          WHERE scale IS NOT NULL
          GROUP BY scale
          ORDER BY MAX(logged_on) DESC, scale ASC`,
      )
      .map((r) => r.scale),
  );

  /** One weigh-in per day: saving twice corrects the day rather than adding a second row. */
  app.put('/api/weight', async (req) => {
    const input = parse(weightInputSchema, req.body);
    db.run(
      `INSERT INTO weight_log (logged_on, logged_time, scale, weight_kg, bodyfat_pct, note)
       VALUES ($logged_on, $logged_time, $scale, $weight_kg, $bodyfat_pct, $note)
       ON CONFLICT (logged_on) DO UPDATE SET
         logged_time = excluded.logged_time,
         scale = excluded.scale,
         weight_kg = excluded.weight_kg,
         bodyfat_pct = excluded.bodyfat_pct,
         note = excluded.note`,
      {
        logged_on: input.logged_on,
        logged_time: input.logged_time ?? null,
        scale: input.scale ?? null,
        weight_kg: input.weight_kg,
        bodyfat_pct: input.bodyfat_pct ?? null,
        note: input.note ?? null,
      },
    );
    return weightSeries(db);
  });

  app.delete('/api/weight/:date', async (req) => {
    const { date } = req.params as { date: string };
    const { changes } = db.run('DELETE FROM weight_log WHERE logged_on = ?', [date]);
    if (!changes) throw notFound('weigh-in');
    return weightSeries(db);
  });

  app.get('/api/measurements', async () =>
    db.all('SELECT * FROM measurements ORDER BY logged_on DESC, site ASC'),
  );

  app.put('/api/measurements', async (req) => {
    const input = parse(measurementInputSchema, req.body);
    db.run(
      `INSERT INTO measurements (logged_on, site, value_cm)
       VALUES ($logged_on, $site, $value_cm)
       ON CONFLICT (logged_on, site) DO UPDATE SET value_cm = excluded.value_cm`,
      input,
    );
    return db.get('SELECT * FROM measurements WHERE logged_on = $logged_on AND site = $site', {
      logged_on: input.logged_on,
      site: input.site,
    });
  });

  app.get('/api/measurements/summary', async () => measurementSummary(db));

  /**
   * Replaces one day's measurements wholesale. A site missing from `values` is deleted for
   * that day, so editing a day in the form and clearing a box removes that reading.
   */
  app.put('/api/measurements/day', async (req) => {
    const input = parse(measurementDayInputSchema, req.body);
    db.tx(() => {
      db.run('DELETE FROM measurements WHERE logged_on = ?', [input.logged_on]);
      for (const [site, value_cm] of Object.entries(input.values)) {
        db.run(
          'INSERT INTO measurements (logged_on, site, value_cm) VALUES ($logged_on, $site, $value_cm)',
          { logged_on: input.logged_on, site, value_cm: value_cm as number },
        );
      }
    });
    return measurementSummary(db);
  });

  app.delete('/api/measurements/day/:date', async (req) => {
    const { date } = req.params as { date: string };
    const { changes } = db.run('DELETE FROM measurements WHERE logged_on = ?', [date]);
    if (!changes) throw notFound('measurements for that day');
    return measurementSummary(db);
  });
}
