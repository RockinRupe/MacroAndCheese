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

async function exercise(name: string, category = 'barbell') {
  const res = await app.inject({
    method: 'POST',
    url: '/api/exercises',
    payload: { name, category },
  });
  return res.json();
}

async function weigh(date: string, kg: number) {
  return (
    await app.inject({
      method: 'PUT',
      url: '/api/weight',
      payload: { logged_on: date, weight_kg: kg },
    })
  ).json();
}

describe('weight', () => {
  it('records a weigh-in and returns it in the series', async () => {
    const series = await weigh('2026-03-01', 82.5);
    expect(series.points).toHaveLength(1);
    expect(series.latest.weight_kg).toBe(82.5);
  });

  it('corrects the day rather than adding a second row', async () => {
    await weigh('2026-03-01', 82.5);
    const series = await weigh('2026-03-01', 83);
    expect(series.points).toHaveLength(1);
    expect(series.latest.weight_kg).toBe(83);
  });

  /**
   * The whole point of the trend line: daily water swings must not read as progress.
   */
  it('smooths daily noise into a trend', async () => {
    const raw = [82, 84, 81, 83.5, 82.2, 83, 82.4];
    for (const [i, kg] of raw.entries()) {
      await weigh(`2026-03-0${i + 1}`, kg);
    }
    const series = (await app.inject({ url: '/api/weight' })).json();

    // Raw readings swing 3 kg; the trend stays inside a much tighter band.
    const trends = series.points.map((p: Any) => p.trend_kg);
    expect(Math.max(...trends) - Math.min(...trends)).toBeLessThan(1.5);
    expect(Math.max(...raw) - Math.min(...raw)).toBeGreaterThan(2.5);
  });

  it('measures change trend-to-trend, not reading-to-reading', async () => {
    // Starts and ends on a high-water day; the trend still shows the real drop.
    await weigh('2026-03-01', 84);
    await weigh('2026-03-02', 83);
    await weigh('2026-03-03', 82);
    await weigh('2026-03-04', 81);
    const series = (await app.inject({ url: '/api/weight' })).json();
    expect(series.change_kg).toBeLessThan(0);
    expect(series.change_kg).toBeGreaterThan(-3);
  });

  it('deletes a weigh-in', async () => {
    await weigh('2026-03-01', 82);
    const res = await app.inject({ method: 'DELETE', url: '/api/weight/2026-03-01' });
    expect(res.json().points).toHaveLength(0);
  });

  it('404s deleting a day with no weigh-in', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/weight/2026-03-01' });
    expect(res.statusCode).toBe(404);
  });

  it('rejects an impossible weight', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/weight',
      payload: { logged_on: '2026-03-01', weight_kg: -5 },
    });
    expect(res.statusCode).toBe(400);
  });

  it('records the time and scale, and corrects them with the day', async () => {
    const put = (payload: object) =>
      app.inject({
        method: 'PUT',
        url: '/api/weight',
        payload: { logged_on: '2026-03-01', weight_kg: 82, ...payload },
      });
    let series = (await put({ logged_time: '07:15', scale: ' Home ' })).json();
    expect(series.latest).toMatchObject({ logged_time: '07:15', scale: 'Home' });

    series = (await put({ logged_time: '18:40', scale: '' })).json();
    expect(series.points).toHaveLength(1);
    expect(series.latest).toMatchObject({ logged_time: '18:40', scale: null });
  });

  it('rejects a malformed time', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/weight',
      payload: { logged_on: '2026-03-01', weight_kg: 82, logged_time: '25:00' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('lists used scales, most recently used first', async () => {
    const put = (logged_on: string, scale: string | null) =>
      app.inject({ method: 'PUT', url: '/api/weight', payload: { logged_on, weight_kg: 82, scale } });
    await put('2026-03-01', 'Gym');
    await put('2026-03-02', 'Home');
    await put('2026-03-03', 'Gym');
    await put('2026-03-04', null);
    const res = await app.inject({ url: '/api/weight/scales' });
    expect(res.json()).toEqual(['Gym', 'Home']);
  });

  it('returns an empty series before anything is logged', async () => {
    const res = await app.inject({ url: '/api/weight' });
    expect(res.json()).toMatchObject({ points: [], latest: null, change_kg: null });
  });
});

