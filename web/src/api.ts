import type {
  MeasurementDayInput,
  MeasurementSummary,
  MilestoneStatus,
  MuscleGroup,
  Settings,
  VolumeGoal,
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
      // Only claim JSON when there is some. Fastify rejects a request that says
      // application/json and carries an empty body, which is every DELETE — so with the header
      // always set, deleting a workout, a log entry or a weigh-in failed outright.
      headers: init?.body === undefined ? undefined : { 'content-type': 'application/json' },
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

/**
 * A file belonging to the 3D exercise demos, from web/public/exercise-demos. Not an API call,
 * but it lives here so a failed download reads the same as any other failed request.
 */
export async function demoFile(path: string, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(0, "Can't reach the server. Is your PC awake and Tailscale connected?");
  }
  // The server answers an unknown path with the app shell and a 200, so a missing file
  // arrives as HTML rather than as a 404.
  if (!res.ok || res.headers.get('content-type')?.startsWith('text/html')) {
    throw new ApiError(res.status, 'This demo is missing from the server.');
  }
  return res;
}

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/* ----------------------------------------------------------------- types */

export interface WeighIn {
  id: number;
  logged_on: string;
  /** 'HH:MM' local; null for weigh-ins logged before times were recorded. */
  logged_time: string | null;
  scale: string | null;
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
  /** The picker folder it is filed in; null until a hand-typed lift is given one. */
  muscle_group: MuscleGroup | null;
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
  volume: VolumeGoal;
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

export interface WeekStat {
  week_start: string;
  weight_avg_kg: number | null;
  weight_change_kg: number | null;
  volume_kg: number;
  workouts: number;
  cardio_min: number;
}

/* ------------------------------------------------------------------- api */

export const api = {
  health: () => request<{ ok: boolean; db: number; time: string }>('/health'),

  weight: (days?: number) => request<WeightSeries>(`/weight${days ? `?days=${days}` : ''}`),
  weightScales: () => request<string[]>('/weight/scales'),
  saveWeight: (input: {
    logged_on: string;
    logged_time?: string | null;
    scale?: string | null;
    weight_kg: number;
    bodyfat_pct?: number | null;
    note?: string | null;
  }) => send<WeightSeries>('PUT', '/weight', input),
  deleteWeight: (date: string) => send<WeightSeries>('DELETE', `/weight/${date}`),

  measurements: () => request<MeasurementSummary>('/measurements/summary'),
  saveMeasurementDay: (input: MeasurementDayInput) =>
    send<MeasurementSummary>('PUT', '/measurements/day', input),
  deleteMeasurementDay: (date: string) =>
    send<MeasurementSummary>('DELETE', `/measurements/day/${date}`),

  oneRepMax: () => request<StrengthState>('/one-rep-max'),
  saveOneRepMax: (input: {
    exercise_id: number;
    tested_on: string;
    weight_kg: number;
    note?: string | null;
  }) => send<StrengthSave>('PUT', '/one-rep-max', input),
  updateOneRepMax: (
    id: number,
    input: { tested_on: string; weight_kg: number; note?: string | null },
  ) => send<StrengthSave>('PATCH', `/one-rep-max/${id}`, input),
  deleteOneRepMax: (id: number) => send<StrengthState>('DELETE', `/one-rep-max/${id}`),

  exercises: (q?: string) =>
    request<Exercise[]>(`/exercises${q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
  createExercise: (name: string, category: string) =>
    send<Exercise>('POST', '/exercises', { name, category }),
  moveExercise: (id: number, muscle_group: MuscleGroup | null) =>
    send<Exercise>('PATCH', `/exercises/${id}`, { muscle_group }),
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

  settings: () => request<Settings>('/settings'),
  updateSettings: (patch: Partial<Settings>) => send<Settings>('PATCH', '/settings', patch),

  weeklyStats: (weeks = 12) =>
    request<{ from: string; to: string; weeks: WeekStat[] }>(`/stats/weekly?weeks=${weeks}`),

  backupNow: () => send<{ ok: boolean; path: string; dir: string }>('POST', '/backup'),
  backups: () =>
    request<{ name: string; size: number; created: string }[]>('/backup'),
};
