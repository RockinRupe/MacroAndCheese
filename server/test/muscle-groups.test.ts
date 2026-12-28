import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { readFileSync } from 'node:fs';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';
import { muscleGroupSchema, type MuscleGroup } from '../src/shared.js';
import { EXERCISE_DEMOS } from '../../web/src/exerciseDemos.js';

let app: FastifyInstance & { db: Db };

beforeEach(async () => {
  app = await buildApp({ db: openDb(':memory:'), serveWeb: false });
});

afterEach(async () => {
  await app.close();
  app.db.close();
});

interface Listed {
  id: number;
  name: string;
  muscle_group: MuscleGroup | null;
}

const library = async () =>
  (await app.inject({ url: '/api/exercises' })).json() as Listed[];

/** Which folder each of the demos' muscles belongs to. */
const FOLDER: Record<string, MuscleGroup> = {
  Chest: 'chest',
  Lats: 'back',
  'Upper Back': 'back',
  'Lower Back': 'back',
  Traps: 'back',
  'Front Delts': 'shoulders',
  'Side Delts': 'shoulders',
  'Rear Delts': 'shoulders',
  Biceps: 'biceps',
  Triceps: 'triceps',
  Forearms: 'forearms',
  Quads: 'quads',
  Hamstrings: 'hamstrings',
  Glutes: 'glutes',
  Calves: 'calves',
  Tibialis: 'calves',
  Core: 'core',
  Obliques: 'core',
};

/** Filed by hand rather than from the hardest-working muscle. */
const BY_HAND: Record<string, MuscleGroup> = {
  // No demo to take it from.
  'Push Press': 'shoulders',
  'Glute Ham Raise': 'hamstrings',
  // Adductors first, which has no folder: the runner-up decides.
  'Dumbbell Sumo Squat': 'glutes',
  'Dumbbell Lateral Lunge': 'quads',
  'Dumbbell Cossack Squat': 'quads',
  // The whole body moves the weight, whichever muscle comes out on top.
  'Power Clean': 'full_body',
  'Dumbbell Thruster': 'full_body',
  'Single Arm Dumbbell Snatch': 'full_body',
  'Dumbbell Single Arm Clean and Press': 'full_body',
  'Dumbbell Turkish Get-Up': 'full_body',
  'Devil Press': 'full_body',
  'Man Maker': 'full_body',
};

describe('muscle groups', () => {
  it('files every built-in exercise by its hardest-working muscle', async () => {
    const lifts = await library();
    const wrong = lifts.filter(
      (e) =>
        e.muscle_group === null ||
        e.muscle_group !==
          (BY_HAND[e.name] ?? FOLDER[EXERCISE_DEMOS[e.name]?.muscles[0]?.name ?? '']),
    );
    expect(wrong).toEqual([]);
    expect(new Set(lifts.map((e) => e.muscle_group))).toEqual(
      new Set(muscleGroupSchema.options),
    );
  });

  it('files a lift that was typed in by hand in another case, and leaves the rest', () => {
    const sql = readFileSync(
      new URL('../migrations/009_muscle_groups.sql', import.meta.url),
      'utf8',
    );
    const db = openDb(':memory:');
    db.exec('ALTER TABLE exercises DROP COLUMN muscle_group');
    db.run("UPDATE exercises SET name = 'arnold press' WHERE name = 'Arnold Press'");
    db.run("INSERT INTO exercises (name) VALUES ('Sled Drag')");
    db.exec(sql);
    const groupOf = (name: string) =>
      db.get<Listed>('SELECT * FROM exercises WHERE name = ?', [name])?.muscle_group;
    expect(groupOf('arnold press')).toBe('shoulders');
    expect(groupOf('Sled Drag')).toBeNull();
    db.close();
  });

  it('leaves a new exercise unassigned until it is moved', async () => {
    const created = (
      await app.inject({ method: 'POST', url: '/api/exercises', payload: { name: 'Sled Drag' } })
    ).json() as Listed;
    expect(created.muscle_group).toBeNull();

    const move = (muscle_group: unknown, id = created.id) =>
      app.inject({ method: 'PATCH', url: `/api/exercises/${id}`, payload: { muscle_group } });

    expect((await move('quads')).json()).toMatchObject({ name: 'Sled Drag', muscle_group: 'quads' });
    expect((await library()).find((e) => e.id === created.id)?.muscle_group).toBe('quads');
    expect((await move(null)).json().muscle_group).toBeNull();
    expect((await move('legs')).statusCode).toBe(400);
    expect((await move('quads', 99999)).statusCode).toBe(404);
  });
});