describe('measurements', () => {
  it('upserts one site per day', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/measurements',
      payload: { logged_on: '2026-03-01', site: 'waist', value_cm: 86 },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/measurements',
      payload: { logged_on: '2026-03-01', site: 'waist', value_cm: 85.5 },
    });
    const all = (await app.inject({ url: '/api/measurements' })).json();
    expect(all).toHaveLength(1);
    expect(all[0].value_cm).toBe(85.5);
  });

  it('rejects an unknown site', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/measurements',
      payload: { logged_on: '2026-03-01', site: 'left_earlobe', value_cm: 3 },
    });
    expect(res.statusCode).toBe(400);
  });

  async function saveDay(logged_on: string, values: Record<string, number>) {
    return app.inject({
      method: 'PUT',
      url: '/api/measurements/day',
      payload: { logged_on, values },
    });
  }

  it('saves a whole day and replaces it on a second save', async () => {
    await saveDay('2026-03-01', { waist: 86, chest: 104, left_arm: 37 });
    // Arm cleared, waist corrected: the arm must go, not linger from the first save.
    const res = await saveDay('2026-03-01', { waist: 85.5, chest: 104 });
    expect(res.statusCode).toBe(200);
    expect(res.json().days).toEqual([
      { logged_on: '2026-03-01', values: { chest: 104, waist: 85.5 } },
    ]);
  });

  it('summarises each site against its own previous reading', async () => {
    await saveDay('2026-03-01', { waist: 88, left_arm: 36 });
    await saveDay('2026-03-08', { waist: 87 });
    await saveDay('2026-03-15', { waist: 86, left_arm: 37 });

    const { sites, days } = (await app.inject({ url: '/api/measurements/summary' })).json();
    // Torso before limbs, whatever order they were measured in.
    expect(sites.map((s: Any) => s.site)).toEqual(['waist', 'left_arm']);
    expect(sites[0]).toMatchObject({
      latest: { logged_on: '2026-03-15', value_cm: 86 },
      previous: { logged_on: '2026-03-08', value_cm: 87 },
      first: { logged_on: '2026-03-01', value_cm: 88 },
    });
    // The arm skipped 03-08, so its previous is 03-01 rather than a missing reading.
    expect(sites[1].previous).toEqual({ logged_on: '2026-03-01', value_cm: 36 });
    expect(days.map((d: Any) => d.logged_on)).toEqual(['2026-03-15', '2026-03-08', '2026-03-01']);
  });

  it('rejects an empty day and an unknown site', async () => {
    expect((await saveDay('2026-03-01', {})).statusCode).toBe(400);
    expect((await saveDay('2026-03-01', { left_earlobe: 3 })).statusCode).toBe(400);
    expect((await saveDay('2026-03-01', { waist: 0 })).statusCode).toBe(400);
  });

  it('deletes a day, and 404s on a day with nothing in it', async () => {
    await saveDay('2026-03-01', { waist: 86 });
    await saveDay('2026-03-08', { waist: 85 });
    const del = await app.inject({ method: 'DELETE', url: '/api/measurements/day/2026-03-01' });
    expect(del.statusCode).toBe(200);
    expect(del.json().sites[0]).toMatchObject({ previous: null, first: { value_cm: 85 } });

    const again = await app.inject({ method: 'DELETE', url: '/api/measurements/day/2026-03-01' });
    expect(again.statusCode).toBe(404);
  });
});

describe('exercises', () => {
  it('does not create a duplicate for the same name', async () => {
    const first = await exercise('Back Squat');
    const second = await exercise('back squat');
    expect(second.id).toBe(first.id);

    // Counts the name rather than the table: 002_seed_exercises.sql ships Back Squat, so an
    // empty library is no longer the baseline. The point is still that the two spellings
    // resolve to one row.
    const all = (await app.inject({ url: '/api/exercises' })).json();
    const squats = all.filter((e: Any) => e.name.toLowerCase() === 'back squat');
    expect(squats).toHaveLength(1);
  });
});

