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

export const mealSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
export type Meal = z.infer<typeof mealSchema>;
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const foodSourceSchema = z.enum(['manual', 'usda', 'recipe']);

/* ---------------------------------------------------------------- foods */

/** Macros are ALWAYS per 100g. `serving_grams` describes one serving of the food. */
export const foodInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(200).nullish(),
  serving_label: z.string().trim().max(100).default('serving'),
  serving_grams: z.number().positive().max(10_000),
  kcal: nonNegative.max(2000),
  protein_g: nonNegative.max(200),
  carb_g: nonNegative.max(200),
  fat_g: nonNegative.max(200),
  fiber_g: nonNegative.max(200).default(0),
});
export type FoodInput = z.infer<typeof foodInputSchema>;

export const foodSchema = foodInputSchema.extend({
  id: z.number().int(),
  source: foodSourceSchema,
  fdc_id: z.string().nullable(),
  is_archived: z.union([z.literal(0), z.literal(1)]),
  created_at: z.string(),
});
export type Food = z.infer<typeof foodSchema>;

export const foodPatchSchema = foodInputSchema.partial().extend({
  is_archived: z.union([z.literal(0), z.literal(1)]).optional(),
});

/* ------------------------------------------------------------- food log */

export const logEntryInputSchema = z
  .object({
    logged_on: dateStr,
    meal: mealSchema,
    food_id: z.number().int().nullish(),
    recipe_id: z.number().int().nullish(),
    grams: z.number().positive().max(10_000),
    note: z.string().trim().max(500).nullish(),
  })
  .refine((v: { food_id?: number | null; recipe_id?: number | null }) =>
    (v.food_id == null) !== (v.recipe_id == null), {
    message: 'provide exactly one of food_id or recipe_id',
  });
export type LogEntryInput = z.infer<typeof logEntryInputSchema>;

export const logEntryPatchSchema = z.object({
  meal: mealSchema.optional(),
  grams: z.number().positive().max(10_000).optional(),
  note: z.string().trim().max(500).nullish(),
});

export const macrosSchema = z.object({
  kcal: z.number(),
  protein_g: z.number(),
  carb_g: z.number(),
  fat_g: z.number(),
  fiber_g: z.number(),
});
export type MacrosDTO = z.infer<typeof macrosSchema>;

/* ------------------------------------------------------------- recipes */

export const recipeInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  note: z.string().trim().max(500).nullish(),
  servings: z.number().positive().max(100).default(1),
  items: z
    .array(
      z.object({
        food_id: z.number().int(),
        grams: z.number().positive().max(10_000),
      }),
    )
    .min(1),
});
export type RecipeInput = z.infer<typeof recipeInputSchema>;

/* -------------------------------------------------------------- weight */

export const weightInputSchema = z.object({
  logged_on: dateStr,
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

export const oneRepMaxInputSchema = z.object({
  exercise_id: z.number().int().positive(),
  tested_on: dateStr,
  // 700 kg is over 1,540 lb — above any single a human has pulled, so a slipped decimal
  // is caught while nothing real is rejected.
  weight_kg: z.number().positive().max(700),
  note: z.string().trim().max(500).nullish(),
});
export type OneRepMaxInput = z.infer<typeof oneRepMaxInputSchema>;

/* ------------------------------------------------------------ training */

export const exerciseCategorySchema = z.enum([
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other',
]);

export const exerciseInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: exerciseCategorySchema.default('other'),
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

/* ---------------------------------------------------- targets & settings */

export const targetInputSchema = z.object({
  effective_from: dateStr,
  kcal: nonNegative.max(20_000),
  protein_g: nonNegative.max(1000),
  carb_g: nonNegative.max(2000),
  fat_g: nonNegative.max(1000),
});
export type TargetInput = z.infer<typeof targetInputSchema>;

export const settingsSchema = z.object({
  units: z.enum(['imperial', 'metric']).default('imperial'),
  week_starts_on: z.enum(['sunday', 'monday']).default('sunday'),
});
export type Settings = z.infer<typeof settingsSchema>;
export const settingsPatchSchema = settingsSchema.partial();
