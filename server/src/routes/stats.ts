import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { addDays, mean, todayStr, type DateStr } from '../shared.js';

interface WeekBucket {
  week_start: DateStr;
  kcal_avg: number | null;
  protein_avg: number | null;
  days_logged: number;
  weight_avg_kg: number | null;
  weight_change_kg: number | null;
  volume_kg: number;
  workouts: number;
  cardio_min: number;
}

/** Monday-start week containing `date`. */
function weekStart(date: DateStr): DateStr {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y!, m! - 1, d!);
  const offset = (dt.getDay() + 6) % 7; // Sunday(0) -> 6, Monday(1) -> 0
  return addDays(date, -offset);
}

/**
 * Weekly rollups.
 *
 * Weekly rather than daily on purpose: a single day tells you almost nothing — one high
 * day inside a good week is noise, and judging a diet on daily numbers is how people talk
 * themselves out of a plan that is working. `days_logged` is reported alongside every
 * average so a week you only tracked twice is visibly not comparable to a full one.
 */
export function weeklyStats(db: Db, from: DateStr, to: DateStr): WeekBucket[] {
  const days = db.all<{ logged_on: string; kcal: number; protein_g: number }>(
    `SELECT logged_on, SUM(kcal) AS kcal, SUM(protein_g) AS protein_g
       FROM food_log
      WHERE logged_on BETWEEN $from AND $to
      GROUP BY logged_on`,
    { from, to },
  );

  const weights = db.all<{ logged_on: string; weight_kg: number }>(
    `SELECT logged_on, weight_kg FROM weight_log
      WHERE logged_on BETWEEN $from AND $to ORDER BY logged_on`,
    { from, to },
  );

  const volume = db.all<{ performed_on: string; volume: number; workouts: number }>(
    `SELECT w.performed_on,
            SUM(s.weight_kg * s.reps) AS volume,
            COUNT(DISTINCT w.id) AS workouts
       FROM workouts w
       JOIN workout_sets s ON s.workout_id = w.id AND s.is_warmup = 0
      WHERE w.performed_on BETWEEN $from AND $to
      GROUP BY w.performed_on`,
    { from, to },
  );

  const cardio = db.all<{ performed_on: string; minutes: number }>(
    `SELECT performed_on, SUM(duration_min) AS minutes
       FROM cardio_log
      WHERE performed_on BETWEEN $from AND $to
      GROUP BY performed_on`,
    { from, to },
  );

  const buckets = new Map<string, WeekBucket & { _kcal: number[]; _protein: number[]; _weights: number[] }>();
  const bucket = (date: string) => {
    const key = weekStart(date);
    let b = buckets.get(key);
    if (!b) {
      b = {
        week_start: key,
        kcal_avg: null,
        protein_avg: null,
        days_logged: 0,
        weight_avg_kg: null,
        weight_change_kg: null,
        volume_kg: 0,
        workouts: 0,
        cardio_min: 0,
        _kcal: [],
        _protein: [],
        _weights: [],
      };
      buckets.set(key, b);
    }
    return b;
  };

  for (const d of days) {
    const b = bucket(d.logged_on);
    b._kcal.push(d.kcal);
    b._protein.push(d.protein_g);
    b.days_logged += 1;
  }
  for (const w of weights) bucket(w.logged_on)._weights.push(w.weight_kg);
  for (const v of volume) {
    const b = bucket(v.performed_on);
    b.volume_kg += v.volume;
    b.workouts += v.workouts;
  }
  for (const c of cardio) bucket(c.performed_on).cardio_min += c.minutes;

  return [...buckets.values()]
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
    .map(({ _kcal, _protein, _weights, ...week }) => ({
      ...week,
      kcal_avg: mean(_kcal),
      protein_avg: mean(_protein),
      weight_avg_kg: mean(_weights),
      weight_change_kg:
        _weights.length >= 2
          ? Math.round((_weights[_weights.length - 1]! - _weights[0]!) * 100) / 100
          : null,
      volume_kg: Math.round(week.volume_kg * 10) / 10,
      cardio_min: Math.round(week.cardio_min),
    }));
}

export function statsRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/stats/weekly', async (req) => {
    const { from, to, weeks } = req.query as { from?: string; to?: string; weeks?: string };
    const end = to ?? todayStr();
    const span = Math.min(Number(weeks) || 12, 104);
    const start = from ?? addDays(end, -span * 7);
    return { from: start, to: end, weeks: weeklyStats(db, start, end) };
  });
}