describe('workouts', () => {
  async function logSession(date: string, exerciseId: number, sets: [number, number][]) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/workouts',
      payload: {
        performed_on: date,
        name: 'Lower',
        sets: sets.map(([reps, weight_kg], position) => ({
          exercise_id: exerciseId,
          position,
          reps,
          weight_kg,
          is_warmup: 0,
        })),
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json();
  }

  it('groups sets by exercise and totals volume', async () => {
    const squat = await exercise('Back Squat');
    const workout = await logSession('2026-03-01', squat.id, [
      [5, 100],
      [5, 100],
      [5, 100],
    ]);

    expect(workout.exercises).toHaveLength(1);
    expect(workout.exercises[0].sets).toHaveLength(3);
    expect(workout.set_count).toBe(3);
    expect(workout.volume_kg).toBe(1500); // 3 x 5 x 100
  });

  it('excludes warmups from volume', async () => {
    const squat = await exercise('Back Squat');
    const res = await app.inject({
      method: 'POST',
      url: '/api/workouts',
      payload: {
        performed_on: '2026-03-01',
        sets: [
          { exercise_id: squat.id, position: 0, reps: 5, weight_kg: 60, is_warmup: 1 },
          { exercise_id: squat.id, position: 1, reps: 5, weight_kg: 100, is_warmup: 0 },
        ],
      },
    });
    expect(res.json().volume_kg).toBe(500);
    expect(res.json().set_count).toBe(1);
  });

  /** The question you actually have standing at the rack. */
  it('reports what you did last time, most recent first', async () => {
    const squat = await exercise('Back Squat');
    await logSession('2026-03-01', squat.id, [[5, 100]]);
    await logSession('2026-03-08', squat.id, [[5, 105]]);

    const history = (await app.inject({ url: `/api/exercises/${squat.id}/history` })).json();
    expect(history.last.performed_on).toBe('2026-03-08');
    expect(history.last.sets[0].weight_kg).toBe(105);
    expect(history.history).toHaveLength(2);
  });

  /** A heavy triple should beat a lighter set of five, which needs an e1rm comparison. */
  it('picks the best set across different rep ranges', async () => {
    const squat = await exercise('Back Squat');
    await logSession('2026-03-01', squat.id, [[5, 100]]); // e1rm ~116.7
    await logSession('2026-03-08', squat.id, [[3, 110]]); // e1rm ~121.0
    await logSession('2026-03-15', squat.id, [[8, 90]]); // e1rm ~114.0

    const history = (await app.inject({ url: `/api/exercises/${squat.id}/history` })).json();
    expect(history.best.weight_kg).toBe(110);
    expect(history.best.reps).toBe(3);
    expect(history.best.e1rm_kg).toBeCloseTo(121, 0);
  });

  it('has no history before anything is logged', async () => {
    const squat = await exercise('Back Squat');
    const history = (await app.inject({ url: `/api/exercises/${squat.id}/history` })).json();
    expect(history.last).toBeNull();
    expect(history.best).toBeNull();
  });

  it('deletes a workout and its sets together', async () => {
    const squat = await exercise('Back Squat');
    const workout = await logSession('2026-03-01', squat.id, [[5, 100]]);

    await app.inject({ method: 'DELETE', url: `/api/workouts/${workout.id}` });

    const gone = await app.inject({ url: `/api/workouts/${workout.id}` });
    expect(gone.statusCode).toBe(404);
    // The cascade must actually fire, or orphan sets accumulate silently.
    const orphans = app.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sets');
    expect(orphans?.n).toBe(0);
  });

  it('replaces sets wholesale on update', async () => {
    const squat = await exercise('Back Squat');
    const workout = await logSession('2026-03-01', squat.id, [
      [5, 100],
      [5, 100],
    ]);

    const res = await app.inject({
      method: 'PUT',
      url: `/api/workouts/${workout.id}`,
      payload: {
        performed_on: '2026-03-01',
        name: 'Lower (revised)',
        sets: [{ exercise_id: squat.id, position: 0, reps: 3, weight_kg: 120, is_warmup: 0 }],
      },
    });
    expect(res.json().set_count).toBe(1);
    expect(res.json().volume_kg).toBe(360);
  });
});

describe('cardio', () => {
  it('records a session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/cardio',
      payload: {
        performed_on: '2026-03-01',
        activity: 'Run',
        duration_min: 32,
        distance_km: 5,
        kcal: 380,
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ activity: 'Run', distance_km: 5 });
  });

  it('allows a session with no distance', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/cardio',
      payload: { performed_on: '2026-03-01', activity: 'Rowing', duration_min: 20 },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().distance_km).toBeNull();
  });

  it('rejects a zero-length session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/cardio',
      payload: { performed_on: '2026-03-01', activity: 'Run', duration_min: 0 },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('training day', () => {
  it('collects the lifting and cardio done on one date', async () => {
    const squat = await exercise('Back Squat');
    await app.inject({
      method: 'POST',
      url: '/api/workouts',
      payload: {
        performed_on: '2026-03-01',
        sets: [{ exercise_id: squat.id, position: 0, reps: 5, weight_kg: 100, is_warmup: 0 }],
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/cardio',
      payload: { performed_on: '2026-03-01', activity: 'Walk', duration_min: 40 },
    });

    const day = (await app.inject({ url: '/api/training/day?date=2026-03-01' })).json();
    expect(day.workouts).toHaveLength(1);
    expect(day.cardio).toHaveLength(1);

    const other = (await app.inject({ url: '/api/training/day?date=2026-03-02' })).json();
    expect(other.workouts).toHaveLength(0);
    expect(other.cardio).toHaveLength(0);
  });
});
