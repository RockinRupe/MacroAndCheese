import type { SplitPresetKey } from './shared.js';

export interface PresetDay {
  name: string;
  exercises: string[]; // exercise names, exact
}
export interface SplitPreset {
  key: SplitPresetKey;
  name: string;
  days: PresetDay[];
}

const PUSH: PresetDay = {
  name: 'Push',
  exercises: [
    'Bench Press',
    'Overhead Press',
    'Incline Dumbbell Press',
    'Lateral Raise',
    'Cable Tricep Pushdown',
  ],
};
const PULL: PresetDay = {
  name: 'Pull',
  exercises: ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Face Pull', 'Barbell Curl'],
};
const LEGS: PresetDay = {
  name: 'Legs',
  exercises: ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise'],
};
const UPPER: PresetDay = {
  name: 'Upper',
  exercises: [
    'Bench Press',
    'Barbell Row',
    'Overhead Press',
    'Lat Pulldown',
    'Barbell Curl',
    'Cable Tricep Pushdown',
  ],
};
const LOWER: PresetDay = {
  name: 'Lower',
  exercises: ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise'],
};

/**
 * Seed data: copied into the owner's own tables when a split is created, never read again.
 * Exercises are referenced by exact name, as spelled in 002_seed_exercises.sql.
 */
export const SPLIT_PRESETS: readonly SplitPreset[] = [
  { key: 'ppl', name: 'Push / Pull / Legs', days: [PUSH, PULL, LEGS] },
  { key: 'upper_lower', name: 'Upper / Lower', days: [UPPER, LOWER] },
  {
    key: 'bro',
    name: 'Bro split',
    days: [
      {
        name: 'Chest',
        exercises: ['Bench Press', 'Incline Dumbbell Press', 'Dumbbell Fly', 'Cable Fly', 'Dip'],
      },
      {
        name: 'Back',
        exercises: ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Seated Cable Row', 'Face Pull'],
      },
      {
        name: 'Shoulders',
        exercises: [
          'Overhead Press',
          'Dumbbell Shoulder Press',
          'Lateral Raise',
          'Dumbbell Shrug',
        ],
      },
      {
        name: 'Arms',
        exercises: [
          'Barbell Curl',
          'Hammer Curl',
          'Cable Tricep Pushdown',
          'Close-Grip Bench Press',
          'Dumbbell Skull Crusher',
        ],
      },
      LEGS,
    ],
  },
  { key: 'ppl_ul', name: 'PPL + Upper / Lower', days: [PUSH, PULL, LEGS, UPPER, LOWER] },
];

export function findPreset(key: SplitPresetKey): SplitPreset {
  const preset = SPLIT_PRESETS.find((p) => p.key === key);
  if (!preset) throw new Error(`unknown split preset "${key}"`); // unreachable past zod
  return preset;
}
