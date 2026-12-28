/**
 * The 3D demos, by exercise name as spelled in server/migrations. An exercise without an entry
 * here simply has no "How to" button.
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
  'Front Squat': {
    clip: 'front-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Core', share: 0.4 },
      { name: 'Upper Back', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Chest falls forward' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Deadlift': {
    clip: 'barbell-deadlift',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.9 },
      { name: 'Lower Back', share: 0.75 },
      { name: 'Quads', share: 0.6 },
      { name: 'Upper Back', share: 0.45 },
      { name: 'Traps', share: 0.4 },
      { name: 'Forearms', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'hips', label: 'Hips start too low' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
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
  'Sumo Deadlift': {
    clip: 'sumo-deadlift',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Adductors', share: 0.9 },
      { name: 'Quads', share: 0.8 },
      { name: 'Hamstrings', share: 0.6 },
      { name: 'Lower Back', share: 0.55 },
      { name: 'Forearms', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'hips', label: 'Hips start too low' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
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
  'Incline Bench Press': {
    clip: 'barbell-incline-bench-press',
    muscles: [
      { name: 'Chest', share: 0.9 },
      { name: 'Front Delts', share: 0.8 },
      { name: 'Triceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
    ],
  },
  'Close-Grip Bench Press': {
    clip: 'barbell-close-grip-bench-press',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Chest', share: 0.7 },
      { name: 'Front Delts', share: 0.5 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Overhead Press': {
    clip: 'barbell-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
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
  'Barbell Hip Thrust': {
    clip: 'barbell-hip-thrust',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.7 },
      { name: 'Quads', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Hips stop too low' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Barbell Curl': {
    clip: 'barbell-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Good Morning': {
    clip: 'good-mornings',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Lower Back', share: 0.8 },
      { name: 'Upper Back', share: 0.3 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Power Clean': {
    clip: 'power-clean-no-overhead-press',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Quads', share: 0.9 },
      { name: 'Hamstrings', share: 0.7 },
      { name: 'Traps', share: 0.8 },
      { name: 'Upper Back', share: 0.5 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Calves', share: 0.4 },
      { name: 'Lower Back', share: 0.6 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds in the pull' },
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Bench Press': {
    clip: 'dumbbell-bench-press',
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
  'Incline Dumbbell Press': {
    clip: 'dumbbell-incline-bench-press',
    muscles: [
      { name: 'Chest', share: 0.9 },
      { name: 'Front Delts', share: 0.8 },
      { name: 'Triceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
    ],
  },
  'Dumbbell Shoulder Press': {
    clip: 'dumbbell-seated-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Dumbbell Row': {
    clip: 'dumbbell-single-arm-row',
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
  'Dumbbell Curl': {
    clip: 'dumbbell-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Hammer Curl': {
    clip: 'dumbbell-hammer-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Lateral Raise': {
    clip: 'dumbbell-lateral-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.4 },
      { name: 'Traps', share: 0.4 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Dumbbell Fly': {
    clip: 'dumbbell-chest-fly',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.25 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'far', region: 'shoulders', label: 'Arms go too low' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Dumbbell Lunge': {
    clip: 'dumbbell-alternating-forward-lunge',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Bulgarian Split Squat': {
    clip: 'dumbbell-bulgarian-split-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Goblet Squat': {
    clip: 'dumbbell-goblet-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.85 },
      { name: 'Adductors', share: 0.5 },
      { name: 'Core', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'heels', region: 'feet', label: 'Heels come off the floor' },
      { id: 'back', region: 'back', label: 'Back rounds' },
    ],
  },
  'Dumbbell Shrug': {
    clip: 'dumbbell-shrug',
    muscles: [
      { name: 'Traps', share: 1 },
      { name: 'Upper Back', share: 0.4 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'roll', region: 'shoulders', label: 'Shoulders roll forward' },
      { id: 'half', region: 'shoulders', label: 'Shoulders rise only a little' },
      { id: 'neck', region: 'neck', label: 'Head pushes forward' },
    ],
  },
  'Dumbbell Skull Crusher': {
    clip: 'dumbbell-skullcrusher',
    muscles: [
      { name: 'Triceps', share: 1 },
    ],
    mistakes: [
      { id: 'wide', region: 'elbows', label: 'Elbows spread apart' },
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Leg Press': {
    clip: 'machine-leg-press',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Hamstrings', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'half', region: 'knees', label: 'Only half of the way down' },
    ],
  },
  'Leg Extension': {
    clip: 'machine-leg-extension',
    muscles: [
      { name: 'Quads', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'knees', label: 'Knees do not straighten' },
      { id: 'lift', region: 'back', label: 'Back leaves the pad' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Leg Curl': {
    clip: 'lying-leg-curl',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Calves', share: 0.35 },
      { name: 'Glutes', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'knees', label: 'Only half of the way' },
      { id: 'lift', region: 'hips', label: 'Hips lift to help' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Hack Squat': {
    clip: 'machine-hack-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.75 },
      { name: 'Adductors', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'half', region: 'hips', label: 'Not deep enough' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Chest Press Machine': {
    clip: 'machine-chest-press',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Triceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'off', region: 'back', label: 'Back leaves the pad' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
    ],
  },
  'Shoulder Press Machine': {
    clip: 'selectorized-overhead-press-machine',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Pec Deck': {
    clip: 'machine-pec-fly',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Seated Calf Raise': {
    clip: 'machine-seated-calf-raise',
    muscles: [
      { name: 'Calves', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'feet', label: 'Heels rise only half of the way' },
      { id: 'soft', region: 'torso', label: 'Body rocks forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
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
  'Seated Cable Row': {
    clip: 'machine-seated-cable-row',
    muscles: [
      { name: 'Upper Back', share: 1 },
      { name: 'Lats', share: 0.9 },
      { name: 'Rear Delts', share: 0.6 },
      { name: 'Biceps', share: 0.6 },
      { name: 'Traps', share: 0.5 },
      { name: 'Lower Back', share: 0.4 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Leaning far back' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Cable Tricep Pushdown': {
    clip: 'cable-rope-pushdown',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Forearms', share: 0.25 },
    ],
    mistakes: [
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'lean', region: 'torso', label: 'Leaning on the weight' },
      { id: 'half', region: 'elbows', label: 'Arms do not straighten' },
    ],
  },
  'Cable Fly': {
    clip: 'cable-pec-fly',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Face Pull': {
    clip: 'cable-rope-face-pulls',
    muscles: [
      { name: 'Rear Delts', share: 1 },
      { name: 'Upper Back', share: 0.8 },
      { name: 'Traps', share: 0.7 },
      { name: 'Biceps', share: 0.3 },
    ],
    mistakes: [
      { id: 'low', region: 'elbows', label: 'Elbows drop' },
      { id: 'swing', region: 'back', label: 'Leaning back to pull' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Cable Curl': {
    clip: 'cable-bar-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Straight-Arm Pulldown': {
    clip: 'straight-arm-lat-pulldown',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Triceps', share: 0.4 },
      { name: 'Chest', share: 0.3 },
      { name: 'Rear Delts', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend, it becomes a pushdown' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'swing', region: 'back', label: 'Body swings to help' },
    ],
  },
  'Pull-Up': {
    clip: 'pull-ups',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Upper Back', share: 0.8 },
      { name: 'Biceps', share: 0.7 },
      { name: 'Rear Delts', share: 0.4 },
      { name: 'Forearms', share: 0.5 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Chin stays below the bar' },
      { id: 'kick', region: 'hips', label: 'Legs kick to help' },
      { id: 'neck', region: 'neck', label: 'Chin reaches for the bar' },
    ],
  },
  'Chin-Up': {
    clip: 'chin-ups',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Biceps', share: 0.9 },
      { name: 'Upper Back', share: 0.7 },
      { name: 'Forearms', share: 0.5 },
      { name: 'Chest', share: 0.2 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Chin stays below the bar' },
      { id: 'kick', region: 'hips', label: 'Legs kick to help' },
      { id: 'neck', region: 'neck', label: 'Chin reaches for the bar' },
    ],
  },
  'Dip': {
    clip: 'parallel-bar-dips',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Triceps', share: 0.9 },
      { name: 'Front Delts', share: 0.6 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way down' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
    ],
  },
  'Push-Up': {
    clip: 'push-up',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Triceps', share: 0.8 },
      { name: 'Front Delts', share: 0.7 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips sag' },
      { id: 'pike', region: 'hips', label: 'Hips are too high' },
      { id: 'half', region: 'elbows', label: 'Only half of the way down' },
    ],
  },
  'Inverted Row': {
    clip: 'inverted-row',
    muscles: [
      { name: 'Upper Back', share: 1 },
      { name: 'Lats', share: 0.8 },
      { name: 'Rear Delts', share: 0.7 },
      { name: 'Biceps', share: 0.6 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips sag' },
      { id: 'half', region: 'chest', label: 'Chest stays far from the bar' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
    ],
  },
  'Walking Lunge': {
    clip: 'walking-lunge',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
    ],
  },
  'Hanging Leg Raise': {
    clip: 'hanging-leg-raise',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Hip Flexors', share: 0.9 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Legs lift only a little' },
      { id: 'swing', region: 'torso', label: 'Body swings' },
    ],
  },
  'Plank': {
    clip: 'front-plank-on-elbows',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Front Delts', share: 0.4 },
      { name: 'Glutes', share: 0.3 },
      { name: 'Quads', share: 0.3 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips sag' },
      { id: 'pike', region: 'hips', label: 'Hips are too high' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
    ],
  },
  'Back Extension': {
    clip: 'back-extension',
    muscles: [
      { name: 'Lower Back', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.8 },
    ],
    mistakes: [
      { id: 'over', region: 'back', label: 'Going up too far' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Standing Calf Raise': {
    clip: 'standing-calf-raise-machine',
    muscles: [
      { name: 'Calves', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'feet', label: 'Heels rise only half of the way' },
      { id: 'soft', region: 'torso', label: 'Body rocks forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Low Cable Fly Crossover': {
    clip: 'cable-low-to-high-fly',
    muscles: [
      { name: 'Chest', share: 0.9 },
      { name: 'Front Delts', share: 0.8 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Triceps Extension': {
    clip: 'dumbbell-seated-overhead-tricep-extension',
    muscles: [
      { name: 'Triceps', share: 1 },
    ],
    mistakes: [
      { id: 'wide', region: 'elbows', label: 'Elbows flare out' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms do not straighten' },
    ],
  },
  'Cable Crunch': {
    clip: 'kneeling-cable-crunch',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Obliques', share: 0.3 },
    ],
    mistakes: [
      { id: 'hips', region: 'hips', label: 'Hips sit back to pull' },
      { id: 'flat', region: 'back', label: 'Back stays flat' },
    ],
  },
  'Dumbbell Squat': {
    clip: 'dumbbell-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.85 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Forearms', share: 0.4 },
      { name: 'Hamstrings', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'heels', region: 'feet', label: 'Heels come off the floor' },
      { id: 'back', region: 'back', label: 'Back rounds' },
    ],
  },
  'Dumbbell Sumo Squat': {
    clip: 'dumbbell-sumo-squat',
    muscles: [
      { name: 'Adductors', share: 1 },
      { name: 'Glutes', share: 0.95 },
      { name: 'Quads', share: 0.85 },
      { name: 'Hamstrings', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'heels', region: 'feet', label: 'Heels come off the floor' },
      { id: 'back', region: 'back', label: 'Back rounds' },
    ],
  },
  'Dumbbell Front Squat': {
    clip: 'dumbbell-front-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Chest falls forward' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Dumbbell Front Squat (Tempo)': {
    clip: 'dumbbell-front-squat-tempo',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Chest falls forward' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Heel Elevated Dumbbell Front Squat': {
    clip: 'heel-elevated-dumbbell-front-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.65 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Chest falls forward' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Dumbbell Overhead Squat': {
    clip: 'dumbbell-overhead-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Side Delts', share: 0.6 },
      { name: 'Core', share: 0.5 },
      { name: 'Upper Back', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'heels', region: 'feet', label: 'Heels come off the floor' },
      { id: 'back', region: 'back', label: 'Back rounds' },
    ],
  },
  'Dumbbell Thruster': {
    clip: 'dumbbell-thruster',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Front Delts', share: 0.8 },
      { name: 'Triceps', share: 0.6 },
      { name: 'Side Delts', share: 0.5 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'half', region: 'hips', label: 'Squat is too shallow' },
    ],
  },
  'Dumbbell Goblet Forward Lunge': {
    clip: 'dumbbell-goblet-forward-lunge',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Reverse Lunge': {
    clip: 'dumbbell-reverse-lunge',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Goblet Reverse Lunge': {
    clip: 'dumbbell-goblet-reverse-lunge',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Goblet Alternating Curtsy Lunge': {
    clip: 'dumbbell-goblet-alternating-curtsy-lunge',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Quads', share: 0.85 },
      { name: 'Abductors', share: 0.7 },
      { name: 'Adductors', share: 0.5 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Walking Lunge': {
    clip: 'dumbbell-walking-lunges',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
    ],
  },
  'Dumbbell Goblet Split Squat': {
    clip: 'dumbbell-goblet-split-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Goblet Bulgarian Split Squat': {
    clip: 'dumbbell-goblet-bulgarian-split-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Dumbbell Step-Up (Low)': {
    clip: 'dumbbell-step-up-low',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Leaning over to push off' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
    ],
  },
  'Dumbbell Step-Up (High)': {
    clip: 'dumbbell-step-up-high',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Leaning over to push off' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
    ],
  },
  'Dumbbell Lateral Lunge': {
    clip: 'dumbbell-lateral-lunge',
    muscles: [
      { name: 'Adductors', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Quads', share: 0.9 },
      { name: 'Hamstrings', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'half', region: 'hips', label: 'Not deep enough' },
    ],
  },
  'Dumbbell Cossack Squat': {
    clip: 'dumbbell-cossack-squat',
    muscles: [
      { name: 'Adductors', share: 1 },
      { name: 'Quads', share: 0.9 },
      { name: 'Glutes', share: 0.85 },
      { name: 'Hamstrings', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'half', region: 'hips', label: 'Not deep enough' },
    ],
  },
  'Dumbbell Leg Curl': {
    clip: 'dumbbell-leg-curl',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Calves', share: 0.35 },
      { name: 'Glutes', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'knees', label: 'Only half of the way' },
      { id: 'lift', region: 'hips', label: 'Hips lift to help' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Stiff Leg Deadlift': {
    clip: 'dumbbell-stiff-leg-deadlift',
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
  'Deficit Dumbbell Romanian Deadlift': {
    clip: 'deficit-dumbbell-romanian-deadlift',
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
  'Dumbbell Deadlift': {
    clip: 'dumbbell-deadlift',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.9 },
      { name: 'Lower Back', share: 0.75 },
      { name: 'Quads', share: 0.6 },
      { name: 'Upper Back', share: 0.45 },
      { name: 'Traps', share: 0.4 },
      { name: 'Forearms', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'hips', label: 'Hips start too low' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Dumbbell Cross Body Romanian Deadlift': {
    clip: 'dumbbell-cross-body-romanian-deadlift',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Lower Back', share: 0.65 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Forearms', share: 0.35 },
      { name: 'Upper Back', share: 0.3 },
      { name: 'Obliques', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Kickstand Dumbbell Romanian Deadlift': {
    clip: 'kickstand-dumbbell-romanian-deadlift',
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
  'Single-Leg Dumbbell Romanian Deadlift': {
    clip: 'single-leg-dumbbell-romanian-deadlift',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Lower Back', share: 0.65 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Forearms', share: 0.35 },
      { name: 'Upper Back', share: 0.3 },
      { name: 'Abductors', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Single-Leg Dumbbell Romanian Deadlift (Deficit)': {
    clip: 'single-leg-dumbbell-romanian-deadlift-deficit',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Lower Back', share: 0.65 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Forearms', share: 0.35 },
      { name: 'Upper Back', share: 0.3 },
      { name: 'Abductors', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Dumbbell Spinal Jefferson Curl': {
    clip: 'dumbbell-spinal-jefferson-curl',
    muscles: [
      { name: 'Lower Back', share: 1 },
      { name: 'Hamstrings', share: 0.8 },
      { name: 'Glutes', share: 0.4 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'straight', region: 'back', label: 'Back stays straight' },
      { id: 'soft', region: 'knees', label: 'Knees bend' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Good Morning': {
    clip: 'dumbbell-good-morning',
    muscles: [
      { name: 'Hamstrings', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Lower Back', share: 0.8 },
      { name: 'Upper Back', share: 0.3 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'squat', region: 'knees', label: 'Squatting instead of hinging' },
      { id: 'over', region: 'back', label: 'Leaning back at the top' },
    ],
  },
  'Dumbbell Farmer Carry': {
    clip: 'dumbbell-farmer-carry',
    muscles: [
      { name: 'Forearms', share: 1 },
      { name: 'Traps', share: 0.8 },
      { name: 'Core', share: 0.7 },
      { name: 'Glutes', share: 0.4 },
      { name: 'Quads', share: 0.4 },
    ],
    mistakes: [
      { id: 'side', region: 'torso', label: 'Body tips to one side' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Suitcase Carry': {
    clip: 'dumbbell-suitcase-carry',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Forearms', share: 0.9 },
      { name: 'Core', share: 0.8 },
      { name: 'Traps', share: 0.5 },
    ],
    mistakes: [
      { id: 'side', region: 'torso', label: 'Body tips to one side' },
      { id: 'slouch', region: 'back', label: 'Upper back slouches' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Single Leg Hip Thrust': {
    clip: 'dumbbell-single-leg-hip-thrust',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.8 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Hips stop too low' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Heels Elevated Hip Thrust': {
    clip: 'dumbbell-heels-elevated-hip-thrust',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.9 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Hips stop too low' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Figure Four Heels Elevated Hip Thrust': {
    clip: 'dumbbell-figure-four-heels-elevated-hip-thrust',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.8 },
      { name: 'Abductors', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Hips stop too low' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Feet Elevated Glute Bridge': {
    clip: 'dumbbell-feet-elevated-glute-bridge',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Hamstrings', share: 0.9 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'half', region: 'hips', label: 'Hips stop too low' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Back Extension': {
    clip: 'dumbbell-back-extension',
    muscles: [
      { name: 'Lower Back', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.8 },
    ],
    mistakes: [
      { id: 'over', region: 'back', label: 'Going up too far' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Superman': {
    clip: 'dumbbell-superman',
    muscles: [
      { name: 'Lower Back', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Upper Back', share: 0.5 },
      { name: 'Hamstrings', share: 0.4 },
      { name: 'Rear Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'over', region: 'back', label: 'Going up too far' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Single Leg Calf Raise': {
    clip: 'dumbbell-single-leg-calf-raise',
    muscles: [
      { name: 'Calves', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'feet', label: 'Heels rise only half of the way' },
      { id: 'soft', region: 'torso', label: 'Body rocks forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Tibialis Raise': {
    clip: 'dumbbell-tibialis-raise',
    muscles: [
      { name: 'Tibialis', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'feet', label: 'Toes lift only half of the way' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Decline Bench Press': {
    clip: 'dumbbell-decline-bench-press',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Triceps', share: 0.6 },
      { name: 'Front Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
    ],
  },
  'Neutral-Grip Dumbbell Bench Press': {
    clip: 'neutral-grip-dumbbell-bench-press',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Triceps', share: 0.8 },
      { name: 'Front Delts', share: 0.6 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Dumbbell Neutral High Incline Bench Press': {
    clip: 'dumbbell-neutral-high-incline-bench-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Chest', share: 0.8 },
      { name: 'Triceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
    ],
  },
  'Dumbbell Single Arm Chest Press': {
    clip: 'dumbbell-single-arm-chest-press',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Triceps', share: 0.6 },
      { name: 'Core', share: 0.3 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Dumbbell Incline Chest Fly': {
    clip: 'dumbbell-incline-chest-fly',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.25 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'far', region: 'shoulders', label: 'Arms go too low' },
    ],
  },
  'Dumbbell Decline Chest Fly': {
    clip: 'dumbbell-decline-chest-fly',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.25 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'far', region: 'shoulders', label: 'Arms go too low' },
    ],
  },
  'Incline Dumbbell Fly with Twist': {
    clip: 'incline-dumbbell-fly-with-twist',
    muscles: [
      { name: 'Chest', share: 1 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.25 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a press' },
      { id: 'far', region: 'shoulders', label: 'Arms go too low' },
    ],
  },
  'Dumbbell Pullover': {
    clip: 'dumbbell-pullover',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Chest', share: 0.8 },
      { name: 'Triceps', share: 0.4 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Ribs lift and the back arches' },
      { id: 'half', region: 'shoulders', label: 'Only half of the way' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Decline Skullcrusher': {
    clip: 'dumbbell-decline-skullcrusher',
    muscles: [
      { name: 'Triceps', share: 1 },
    ],
    mistakes: [
      { id: 'wide', region: 'elbows', label: 'Elbows spread apart' },
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
    ],
  },
  'Dumbbell Close Grip Push-Up': {
    clip: 'dumbbell-close-grip-push-up',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Chest', share: 0.8 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips sag' },
      { id: 'pike', region: 'hips', label: 'Hips are too high' },
      { id: 'half', region: 'elbows', label: 'Only half of the way down' },
    ],
  },
  'Standing Dumbbell Overhead Press': {
    clip: 'standing-dumbbell-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Standing Neutral Grip Dumbbell Overhead Press': {
    clip: 'standing-neutral-grip-dumbbell-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Single-Arm Dumbbell Overhead Press': {
    clip: 'single-arm-dumbbell-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
      { name: 'Obliques', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Single Arm Neutral Overhead Press': {
    clip: 'dumbbell-single-arm-neutral-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
      { name: 'Obliques', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Standing Alternating Dumbbell Overhead Press': {
    clip: 'standing-alternating-dumbbell-overhead-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Dumbbell Push Press': {
    clip: 'dumbbell-push-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.8 },
      { name: 'Triceps', share: 0.8 },
      { name: 'Quads', share: 0.6 },
      { name: 'Glutes', share: 0.5 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Dumbbell Seated Lateral Raise': {
    clip: 'dumbbell-seated-lateral-raises',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.4 },
      { name: 'Traps', share: 0.4 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Dumbbell Seated Full Lateral Raise': {
    clip: 'dumbbell-seated-full-lateral-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Traps', share: 0.7 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Leaning Single Arm Dumbbell Lateral Raise': {
    clip: 'leaning-single-arm-dumbbell-lateral-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.4 },
      { name: 'Traps', share: 0.4 },
    ],
    mistakes: [
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Dumbbell Lying Single Arm Rear Lateral Raise': {
    clip: 'dumbbell-lying-single-arm-rear-lateral-raise',
    muscles: [
      { name: 'Rear Delts', share: 1 },
      { name: 'Upper Back', share: 0.6 },
      { name: 'Side Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a row' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Front Raise': {
    clip: 'dumbbell-front-raise',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.4 },
      { name: 'Chest', share: 0.3 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Dumbbell Incline Front Raise': {
    clip: 'dumbbell-incline-front-raise',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.4 },
      { name: 'Upper Back', share: 0.3 },
    ],
    mistakes: [
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Dumbbell Lying Reverse Fly': {
    clip: 'dumbbell-laying-reverse-fly',
    muscles: [
      { name: 'Rear Delts', share: 1 },
      { name: 'Upper Back', share: 0.7 },
      { name: 'Traps', share: 0.4 },
      { name: 'Side Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a row' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Rear Delt Fly': {
    clip: 'dumbbell-rear-delt-fly',
    muscles: [
      { name: 'Rear Delts', share: 1 },
      { name: 'Upper Back', share: 0.7 },
      { name: 'Traps', share: 0.4 },
      { name: 'Side Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a row' },
      { id: 'swing', region: 'back', label: 'Chest swings up' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Seated Rear Delt Fly': {
    clip: 'dumbbell-seated-rear-delt-fly',
    muscles: [
      { name: 'Rear Delts', share: 1 },
      { name: 'Upper Back', share: 0.7 },
      { name: 'Traps', share: 0.4 },
      { name: 'Side Delts', share: 0.4 },
    ],
    mistakes: [
      { id: 'bent', region: 'elbows', label: 'Elbows bend into a row' },
      { id: 'swing', region: 'back', label: 'Chest swings up' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Upright Row': {
    clip: 'dumbbell-upright-row',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Traps', share: 0.9 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.3 },
    ],
    mistakes: [
      { id: 'high', region: 'elbows', label: 'Elbows go too high' },
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Single Arm Upright Row': {
    clip: 'dumbbell-single-arm-upright-row',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Traps', share: 0.9 },
      { name: 'Front Delts', share: 0.5 },
      { name: 'Biceps', share: 0.3 },
    ],
    mistakes: [
      { id: 'high', region: 'elbows', label: 'Elbows go too high' },
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Seated Shrug': {
    clip: 'dumbbell-seated-shrug',
    muscles: [
      { name: 'Traps', share: 1 },
      { name: 'Upper Back', share: 0.4 },
      { name: 'Forearms', share: 0.3 },
    ],
    mistakes: [
      { id: 'roll', region: 'shoulders', label: 'Shoulders roll forward' },
      { id: 'half', region: 'shoulders', label: 'Shoulders rise only a little' },
      { id: 'neck', region: 'neck', label: 'Head pushes forward' },
    ],
  },
  'Dumbbell Halo': {
    clip: 'dumbbell-halo',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Core', share: 0.6 },
      { name: 'Triceps', share: 0.4 },
      { name: 'Upper Back', share: 0.4 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Seated Dumbbell Curl': {
    clip: 'seated-dumbbell-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Dumbbell Standing Single Arm Curl': {
    clip: 'dumbbell-standing-single-arm-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Dumbbell Standing Single Arm Hammer Curl': {
    clip: 'dumbbell-standing-single-arm-hammer-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Dumbbell Incline Curl': {
    clip: 'dumbbell-incline-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Dumbbell Incline Hammer Curl': {
    clip: 'dumbbell-incline-hammer-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Dumbbell Concentration Curl': {
    clip: 'dumbbell-concentration-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Preacher Curl': {
    clip: 'dumbbell-preacher-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Hammer Preacher Curl': {
    clip: 'dumbbell-hammer-preacher-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Single Arm Incline Bench Preacher Curl': {
    clip: 'dumbbell-single-arm-incline-bench-preacher-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.5 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Tricep Kickback': {
    clip: 'dumbbell-tricep-kickback',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Rear Delts', share: 0.3 },
    ],
    mistakes: [
      { id: 'drop', region: 'elbows', label: 'Elbow drops' },
      { id: 'swing', region: 'back', label: 'Body jerks up' },
      { id: 'half', region: 'elbows', label: 'Arm does not straighten' },
    ],
  },
  'Dumbbell Wrist Curl': {
    clip: 'dumbbell-wrist-curl',
    muscles: [
      { name: 'Forearms', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'wrists', label: 'Only half of the way' },
      { id: 'lift', region: 'elbows', label: 'Forearms lift off the legs' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Wrist Extension': {
    clip: 'dumbbell-wrist-extension',
    muscles: [
      { name: 'Forearms', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'wrists', label: 'Only half of the way' },
      { id: 'lift', region: 'elbows', label: 'Forearms lift off the legs' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Row Bilateral': {
    clip: 'dumbbell-row-bilateral',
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
  'Dumbbell Row Unilateral': {
    clip: 'dumbbell-row-unilateral',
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
  'Chest-Supported Dumbbell Row': {
    clip: 'chest-supported-dumbbell-row',
    muscles: [
      { name: 'Upper Back', share: 1 },
      { name: 'Lats', share: 0.9 },
      { name: 'Rear Delts', share: 0.6 },
      { name: 'Biceps', share: 0.6 },
      { name: 'Traps', share: 0.5 },
      { name: 'Lower Back', share: 0.4 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Elbows stop too early' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Incline Row (Elbows In)': {
    clip: 'dumbbell-incline-row-elbows-in',
    muscles: [
      { name: 'Lats', share: 1 },
      { name: 'Upper Back', share: 0.9 },
      { name: 'Rear Delts', share: 0.5 },
      { name: 'Biceps', share: 0.6 },
    ],
    mistakes: [
      { id: 'half', region: 'elbows', label: 'Elbows stop too early' },
      { id: 'neck', region: 'neck', label: 'Head is thrown back' },
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
    ],
  },
  'Dumbbell Sit-Up': {
    clip: 'dumbbell-situp',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Hip Flexors', share: 0.4 },
      { name: 'Obliques', share: 0.4 },
    ],
    mistakes: [
      { id: 'neck', region: 'neck', label: 'Pulling on the neck' },
      { id: 'half', region: 'torso', label: 'Only half of the way' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Russian Twist': {
    clip: 'dumbbell-russian-twist',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Core', share: 0.9 },
      { name: 'Hip Flexors', share: 0.4 },
    ],
    mistakes: [
      { id: 'arms', region: 'torso', label: 'Only the arms move' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Decline Crunch Behind Head': {
    clip: 'dumbbell-decline-crunch-behind-head',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Obliques', share: 0.3 },
    ],
    mistakes: [
      { id: 'neck', region: 'neck', label: 'Pulling on the neck' },
      { id: 'half', region: 'torso', label: 'Only half of the way' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Side Plank': {
    clip: 'dumbbell-side-plank',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Core', share: 0.9 },
      { name: 'Side Delts', share: 0.4 },
      { name: 'Abductors', share: 0.5 },
      { name: 'Glutes', share: 0.4 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips drop' },
      { id: 'roll', region: 'torso', label: 'Chest rolls forward' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
    ],
  },
  'Dumbbell Side Bend': {
    clip: 'dumbbell-side-bend',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Core', share: 0.5 },
      { name: 'Lower Back', share: 0.3 },
    ],
    mistakes: [
      { id: 'lean', region: 'torso', label: 'Bending forward as well' },
      { id: 'twist', region: 'torso', label: 'Trunk twists' },
    ],
  },
  'Single Arm Dumbbell Snatch': {
    clip: 'single-arm-dumbbell-snatch',
    muscles: [
      { name: 'Glutes', share: 1 },
      { name: 'Side Delts', share: 0.8 },
      { name: 'Traps', share: 0.8 },
      { name: 'Hamstrings', share: 0.7 },
      { name: 'Quads', share: 0.7 },
      { name: 'Front Delts', share: 0.6 },
      { name: 'Core', share: 0.4 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds in the pull' },
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Single Arm Clean and Press': {
    clip: 'dumbbell-single-arm-clean-and-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Quads', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.6 },
      { name: 'Hamstrings', share: 0.6 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds in the pull' },
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Turkish Get-Up': {
    clip: 'dumbbell-turkish-get-up',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Core', share: 0.9 },
      { name: 'Glutes', share: 0.8 },
      { name: 'Quads', share: 0.7 },
      { name: 'Front Delts', share: 0.7 },
      { name: 'Obliques', share: 0.7 },
      { name: 'Triceps', share: 0.4 },
    ],
    mistakes: [
      { id: 'look', region: 'neck', label: 'Eyes leave the weight' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Windmill': {
    clip: 'dumbbell-windmill',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Glutes', share: 0.7 },
      { name: 'Hamstrings', share: 0.7 },
      { name: 'Side Delts', share: 0.6 },
      { name: 'Core', share: 0.7 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees bend too much' },
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Front-Foot-Elevated Split Squat': {
    clip: 'front-foot-elevated-split-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Hamstrings', share: 0.45 },
      { name: 'Adductors', share: 0.4 },
      { name: 'Calves', share: 0.3 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'lean', region: 'torso', label: 'Torso tips over the front leg' },
      { id: 'half', region: 'knees', label: 'Back knee stays too high' },
    ],
  },
  'Machine Goblet Sissy Squat': {
    clip: 'machine-goblet-sissy-squat',
    muscles: [
      { name: 'Quads', share: 1 },
      { name: 'Glutes', share: 0.5 },
      { name: 'Core', share: 0.35 },
    ],
    mistakes: [
      { id: 'knees', region: 'knees', label: 'Knees cave in' },
      { id: 'half', region: 'hips', label: 'Not deep enough' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Tate Press': {
    clip: 'tate-press',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Chest', share: 0.4 },
    ],
    mistakes: [
      { id: 'wide', region: 'elbows', label: 'Elbows spread apart' },
      { id: 'half', region: 'elbows', label: 'Only half of the way' },
      { id: 'hips', region: 'hips', label: 'Hips come off the bench' },
    ],
  },
  'Arnold Press': {
    clip: 'arnold-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Side Delts', share: 0.7 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms stop short' },
      { id: 'front', region: 'arms', label: 'Weight drifts forward' },
    ],
  },
  'Lying Single Arm Lateral Raise': {
    clip: 'lying-single-arm-lateral-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.3 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Single Arm Incline Lateral Raise': {
    clip: 'single-arm-incline-lateral-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.3 },
      { name: 'Traps', share: 0.3 },
    ],
    mistakes: [
      { id: 'shrug', region: 'shoulders', label: 'Shoulders creep up to the ears' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Lateral Raise to Front Raise': {
    clip: 'lateral-raise-to-front-raise',
    muscles: [
      { name: 'Side Delts', share: 1 },
      { name: 'Front Delts', share: 0.9 },
      { name: 'Traps', share: 0.4 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'high', region: 'shoulders', label: 'Arms go too high' },
      { id: 'bent', region: 'elbows', label: 'Elbows bend too much' },
    ],
  },
  'Alternating Hammer Curl': {
    clip: 'alternating-hammer-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Cross-Body Hammer Curl': {
    clip: 'cross-body-hammer-curl',
    muscles: [
      { name: 'Biceps', share: 0.9 },
      { name: 'Forearms', share: 0.8 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Zottman Curl': {
    clip: 'zottman-curl',
    muscles: [
      { name: 'Biceps', share: 1 },
      { name: 'Forearms', share: 0.9 },
    ],
    mistakes: [
      { id: 'swing', region: 'back', label: 'Body swings to help' },
      { id: 'drift', region: 'elbows', label: 'Elbows drift forward' },
      { id: 'wrists', region: 'wrists', label: 'Wrists bend back' },
    ],
  },
  'Single-Arm Tricep Extension': {
    clip: 'single-arm-tricep-extension',
    muscles: [
      { name: 'Triceps', share: 1 },
    ],
    mistakes: [
      { id: 'wide', region: 'elbows', label: 'Elbows flare out' },
      { id: 'arch', region: 'back', label: 'Lower back arches' },
      { id: 'half', region: 'elbows', label: 'Arms do not straighten' },
    ],
  },
  'Loaded Wrist Flexor Eccentric': {
    clip: 'loaded-wrist-flexor-eccentric',
    muscles: [
      { name: 'Forearms', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'wrists', label: 'Only half of the way' },
      { id: 'lift', region: 'elbows', label: 'Forearms lift off the legs' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Loaded Wrist Extensor Eccentric': {
    clip: 'loaded-wrist-extensor-eccentric',
    muscles: [
      { name: 'Forearms', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'wrists', label: 'Only half of the way' },
      { id: 'lift', region: 'elbows', label: 'Forearms lift off the legs' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Controlled Forearm Pronation Supination': {
    clip: 'controlled-forearm-pronation-supination',
    muscles: [
      { name: 'Forearms', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'wrists', label: 'Only half of the way' },
      { id: 'lift', region: 'elbows', label: 'Forearms lift off the legs' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Side Plank Lateral Raise': {
    clip: 'side-plank-lateral-raise',
    muscles: [
      { name: 'Obliques', share: 1 },
      { name: 'Core', share: 0.9 },
      { name: 'Side Delts', share: 0.8 },
      { name: 'Abductors', share: 0.5 },
    ],
    mistakes: [
      { id: 'sag', region: 'hips', label: 'Hips drop' },
      { id: 'roll', region: 'torso', label: 'Chest rolls forward' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
    ],
  },
  'Devil Press': {
    clip: 'devil-press',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Glutes', share: 0.9 },
      { name: 'Chest', share: 0.7 },
      { name: 'Hamstrings', share: 0.7 },
      { name: 'Triceps', share: 0.6 },
      { name: 'Quads', share: 0.6 },
      { name: 'Core', share: 0.6 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Man Maker': {
    clip: 'man-maker',
    muscles: [
      { name: 'Front Delts', share: 1 },
      { name: 'Upper Back', share: 0.9 },
      { name: 'Chest', share: 0.8 },
      { name: 'Quads', share: 0.8 },
      { name: 'Triceps', share: 0.7 },
      { name: 'Lats', share: 0.7 },
      { name: 'Core', share: 0.7 },
      { name: 'Glutes', share: 0.6 },
    ],
    mistakes: [
      { id: 'back', region: 'back', label: 'Back rounds' },
      { id: 'neck', region: 'neck', label: 'Head drops forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Seated Calf Raise': {
    clip: 'seated-calf-raise',
    muscles: [
      { name: 'Calves', share: 1 },
    ],
    mistakes: [
      { id: 'half', region: 'feet', label: 'Heels rise only half of the way' },
      { id: 'soft', region: 'torso', label: 'Body rocks forward' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
  'Dumbbell Floor Press': {
    clip: 'floor-press',
    muscles: [
      { name: 'Triceps', share: 1 },
      { name: 'Chest', share: 0.9 },
      { name: 'Front Delts', share: 0.5 },
    ],
    mistakes: [
      { id: 'flare', region: 'elbows', label: 'Elbows flare out' },
      { id: 'half', region: 'chest', label: 'Only half of the way down' },
    ],
  },
  'Weighted Dead Bug': {
    clip: 'dead-bug-weighted',
    muscles: [
      { name: 'Core', share: 1 },
      { name: 'Hip Flexors', share: 0.5 },
      { name: 'Front Delts', share: 0.2 },
    ],
    mistakes: [
      { id: 'arch', region: 'back', label: 'Lower back lifts off the floor' },
      { id: 'neck', region: 'neck', label: 'Chin is pulled to the chest' },
      { id: 'tempo', region: 'torso', label: 'Rushing the reps' },
    ],
  },
};

const byLowerName = new Map(
  Object.entries(EXERCISE_DEMOS).map(([name, demo]) => [name.toLowerCase(), demo]),
);

/** Ignores case, as adding an exercise does: one typed in by hand may be "dumbbell pullover". */
export function demoFor(name: string): ExerciseDemoInfo | undefined {
  return byLowerName.get(name.toLowerCase());
}
