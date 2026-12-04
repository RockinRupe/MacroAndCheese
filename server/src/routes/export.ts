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

// The food tables are still listed although food tracking is shelved (see roadmap.md):
// their rows remain in the database, and an export that silently dropped them would be
// the one way to lose that history.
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
