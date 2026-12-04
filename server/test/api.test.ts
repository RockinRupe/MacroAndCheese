import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';

let app: FastifyInstance & { db: Db };

beforeEach(async () => {
  // Fresh in-memory database per test: no shared state, no fixture cleanup.
  app = await buildApp({ db: openDb(':memory:'), serveWeb: false });
});

afterEach(async () => {
  await app.close();
  app.db.close();
});

describe('health', () => {
  it('reports applied migrations', async () => {
    const res = await app.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, db: 5 });
  });
});

describe('settings', () => {
  it('defaults to imperial', async () => {
    const res = await app.inject({ url: '/api/settings' });
    expect(res.json()).toEqual({ units: 'imperial', week_starts_on: 'sunday' });
  });

  it('patches one key without disturbing the other', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { units: 'metric' },
    });
    expect(res.json()).toEqual({ units: 'metric', week_starts_on: 'sunday' });
  });

  it('rejects an unknown unit system', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { units: 'furlongs' },
    });
    expect(res.statusCode).toBe(400);
  });
});
