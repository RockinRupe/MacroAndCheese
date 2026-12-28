/**
 * The 3D demos, by exact exercise name as spelled in server/migrations. An exercise without
 * an entry here simply has no "How to" button.
 *
 * Copied from data/catalog.json in cihataykas/talktofit-3d-exercises (MIT); see
 * vendor/talktofit/README.md. `muscles` must stay in the catalog's order, because the clip
 * numbers its muscle groups the same way.
 */
export interface DemoMistake {
  id: string;
  region: string;
  label: string;
}

export interface ExerciseDemoInfo {
  clip: string;
  /** `share` is how hard the muscle works, where the hardest working one is 1. */
  muscles: { name: string; share: number }[];
  mistakes: DemoMistake[];
}

export const EXERCISE_DEMOS: Readonly<Record<string, ExerciseDemoInfo>> = {
  'Back Squat': {
    clip: 'barbell-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Adductors', share: 0.5 },
      { name: 'Lower Back', share: 0.4 },
      { name: 'Hamstrings', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Chest falls forward' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Bench Press': {
    clip: 'barbell-bench-press',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Triceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Barbell Row': {
    clip: 'barbell-bent-over-row',
    muscles: [
      { name: 'Upper Back', share: 1 },
      { name: 'Lats', share: 0.9 },
      { name: 'Rear Delts', share: 0.6 },
      { name: 'Biceps', share: 0.6 },
      { name: 'Traps', share: 0.5 },
      { name: 'Lower Back', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'swing', region: 'back', label: 'Body jerks up' },
      { id: 'half', region: 'elbows', label: 'Elbows stop too early' },
    ],
  },
  'Lat Pulldown': {
    clip: 'lat-pulldown',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Upper Back', share: 0.7 },
      { name: 'Biceps', share: 0.6 },
      { name: 'Rear Delts', share: 0.4 },
      { name: 'Forearms', share: 0.4 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Leaning far back' },
      { id: 'half', region: 'elbows', label: 'Bar stops too high' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Romanian Deadlift': {
    clip: 'barbell-romanian-deadlift',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Lower Back', share: 0.65 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Forearms', share: 0.35 },
      { name: 'Upper Back', share: 0.3 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
};
