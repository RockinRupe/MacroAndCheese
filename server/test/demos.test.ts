import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/db.js';
import { demoFor, EXERCISE_DEMOS } from '../../web/src/exerciseDemos.js';
import { MOVEMENTS } from '../../web/src/movements.js';

const files = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../web/public/exercise-demos',
);

/** The JSON header at the front of a clip, which names every other file it needs. */
function clipHeader(path: string) {
  const bytes = readFileSync(path);
  expect(bytes.toString('latin1', 0, 4)).toBe('TTF1');
  return JSON.parse(bytes.toString('utf8', 8, bytes.readUInt32LE(4))) as {
    rig: string;
    prop?: string;
    stationary?: string;
    pieces?: [string, ...number[]][];
    rigid?: string[];
    counts: number[];
    paths: Record<string, string>;
    offsets?: string[];
    timings?: Record<string, string>;
  };
}

describe('find by movement', () => {
  it('has every lift with a demo in exactly one movement', () => {
    const placed = MOVEMENTS.flatMap((m) => m.lifts);
    expect([...placed].sort()).toEqual(Object.keys(EXERCISE_DEMOS).sort());
  });

  // `npm --prefix web run previews` makes the missing ones.
  it('has a preview and its length for every demo', () => {
    const seconds = JSON.parse(
      readFileSync(resolve(files, '../../src/previewSeconds.json'), 'utf8'),
    ) as Record<string, number>;
    const clips = Object.values(EXERCISE_DEMOS).map((d) => d.clip);
    expect(
      clips.filter((c) => !seconds[c] || !existsSync(resolve(files, `previews/${c}.webp`))),
    ).toEqual([]);
  });
});

describe('3D exercise demos', () => {
  it('are keyed by names in the exercise library', () => {
    const db = openDb(':memory:');
    const names = new Set(
      db.all<{ name: string }>('SELECT name FROM exercises').map((e) => e.name),
    );
    db.close();
    expect(Object.keys(EXERCISE_DEMOS).filter((n) => !names.has(n))).toEqual([]);
  });

  it('has one for every built-in dumbbell lift', () => {
    const db = openDb(':memory:');
    const lifts = db.all<{ name: string }>(
      "SELECT name FROM exercises WHERE category = 'dumbbell'",
    );
    db.close();
    expect(lifts.filter((e) => !demoFor(e.name))).toEqual([]);
  });

  it.each(Object.entries(EXERCISE_DEMOS))('%s has every file it needs', (_name, demo) => {
    const h = clipHeader(resolve(files, `clips/${demo.clip}-male.bin`));
    const equipment = [h.prop, h.stationary, ...(h.pieces ?? []).map((p) => p[0]), ...(h.rigid ?? [])]
      .filter((e) => e !== undefined)
      .map((e) => `equipment/${e}`);
    const needed = ['skins/male.jpg'].concat(
      [`rigs/${h.rig}`, ...equipment].flatMap((f) => [`${f}.bin`, `${f}.json`]),
    );
    expect(needed.filter((f) => !existsSync(resolve(files, f)))).toEqual([]);

    // Group 0 is the rest of the body, then one group per muscle in the same order.
    expect(demo.muscles).toHaveLength(h.counts.length - 1);
    const forms = [
      ...Object.keys(h.paths),
      ...(h.offsets ?? []),
      ...Object.keys(h.timings ?? {}),
      'tempo',
    ];
    expect(demo.mistakes.filter((m) => !forms.includes(m.id))).toEqual([]);
  });
});
