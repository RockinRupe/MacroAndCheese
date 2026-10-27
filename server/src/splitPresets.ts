import { DEFAULT_TARGET_REPS, DEFAULT_TARGET_SETS, type SplitPresetKey } from './shared.js';

/** A planned lift as a preset ships it. `target_reps_max` is null for a flat target. */
export interface PresetLift {
  name: string; // exercise name, exact
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
}
export interface PresetDay {
  name: string;
  exercises: PresetLift[];
}
export interface SplitPreset {
  key: SplitPresetKey;
  name: string;
  days: PresetDay[];
}

/**
 * How a lift is written below: a bare name for the default 3x10, or
 * [name, sets, reps] / [name, sets, repsLow, repsHigh] for anything else.
 */
type LiftSpec = string | [string, number, number] | [string, number, number, number];

function day(name: string, lifts: LiftSpec[]): PresetDay {
  return {
    name,
    exercises: lifts.map((l) =>
      typeof l === 'string'
        ? {
            name: l,
            target_sets: DEFAULT_TARGET_SETS,
            target_reps: DEFAULT_TARGET_REPS,
            target_reps_max: null,
          }
        : { name: l[0], target_sets: l[1], target_reps: l[2], target_reps_max: l[3] ?? null },
    ),
  };
}

const PUSH = day('Push', [
  'Bench Press',
  'Overhead Press',
  'Incline Dumbbell Press',
  'Lateral Raise',
  'Cable Tricep Pushdown',
]);
const PULL = day('Pull', [
  'Deadlift',
  'Barbell Row',
  'Lat Pulldown',
  'Face Pull',
  'Barbell Curl',
]);
const LEGS = day('Legs', [
  'Back Squat',
  'Romanian Deadlift',
  'Leg Press',
  'Leg Curl',
  'Standing Calf Raise',
]);
const UPPER = day('Upper', [
  'Bench Press',
  'Barbell Row',
  'Overhead Press',
  'Lat Pulldown',
  'Barbell Curl',
  'Cable Tricep Pushdown',
]);
const LOWER = day('Lower', [
  'Back Squat',
  'Romanian Deadlift',
  'Leg Press',
  'Leg Curl',
  'Standing Calf Raise',
]);

/**
 * PPL+UL is the owner's own five-day routine, so its days are spelled out with their real set
 * and rep targets rather than reusing the generic PUSH/PULL/LEGS above. Where the routine names
 * a movement the library spells differently, the library's canonical name is used: "Squat
 * (Barbell)" is Back Squat, "Lying Leg Curl" is Leg Curl, "Triceps Rope Pushdown" is Cable
 * Tricep Pushdown, "Bent Over Row" is Barbell Row.
 */
const PPL_UL_DAYS: PresetDay[] = [
  day('Push', [
    ['Bench Press', 3, 6, 10],
    ['Dumbbell Shoulder Press', 3, 10, 12],
    ['Low Cable Fly Crossover', 3, 12, 15],
    ['Dumbbell Triceps Extension', 3, 12, 15],
    ['Cable Tricep Pushdown', 3, 12, 15],
  ]),
  day('Pull', [
    ['Barbell Row', 3, 6, 10],
    ['Lat Pulldown', 3, 8, 12],
    ['Dumbbell Curl', 3, 12, 15],
    ['Hammer Curl', 3, 12, 15],
    ['Face Pull', 3, 15, 25],
  ]),
  day('Legs', [
    ['Back Squat', 3, 6, 10],
    ['Glute Ham Raise', 3, 8, 12],
    ['Dumbbell Lunge', 3, 10, 15], // per side
    ['Leg Curl', 3, 12, 15],
    ['Standing Calf Raise', 3, 8, 12],
  ]),
  day('Upper', [
    ['Pull-Up', 3, 5, 10],
    ['Incline Dumbbell Press', 3, 8, 10],
    ['Straight-Arm Pulldown', 3, 10, 15],
    ['Shoulder Press Machine', 3, 10, 12],
    ['Push-Up', 2, 12, 20],
  ]),
  day('Lower', [
    ['Leg Press', 3, 8, 12],
    ['Romanian Deadlift', 3, 8, 10],
    ['Leg Extension', 3, 12, 15],
    ['Seated Calf Raise', 4, 12, 20],
    ['Cable Crunch', 4, 12, 15],
  ]),
];

/**
 * Seed data: copied into the owner's own tables when a split is created, never read again.
 * Exercises are referenced by exact name, as spelled in 002_seed_exercises.sql and
 * 004_rep_ranges.sql. A name that does not exist is a 500 at creation time, on purpose.
 */
export const SPLIT_PRESETS: readonly SplitPreset[] = [
  { key: 'ppl', name: 'Push / Pull / Legs', days: [PUSH, PULL, LEGS] },
  { key: 'upper_lower', name: 'Upper / Lower', days: [UPPER, LOWER] },
  {
    key: 'bro',
    name: 'Bro split',
    days: [
      day('Chest', ['Bench Press', 'Incline Dumbbell Press', 'Dumbbell Fly', 'Cable Fly', 'Dip']),
      day('Back', ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Seated Cable Row', 'Face Pull']),
      day('Shoulders', [
        'Overhead Press',
        'Dumbbell Shoulder Press',
        'Lateral Raise',
        'Dumbbell Shrug',
      ]),
      day('Arms', [
        'Barbell Curl',
        'Hammer Curl',
        'Cable Tricep Pushdown',
        'Close-Grip Bench Press',
        'Dumbbell Skull Crusher',
      ]),
      LEGS,
    ],
  },
  { key: 'ppl_ul', name: 'PPL + Upper / Lower', days: PPL_UL_DAYS },
];

export function findPreset(key: SplitPresetKey): SplitPreset {
  const preset = SPLIT_PRESETS.find((p) => p.key === key);
  if (!preset) throw new Error(`unknown split preset "${key}"`); // unreachable past zod
  return preset;
}
