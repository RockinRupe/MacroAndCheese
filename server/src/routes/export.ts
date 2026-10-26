import type { FastifyInstance } from 'fastify';
import { copyFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Db } from '../db.js';
import { DB_PATH } from '../db.js';
import { todayStr } from '../shared.js';

/**
 * Getting your data out is the point of self-hosting, so export covers every table and
 * takes no arguments you could get wrong. If this app is ever abandoned, these two
 * endpoints (plus the .db file itself) are what makes that survivable.
 */

const TABLES = [
  'foods',
  'recipes',
  'recipe_items',
  'food_log',
  'weight_log',
  'measurements',
  'exercises',
  'workouts',
  'workout_sets',
  'cardio_log',
  'splits',
  'split_days',
  'split_day_exercises',
  'targets',
] as const;

export function dumpAll(db: Db): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    out[table] = db.all(`SELECT * FROM ${table}`);
  }
  return out;
}

/** RFC 4180 quoting: wrap in quotes and double any quote inside. */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]!);
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvCell(row[h])).join(','));
  }
  // CRLF: Excel is the most likely destination for a CSV on Windows.
  return lines.join('\r\n');
}

/** The food log flattened into the one table a spreadsheet actually wants. */
export function foodLogRows(db: Db) {
  return db.all<Record<string, unknown>>(
    `SELECT l.logged_on AS date, l.meal, l.label AS food, l.grams,
            l.kcal, l.protein_g, l.carb_g, l.fat_g, l.fiber_g, l.note
       FROM food_log l
      ORDER BY l.logged_on ASC, l.id ASC`,
  );
}

const KEEP_BACKUPS = 14;

/**
 * Where snapshots go. Overridable so backups can live on a different physical drive from
 * the database — a backup on the same disk does not survive that disk failing.
 */
export function backupDir(dbPath: string = DB_PATH): string {
  return process.env.MAC_BACKUP_DIR?.trim() || join(dirname(dbPath), 'backups');
}

/**
 * Snapshot the database file.
 *
 * SQLite's own `VACUUM INTO` is used rather than copying the file: with WAL enabled, a
 * plain copy can catch the database mid-write and produce a backup that will not open.
 */
export function makeBackup(db: Db, dbPath: string = DB_PATH): string {
  const dir = backupDir(dbPath);
  mkdirSync(dir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const target = join(dir, `macro-and-cheese-${stamp}.db`);

  try {
    db.run(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  } catch {
    // In-memory databases (tests) cannot VACUUM INTO a path; fall back where possible.
    if (dbPath !== ':memory:') copyFileSync(dbPath, target);
  }

  // Keep the most recent few so backups do not grow without bound.
  const existing = readdirSync(dir)
    .filter((f) => f.endsWith('.db'))
    .map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const old of existing.slice(KEEP_BACKUPS)) {
    unlinkSync(join(dir, old.f));
  }

  return target;
}

export function exportRoutes(app: FastifyInstance, db: Db, dbPath: string = DB_PATH) {
  app.get('/api/export.json', async (_req, reply) => {
    reply.header(
      'content-disposition',
      `attachment; filename="macro-and-cheese-${todayStr()}.json"`,
    );
    return { exported_at: new Date().toISOString(), ...dumpAll(db) };
  });

  app.get('/api/export.csv', async (_req, reply) => {
    reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="food-log-${todayStr()}.csv"`,
      );
    return toCsv(foodLogRows(db));
  });

  app.post('/api/backup', async () => {
    const path = makeBackup(db, dbPath);
    return { ok: true, path, dir: backupDir(dbPath) };
  });

  app.get('/api/backup', async () => {
    const dir = backupDir(dbPath);
    try {
      return readdirSync(dir)
        .filter((f) => f.endsWith('.db'))
        .map((f) => {
          const s = statSync(join(dir, f));
          return { name: f, size: s.size, created: new Date(s.mtimeMs).toISOString() };
        })
        .sort((a, b) => b.created.localeCompare(a.created));
    } catch {
      return [];
    }
  });
}
