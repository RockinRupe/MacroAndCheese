/**
 * Builds a demo database full of made-up but believable history: ten weeks of weigh-ins,
 * a Push/Pull/Legs split with sessions logged against it, some cardio and four tested
 * one-rep maxes. Used for screenshots and for trying the app without typing a season in.
 *
 *   npm run demo:seed     # writes data/demo.db (replacing any earlier one)
 *   npm run demo          # serves the app on that database
 *
 * Everything goes through the real API via inject(), so the demo can never hold data the
 * app itself would have refused.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../src/app.js';
import { addDays, fromDateStr, todayStr } from '../src/shared.js';

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.MAC_DB_PATH ?? resolve(here, '../../data/demo.db');

mkdirSync(dirname(dbPath), { recursive: true });
for (const suffix of ['', '-shm', '-wal']) {
  if (existsSync(dbPath + suffix)) rmSync(dbPath + suffix);
}

const app = await buildApp({ dbPath, serveWeb: false });

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) {
  const res = await app.inject({ method, url, payload });
  if (res.statusCode >= 400) throw new Error(`${method} ${url}: ${res.statusCode} ${res.body}`);
  return res.json() as T;
}

/** Deterministic noise, so every run of the seed draws the same demo. */
let state = 42;
function noise(): number {
  state = (state * 1103515245 + 12345) % 2 ** 31;
  return state / 2 ** 31 - 0.5;
}

const LB = 2.20462;
/** The demo is shown in pounds, so working weights land on 5 lb steps, stored as kg. */
const plateKg = (kg: number) => (Math.round((kg * LB) / 5) * 5) / LB;
const today = todayStr();
const WEEKS = 10;
const start = addDays(today, -WEEKS * 7);

// --- Bodyweight: a slow cut from about 88 kg, most mornings, with water-weight wobble.
for (let i = 0; i <= WEEKS * 7; i++) {
  if (noise() < -0.35) continue; // skipped a morning
  const date = addDays(start, i);
  const trend = 88 - (i / (WEEKS * 7)) * 3.4;
  await call('PUT', '/api/weight', {
    logged_on: date,
    // Mornings between 6 and 8, mostly at home with the odd gym weigh-in.
    logged_time: `0${6 + (i % 3)}:${String((i * 17) % 60).padStart(2, '0')}`,
    scale: i % 6 === 0 ? 'Gym' : 'Home',
    weight_kg: Math.round((trend + noise() * 1.2) * 10) / 10,
  });
}

// --- Tape measurements every other Sunday-ish: the cut shows in the waist, while lifting
// keeps the arms creeping up. Calves and neck only now and then, as people actually do.
// Its own noise stream, so adding this left the weigh-ins and lifts below exactly as they were.
let tapeState = 7;
function tapeNoise(): number {
  tapeState = (tapeState * 1103515245 + 12345) % 2 ** 31;
  return tapeState / 2 ** 31 - 0.5;
}
for (let w = 0; w <= WEEKS; w += 2) {
  const f = w / WEEKS;
  const cm = (base: number, delta: number) => Math.round((base + delta * f + tapeNoise() * 0.4) * 10) / 10;
  const arm = cm(37.5, 0.6);
  const thigh = cm(60, -0.8);
  await call('PUT', '/api/measurements/day', {
    logged_on: addDays(start, w * 7),
    values: {
      ...(w % 4 === 0 ? { neck: cm(40, -0.4) } : {}),
      shoulders: cm(122, 0.5),
      chest: cm(106, -0.8),
      waist: cm(91, -4.5),
      hips: cm(101, -2),
      left_arm: Math.round((arm - 0.4) * 10) / 10,
      right_arm: arm,
      left_thigh: thigh,
      right_thigh: Math.round((thigh + 0.3) * 10) / 10,
      ...(w % 4 === 0 ? { left_calf: cm(39, 0), right_calf: cm(39.2, 0) } : {}),
    },
  });
}

