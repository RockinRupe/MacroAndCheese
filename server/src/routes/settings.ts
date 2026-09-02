import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { parse } from '../errors.js';
import { settingsPatchSchema, settingsSchema, type Settings } from '../shared.js';

export function readSettings(db: Db): Settings {
  const rows = db.all<{ key: string; value: string }>('SELECT key, value FROM settings');
  const raw = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  // Parsed through the schema so a hand-edited DB row can't produce an invalid unit
  // system — and so secrets held in this table (the USDA key) are stripped from responses.
  return settingsSchema.parse(raw);
}

function setSetting(db: Db, key: string, value: string) {
  db.run(
    `INSERT INTO settings (key, value) VALUES ($key, $value)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    { key, value },
  );
}

export function settingsRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/settings', async () => readSettings(db));

  app.patch('/api/settings', async (req) => {
    const patch = parse(settingsPatchSchema, req.body);
    db.tx(() => {
      for (const [key, value] of Object.entries(patch)) setSetting(db, key, String(value));
    });
    return readSettings(db);
  });

  /**
   * The USDA key is write-only over the API: it goes in, but is never echoed back, so a
   * screenshot of the settings screen cannot leak it. The UI shows only whether one is set.
   */
  app.put('/api/settings/usda-key', async (req) => {
    const { key } = req.body as { key?: string };
    const trimmed = (key ?? '').trim();
    if (trimmed) {
      setSetting(db, 'usda_api_key', trimmed);
    } else {
      db.run('DELETE FROM settings WHERE key = ?', ['usda_api_key']);
    }
    return { configured: trimmed.length > 0 };
  });
}
