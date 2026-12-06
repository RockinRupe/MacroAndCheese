import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';
import {
  lbToKg,
  milestoneStatus,
  nextMilestone,
  totalKg,
  volumeGoal,
} from '../src/shared.js';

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

/** The seeded library ids for the four tracked lifts, looked up by name. */
async function liftId(name: string): Promise<number> {
  const res = await app.inject({ method: 'GET', url: '/api/one-rep-max' });
  const lift = res.json().lifts.find((l: Any) => l.exercise.name === name);
  if (!lift) throw new Error(`${name} is not tracked`);
  return lift.exercise.id;
}

/** Record a max in pounds, the unit these are actually thought about in. */
async function record(name: string, lb: number, tested_on = '2026-11-01') {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/one-rep-max',
    payload: { exercise_id: await liftId(name), tested_on, weight_kg: lbToKg(lb) },
  });
  return res;
}

const ids = (list: Any[]) => list.map((m: Any) => m.milestone.id);

describe('tracked lifts', () => {
  it('tracks the big four out of the box', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/one-rep-max' });
    expect(res.statusCode).toBe(200);
    // Squat, bench, deadlift, press — the order rm_order sets, not the order the library
    // happens to have been seeded in.
    expect(res.json().lifts.map((l: Any) => l.exercise.name)).toEqual([
      'Back Squat',
      'Bench Press',
      'Deadlift',
      'Overhead Press',
    ]);
  });

  it('starts with no maxes and no milestones', async () => {
    const body = (await app.inject({ method: 'GET', url: '/api/one-rep-max' })).json();
    expect(body.lifts.every((l: Any) => l.best === null)).toBe(true);
    expect(body.total_kg).toBe(0);
    expect(body.milestones.some((m: Any) => m.achieved)).toBe(false);
  });

  it('refuses a max for a lift that is not tracked', async () => {
    const curl = (
      await app.inject({
        method: 'POST',
        url: '/api/exercises',
        payload: { name: 'Preacher Curl', category: 'barbell' },
      })
    ).json();
    const res = await app.inject({
      method: 'PUT',
      url: '/api/one-rep-max',
      payload: { exercise_id: curl.id, tested_on: '2026-11-01', weight_kg: 60 },
    });
    expect(res.statusCode).toBe(404);
  });

  it('rejects an impossible single', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/one-rep-max',
      payload: { exercise_id: await liftId('Deadlift'), tested_on: '2026-11-01', weight_kg: 900 },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('recording a max', () => {
  it('corrects the day rather than adding a second attempt', async () => {
    await record('Deadlift', 405, '2026-11-01');
    const body = (await record('Deadlift', 415, '2026-11-01')).json();
    const dl = body.lifts.find((l: Any) => l.exercise.name === 'Deadlift');
    expect(dl.history).toHaveLength(1);
    expect(Math.round(dl.best.weight_kg * 1000)).toBe(Math.round(lbToKg(415) * 1000));
  });

  it('keeps the heaviest as best, not the most recent', async () => {
    await record('Deadlift', 405, '2026-09-01');
    const body = (await record('Deadlift', 385, '2026-11-01')).json();
    const dl = body.lifts.find((l: Any) => l.exercise.name === 'Deadlift');
    expect(Math.round(dl.best.weight_kg * 1000)).toBe(Math.round(lbToKg(405) * 1000));
    expect(dl.best.tested_on).toBe('2026-09-01');
    expect(dl.latest.tested_on).toBe('2026-11-01');
  });

  it('orders history newest first', async () => {
    await record('Back Squat', 315, '2026-08-01');
    await record('Back Squat', 335, '2026-09-01');
    const body = (await record('Back Squat', 345, '2026-10-01')).json();
    const sq = body.lifts.find((l: Any) => l.exercise.name === 'Back Squat');
    expect(sq.history.map((h: Any) => h.tested_on)).toEqual([
      '2026-10-01',
      '2026-09-01',
      '2026-08-01',
    ]);
  });

  it('deletes one entry and leaves the rest', async () => {
    await record('Bench Press', 225, '2026-08-01');
    const body = (await record('Bench Press', 245, '2026-09-01')).json();
    const bp = body.lifts.find((l: Any) => l.exercise.name === 'Bench Press');
    const newest = bp.history[0];

    const after = (
      await app.inject({ method: 'DELETE', url: `/api/one-rep-max/${newest.id}` })
    ).json();
    const left = after.lifts.find((l: Any) => l.exercise.name === 'Bench Press');
    expect(left.history).toHaveLength(1);
    expect(Math.round(left.best.weight_kg * 1000)).toBe(Math.round(lbToKg(225) * 1000));
  });

  it('404s deleting a max that is not there', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/one-rep-max/999' });
    expect(res.statusCode).toBe(404);
  });
});

describe('correcting a max', () => {
  const patch = (id: number, payload: object) =>
    app.inject({ method: 'PATCH', url: `/api/one-rep-max/${id}`, payload });
  const lift = (body: Any, name: string) => body.lifts.find((l: Any) => l.exercise.name === name);

  it('changes the weight and date of one entry', async () => {
    const id = lift((await record('Bench Press', 215, '2026-10-01')).json(), 'Bench Press').best.id;
    const res = await patch(id, { tested_on: '2026-10-03', weight_kg: lbToKg(225) });
    expect(res.statusCode).toBe(200);
    const bp = lift(res.json(), 'Bench Press');
    expect(bp.history).toHaveLength(1);
    expect(bp.best.tested_on).toBe('2026-10-03');
    // Fixing a typo upwards is still how the milestone was reached, so it is announced.
    expect(ids(res.json().unlocked)).toContain('bench-225');
  });

  it('refuses to move a max onto a day that lift already has one', async () => {
    await record('Deadlift', 405, '2026-10-01');
    const body = (await record('Deadlift', 415, '2026-10-08')).json();
    const res = await patch(lift(body, 'Deadlift').history[0].id, {
      tested_on: '2026-10-01',
      weight_kg: lbToKg(415),
    });
    expect(res.statusCode).toBe(409);
  });

  it('404s correcting a max that is not there', async () => {
    const res = await patch(999, { tested_on: '2026-10-01', weight_kg: 100 });
    expect(res.statusCode).toBe(404);
  });
});

describe('clubs', () => {
  const clubs = (body: Any) =>
    body.milestones.filter((m: Any) => m.milestone.kind === 'total').map((m: Any) => m.milestone.id);

  it('shows the clubs up to 1,000 and keeps the bigger ones out of the count', async () => {
    const body = (await app.inject({ method: 'GET', url: '/api/one-rep-max' })).json();
    expect(clubs(body)).toEqual(['total-600', 'total-800', 'total-1000']);
    expect(body.milestones).toHaveLength(14);
  });

  it('reveals the 1,100 lb club once the 1,000 is in', async () => {
    await record('Back Squat', 405, '2026-10-01');
    await record('Deadlift', 455, '2026-10-01');
    const body = (await record('Bench Press', 140, '2026-10-01')).json();
    expect(clubs(body)).toEqual(['total-600', 'total-800', 'total-1000', 'total-1100']);
    // Revealing a goal is not unlocking it.
    expect(ids(body.unlocked)).not.toContain('total-1100');
    expect(ids(body.unlocked)).toEqual(expect.arrayContaining(['total-600', 'total-800', 'total-1000']));
  });

  it('keeps going every 100 lb, showing the ones passed and the next', async () => {
    await record('Back Squat', 500, '2026-10-01');
    await record('Deadlift', 600, '2026-10-01');
    const body = (await record('Bench Press', 250, '2026-10-02')).json(); // 1,350
    expect(clubs(body)).toEqual([
      'total-600', 'total-800', 'total-1000', 'total-1100', 'total-1200', 'total-1300', 'total-1400',
    ]);
    expect(ids(body.unlocked)).toEqual(expect.arrayContaining(['total-1100', 'total-1200', 'total-1300']));
    expect(ids(body.unlocked)).not.toContain('total-1400');
    const next = body.milestones.find((m: Any) => m.milestone.id === 'total-1400');
    expect(next.milestone.label).toBe('1,400 lb club');
    expect(next.remaining_lb).toBe(50);
    const passed = body.milestones.find((m: Any) => m.milestone.id === 'total-1300');
    expect(passed.achieved_on).toBe('2026-10-02');
  });
});

describe('achievement dates', () => {
  const find = (body: Any, id: string) => body.milestones.find((m: Any) => m.milestone.id === id);

  it('dates a lift milestone by the first max that cleared it', async () => {
    await record('Bench Press', 225, '2026-09-01');
    const body = (await record('Bench Press', 245, '2026-10-01')).json();
    expect(find(body, 'bench-225').achieved_on).toBe('2026-09-01');
    expect(find(body, 'bench-315').achieved_on).toBeNull();
  });

  it('dates a total by the day its third lift went in', async () => {
    await record('Back Squat', 405, '2026-09-01');
    await record('Deadlift', 500, '2026-09-05');
    const body = (await record('Bench Press', 135, '2026-09-20')).json();
    expect(find(body, 'total-1000').achieved_on).toBe('2026-09-20');
  });
});

describe('milestones', () => {
  it('unlocks a plate milestone the moment it is cleared', async () => {
    const under = (await record('Bench Press', 224, '2026-10-01')).json();
    expect(ids(under.unlocked)).not.toContain('bench-225');

    const over = (await record('Bench Press', 225, '2026-10-02')).json();
    expect(ids(over.unlocked)).toContain('bench-225');
  });

  it('reports a milestone only on the save that unlocks it', async () => {
    await record('Bench Press', 225, '2026-10-01');
    const again = (await record('Bench Press', 230, '2026-10-02')).json();
    expect(ids(again.unlocked)).not.toContain('bench-225');
  });

  /**
   * The headline feature. Three lifts that add up to exactly 1,000 lb must unlock the
   * club, and it has to survive the round trip through kg storage — each max is rounded
   * to the milligram on the way in, so a naive kg comparison lands just under.
   */
  it('unlocks the 1,000 lb club on a total of exactly 1,000', async () => {
    await record('Back Squat', 405, '2026-10-01');
    await record('Deadlift', 455, '2026-10-01');
    const body = (await record('Bench Press', 140, '2026-10-01')).json();

    expect(ids(body.unlocked)).toContain('total-1000');
    const club = body.milestones.find((m: Any) => m.milestone.id === 'total-1000');
    expect(club.achieved).toBe(true);
    expect(club.remaining_lb).toBe(0);
  });

  it('does not award the club to two big lifts and a blank', async () => {
    await record('Back Squat', 500, '2026-10-01');
    const body = (await record('Deadlift', 600, '2026-10-01')).json();
    expect(ids(body.unlocked)).not.toContain('total-1000');

    // 1,100 lb of squat and deadlift, and still not a total: the bench is missing, and
    // that is what the UI should say rather than a pounds-to-go figure of zero.
    const club = body.milestones.find((m: Any) => m.milestone.id === 'total-1000');
    expect(club.achieved).toBe(false);
    expect(club.missing_lifts).toEqual(['Bench Press']);
  });

  it('awards the club as soon as the missing lift is filled in', async () => {
    await record('Back Squat', 500, '2026-10-01');
    await record('Deadlift', 600, '2026-10-01');
    const body = (await record('Bench Press', 135, '2026-10-02')).json();
    expect(ids(body.unlocked)).toContain('total-1000');
  });

  it('keeps a milestone after a later, lighter attempt', async () => {
    await record('Deadlift', 405, '2026-09-01');
    const body = (await record('Deadlift', 350, '2026-11-01')).json();
    const four = body.milestones.find((m: Any) => m.milestone.id === 'deadlift-405');
    expect(four.achieved).toBe(true);
    // ...and it is not re-announced, because it was never lost.
    expect(ids(body.unlocked)).not.toContain('deadlift-405');
  });

  it('can unlock a lift milestone and the club in one save', async () => {
    await record('Back Squat', 405, '2026-10-01');
    await record('Bench Press', 300, '2026-10-01');
    const body = (await record('Deadlift', 495, '2026-10-01')).json();
    expect(ids(body.unlocked)).toContain('deadlift-495');
    expect(ids(body.unlocked)).toContain('total-1000');
  });

  it('counts remaining pounds to the next one', async () => {
    const body = (await record('Bench Press', 200, '2026-10-01')).json();
    const two = body.milestones.find((m: Any) => m.milestone.id === 'bench-225');
    expect(two.achieved).toBe(false);
    expect(two.remaining_lb).toBe(25);
  });

  it('drops a milestone when the max behind it is deleted', async () => {
    const body = (await record('Deadlift', 405, '2026-10-01')).json();
    const dl = body.lifts.find((l: Any) => l.exercise.name === 'Deadlift');

    const after = (
      await app.inject({ method: 'DELETE', url: `/api/one-rep-max/${dl.best.id}` })
    ).json();
    const four = after.milestones.find((m: Any) => m.milestone.id === 'deadlift-405');
    expect(four.achieved).toBe(false);
  });
});

describe('milestone maths', () => {
  it('totals only the powerlifting three', () => {
    const best = {
      'Back Squat': lbToKg(400),
      'Bench Press': lbToKg(300),
      Deadlift: lbToKg(500),
      'Overhead Press': lbToKg(200),
    };
    // 1200 lb, with the press deliberately left out.
    expect(Math.round(totalKg(best) * 2.20462262)).toBe(1200);
  });

  it('picks the closest unachieved milestone as the next one', () => {
    const statuses = milestoneStatus({ 'Bench Press': lbToKg(220) });
    expect(nextMilestone(statuses)?.milestone.id).toBe('bench-225');
  });

  it('always has a next club once every fixed milestone is done', () => {
    const statuses = milestoneStatus({
      'Back Squat': lbToKg(600),
      'Bench Press': lbToKg(400),
      Deadlift: lbToKg(700),
      'Overhead Press': lbToKg(250),
    });
    expect(nextMilestone(statuses)?.milestone.id).toBe('total-1800');
  });
});

describe('lifetime volume', () => {
  const day = (performed_on: string, lb: number) => ({ performed_on, volume_kg: lbToKg(lb) });

  it('starts chasing 500,000 lb', () => {
    const g = volumeGoal([]);
    expect(g).toMatchObject({ current_lb: 0, passed: 0, next_lb: 500_000, last_on: null });
  });

  it('moves the goal up 500,000 at a time and never runs out', () => {
    const g = volumeGoal([day('2026-01-01', 300_000), day('2026-02-01', 300_000)]);
    expect(g).toMatchObject({ passed: 1, last_lb: 500_000, next_lb: 1_000_000 });
    expect(g.last_on).toBe('2026-02-01');
    expect(g.remaining_lb).toBeCloseTo(400_000, -1);

    const far = volumeGoal([day('2026-01-01', 12_345_678)]);
    expect(far.next_lb).toBe(12_500_000);
    expect(far.passed).toBe(24);
  });

  it('dates the step by the day that crossed it, whatever order days arrive in', () => {
    const g = volumeGoal([day('2026-03-01', 200_000), day('2026-01-01', 450_000)]);
    expect(g.last_on).toBe('2026-03-01');
  });

  it('counts working sets from logged workouts, not warm-ups', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/exercises?q=Deadlift' });
    const dl = res.json().find((e: Any) => e.name === 'Deadlift');
    await app.inject({
      method: 'POST',
      url: '/api/workouts',
      payload: {
        performed_on: '2026-10-01',
        sets: [
          { exercise_id: dl.id, position: 0, reps: 5, weight_kg: lbToKg(135), is_warmup: 1 },
          { exercise_id: dl.id, position: 1, reps: 5, weight_kg: lbToKg(315), is_warmup: 0 },
        ],
      },
    });
    const body = (await app.inject({ method: 'GET', url: '/api/one-rep-max' })).json();
    expect(body.volume.current_lb).toBeCloseTo(1575, 0);
    expect(body.volume.next_lb).toBe(500_000);
  });
});
