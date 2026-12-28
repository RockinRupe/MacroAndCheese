import { z } from 'zod';

/**
 * One source of truth for request/response shapes. The server validates with these and
 * the web app derives its types from them, so a shape change is a compile error on both
 * sides rather than a runtime surprise.
 */

export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

const nonNegative = z.number().nonnegative();

/* -------------------------------------------------------------- weight */

/** 'HH:MM', 24-hour, local time — what an `<input type="time">` produces. */
export const timeStr = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'expected HH:MM');

export const weightInputSchema = z.object({
  logged_on: dateStr,
  logged_time: timeStr.nullish(),
  // Blank means "not recorded", so it is stored as null rather than as an empty name.
  scale: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((s) => (s ? s : null)),
  weight_kg: z.number().positive().max(500),
  bodyfat_pct: z.number().positive().max(80).nullish(),
  note: z.string().trim().max(500).nullish(),
});
export type WeightInput = z.infer<typeof weightInputSchema>;

export const measurementSiteSchema = z.enum([
  'neck', 'shoulders', 'chest', 'waist', 'hips',
  'left_arm', 'right_arm', 'left_thigh', 'right_thigh', 'left_calf', 'right_calf',
]);
export type MeasurementSite = z.infer<typeof measurementSiteSchema>;

export const measurementInputSchema = z.object({
  logged_on: dateStr,
  site: measurementSiteSchema,
  value_cm: z.number().positive().max(300),
});

/**
 * One day's measurements, saved as a whole: the sites listed are that day's readings and
 * any site left out is removed from the day. That is what makes clearing a field in the
 * form actually clear it, instead of leaving the old number behind.
 */
export const measurementDayInputSchema = z.object({
  logged_on: dateStr,
  values: z
    .record(measurementSiteSchema, z.number().positive().max(300))
    .refine((v) => Object.keys(v).length > 0, {
      message: 'measure at least one site, or delete the day instead',
    }),
});
export type MeasurementDayInput = z.infer<typeof measurementDayInputSchema>;

export const oneRepMaxInputSchema = z.object({
  exercise_id: z.number().int().positive(),
  tested_on: dateStr,
  // 700 kg is over 1,540 lb — above any single a human has pulled, so a slipped decimal
  // is caught while nothing real is rejected.
  weight_kg: z.number().positive().max(700),
  note: z.string().trim().max(500).nullish(),
});
export type OneRepMaxInput = z.infer<typeof oneRepMaxInputSchema>;

/** Correcting a recorded max. The lift is fixed: a max typed under the wrong lift is
 *  deleted and recorded again, rather than quietly moved between histories. */
export const oneRepMaxUpdateSchema = oneRepMaxInputSchema.omit({ exercise_id: true });

/* ------------------------------------------------------------ training */

export const exerciseCategorySchema = z.enum([
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other',
]);

/** The folders in the exercise picker, in the order they are shown. The CHECK in
 *  009_muscle_groups.sql holds the same list. */
export const muscleGroupSchema = z.enum([
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body',
]);
export type MuscleGroup = z.infer<typeof muscleGroupSchema>;

export const exerciseInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: exerciseCategorySchema.default('other'),
  muscle_group: muscleGroupSchema.nullable().default(null),
});

/** Filing an exercise under another muscle group; null takes it out of every folder. */
export const exerciseUpdateSchema = z.object({
  muscle_group: muscleGroupSchema.nullable(),
});

export const setInputSchema = z.object({
  exercise_id: z.number().int(),
  position: z.number().int().nonnegative(),
  reps: z.number().int().positive().max(1000),
  weight_kg: nonNegative.max(1000),
  rpe: z.number().min(1).max(10).nullish(),
  is_warmup: z.union([z.literal(0), z.literal(1)]).default(0),
});

export const workoutInputSchema = z.object({
  performed_on: dateStr,
  name: z.string().trim().max(120).nullish(),
  note: z.string().trim().max(1000).nullish(),
  sets: z.array(setInputSchema).default([]),
});
export type WorkoutInput = z.infer<typeof workoutInputSchema>;

/** The planned default for a lift: 3 x 10. Used by the zod defaults and the web seed. */
export const DEFAULT_TARGET_SETS = 3;
export const DEFAULT_TARGET_REPS = 10;

export const splitPresetKeySchema = z.enum(['ppl', 'upper_lower', 'bro', 'ppl_ul']);
export type SplitPresetKey = z.infer<typeof splitPresetKeySchema>;

const splitDayNameSchema = z.string().trim().min(1).max(60);

/**
 * Either copy a preset, or start a custom split from a list of day names (no lifts yet).
 * start_day rotates the days so the chosen one is position 0. Choosing a starting day is
 * really just reordering.
 */
export const splitCreateSchema = z.union([
  z.object({
    preset: splitPresetKeySchema,
    start_day: z.number().int().nonnegative().default(0),
  }),
  z.object({
    name: z.string().trim().min(1).max(120),
    days: z.array(splitDayNameSchema).min(1).max(14),
    start_day: z.number().int().nonnegative().default(0),
  }),
]);
export type SplitCreateInput = z.infer<typeof splitCreateSchema>;

/** Replaces a day's planned lifts wholesale. Array order is the position. */
export const splitDayExercisesInputSchema = z.object({
  exercises: z
    .array(
      z.object({
        exercise_id: z.number().int(),
        target_sets: z.number().int().positive().max(20).default(DEFAULT_TARGET_SETS),
        target_reps: z.number().int().positive().max(100).default(DEFAULT_TARGET_REPS),
        // Top of a rep range ("6-10"); null for a flat target. Never below target_reps.
        target_reps_max: z.number().int().positive().max(100).nullish().default(null),
      }).refine((x) => x.target_reps_max === null || x.target_reps_max >= x.target_reps, {
        message: "target_reps_max must not be below target_reps",
      }),
    )
    .max(30)
    .refine((xs) => new Set(xs.map((x) => x.exercise_id)).size === xs.length, {
      message: 'an exercise can appear only once per day',
    }),
});

/** A full permutation of the split's day ids, in the new rotation order. */
export const splitDayOrderSchema = z.object({
  day_ids: z.array(z.number().int()).min(1),
});

export const cardioInputSchema = z.object({
  performed_on: dateStr,
  activity: z.string().trim().min(1).max(80),
  duration_min: z.number().positive().max(2000),
  distance_km: nonNegative.max(1000).nullish(),
  kcal: nonNegative.max(20_000).nullish(),
  note: z.string().trim().max(500).nullish(),
});

/* ------------------------------------------------------------ settings */

export const settingsSchema = z.object({
  units: z.enum(['imperial', 'metric']).default('imperial'),
  week_starts_on: z.enum(['sunday', 'monday']).default('sunday'),
});
export type Settings = z.infer<typeof settingsSchema>;
export const settingsPatchSchema = settingsSchema.partial();
