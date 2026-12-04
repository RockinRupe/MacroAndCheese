import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, DB_PATH, type Db } from './db.js';
import { sendError } from './errors.js';
import { foodRoutes } from './routes/foods.js';
import { logRoutes } from './routes/log.js';
import { recipeRoutes } from './routes/recipes.js';
import { bodyRoutes } from './routes/body.js';
import { trainingRoutes } from './routes/training.js';
import { splitRoutes } from './routes/splits.js';
import { strengthRoutes } from './routes/strength.js';
import { statsRoutes } from './routes/stats.js';
import { exportRoutes, makeBackup } from './routes/export.js';
import { targetRoutes } from './routes/targets.js';
import { settingsRoutes } from './routes/settings.js';

const here = dirname(fileURLToPath(import.meta.url));
const WEB_DIST = resolve(here, '../../web/dist');

export interface BuildOptions {
  dbPath?: string;
  db?: Db;
  logger?: boolean;
  /** Serve the built PWA from the same origin. Off in tests. */
  serveWeb?: boolean;
}

export async function buildApp(opts: BuildOptions = {}): Promise<
  FastifyInstance & { db: Db }
> {
  const db = opts.db ?? openDb(opts.dbPath);
  const app = Fastify({ logger: opts.logger ?? false }) as unknown as FastifyInstance & {
    db: Db;
  };
  app.db = db;

  app.setErrorHandler((err, _req, reply) => sendError(reply, err));

  app.get('/api/health', async () => ({
    ok: true,
    db: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM schema_migrations')?.n ?? 0,
    time: new Date().toISOString(),
  }));

  foodRoutes(app, db);
  logRoutes(app, db);
  recipeRoutes(app, db);
  bodyRoutes(app, db);
  trainingRoutes(app, db);
  splitRoutes(app, db);
  strengthRoutes(app, db);
  statsRoutes(app, db);
  exportRoutes(app, db, opts.dbPath ?? DB_PATH);
  targetRoutes(app, db);
  settingsRoutes(app, db);

  if (opts.serveWeb !== false && existsSync(WEB_DIST)) {
    const fastifyStatic = (await import('@fastify/static')).default;
    await app.register(fastifyStatic, { root: WEB_DIST });
    // SPA fallback: any non-/api path renders the app shell so deep links survive a reload.
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.status(404).send({ error: 'not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
