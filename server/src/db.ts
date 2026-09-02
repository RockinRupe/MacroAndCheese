import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = resolve(here, '../migrations');

export const DB_PATH =
  process.env.MAC_DB_PATH ?? resolve(here, '../../data/macro-and-cheese.db');

/**
 * Every `node:sqlite` call in the app lives in this file.
 *
 * The built-in driver is still flagged experimental, so the surface is deliberately kept
 * to a handful of helpers: if the API shifts (or we move to better-sqlite3 for prebuilt
 * binaries), only this module changes. The database file itself is ordinary SQLite and
 * is unaffected either way.
 */

export interface Db {
  all<T = Row>(sql: string, params?: Params): T[];
  get<T = Row>(sql: string, params?: Params): T | undefined;
  run(sql: string, params?: Params): { changes: number; lastInsertRowid: number };
  exec(sql: string): void;
  tx<T>(fn: () => T): T;
  close(): void;
  raw: DatabaseSync;
}

export type Row = Record<string, unknown>;
export type Params = Record<string, SqlValue> | SqlValue[];
export type SqlValue = string | number | bigint | null | Uint8Array;

/**
 * node:sqlite binds named parameters WITHOUT the `$` prefix in the keys, and rejects any
 * key the statement does not use. Callers pass plain objects; we adapt here.
 */
function bind(stmt: ReturnType<DatabaseSync['prepare']>, params?: Params) {
  if (params === undefined) return [] as SqlValue[];
  if (Array.isArray(params)) return params;
  return [params as unknown as SqlValue];
}

export function openDb(path: string = DB_PATH): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });

  const raw = new DatabaseSync(path);
  // WAL keeps reads from blocking on writes; FKs are off by default in SQLite and the
  // cascade deletes on recipe_items / workout_sets depend on them.
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA foreign_keys = ON');
  raw.exec('PRAGMA busy_timeout = 5000');

  const db: Db = {
    all<T = Row>(sql: string, params?: Params): T[] {
      const stmt = raw.prepare(sql);
      return stmt.all(...bind(stmt, params)) as T[];
    },
    get<T = Row>(sql: string, params?: Params): T | undefined {
      const stmt = raw.prepare(sql);
      return stmt.get(...bind(stmt, params)) as T | undefined;
    },
    run(sql: string, params?: Params) {
      const stmt = raw.prepare(sql);
      const r = stmt.run(...bind(stmt, params));
      return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
    },
    exec(sql: string) {
      raw.exec(sql);
    },
    tx<T>(fn: () => T): T {
      raw.exec('BEGIN');
      try {
        const result = fn();
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
    close() {
      raw.close();
    },
    raw,
  };

  migrate(db);
  return db;
}

/**
 * Numbered .sql files applied once each, tracked in `schema_migrations`. Idempotent:
 * starting the server twice applies nothing the second time.
 */
export function migrate(db: Db): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name       TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  const applied = new Set(
    db.all<{ name: string }>('SELECT name FROM schema_migrations').map((r) => r.name),
  );

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    db.tx(() => {
      db.exec(sql);
      db.run('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    });
    ran.push(file);
  }
  return ran;
}
