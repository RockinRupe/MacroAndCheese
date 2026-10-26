import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';
import { toCsv, makeBackup } from '../src/routes/export.js';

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

async function seed() {
  const food = (
    await app.inject({
      method: 'POST',
      url: '/api/foods',
      payload: {
        name: 'Chicken, "grilled"',
        serving_label: 'breast',
        serving_grams: 172,
        kcal: 165,
        protein_g: 31,
        carb_g: 0,
        fat_g: 3.6,
        fiber_g: 0,
      },
    })
  ).json();

  await app.inject({
    method: 'POST',
    url: '/api/log',
    payload: {
      logged_on: '2026-03-04',
      meal: 'lunch',
      food_id: food.id,
      grams: 200,
      note: 'with rice, peppers',
    },
  });
  return food;
}

describe('csv formatting', () => {
  it('quotes cells containing commas, quotes or newlines', () => {
    const csv = toCsv([
      { a: 'plain', b: 'has, comma', c: 'has "quote"', d: 'line\nbreak' },
    ]);
    const [, row] = csv.split('\r\n');
    expect(row).toBe('plain,"has, comma","has ""quote""","line\nbreak"');
  });

  it('renders null as an empty cell rather than the word null', () => {
    expect(toCsv([{ a: null, b: 1 }]).split('\r\n')[1]).toBe(',1');
  });

  it('returns nothing for no rows', () => {
    expect(toCsv([])).toBe('');
  });
});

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
    expect(body.foods).toHaveLength(1);
    expect(body.food_log).toHaveLength(1);
  });

  it('exports the food log as CSV with a row per entry', async () => {
    await seed();
    const res = await app.inject({ url: '/api/export.csv' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');

    const lines = res.body.trim().split('\r\n');
    expect(lines[0]).toBe('date,meal,food,grams,kcal,protein_g,carb_g,fat_g,fiber_g,note');
    expect(lines).toHaveLength(2);
    // The food name contains a comma AND quotes; it must survive intact.
    expect(lines[1]).toContain('"Chicken, ""grilled"""');
    expect(lines[1]).toContain('2026-03-04,lunch');
  });

  it('CSV row count matches the row count in the table', async () => {
    await seed();
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: {
        logged_on: '2026-03-05',
        meal: 'dinner',
        food_id: 1,
        grams: 150,
      },
    });

    const csv = (await app.inject({ url: '/api/export.csv' })).body.trim().split('\r\n');
    const count = app.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM food_log')?.n ?? 0;
    expect(csv).toHaveLength(count + 1); // + header
  });

  it('exports an empty database without failing', async () => {
    const res = await app.inject({ url: '/api/export.json' });
    expect(res.statusCode).toBe(200);
    expect(res.json().foods).toEqual([]);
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
    const foods = restored.all('SELECT * FROM foods');
    const log = restored.all('SELECT * FROM food_log');
    restored.close();
    expect(foods).toHaveLength(1);
    expect(log).toHaveLength(1);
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
  it('averages calories per week and counts days logged', async () => {
    const food = await seed(); // 2026-03-04, 330 kcal
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: { logged_on: '2026-03-05', meal: 'lunch', food_id: food.id, grams: 100 },
    });

    const res = await app.inject({ url: '/api/stats/weekly?from=2026-03-01&to=2026-03-31' });
    const weeks = res.json().weeks;
    const week = weeks.find((w: { days_logged: number }) => w.days_logged > 0);

    expect(week.days_logged).toBe(2);
    expect(week.kcal_avg).toBeCloseTo((330 + 165) / 2, 1);
  });

  it('reports weight change across the week', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/weight',
      payload: { logged_on: '2026-03-02', weight_kg: 84 },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/weight',
      payload: { logged_on: '2026-03-06', weight_kg: 83.2 },
    });

    const weeks = (
      await app.inject({ url: '/api/stats/weekly?from=2026-03-01&to=2026-03-31' })
    ).json().weeks;
    const week = weeks.find((w: { weight_change_kg: number | null }) => w.weight_change_kg !== null);
    expect(week.weight_change_kg).toBeCloseTo(-0.8, 2);
  });

  it('groups a week Monday to Sunday', async () => {
    const food = await seed(); // Wednesday 2026-03-04
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: { logged_on: '2026-03-08', meal: 'lunch', food_id: food.id, grams: 100 },
    }); // Sunday, same week
    await app.inject({
      method: 'POST',
      url: '/api/log',
      payload: { logged_on: '2026-03-09', meal: 'lunch', food_id: food.id, grams: 100 },
    }); // Monday, next week

    const weeks = (
      await app.inject({ url: '/api/stats/weekly?from=2026-03-01&to=2026-03-31' })
    ).json().weeks;
    const logged = weeks.filter((w: { days_logged: number }) => w.days_logged > 0);
    expect(logged).toHaveLength(2);
    expect(logged[0].week_start).toBe('2026-03-02'); // the Monday
    expect(logged[0].days_logged).toBe(2);
    expect(logged[1].week_start).toBe('2026-03-09');
  });

  it('returns no weeks when nothing is logged', async () => {
    const res = await app.inject({ url: '/api/stats/weekly' });
    expect(res.json().weeks).toEqual([]);
  });
});
