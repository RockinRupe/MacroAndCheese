import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { notFound, parse } from '../errors.js';
import {
  cardioInputSchema,
  exerciseInputSchema,
  exerciseUpdateSchema,
  workoutInputSchema,
  todayStr,
} from '../shared.js';

interface SetRow {
  id: number;
  workout_id: number;
  exercise_id: number;
  exercise_name: string;
  position: number;
  reps: number;
  weight_kg: number;
  rpe: number | null;
  is_warmup: 0 | 1;
}

/**
 * Estimated one-rep max (Epley). Used only to rank sets against each other so a PR at 5
 * reps is comparable with one at 3 — never presented as a number to go and attempt.
 */
function e1rm(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

export function getWorkout(db: Db, id: number) {
  const workout = db.get<{
    id: number;
    performed_on: string;
    name: string | null;
    note: string | null;
  }>('SELECT * FROM workouts WHERE id = ?', [id]);
  if (!workout) throw notFound('workout');

  const sets = db.all<SetRow>(
    `SELECT s.*, e.name AS exercise_name
       FROM workout_sets s JOIN exercises e ON e.id = s.exercise_id
      WHERE s.workout_id = ?
      ORDER BY s.position ASC, s.id ASC`,
    [id],
  );

  // Grouped by exercise: that is how a workout is actually performed and read back.
  const byExercise = new Map<number, { exercise_id: number; name: string; sets: SetRow[] }>();
  for (const set of sets) {
    let group = byExercise.get(set.exercise_id);
    if (!group) {
      group = { exercise_id: set.exercise_id, name: set.exercise_name, sets: [] };
      byExercise.set(set.exercise_id, group);
    }
    group.sets.push(set);
  }

  const working = sets.filter((s) => !s.is_warmup);
  return {
    ...workout,
    exercises: [...byExercise.values()],
    set_count: working.length,
    // Tonnage: the standard rough measure of how much work a session actually contained.
    volume_kg: Math.round(working.reduce((sum, s) => sum + s.weight_kg * s.reps, 0) * 10) / 10,
  };
}

export function trainingRoutes(app: FastifyInstance, db: Db) {
  /* ------------------------------------------------------------ exercises */

  app.get('/api/exercises', async (req) => {
    const { q } = req.query as { q?: string };
    const params = q?.trim() ? { q: `%${q.trim()}%` } : undefined;
    return db.all(
      `SELECT e.*, COUNT(s.id) AS set_count, MAX(w.performed_on) AS last_performed_on
         FROM exercises e
         LEFT JOIN workout_sets s ON s.exercise_id = e.id
         LEFT JOIN workouts w ON w.id = s.workout_id
        WHERE e.is_archived = 0 ${params ? 'AND e.name LIKE $q' : ''}
        GROUP BY e.id
        ORDER BY last_performed_on DESC, set_count DESC, e.name COLLATE NOCASE`,
      params,
    );
  });

  /** Idempotent by name: re-adding an exercise you already have returns the existing one. */
  app.post('/api/exercises', async (req, reply) => {
    const input = parse(exerciseInputSchema, req.body);
    const existing = db.get('SELECT * FROM exercises WHERE name = ? COLLATE NOCASE', [
      input.name,
    ]);
    if (existing) return existing;

    const { lastInsertRowid } = db.run(
      'INSERT INTO exercises (name, category, muscle_group) VALUES ($name, $category, $muscle_group)',
      input,
    );
    reply.status(201);
    return db.get('SELECT * FROM exercises WHERE id = ?', [lastInsertRowid]);
  });

  /** Moves an exercise to another muscle-group folder. Nothing else about it is editable. */
  app.patch('/api/exercises/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const { muscle_group } = parse(exerciseUpdateSchema, req.body);
    const { changes } = db.run('UPDATE exercises SET muscle_group = ? WHERE id = ?', [
      muscle_group,
      id,
    ]);
    if (!changes) throw notFound('exercise');
    return db.get('SELECT * FROM exercises WHERE id = ?', [id]);
  });

  /**
   * What you did last time, and your best set ever.
   *
   * This is the single most useful thing a lifting log can show: standing at the rack, the
   * question is always "what did I do last time?" — not a chart.
   */
  app.get('/api/exercises/:id/history', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const exercise = db.get('SELECT * FROM exercises WHERE id = ?', [id]);
    if (!exercise) throw notFound('exercise');

    const sessions = db.all<{ workout_id: number; performed_on: string }>(
      `SELECT DISTINCT s.workout_id, w.performed_on
         FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
        WHERE s.exercise_id = ?
        ORDER BY w.performed_on DESC, s.workout_id DESC
        LIMIT 10`,
      [id],
    );

    const history = sessions.map((session) => ({
      ...session,
      sets: db.all<SetRow>(
        `SELECT * FROM workout_sets
          WHERE workout_id = ? AND exercise_id = ? AND is_warmup = 0
          ORDER BY position ASC, id ASC`,
        [session.workout_id, id],
      ),
    }));

    const allSets = db.all<{ reps: number; weight_kg: number; performed_on: string }>(
      `SELECT s.reps, s.weight_kg, w.performed_on
         FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
        WHERE s.exercise_id = ? AND s.is_warmup = 0`,
      [id],
    );

    const best = allSets.reduce<(typeof allSets)[number] | null>(
      (top, set) =>
        top === null || e1rm(set.weight_kg, set.reps) > e1rm(top.weight_kg, top.reps) ? set : top,
      null,
    );

    return {
      exercise,
      last: history[0] ?? null,
      history,
      best: best ? { ...best, e1rm_kg: e1rm(best.weight_kg, best.reps) } : null,
    };
  });

  /* ------------------------------------------------------------- workouts */

  app.get('/api/workouts', async (req) => {
    const { date, limit } = req.query as { date?: string; limit?: string };
    if (date) {
      const rows = db.all<{ id: number }>(
        'SELECT id FROM workouts WHERE performed_on = ? ORDER BY id ASC',
        [date],
      );
      return rows.map((r) => getWorkout(db, r.id));
    }
    const rows = db.all<{ id: number }>(
      'SELECT id FROM workouts ORDER BY performed_on DESC, id DESC LIMIT ?',
      [Math.min(Number(limit) || 30, 200)],
    );
    return rows.map((r) => getWorkout(db, r.id));
  });

  app.get('/api/workouts/:id', async (req) =>
    getWorkout(db, Number((req.params as { id: string }).id)),
  );

  app.post('/api/workouts', async (req, reply) => {
    const input = parse(workoutInputSchema, req.body);
    const id = db.tx(() => {
      const { lastInsertRowid } = db.run(
        'INSERT INTO workouts (performed_on, name, note) VALUES ($performed_on, $name, $note)',
        {
          performed_on: input.performed_on,
          name: input.name ?? null,
          note: input.note ?? null,
        },
      );
      for (const set of input.sets) {
        db.run(
          `INSERT INTO workout_sets (workout_id, exercise_id, position, reps, weight_kg, rpe, is_warmup)
           VALUES ($workout_id, $exercise_id, $position, $reps, $weight_kg, $rpe, $is_warmup)`,
          {
            workout_id: lastInsertRowid,
            exercise_id: set.exercise_id,
            position: set.position,
            reps: set.reps,
            weight_kg: set.weight_kg,
            rpe: set.rpe ?? null,
            is_warmup: set.is_warmup,
          },
        );
      }
      return lastInsertRowid;
    });
    reply.status(201);
    return getWorkout(db, id);
  });

  /** Sets are replaced wholesale, same as recipe ingredients — short lists, simpler code. */
  app.put('/api/workouts/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const input = parse(workoutInputSchema, req.body);
    getWorkout(db, id);

    db.tx(() => {
      db.run(
        'UPDATE workouts SET performed_on = $performed_on, name = $name, note = $note WHERE id = $id',
        {
          id,
          performed_on: input.performed_on,
          name: input.name ?? null,
          note: input.note ?? null,
        },
      );
      db.run('DELETE FROM workout_sets WHERE workout_id = ?', [id]);
      for (const set of input.sets) {
        db.run(
          `INSERT INTO workout_sets (workout_id, exercise_id, position, reps, weight_kg, rpe, is_warmup)
           VALUES ($workout_id, $exercise_id, $position, $reps, $weight_kg, $rpe, $is_warmup)`,
          {
            workout_id: id,
            exercise_id: set.exercise_id,
            position: set.position,
            reps: set.reps,
            weight_kg: set.weight_kg,
            rpe: set.rpe ?? null,
            is_warmup: set.is_warmup,
          },
        );
      }
    });
    return getWorkout(db, id);
  });

  app.delete('/api/workouts/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    getWorkout(db, id);
    db.run('DELETE FROM workouts WHERE id = ?', [id]); // sets cascade
    return { deleted: true };
  });

  /* --------------------------------------------------------------- cardio */

  app.get('/api/cardio', async (req) => {
    const { date, limit } = req.query as { date?: string; limit?: string };
    if (date) {
      return db.all('SELECT * FROM cardio_log WHERE performed_on = ? ORDER BY id ASC', [date]);
    }
    return db.all('SELECT * FROM cardio_log ORDER BY performed_on DESC, id DESC LIMIT ?', [
      Math.min(Number(limit) || 30, 200),
    ]);
  });

  app.post('/api/cardio', async (req, reply) => {
    const input = parse(cardioInputSchema, req.body);
    const { lastInsertRowid } = db.run(
      `INSERT INTO cardio_log (performed_on, activity, duration_min, distance_km, kcal, note)
       VALUES ($performed_on, $activity, $duration_min, $distance_km, $kcal, $note)`,
      {
        performed_on: input.performed_on,
        activity: input.activity,
        duration_min: input.duration_min,
        distance_km: input.distance_km ?? null,
        kcal: input.kcal ?? null,
        note: input.note ?? null,
      },
    );
    reply.status(201);
    return db.get('SELECT * FROM cardio_log WHERE id = ?', [lastInsertRowid]);
  });

  app.delete('/api/cardio/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const { changes } = db.run('DELETE FROM cardio_log WHERE id = ?', [id]);
    if (!changes) throw notFound('cardio entry');
    return { deleted: true };
  });

  /** Everything that happened on one day — what the Train tab opens on. */
  app.get('/api/training/day', async (req) => {
    const { date } = req.query as { date?: string };
    const day = date ?? todayStr();
    const workouts = db
      .all<{ id: number }>('SELECT id FROM workouts WHERE performed_on = ? ORDER BY id', [day])
      .map((r) => getWorkout(db, r.id));
    const cardio = db.all(
      'SELECT * FROM cardio_log WHERE performed_on = ? ORDER BY id',
      [day],
    );
    return { date: day, workouts, cardio };
  });
}