// --- Training: a PPL split, four sessions a week, adding weight slowly.
interface PlannedLift {
  exercise_id: number;
  name: string;
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
}
const split = await call<{ days: { name: string; exercises: PlannedLift[] }[] }>(
  'POST',
  '/api/splits',
  { preset: 'ppl' },
);

/** Rough starting working weights (kg) by lift type, for someone a couple of years in. */
function startingKg(name: string): number {
  const n = name.toLowerCase();
  if (n.includes('deadlift') && !n.includes('romanian')) return 150;
  if (n.includes('squat')) return 115;
  if (n.includes('romanian')) return 95;
  if (n.includes('leg press')) return 160;
  if (n.includes('bench')) return 85;
  if (n.includes('overhead') || n.includes('shoulder press')) return 50;
  if (n.includes('row')) return 70;
  if (n.includes('pulldown') || n.includes('pull-up') || n.includes('pullup')) return 60;
  if (n.includes('barbell curl')) return 30;
  if (n.includes('dumbbell') || n.includes('curl') || n.includes('raise')) return 14;
  if (n.includes('fly') || n.includes('pushdown') || n.includes('extension')) return 25;
  if (n.includes('face pull')) return 25;
  return 40;
}

const TRAINING_DAYS = new Set([1, 2, 4, 6]); // Mon, Tue, Thu, Sat
let dayIndex = 0;
for (let i = 0; i < WEEKS * 7; i++) {
  const date = addDays(start, i);
  if (!TRAINING_DAYS.has(fromDateStr(date).getDay())) continue;

  const day = split.days[dayIndex % split.days.length]!;
  dayIndex++;
  const week = i / 7;
  const sets = [];
  let position = 0;
  for (const lift of day.exercises) {
    const kg = plateKg(startingKg(lift.name) * (1 + week * 0.012));
    const topReps = lift.target_reps_max ?? lift.target_reps;
    for (let s = 0; s < lift.target_sets; s++) {
      const reps = Math.max(lift.target_reps, topReps - s - (noise() > 0.3 ? 1 : 0));
      sets.push({ exercise_id: lift.exercise_id, position: position++, reps, weight_kg: kg });
    }
  }
  await call('POST', '/api/workouts', { performed_on: date, name: day.name, sets });
}

// --- Cardio: a Sunday walk and the odd bike ride.
for (let i = 0; i < WEEKS * 7; i++) {
  const date = addDays(start, i);
  const dow = fromDateStr(date).getDay();
  if (dow === 0) {
    await call('POST', '/api/cardio', {
      performed_on: date,
      activity: 'Walk',
      duration_min: 45 + Math.round(noise() * 20),
      distance_km: Math.round((4.2 + noise()) * 10) / 10,
    });
  } else if (dow === 3 && noise() > 0) {
    await call('POST', '/api/cardio', { performed_on: date, activity: 'Bike', duration_min: 30 });
  }
}

// --- One-rep maxes: tested a few weeks apart, a little short of the 1,000 lb club.
const exercises = await call<{ id: number; name: string }[]>('GET', '/api/exercises');
const idOf = (name: string) => {
  const found = exercises.find((e) => e.name === name);
  if (!found) throw new Error(`demo seed: no exercise named "${name}"`);
  return found.id;
};
// In pounds, as they would have been typed.
const maxes: [string, number, number][] = [
  ['Back Squat', 295, 52],
  ['Bench Press', 215, 50],
  ['Deadlift', 395, 51],
  ['Back Squat', 320, 10],
  ['Bench Press', 225, 9],
  ['Deadlift', 425, 8],
  ['Overhead Press', 140, 8],
];
for (const [name, lb, daysAgo] of maxes) {
  await call('PUT', '/api/one-rep-max', {
    exercise_id: idOf(name),
    tested_on: addDays(today, -daysAgo),
    weight_kg: Math.round((lb / LB) * 1000) / 1000,
  });
}

await app.close();
app.db.close();
console.log(`demo database written to ${dbPath}`);
