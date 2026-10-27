import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { HttpError, badRequest, notFound, parse } from '../errors.js';
import { SPLIT_PRESETS, findPreset, type PresetDay } from '../splitPresets.js';
import {
  splitCreateSchema,
  splitDayExercisesInputSchema,
  splitDayOrderSchema,
} from '../shared.js';

interface SplitRow {
  id: number;
  name: string;
  preset: string | null;
  is_active: 0 | 1;
  created_at: string;
}
interface DayRow {
  id: number;
  split_id: number;
  name: string;
  position: number;
}
interface PlannedRow {
  id: number;
  split_day_id: number;
  exercise_id: number;
  position: number;
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
  name: string; // joined from exercises
  category: string;
  is_archived: 0 | 1;
}

function plannedLifts(db: Db, dayId: number): PlannedRow[] {
  return db.all<PlannedRow>(
    `SELECT x.*, e.name, e.category, e.is_archived
       FROM split_day_exercises x JOIN exercises e ON e.id = x.exercise_id
      WHERE x.split_day_id = ?
      ORDER BY x.position ASC, x.id ASC`,
    [dayId],
  );
}

function daysOf(db: Db, splitId: number): DayRow[] {
  return db.all<DayRow>(
    'SELECT * FROM split_days WHERE split_id = ? ORDER BY position ASC, id ASC',
    [splitId],
  );
}

/** A split with its days (by position) and each day's planned lifts (by position). */
export function getSplit(db: Db, id: number) {
  const split = db.get<SplitRow>('SELECT * FROM splits WHERE id = ?', [id]);
  if (!split) throw notFound('split');
  return {
    ...split,
    days: daysOf(db, id).map((d) => ({ ...d, exercises: plannedLifts(db, d.id) })),
  };
}

/** One day with its planned lifts, or throws notFound('split day'). */
export function getSplitDay(db: Db, dayId: number) {
  const day = Number.isInteger(dayId)
    ? db.get<DayRow>('SELECT * FROM split_days WHERE id = ?', [dayId])
    : undefined;
  if (!day) throw notFound('split day');
  return { ...day, exercises: plannedLifts(db, day.id) };
}

function activeSplit(db: Db): SplitRow | undefined {
  return db.get<SplitRow>('SELECT * FROM splits WHERE is_active = 1');
}

/**
 * Most recent working (non-warmup) set's weight for an exercise, in kg; null if never done.
 * The last working set of the most recent session. Returned as stored, never converted here.
 */
export function lastWeightKg(db: Db, exerciseId: number): number | null {
  const row = db.get<{ weight_kg: number }>(
    `SELECT s.weight_kg
       FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
      WHERE s.exercise_id = ? AND s.is_warmup = 0
      ORDER BY w.performed_on DESC, w.id DESC, s.position DESC, s.id DESC
      LIMIT 1`,
    [exerciseId],
  );
  return row ? row.weight_kg : null;
}

/** The day after the last one logged; the first day when nothing has been logged yet. */
export function nextPosition(lastIndex: number | null, dayCount: number): number {
  return lastIndex === null ? 0 : (lastIndex + 1) % dayCount;
}

