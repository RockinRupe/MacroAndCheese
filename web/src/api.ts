import type {
  Food,
  FoodInput,
  Macros,
  MacroTarget,
  Meal,
  MilestoneStatus,
  Settings,
  TargetInput,
  TargetProgress,
} from '@shared/index.js';

/* ------------------------------------------------------------- transport */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      headers: { 'content-type': 'application/json' },
      ...init,
    });
  } catch {
    // Almost always Tailscale down or the PC asleep — say so rather than "failed to fetch".
    throw new ApiError(0, "Can't reach the server. Is your PC awake and Tailscale connected?");
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/* ----------------------------------------------------------------- types */

export interface FoodRow extends Food {
  log_count?: number;
  last_logged_on?: string | null;
}

export interface LogEntry extends Macros {
  id: number;
  logged_on: string;
  meal: Meal;
  food_id: number | null;
  recipe_id: number | null;
  label: string;
  grams: number;
  note: string | null;
  serving_label: string | null;
  serving_grams: number | null;
}

export interface UsdaHit {
  fdc_id: string;
  name: string;
  brand: string | null;
  data_type: string;
  serving_grams: number;
  serving_label: string;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  fiber_g: number;
  imported: boolean;
}

export interface RecipeItem extends Macros {
  id: number;
  food_id: number;
  name: string;
  brand: string | null;
  grams: number;
}

export interface Recipe {
  id: number;
  name: string;
  note: string | null;
  servings: number;
  is_archived: 0 | 1;
  items: RecipeItem[];
  total_grams: number;
  totals: Macros;
  per_serving: Macros & { grams: number };
}

export interface RecipeInput {
  name: string;
  note?: string | null;
  servings: number;
  items: { food_id: number; grams: number }[];
}

export interface WeighIn {
  id: number;
  logged_on: string;
  weight_kg: number;
  bodyfat_pct: number | null;
  note: string | null;
  trend_kg: number;
}

export interface WeightSeries {
  points: WeighIn[];
  latest: WeighIn | null;
  change_kg: number | null;
  average_kg: number | null;
}

export interface Exercise {
  id: number;
  name: string;
  category: string;
  is_archived: 0 | 1;
  set_count?: number;
  last_performed_on?: string | null;
}

export interface WorkoutSet {
  id: number;
  exercise_id: number;
  position: number;
  reps: number;
  weight_kg: number;
  rpe: number | null;
  is_warmup: 0 | 1;
}

export interface Workout {
  id: number;
  performed_on: string;
  name: string | null;
  note: string | null;
  exercises: { exercise_id: number; name: string; sets: WorkoutSet[] }[];
  set_count: number;
  volume_kg: number;
}

export interface ExerciseHistory {
  exercise: Exercise;
  last: { workout_id: number; performed_on: string; sets: WorkoutSet[] } | null;
  history: { workout_id: number; performed_on: string; sets: WorkoutSet[] }[];
  best: { reps: number; weight_kg: number; performed_on: string; e1rm_kg: number } | null;
}

export interface SplitDayExercise {
  id: number;
  exercise_id: number;
  name: string;
  category: string;
  is_archived: number;
  position: number;
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
}

export interface SplitDay {
  id: number;
  split_id: number;
  name: string;
  position: number;
  exercises: SplitDayExercise[];
}

export interface Split {
  id: number;
  name: string;
  preset: string | null;
  is_active: number;
  created_at: string;
  days: SplitDay[];
}

/** A lift as a preset ships it, before it is copied into a split. */
export interface PresetLift {
  name: string;
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
}

export interface SplitPreset {
  key: string;
  name: string;
  days: { name: string; exercises: PresetLift[] }[];
}

/** A row in the "previous splits" list: enough to recognise one, not the whole plan. */
export interface SplitSummary {
  id: number;
  name: string;
  preset: string | null;
  is_active: number;
  created_at: string;
  days: string[];
}

/** One planned lift, ready to log. last_weight_kg is kg and null when never done. */
export interface PlannedLift {
  exercise: Exercise;
  position: number;
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
  last_weight_kg: number | null;
}

export interface OneRepMaxEntry {
  id: number;
  exercise_id: number;
  tested_on: string;
  weight_kg: number;
  note: string | null;
}

export interface TrackedLift {
  exercise: { id: number; name: string };
  /** Heaviest ever, which is the headline — not necessarily the most recent attempt. */
  best: OneRepMaxEntry | null;
  latest: OneRepMaxEntry | null;
  /** Newest first. */
  history: OneRepMaxEntry[];
}

export interface StrengthState {
  lifts: TrackedLift[];
  total_kg: number;
  milestones: MilestoneStatus[];
}

/** A save also reports what it just unlocked, worked out server-side. */
export interface StrengthSave extends StrengthState {
  unlocked: MilestoneStatus[];
}

export interface TrainingNext {
  split: { id: number; name: string } | null;
  days: { id: number; name: string; position: number }[];
  suggested_day_id: number | null;
  last_logged: { day_id: number; performed_on: string } | null;
  day: { id: number; name: string; position: number; exercises: PlannedLift[] } | null;
}

export interface CardioEntry {
  id: number;
  performed_on: string;
  activity: string;
  duration_min: number;
  distance_km: number | null;
  kcal: number | null;
  note: string | null;
}

export interface MealGroup {
  meal: Meal;
  entries: LogEntry[];
  totals: Macros;
}

export interface DayLog {
  date: string;
  meals: MealGroup[];
  totals: Macros;
  target: MacroTarget;
  progress: Record<keyof MacroTarget, TargetProgress>;
}

export interface WeekStat {
  week_start: string;
  kcal_avg: number | null;
  protein_avg: number | null;
  days_logged: number;
  weight_avg_kg: number | null;
  weight_change_kg: number | null;
  volume_kg: number;
  workouts: number;
  cardio_min: number;
}

/* ------------------------------------------------------------------- api */

export const api = {
  health: () => request<{ ok: boolean; db: number; time: string }>('/health'),

  foods: (q?: string) =>
    request<FoodRow[]>(`/foods${q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
  frequentFoods: () => request<FoodRow[]>('/foods/frequent'),
  food: (id: number) => request<Food>(`/foods/${id}`),
  createFood: (input: FoodInput) => send<Food>('POST', '/foods', input),
  updateFood: (id: number, patch: Partial<FoodInput> & { is_archived?: 0 | 1 }) =>
    send<Food>('PATCH', `/foods/${id}`, patch),
  deleteFood: (id: number) =>
    send<{ deleted: boolean; archived: boolean }>('DELETE', `/foods/${id}`),

  usdaStatus: () => request<{ configured: boolean }>('/foods/usda/status'),
  usdaSearch: (q: string) => request<UsdaHit[]>(`/foods/usda?q=${encodeURIComponent(q)}`),
  importUsda: (fdc_id: string) => send<Food>('POST', '/foods/import-usda', { fdc_id }),

  recipes: () => request<Recipe[]>('/recipes'),
  recipe: (id: number) => request<Recipe>(`/recipes/${id}`),
  createRecipe: (input: RecipeInput) => send<Recipe>('POST', '/recipes', input),
  updateRecipe: (id: number, input: RecipeInput) => send<Recipe>('PUT', `/recipes/${id}`, input),
  deleteRecipe: (id: number) =>
    send<{ deleted: boolean; archived: boolean }>('DELETE', `/recipes/${id}`),

  weight: (days?: number) => request<WeightSeries>(`/weight${days ? `?days=${days}` : ''}`),
  saveWeight: (input: {
    logged_on: string;
    weight_kg: number;
    bodyfat_pct?: number | null;
    note?: string | null;
  }) => send<WeightSeries>('PUT', '/weight', input),
  deleteWeight: (date: string) => send<WeightSeries>('DELETE', `/weight/${date}`),

  oneRepMax: () => request<StrengthState>('/one-rep-max'),
  saveOneRepMax: (input: {
    exercise_id: number;
    tested_on: string;
    weight_kg: number;
    note?: string | null;
  }) => send<StrengthSave>('PUT', '/one-rep-max', input),
  deleteOneRepMax: (id: number) => send<StrengthState>('DELETE', `/one-rep-max/${id}`),

  exercises: (q?: string) =>
    request<Exercise[]>(`/exercises${q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
  createExercise: (name: string, category: string) =>
    send<Exercise>('POST', '/exercises', { name, category }),
  exerciseHistory: (id: number) => request<ExerciseHistory>(`/exercises/${id}/history`),

  trainingDay: (date: string) =>
    request<{ date: string; workouts: Workout[]; cardio: CardioEntry[] }>(
      `/training/day?date=${date}`,
    ),
  createWorkout: (input: {
    performed_on: string;
    name?: string | null;
    note?: string | null;
    sets: Omit<WorkoutSet, 'id'>[];
  }) => send<Workout>('POST', '/workouts', input),
  updateWorkout: (
    id: number,
    input: {
      performed_on: string;
      name?: string | null;
      note?: string | null;
      sets: Omit<WorkoutSet, 'id'>[];
    },
  ) => send<Workout>('PUT', `/workouts/${id}`, input),
  deleteWorkout: (id: number) => send<{ deleted: boolean }>('DELETE', `/workouts/${id}`),

  createCardio: (input: {
    performed_on: string;
    activity: string;
    duration_min: number;
    distance_km?: number | null;
    kcal?: number | null;
  }) => send<CardioEntry>('POST', '/cardio', input),
  deleteCardio: (id: number) => send<{ deleted: boolean }>('DELETE', `/cardio/${id}`),

  splitPresets: () => request<SplitPreset[]>('/splits/presets'),
  activeSplit: () => request<{ split: Split | null }>('/splits/active'),
  splits: () => request<SplitSummary[]>('/splits'),
  activateSplit: (id: number) => send<Split>('PUT', `/splits/${id}/activate`, {}),
  createSplit: (
    input:
      | { preset: string; start_day: number }
      | { name: string; days: string[]; start_day: number },
  ) => send<Split>('POST', '/splits', input),
  updateSplitDay: (
    dayId: number,
    exercises: {
      exercise_id: number;
      target_sets: number;
      target_reps: number;
      target_reps_max: number | null;
    }[],
  ) => send<SplitDay>('PUT', `/splits/days/${dayId}`, { exercises }),
  reorderSplitDays: (splitId: number, dayIds: number[]) =>
    send<Split>('PUT', `/splits/${splitId}/order`, { day_ids: dayIds }),
  trainingNext: (dayId?: number) =>
    request<TrainingNext>(`/training/next${dayId === undefined ? '' : `?day_id=${dayId}`}`),

  day: (date: string) => request<DayLog>(`/log?date=${date}`),
  addLog: (input: {
    logged_on: string;
    meal: Meal;
    food_id?: number;
    recipe_id?: number;
    grams: number;
    note?: string;
  }) => send<DayLog & { id: number }>('POST', '/log', input),
  updateLog: (id: number, patch: { meal?: Meal; grams?: number; note?: string | null }) =>
    send<DayLog>('PATCH', `/log/${id}`, patch),
  deleteLog: (id: number) => send<DayLog>('DELETE', `/log/${id}`),
  repeatLog: (id: number, date: string, meal?: Meal) =>
    send<DayLog>('POST', `/log/${id}/repeat`, { date, meal }),

  targets: () => request<(TargetInput & { effective_from: string })[]>('/targets'),
  effectiveTarget: (date: string) => request<MacroTarget>(`/targets/effective?date=${date}`),
  saveTarget: (input: TargetInput) => send<MacroTarget>('PUT', '/targets', input),

  settings: () => request<Settings>('/settings'),
  updateSettings: (patch: Partial<Settings>) => send<Settings>('PATCH', '/settings', patch),
  saveUsdaKey: (key: string) =>
    send<{ configured: boolean }>('PUT', '/settings/usda-key', { key }),

  weeklyStats: (weeks = 12) =>
    request<{ from: string; to: string; weeks: WeekStat[] }>(`/stats/weekly?weeks=${weeks}`),

  backupNow: () => send<{ ok: boolean; path: string; dir: string }>('POST', '/backup'),
  backups: () =>
    request<{ name: string; size: number; created: string }[]>('/backup'),
};
