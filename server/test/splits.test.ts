import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';
import { SPLIT_PRESETS } from '../src/splitPresets.js';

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

const exerciseId = (name: string) =>
  app.db.get<{ id: number }>('SELECT id FROM exercises WHERE name = ?', [name])!.id;

async function createSplit(payload: object) {
  const res = await app.inject({ method: 'POST', url: '/api/splits', payload });
  expect(res.statusCode).toBe(201);
  return res.json();
}

async function active(): Promise<Any> {
  return (await app.inject({ url: '/api/splits/active' })).json().split;
}

async function next(query = ''): Promise<Any> {
  return (await app.inject({ url: `/api/training/next${query}` })).json();
}

async function logDay(
  date: string,
  name: string | null,
  sets: { exercise: string; reps: number; kg: number; warmup?: 0 | 1 }[] = [],
) {
  const list = sets.length ? sets : [{ exercise: 'Bench Press', reps: 10, kg: 60 }];
  const res = await app.inject({
    method: 'POST',
    url: '/api/workouts',
    payload: {
      performed_on: date,
      name,
      sets: list.map((s, position) => ({
        exercise_id: exerciseId(s.exercise),
        position,
        reps: s.reps,
        weight_kg: s.kg,
        is_warmup: s.warmup ?? 0,
      })),
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}

const dayByName = (split: Any, name: string) => split.days.find((d: Any) => d.name === name);

describe('presets', () => {
  it('lists the four presets', async () => {
    const presets = (await app.inject({ url: '/api/splits/presets' })).json();
    expect(presets.map((p: Any) => p.key)).toEqual(['ppl', 'upper_lower', 'bro', 'ppl_ul']);
    const pplUl = presets.find((p: Any) => p.key === 'ppl_ul');
    expect(pplUl.days.map((d: Any) => d.name)).toEqual(['Push', 'Pull', 'Legs', 'Upper', 'Lower']);
  });

  it('only names exercises that exist in the seeded library', () => {
    for (const preset of SPLIT_PRESETS) {
      for (const day of preset.days) {
        for (const lift of day.exercises) {
          const row = app.db.get('SELECT id FROM exercises WHERE name = ?', [lift.name]);
          expect(row, `${preset.key} / ${day.name}: ${lift.name}`).toBeDefined();
        }
      }
    }
  });
});

describe('creating a split', () => {
  it('copies a preset with its days and lifts at 3 x 10', async () => {
    await createSplit({ preset: 'ppl' });
    const split = await active();
    expect(split.days.map((d: Any) => d.name)).toEqual(['Push', 'Pull', 'Legs']);
    const push = dayByName(split, 'Push');
    expect(push.exercises.map((x: Any) => x.name)).toEqual([
      'Bench Press',
      'Overhead Press',
      'Incline Dumbbell Press',
      'Lateral Raise',
      'Cable Tricep Pushdown',
    ]);
    for (const day of split.days) {
      for (const x of day.exercises) {
        expect(x).toMatchObject({ target_sets: 3, target_reps: 10 });
      }
    }
  });

  it('rotates the days so the starting day is first', async () => {
    await createSplit({ preset: 'ppl', start_day: 2 });
    expect((await active()).days.map((d: Any) => d.name)).toEqual(['Legs', 'Push', 'Pull']);
  });

  it('deactivates the previous split but keeps it', async () => {
    const ppl = await createSplit({ preset: 'ppl' });
    await createSplit({ preset: 'upper_lower' });
    expect((await active()).days.map((d: Any) => d.name)).toEqual(['Upper', 'Lower']);
    expect(
      app.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM splits WHERE is_active = 1')!.n,
    ).toBe(1);
    const old = app.db.get<Any>('SELECT * FROM splits WHERE id = ?', [ppl.id]);
    expect(old.is_active).toBe(0);
    expect(
      app.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM split_days WHERE split_id = ?', [
        ppl.id,
      ])!.n,
    ).toBe(3);
  });

  it('starts a custom split with no lifts', async () => {
    const split = await createSplit({ name: 'Mine', days: ['A', 'B'] });
    expect(split.preset).toBeNull();
    expect(split.days).toHaveLength(2);
    expect(split.days.every((d: Any) => d.exercises.length === 0)).toBe(true);
  });

  it('rejects duplicate day names regardless of case, and an out-of-range start_day', async () => {
    const dup = await app.inject({
      method: 'POST',
      url: '/api/splits',
      payload: { name: 'X', days: ['Push', 'push'] },
    });
    expect(dup.statusCode).toBe(400);
    const range = await app.inject({
      method: 'POST',
      url: '/api/splits',
      payload: { preset: 'ppl', start_day: 5 },
    });
    expect(range.statusCode).toBe(400);
  });

  it('fails loudly, and rolls back, when a preset names a missing exercise', async () => {
    await createSplit({ preset: 'upper_lower' });
    app.db.run("DELETE FROM exercises WHERE name = 'Face Pull'");
    const res = await app.inject({
      method: 'POST',
      url: '/api/splits',
      payload: { preset: 'ppl' },
    });
    expect(res.statusCode).toBe(500);
    expect(res.json().error).toContain('Face Pull');

    expect((await active()).days.map((d: Any) => d.name)).toEqual(['Upper', 'Lower']);
    expect(
      app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM splits WHERE preset = 'ppl'")!.n,
    ).toBe(0);
  });
});

describe('editing a day', () => {
  it('persists removed and added lifts, leaving other days alone', async () => {
    await createSplit({ preset: 'ppl' });
    const before = await active();
    const pull = dayByName(before, 'Pull');
    const kept = pull.exercises
      .filter((x: Any) => x.name !== 'Lat Pulldown')
      .map((x: Any) => ({ exercise_id: x.exercise_id }));
    const res = await app.inject({
      method: 'PUT',
      url: `/api/splits/days/${pull.id}`,
      payload: { exercises: [...kept, { exercise_id: exerciseId('Dumbbell Curl') }] },
    });
    expect(res.statusCode).toBe(200);

    const after = await active();
    const names = dayByName(after, 'Pull').exercises.map((x: Any) => x.name);
    expect(names).not.toContain('Lat Pulldown');
    expect(names.at(-1)).toBe('Dumbbell Curl');
    expect(dayByName(after, 'Push')).toEqual(dayByName(before, 'Push'));
    expect(dayByName(after, 'Legs')).toEqual(dayByName(before, 'Legs'));
  });

  it('carries the edit into the next planned session', async () => {
    await createSplit({ preset: 'ppl' });
    const pull = dayByName(await active(), 'Pull');
    await app.inject({
      method: 'PUT',
      url: `/api/splits/days/${pull.id}`,
      payload: {
        exercises: [{ exercise_id: exerciseId('Deadlift') }, { exercise_id: exerciseId('Face Pull') }],
      },
    });
    const n = await next(`?day_id=${pull.id}`);
    expect(n.day.exercises.map((x: Any) => x.exercise.name)).toEqual(['Deadlift', 'Face Pull']);
  });

  it('rejects bad input and allows an empty day', async () => {
    await createSplit({ preset: 'ppl' });
    const pull = dayByName(await active(), 'Pull');
    const put = (url: string, exercises: object[]) =>
      app.inject({ method: 'PUT', url, payload: { exercises } });

    expect((await put('/api/splits/days/99999', [])).statusCode).toBe(404);
    expect((await put('/api/splits/days/abc', [])).statusCode).toBe(404);
    expect((await put(`/api/splits/days/${pull.id}`, [{ exercise_id: 99999 }])).statusCode).toBe(
      400,
    );
    const id = exerciseId('Deadlift');
    expect(
      (await put(`/api/splits/days/${pull.id}`, [{ exercise_id: id }, { exercise_id: id }]))
        .statusCode,
    ).toBe(400);

    const empty = await put(`/api/splits/days/${pull.id}`, []);
    expect(empty.statusCode).toBe(200);
    expect(empty.json().exercises).toHaveLength(0);
  });
});

describe('reordering', () => {
  it('reverses the rotation', async () => {
    const split = await createSplit({ preset: 'ppl' });
    const ids = split.days.map((d: Any) => d.id).reverse();
    const res = await app.inject({
      method: 'PUT',
      url: `/api/splits/${split.id}/order`,
      payload: { day_ids: ids },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().days.map((d: Any) => d.name)).toEqual(['Legs', 'Pull', 'Push']);
  });

  it('rejects anything but an exact permutation', async () => {
    const other = await createSplit({ preset: 'upper_lower' });
    const split = await createSplit({ preset: 'ppl' });
    const ids = split.days.map((d: Any) => d.id);
    const put = (day_ids: number[]) =>
      app.inject({ method: 'PUT', url: `/api/splits/${split.id}/order`, payload: { day_ids } });

    expect((await put(ids.slice(1))).statusCode).toBe(400);
    expect((await put([ids[0], ids[0], ids[1]])).statusCode).toBe(400);
    expect((await put([ids[0], ids[1], other.days[0].id])).statusCode).toBe(400);
  });
});

describe('GET /api/training/next', () => {
  it('reports no split', async () => {
    const n = await next();
    expect(n.split).toBeNull();
    expect(n.day).toBeNull();
  });

  it('offers the first day when nothing is logged', async () => {
    await createSplit({ preset: 'ppl' });
    const n = await next();
    expect(n.day.name).toBe('Push');
    expect(n.suggested_day_id).toBe(n.day.id);
  });

  it('offers the day after the last one logged, wrapping at the end', async () => {
    await createSplit({ preset: 'ppl' });
    await logDay('2026-03-01', 'Push');
    expect((await next()).day.name).toBe('Pull');
    await logDay('2026-03-03', 'Pull');
    expect((await next()).day.name).toBe('Legs');
    await logDay('2026-03-05', 'Legs');
    expect((await next()).day.name).toBe('Push');
  });

  it('ignores calendar gaps', async () => {
    await createSplit({ preset: 'ppl' });
    await logDay('2026-01-01', 'Push');
    expect((await next()).day.name).toBe('Pull');
  });

  it('orders by performed_on, not insert order', async () => {
    await createSplit({ preset: 'ppl' });
    await logDay('2026-03-05', 'Pull');
    await logDay('2026-03-01', 'Push');
    expect((await next()).day.name).toBe('Legs');
  });

  it('ignores workouts that match no day', async () => {
    await createSplit({ preset: 'ppl' });
    await logDay('2026-03-01', 'Push');
    await logDay('2026-03-02', null);
    await logDay('2026-03-03', 'Cardio day');
    expect((await next()).day.name).toBe('Pull');
  });

  it('matches day names case-insensitively', async () => {
    await createSplit({ preset: 'ppl' });
    await logDay('2026-03-01', 'pull');
    expect((await next()).day.name).toBe('Legs');
  });

  it('counts only sessions logged since the split was created', async () => {
    await logDay('2026-03-01', 'Push');
    app.db.run("UPDATE workouts SET created_at = '2000-01-01 00:00:00'");
    await createSplit({ preset: 'ppl' });
    expect((await next()).day.name).toBe('Push');
  });

  it('returns the requested day without moving the suggestion', async () => {
    await createSplit({ preset: 'ppl' });
    const split = await active();
    const legs = dayByName(split, 'Legs');
    const n = await next(`?day_id=${legs.id}`);
    expect(n.day.name).toBe('Legs');
    expect(n.suggested_day_id).toBe(dayByName(split, 'Push').id);

    await createSplit({ preset: 'upper_lower' });
    const stale = await app.inject({ url: `/api/training/next?day_id=${legs.id}` });
    expect(stale.statusCode).toBe(404);
  });
});

describe('last_weight_kg', () => {
  beforeEach(async () => {
    await createSplit({ preset: 'ppl' });
  });

  const benchWeight = async () => {
    const push = dayByName(await active(), 'Push');
    const n = await next(`?day_id=${push.id}`);
    return n.day.exercises.find((x: Any) => x.exercise.name === 'Bench Press').last_weight_kg;
  };

  it('is the last working set of the most recent session', async () => {
    await logDay('2026-03-01', 'Push', [{ exercise: 'Bench Press', reps: 10, kg: 60 }]);
    await logDay('2026-03-08', 'Push', [
      { exercise: 'Bench Press', reps: 10, kg: 62.5 },
      { exercise: 'Bench Press', reps: 10, kg: 65 },
    ]);
    expect(await benchWeight()).toBe(65);
  });

  it('is null when the lift was never done', async () => {
    const n = await next();
    const ohp = n.day.exercises.find((x: Any) => x.exercise.name === 'Overhead Press');
    expect(ohp.last_weight_kg).toBeNull();
    expect(await benchWeight()).toBeNull();
  });

  it('ignores warmups', async () => {
    await logDay('2026-03-01', null, [
      { exercise: 'Bench Press', reps: 10, kg: 60 },
      { exercise: 'Bench Press', reps: 10, kg: 40, warmup: 1 },
    ]);
    expect(await benchWeight()).toBe(60);
  });

  it('stays in kg whatever the units setting', async () => {
    await app.inject({ method: 'PATCH', url: '/api/settings', payload: { units: 'imperial' } });
    await logDay('2026-03-01', null, [{ exercise: 'Bench Press', reps: 5, kg: 100 }]);
    expect(await benchWeight()).toBe(100);
  });

  it('counts a set logged under any workout name', async () => {
    await logDay('2026-03-01', 'Something else', [{ exercise: 'Bench Press', reps: 5, kg: 80 }]);
    expect(await benchWeight()).toBe(80);
  });
});

describe('per-lift targets', () => {
  it('copies the PPL+UL routine with its own sets and rep ranges', async () => {
    await createSplit({ preset: 'ppl_ul' });
    const split = await active();
    expect(split.days.map((d: Any) => d.name)).toEqual([
      'Push',
      'Pull',
      'Legs',
      'Upper',
      'Lower',
    ]);

    const push = dayByName(split, 'Push');
    expect(push.exercises.map((x: Any) => x.name)).toEqual([
      'Bench Press',
      'Dumbbell Shoulder Press',
      'Low Cable Fly Crossover',
      'Dumbbell Triceps Extension',
      'Cable Tricep Pushdown',
    ]);
    expect(push.exercises[0]).toMatchObject({
      target_sets: 3,
      target_reps: 6,
      target_reps_max: 10,
    });

    // The two places the routine departs from three sets.
    const upper = dayByName(split, 'Upper');
    expect(upper.exercises.at(-1)).toMatchObject({
      name: 'Push-Up',
      target_sets: 2,
      target_reps: 12,
      target_reps_max: 20,
    });
    const lower = dayByName(split, 'Lower');
    expect(lower.exercises.at(-1)).toMatchObject({
      name: 'Cable Crunch',
      target_sets: 4,
      target_reps: 12,
      target_reps_max: 15,
    });
  });

  it('leaves a flat target null rather than repeating the rep count', async () => {
    await createSplit({ preset: 'ppl' });
    for (const day of (await active()).days) {
      for (const x of day.exercises) {
        expect(x).toMatchObject({ target_sets: 3, target_reps: 10, target_reps_max: null });
      }
    }
  });

  it('carries the range through to the planned session', async () => {
    await createSplit({ preset: 'ppl_ul' });
    const bench = (await next()).day.exercises[0];
    expect(bench).toMatchObject({ target_sets: 3, target_reps: 6, target_reps_max: 10 });
  });

  it('keeps a range when a day is edited, and defaults it to null', async () => {
    await createSplit({ preset: 'ppl_ul' });
    const push = dayByName(await active(), 'Push');
    const res = await app.inject({
      method: 'PUT',
      url: `/api/splits/days/${push.id}`,
      payload: {
        exercises: [
          { exercise_id: exerciseId('Bench Press'), target_sets: 3, target_reps: 6, target_reps_max: 10 },
          { exercise_id: exerciseId('Dip'), target_sets: 3, target_reps: 12 },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().exercises).toMatchObject([
      { name: 'Bench Press', target_reps: 6, target_reps_max: 10 },
      { name: 'Dip', target_reps: 12, target_reps_max: null },
    ]);
  });

  it('rejects a range that runs backwards', async () => {
    await createSplit({ preset: 'ppl_ul' });
    const push = dayByName(await active(), 'Push');
    const res = await app.inject({
      method: 'PUT',
      url: `/api/splits/days/${push.id}`,
      payload: {
        exercises: [
          { exercise_id: exerciseId('Dip'), target_sets: 3, target_reps: 12, target_reps_max: 8 },
        ],
      },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('switching splits', () => {
  it('lists every split with the active one first', async () => {
    await createSplit({ preset: 'ppl' });
    await createSplit({ preset: 'upper_lower' });
    const list = (await app.inject({ url: '/api/splits' })).json();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ name: 'Upper / Lower', is_active: 1 });
    expect(list[0].days).toEqual(['Upper', 'Lower']);
    expect(list[1]).toMatchObject({ name: 'Push / Pull / Legs', is_active: 0 });
  });

  it('brings an earlier split back, with the lifts it was edited to have', async () => {
    const ppl = await createSplit({ preset: 'ppl' });
    const push = dayByName(ppl, 'Push');
    await app.inject({
      method: 'PUT',
      url: `/api/splits/days/${push.id}`,
      payload: { exercises: [{ exercise_id: exerciseId('Dip'), target_sets: 5, target_reps: 8 }] },
    });
    await createSplit({ preset: 'upper_lower' });

    const res = await app.inject({ method: 'PUT', url: `/api/splits/${ppl.id}/activate` });
    expect(res.statusCode).toBe(200);

    const back = await active();
    expect(back.id).toBe(ppl.id);
    expect(dayByName(back, 'Push').exercises).toMatchObject([
      { name: 'Dip', target_sets: 5, target_reps: 8 },
    ]);
    expect(app.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM splits WHERE is_active = 1')!.n).toBe(1);
  });

  it('is a no-op on the split that is already active', async () => {
    const ppl = await createSplit({ preset: 'ppl' });
    expect((await app.inject({ method: 'PUT', url: `/api/splits/${ppl.id}/activate` })).statusCode).toBe(200);
    expect((await active()).id).toBe(ppl.id);
  });

  it('404s on a split that does not exist', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/splits/999/activate' })).statusCode).toBe(404);
  });

  it('restarts the rotation from the reactivated split, not the one in between', async () => {
    const ppl = await createSplit({ preset: 'ppl' });
    await logDay('2026-03-01', 'Push');
    await createSplit({ preset: 'upper_lower' });
    await app.inject({ method: 'PUT', url: `/api/splits/${ppl.id}/activate` });
    // The Push session predates neither split, but it was logged under this one.
    expect((await next()).day.name).toBe('Pull');
  });
});
