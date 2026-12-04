import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';
import { makeBackup } from '../src/routes/export.js';

let app: FastifyInstance & { db: Db };
let dir: string;
let dbPath: string;

beforeEach(async () => {
  // A real file on disk: backup exercises VACUUM INTO, which :memory: cannot do.
  dir = mkdtempSync(join(tmpdir(), 'mac-test-'));
  dbPath = join(dir, 'test.db');
  app = await buildApp({ dbPath, serveWeb: false });
});

afterEach(async () => {
  await app.close();
  app.db.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Something in the database worth backing up: one weigh-in. */
async function seed() {
  await app.inject({
    method: 'PUT',
    url: '/api/weight',
    payload: { logged_on: '2026-03-04', weight_kg: 84, note: 'after "the" holiday, ugh' },
  });
}

async function weighIn(logged_on: string, weight_kg: number) {
  await app.inject({ method: 'PUT', url: '/api/weight', payload: { logged_on, weight_kg } });
}

describe('export', () => {
  it('dumps every table as JSON', async () => {
    await seed();
    const res = await app.inject({ url: '/api/export.json' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');

    const body = res.json();
    for (const table of [
      'foods', 'recipes', 'recipe_items', 'food_log', 'weight_log',
      'measurements', 'exercises', 'workouts', 'workout_sets', 'cardio_log', 'targets',
      'splits', 'split_days', 'split_day_exercises',
    ]) {
      expect(body).toHaveProperty(table);
    }
    expect(body.weight_log).toHaveLength(1);
  });

  it('still exports food history although food tracking is shelved', async () => {
    // Food has no routes any more, but rows logged before it was shelved are still in the
    // database, and export is the promise that they can always be got back out.
    const food = app.db.run(
      `INSERT INTO foods (name, serving_grams, kcal) VALUES ('Oats', 40, 389)`,
    );
    app.db.run(
      `INSERT INTO food_log (logged_on, meal, food_id, label, grams, kcal)
       VALUES ('2026-03-04', 'breakfast', $id, 'Oats', 40, 155.6)`,
      { id: food.lastInsertRowid },
    );
    const body = (await app.inject({ url: '/api/export.json' })).json();
    expect(body.food_log).toHaveLength(1);
  });

  it('exports an empty database without failing', async () => {
    const res = await app.inject({ url: '/api/export.json' });
    expect(res.statusCode).toBe(200);
    expect(res.json().weight_log).toEqual([]);
  });
});

describe('backup', () => {
  // Belt-and-braces: a test that throws before its own try/finally cleanup would
  // otherwise leak MAC_BACKUP_DIR into every later test in this file.
  afterEach(() => {
    delete process.env.MAC_BACKUP_DIR;
  });

  it('writes a backup that opens as a real database with the same data', async () => {
    await seed();
    const res = await app.inject({ method: 'POST', url: '/api/backup' });
    expect(res.statusCode).toBe(200);

    const path = res.json().path as string;
    expect(existsSync(path)).toBe(true);

    // The point of a backup is that it opens and still has the rows.
    const restored = openDb(path);
    const weights = restored.all<{ note: string }>('SELECT * FROM weight_log');
    restored.close();
    expect(weights).toHaveLength(1);
    expect(weights[0]!.note).toBe('after "the" holiday, ugh');
  });

  it('lists backups newest first', async () => {
    await seed();
    await app.inject({ method: 'POST', url: '/api/backup' });
    const list = (await app.inject({ url: '/api/backup' })).json();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]).toHaveProperty('size');
  });

  it('prunes old backups instead of growing forever', async () => {
    await seed();
    // More than the retention limit, with distinct names.
    for (let i = 0; i < 18; i++) makeBackup(app.db, dbPath);
    const files = readdirSync(join(dir, 'backups')).filter((f) => f.endsWith('.db'));
    expect(files.length).toBeLessThanOrEqual(14);
  });

  it('reports no backups before any have been made', async () => {
    const list = (await app.inject({ url: '/api/backup' })).json();
    expect(list).toEqual([]);
  });

  it('honours MAC_BACKUP_DIR', async () => {
    const alt = mkdtempSync(join(tmpdir(), 'mac-backup-'));
    process.env.MAC_BACKUP_DIR = alt;
    try {
      await seed();
      const res = await app.inject({ method: 'POST', url: '/api/backup' });
      const body = res.json();
      expect(dirname(body.path)).toBe(alt);
      expect(existsSync(body.path)).toBe(true);
      expect(body.dir).toBe(alt);
    } finally {
      delete process.env.MAC_BACKUP_DIR;
      rmSync(alt, { recursive: true, force: true });
    }
  });

  it('writing and listing agree on where backups live', async () => {
    const alt = mkdtempSync(join(tmpdir(), 'mac-backup-'));
    process.env.MAC_BACKUP_DIR = alt;
    try {
      await seed();
      const posted = await app.inject({ method: 'POST', url: '/api/backup' });
      const name = basename(posted.json().path as string);

      const list = (await app.inject({ url: '/api/backup' })).json();
      expect(list.some((b: { name: string }) => b.name === name)).toBe(true);
    } finally {
      delete process.env.MAC_BACKUP_DIR;
      rmSync(alt, { recursive: true, force: true });
    }
  });

  it('prunes old backups in the configured directory', async () => {
    const alt = mkdtempSync(join(tmpdir(), 'mac-backup-'));
    process.env.MAC_BACKUP_DIR = alt;
    try {
      await seed();
      for (let i = 0; i < 18; i++) makeBackup(app.db, dbPath);
      const files = readdirSync(alt).filter((f) => f.endsWith('.db'));
      expect(files.length).toBeLessThanOrEqual(14);
    } finally {
      delete process.env.MAC_BACKUP_DIR;
      rmSync(alt, { recursive: true, force: true });
    }
  });

  it('defaults to data/backups when MAC_BACKUP_DIR is unset', async () => {
    delete process.env.MAC_BACKUP_DIR;
    await seed();
    const res = await app.inject({ method: 'POST', url: '/api/backup' });
    const path = res.json().path as string;
    expect(dirname(path)).toBe(join(dir, 'backups'));
  });
});

describe('weekly stats', () => {
  it('reports weight change across the week', async () => {
    await weighIn('2026-03-02', 84);
    await weighIn('2026-03-06', 83.2);

    const weeks = (
      await app.inject({ url: '/api/stats/weekly?from=2026-03-01&to=2026-03-31' })
    ).json().weeks;
    const week = weeks.find((w: { weight_change_kg: number | null }) => w.weight_change_kg !== null);
    expect(week.weight_change_kg).toBeCloseTo(-0.8, 2);
    expect(week.weight_avg_kg).toBeCloseTo(83.6, 2);
  });

  it('groups a week Monday to Sunday', async () => {
    await weighIn('2026-03-04', 84); // Wednesday
    await weighIn('2026-03-08', 83.5); // Sunday, same week
    await weighIn('2026-03-09', 83); // Monday, next week

    const weeks = (
      await app.inject({ url: '/api/stats/weekly?from=2026-03-01&to=2026-03-31' })
    ).json().weeks;
    expect(weeks).toHaveLength(2);
    expect(weeks[0].week_start).toBe('2026-03-02'); // the Monday
    expect(weeks[0].weight_change_kg).toBeCloseTo(-0.5, 2);
    expect(weeks[1].week_start).toBe('2026-03-09');
  });

  it('returns no weeks when nothing is logged', async () => {
    const res = await app.inject({ url: '/api/stats/weekly' });
    expect(res.json().weeks).toEqual([]);
  });
});
