import { buildApp } from './app.js';
import { DB_PATH } from './db.js';
import { makeBackup } from './routes/export.js';

const PORT = Number(process.env.PORT ?? 5175);
// 0.0.0.0 so the Tailscale interface is reachable from the phone, not just localhost.
const HOST = process.env.HOST ?? '0.0.0.0';

const app = await buildApp({ logger: true });

try {
  await app.listen({ port: PORT, host: HOST });
  app.log.info(`database: ${DB_PATH}`);
  app.log.info(`node ${process.version}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

/**
 * Daily backup while the server is up. Deliberately a plain interval rather than a cron
 * dependency: this machine is a desktop that sleeps, so "every 24h of uptime, and once at
 * startup" is both simpler and more likely to actually fire than a fixed 3am schedule.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
try {
  app.log.info(`backup: ${makeBackup(app.db)}`);
} catch (err) {
  app.log.warn({ err }, 'startup backup failed');
}
const backupTimer = setInterval(() => {
  try {
    app.log.info(`backup: ${makeBackup(app.db)}`);
  } catch (err) {
    app.log.warn({ err }, 'scheduled backup failed');
  }
}, DAY_MS);
backupTimer.unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    app.db.close();
    process.exit(0);
  });
}
