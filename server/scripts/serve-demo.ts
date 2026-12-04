/**
 * Serves the app on the demo database from seed-demo.ts, on its own port, so it can run
 * beside a real install without touching it.
 *
 * The environment is set before the server is imported because db.ts reads MAC_DB_PATH
 * when it loads. Backups get their own folder too: by default they sit next to the
 * database, which here would mean the real data/backups, and pruning to 14 would let
 * demo backups push real ones out.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = resolve(dirname(fileURLToPath(import.meta.url)), '../../data');
process.env.MAC_DB_PATH ??= resolve(data, 'demo.db');
process.env.MAC_BACKUP_DIR ??= resolve(data, 'demo-backups');
process.env.PORT ??= '5176';

if (!existsSync(process.env.MAC_DB_PATH)) {
  console.error('No demo database yet. Run `npm run demo:seed` first.');
  process.exit(1);
}

await import('../src/index.js');