export function splitRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/splits/presets', async () => SPLIT_PRESETS);

  app.post('/api/splits', async (req, reply) => {
    const input = parse(splitCreateSchema, req.body);

    let name: string;
    let presetKey: string | null;
    let sourceDays: PresetDay[];
    if ('preset' in input) {
      const preset = findPreset(input.preset);
      name = preset.name;
      presetKey = preset.key;
      sourceDays = preset.days;
    } else {
      name = input.name;
      presetKey = null;
      sourceDays = input.days.map((d) => ({ name: d, exercises: [] }));
    }

    // Rotation matches workouts.name against day names, so two days must not collide.
    const lowered = sourceDays.map((d) => d.name.toLowerCase());
    if (new Set(lowered).size !== lowered.length) {
      throw badRequest('day names must be unique within a split');
    }
    if (input.start_day >= sourceDays.length) throw badRequest('start_day is out of range');
    const days = [...sourceDays.slice(input.start_day), ...sourceDays.slice(0, input.start_day)];

    const id = db.tx(() => {
      // Old splits are kept, not deleted.
      db.run('UPDATE splits SET is_active = 0 WHERE is_active = 1');
      const { lastInsertRowid: splitId } = db.run(
        'INSERT INTO splits (name, preset, is_active) VALUES (?, ?, 1)',
        [name, presetKey],
      );
      days.forEach((day, i) => {
        const { lastInsertRowid: dayId } = db.run(
          'INSERT INTO split_days (split_id, name, position) VALUES (?, ?, ?)',
          [splitId, day.name, i],
        );
        day.exercises.forEach((lift, j) => {
          const exercise = db.get<{ id: number }>('SELECT id FROM exercises WHERE name = ?', [
            lift.name,
          ]);
          // Shipped data is wrong, not the request: fail loudly and roll everything back.
          if (!exercise) {
            throw new HttpError(
              500,
              `split preset "${presetKey}" names an exercise that does not exist: "${lift.name}"`,
            );
          }
          db.run(
            `INSERT INTO split_day_exercises
               (split_day_id, exercise_id, position, target_sets, target_reps, target_reps_max)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [dayId, exercise.id, j, lift.target_sets, lift.target_reps, lift.target_reps_max],
          );
        });
      });
      return splitId;
    });

    reply.status(201);
    return getSplit(db, id);
  });

  /** Wrapped so "no split yet" is a normal 200 the UI can render, not a 404. */
  app.get('/api/splits/active', async () => {
    const active = activeSplit(db);
    return { split: active ? getSplit(db, active.id) : null };
  });

  /**
   * Every split, newest first, with just enough to list them: switching back to an earlier
   * one is a real need, and the plan it carries is the one that was edited, not the preset.
   */
  app.get('/api/splits', async () =>
    db
      .all<SplitRow>('SELECT * FROM splits ORDER BY is_active DESC, created_at DESC, id DESC')
      .map((s) => ({ ...s, days: daysOf(db, s.id).map((d) => d.name) })),
  );

  /** Make an earlier split current again. Nothing is copied or lost either way. */
  app.put('/api/splits/:id/activate', async (req) => {
    const id = Number((req.params as { id: string }).id);
    getSplit(db, id); // 404s if it does not exist
    db.tx(() => {
      // The partial unique index allows one active row, so stand down first.
      db.run('UPDATE splits SET is_active = 0 WHERE is_active = 1');
      db.run('UPDATE splits SET is_active = 1 WHERE id = ?', [id]);
    });
    return getSplit(db, id);
  });

  /** Editing a day edits the plan: the lifts are replaced wholesale. */
  app.put('/api/splits/days/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    getSplitDay(db, id);
    const input = parse(splitDayExercisesInputSchema, req.body);

    for (const { exercise_id } of input.exercises) {
      if (!db.get('SELECT id FROM exercises WHERE id = ?', [exercise_id])) {
        throw badRequest(`exercise ${exercise_id} not found`);
      }
    }

    db.tx(() => {
      db.run('DELETE FROM split_day_exercises WHERE split_day_id = ?', [id]);
      input.exercises.forEach((x, position) => {
        db.run(
          `INSERT INTO split_day_exercises
             (split_day_id, exercise_id, position, target_sets, target_reps, target_reps_max)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, x.exercise_id, position, x.target_sets, x.target_reps, x.target_reps_max],
        );
      });
    });
    return getSplitDay(db, id);
  });

  app.put('/api/splits/:id/order', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const split = getSplit(db, id);
    const { day_ids } = parse(splitDayOrderSchema, req.body);

    const own = new Set(split.days.map((d) => d.id));
    if (
      day_ids.length !== own.size ||
      new Set(day_ids).size !== day_ids.length ||
      !day_ids.every((d) => own.has(d))
    ) {
      throw badRequest('day_ids must list every day of the split exactly once');
    }

    db.tx(() => {
      day_ids.forEach((dayId, position) => {
        db.run('UPDATE split_days SET position = ? WHERE id = ?', [position, dayId]);
      });
    });
    return getSplit(db, id);
  });

  /** Everything the Train screen needs in one request. */
  app.get('/api/training/next', async (req) => {
    const { day_id } = req.query as { day_id?: string };
    const split = activeSplit(db);
    if (!split) {
      return { split: null, days: [], suggested_day_id: null, last_logged: null, day: null };
    }

    const days = daysOf(db, split.id);

    // Scoped to workouts created since the split, so old sessions sharing a day name
    // cannot override the chosen starting day.
    const match = db.get<{ day_id: number; performed_on: string }>(
      `SELECT d.id AS day_id, w.performed_on
         FROM workouts w
         JOIN split_days d ON d.split_id = $split_id AND d.name = w.name COLLATE NOCASE
        WHERE w.created_at >= $split_created_at
        ORDER BY w.performed_on DESC, w.id DESC
        LIMIT 1`,
      { split_id: split.id, split_created_at: split.created_at },
    );

    // An index into the ordered list, not the raw position, so gaps cannot break it.
    const lastIndex = match ? days.findIndex((d) => d.id === match.day_id) : -1;
    const suggested = days[nextPosition(lastIndex < 0 ? null : lastIndex, days.length)]!;

    let chosen = suggested;
    if (day_id !== undefined) {
      const found = days.find((d) => String(d.id) === day_id);
      if (!found) throw notFound('split day');
      chosen = found;
    }

    return {
      split: { id: split.id, name: split.name },
      days: days.map(({ id, name, position }) => ({ id, name, position })),
      suggested_day_id: suggested.id,
      last_logged: match ?? null,
      day: {
        id: chosen.id,
        name: chosen.name,
        position: chosen.position,
        exercises: plannedLifts(db, chosen.id).map((x) => ({
          exercise: {
            id: x.exercise_id,
            name: x.name,
            category: x.category,
            is_archived: x.is_archived,
          },
          position: x.position,
          target_sets: x.target_sets,
          target_reps: x.target_reps,
          target_reps_max: x.target_reps_max,
          last_weight_kg: lastWeightKg(db, x.exercise_id),
        })),
      },
    };
  });
}
