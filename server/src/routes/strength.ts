import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { conflict, notFound, parse } from '../errors.js';
import {
  milestoneDates,
  milestoneStatus,
  oneRepMaxInputSchema,
  oneRepMaxUpdateSchema,
  totalKg,
  volumeGoal,
  type BestByLift,
  type MilestoneStatus,
} from '../shared.js';

interface MaxRow {
  id: number;
  exercise_id: number;
  tested_on: string;
  weight_kg: number;
  note: string | null;
}

interface TrackedRow {
  id: number;
  name: string;
}

export interface TrackedLift {
  exercise: TrackedRow;
  /** Heaviest ever recorded. This is the headline: a max is a thing you did, once. */
  best: MaxRow | null;
  /** Most recent attempt, which is not always the best one. */
  latest: MaxRow | null;
  /** Newest first. */
  history: MaxRow[];
}

/**
 * Everything the strength screen needs in one response: the tracked lifts with their
 * histories, the powerlifting total, and where every milestone stands.
 *
 * Computed on read rather than stored. Milestones are a pure function of the recorded
 * maxes, so there is no second copy to fall out of step with the table — correcting a
 * typo in a max corrects the badges with it.
 */
export function strengthState(db: Db) {
  const tracked = db.all<TrackedRow>(
    'SELECT id, name FROM exercises WHERE rm_order > 0 ORDER BY rm_order ASC',
  );

  const lifts: TrackedLift[] = tracked.map((exercise) => {
    const history = db.all<MaxRow>(
      `SELECT id, exercise_id, tested_on, weight_kg, note
         FROM one_rep_max WHERE exercise_id = ?
        ORDER BY tested_on DESC, id DESC`,
      [exercise.id],
    );
    const best = history.reduce<MaxRow | null>(
      // Ties go to the earlier date: the first time you hit it is when you hit it.
      (top, row) => (top === null || row.weight_kg > top.weight_kg ? row : top),
      null,
    );
    return { exercise, best, latest: history[0] ?? null, history };
  });

  const best: BestByLift = {};
  for (const l of lifts) {
    if (l.best) best[l.exercise.name] = l.best.weight_kg;
  }

  const dates = milestoneDates(
    lifts.flatMap((l) =>
      l.history.map((h) => ({
        lift: l.exercise.name,
        tested_on: h.tested_on,
        weight_kg: h.weight_kg,
      })),
    ),
  );

  // Working sets only, the same tonnage rule as a workout's volume_kg: warm-ups are not
  // the work being counted.
  const volumeByDay = db.all<{ performed_on: string; volume_kg: number }>(
    `SELECT w.performed_on, SUM(s.weight_kg * s.reps) AS volume_kg
       FROM workouts w
       JOIN workout_sets s ON s.workout_id = w.id AND s.is_warmup = 0
      GROUP BY w.performed_on`,
  );

  return {
    lifts,
    total_kg: totalKg(best),
    milestones: milestoneStatus(best, dates),
    volume: volumeGoal(volumeByDay),
  };
}

const achievedIds = (milestones: MilestoneStatus[]): Set<string> =>
  new Set(milestones.filter((m) => m.achieved).map((m) => m.milestone.id));

export function strengthRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/one-rep-max', async () => strengthState(db));

  /**
   * One max per lift per day: saving twice corrects the day rather than adding a second
   * attempt. The response says which milestones this save just unlocked, worked out from
   * the state either side of the write rather than from anything the client sends — the
   * client cannot be trusted to know what it already had, and a reinstalled phone would
   * otherwise re-fire every badge at once.
   */
  app.put('/api/one-rep-max', async (req) => {
    const input = parse(oneRepMaxInputSchema, req.body);

    const exercise = db.get<{ id: number }>(
      'SELECT id FROM exercises WHERE id = ? AND rm_order > 0',
      [input.exercise_id],
    );
    if (!exercise) throw notFound('tracked lift');

    const before = achievedIds(strengthState(db).milestones);

    db.run(
      `INSERT INTO one_rep_max (exercise_id, tested_on, weight_kg, note)
       VALUES ($exercise_id, $tested_on, $weight_kg, $note)
       ON CONFLICT (exercise_id, tested_on) DO UPDATE SET
         weight_kg = excluded.weight_kg,
         note = excluded.note`,
      {
        exercise_id: input.exercise_id,
        tested_on: input.tested_on,
        weight_kg: input.weight_kg,
        note: input.note ?? null,
      },
    );

    const state = strengthState(db);
    return {
      ...state,
      unlocked: state.milestones.filter((m) => m.achieved && !before.has(m.milestone.id)),
    };
  });

  /**
   * Correct a recorded max: its weight, its date, or both. Moving it onto a day that lift
   * already has a max for is refused rather than merged — silently dropping one of the two
   * would lose a number the owner typed.
   */
  app.patch('/api/one-rep-max/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const input = parse(oneRepMaxUpdateSchema, req.body);

    const row = db.get<{ exercise_id: number }>(
      'SELECT exercise_id FROM one_rep_max WHERE id = ?',
      [id],
    );
    if (!row) throw notFound('one-rep max');

    const clash = db.get(
      'SELECT id FROM one_rep_max WHERE exercise_id = ? AND tested_on = ? AND id != ?',
      [row.exercise_id, input.tested_on, id],
    );
    if (clash) throw conflict('That lift already has a max on that date');

    const before = achievedIds(strengthState(db).milestones);
    db.run(
      `UPDATE one_rep_max SET tested_on = $tested_on, weight_kg = $weight_kg, note = $note
        WHERE id = $id`,
      { id, tested_on: input.tested_on, weight_kg: input.weight_kg, note: input.note ?? null },
    );

    const state = strengthState(db);
    return {
      ...state,
      unlocked: state.milestones.filter((m) => m.achieved && !before.has(m.milestone.id)),
    };
  });

  app.delete('/api/one-rep-max/:id', async (req) => {
    const { id } = req.params as { id: string };
    const { changes } = db.run('DELETE FROM one_rep_max WHERE id = ?', [Number(id)]);
    if (!changes) throw notFound('one-rep max');
    return strengthState(db);
  });
}
