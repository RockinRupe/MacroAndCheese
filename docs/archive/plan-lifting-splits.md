# Plan: lifting splits

Implements [design-lifting-splits.md](design-lifting-splits.md). You should not need to re-read
the design to follow this, but where this plan goes beyond the design or adjusts it, that is called
out in **Deviations from the design** at the end. Read that section before you start.

## Summary

The owner picks a split (PPL, Upper/Lower, Bro split, PPL+UL) and a starting day. From then on the
Train screen shows *"Next: Pull"* with a day picker. **Start** opens the workout builder already
filled with that day's lifts: 3 sets of 10 per lift, with the weight taken from the last time that
lift was done. The owner adjusts, saves, and next time the screen offers the next day in the
rotation.

Why: it removes the "what am I doing today, and what did I lift last time" setup that currently
happens in the owner's head before any logging starts.

Four decisions are fixed and must not be changed:

1. **Editing a day edits the plan.** If the owner removes a lift inside a planned session, it is
   gone from that day permanently.
2. **The weight defaults to the last weight used** for that exercise.
3. **Presets are seed data.** A preset is copied into the owner's own tables when chosen, and
   nothing reads the preset again after that.
4. **"Next" means the day after the last one logged**, not the next calendar day. The owner can
   choose any other day instead.

Existing rules this feature must respect (from `CLAUDE.md`):

- **Weights are stored in kg.** Every new API field that holds a weight is in kg. Conversion to
  the owner's units happens only in the web app, through `displayWeight` / `storeWeight` in
  `shared/src/units.ts`.
- **`node:sqlite` is used only in `server/src/db.ts`.** Routes use the `Db` helper.
- **Day keys come from `todayStr()` / `addDays()`**, never from `toISOString()`.
- **There is no authentication.** Do not add anything that assumes a user.
- **Never edit an applied migration** (CI enforces this). Add a new numbered file.

## Files at a glance

| Action | Path |
|---|---|
| create | `server/migrations/003_lifting_splits.sql` |
| create | `server/src/splitPresets.ts` |
| create | `server/src/routes/splits.ts` |
| modify | `server/src/app.ts` |
| modify | `server/src/routes/export.ts` |
| modify | `shared/src/schemas.ts` |
| create | `server/test/splits.test.ts` |
| modify | `server/test/api.test.ts` |
| modify | `server/test/export.test.ts` (optional, one assertion) |
| modify | `roadmap.md` |

Do not change `workouts`, `workout_sets`, `server/migrations/001_init.sql` or `002_seed_exercises.sql`.

---

## 1. Migration — `server/migrations/003_lifting_splits.sql`

This is the schema from the design, plus one partial unique index and two lookup indexes.

```sql
-- Lifting splits. The PLAN is a living definition (edits stick); each logged workout stays a
-- snapshot of what was actually done. Presets are copied in as seed data and never read again.
-- No change to workouts / workout_sets: a planned session records its day in workouts.name.

CREATE TABLE splits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  preset     TEXT,
  is_active  INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
-- At most one active split, enforced by the database rather than by route code.
CREATE UNIQUE INDEX idx_splits_one_active ON splits (is_active) WHERE is_active = 1;

CREATE TABLE split_days (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  split_id INTEGER NOT NULL REFERENCES splits (id) ON DELETE CASCADE,
  name     TEXT    NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX idx_split_days_split ON split_days (split_id);

CREATE TABLE split_day_exercises (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  split_day_id INTEGER NOT NULL REFERENCES split_days (id) ON DELETE CASCADE,
  exercise_id  INTEGER NOT NULL REFERENCES exercises (id),
  position     INTEGER NOT NULL,
  target_sets  INTEGER NOT NULL DEFAULT 3 CHECK (target_sets > 0),
  target_reps  INTEGER NOT NULL DEFAULT 10 CHECK (target_reps > 0)
);
CREATE INDEX idx_split_day_exercises_day ON split_day_exercises (split_day_id);
```

Notes:

- **`(split_id, position)` is deliberately not UNIQUE.** Reordering rewrites every position inside
  one transaction. A unique constraint would fail partway through a swap and force a two-phase
  update for no benefit.
- **The migration has no seed rows.** The presets live in TypeScript (section 2) because they are
  only read when a split is created.
- Once this file is merged it can never be edited. Get the SQL right the first time, or fix it
  with a later `004_…` file. The muscle-groups note (`docs/archive/design-muscle-groups.md`) will need its
  own migration, which becomes `004`.

## 2. Shared schemas — `shared/src/schemas.ts`

Add these in the `training` section, after `workoutInputSchema`.

```ts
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
```

Day names must be unique within a split, compared case-insensitively. This is enforced in the
route rather than in zod, because the check has to be case-insensitive (see 4.2). The rule exists
because rotation matches `workouts.name` against the day names: two days both called "Push" would
make it ambiguous which one was logged last.

The duplicate-exercise refine matters because the web builder keys exercises by id. A duplicate
would render two blocks that share their sets.

## 3. Presets — `server/src/splitPresets.ts`

This is static data and does not touch the database. Exercises are referenced **by exact name**
(case-sensitive, matching the `UNIQUE` on `exercises.name` and the canonical spellings in
`002_seed_exercises.sql`).

```ts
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

const PUSH: PresetDay = { name: 'Push', exercises: [
  'Bench Press', 'Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise', 'Cable Tricep Pushdown',
] };
const PULL: PresetDay = { name: 'Pull', exercises: [
  'Deadlift', 'Barbell Row', 'Lat Pulldown', 'Face Pull', 'Barbell Curl',
] };
const LEGS: PresetDay = { name: 'Legs', exercises: [
  'Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise',
] };
const UPPER: PresetDay = { name: 'Upper', exercises: [
  'Bench Press', 'Barbell Row', 'Overhead Press', 'Lat Pulldown', 'Barbell Curl', 'Cable Tricep Pushdown',
] };
const LOWER: PresetDay = { name: 'Lower', exercises: [
  'Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise',
] };

export const SPLIT_PRESETS: readonly SplitPreset[] = [
  { key: 'ppl',         name: 'Push / Pull / Legs',  days: [PUSH, PULL, LEGS] },
  { key: 'upper_lower', name: 'Upper / Lower',       days: [UPPER, LOWER] },
  { key: 'bro',         name: 'Bro split',           days: [
    { name: 'Chest',     exercises: ['Bench Press', 'Incline Dumbbell Press', 'Dumbbell Fly', 'Cable Fly', 'Dip'] },
    { name: 'Back',      exercises: ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Seated Cable Row', 'Face Pull'] },
    { name: 'Shoulders', exercises: ['Overhead Press', 'Dumbbell Shoulder Press', 'Lateral Raise', 'Dumbbell Shrug'] },
    { name: 'Arms',      exercises: ['Barbell Curl', 'Hammer Curl', 'Cable Tricep Pushdown', 'Close-Grip Bench Press', 'Dumbbell Skull Crusher'] },
    { name: 'Legs',      exercises: ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise'] },
  ] },
  { key: 'ppl_ul',      name: 'PPL + Upper / Lower', days: [PUSH, PULL, LEGS, UPPER, LOWER] },
];

export function findPreset(key: SplitPresetKey): SplitPreset {
  const preset = SPLIT_PRESETS.find((p) => p.key === key);
  if (!preset) throw new Error(`unknown split preset "${key}"`); // unreachable past zod
  return preset;
}
```

The design gives the PPL and Upper/Lower lists exactly. For the Bro split it only says "4–5 lifts
each from the same pool", so the Bro lists above are this plan's own choice. Every name was
checked against `002_seed_exercises.sql`, and the test in 8.1 enforces that.

## 4. Routes — `server/src/routes/splits.ts`

Follow the style of `training.ts` and `recipes.ts`:

- Export a `splitRoutes(app, db)` function.
- Parse request bodies with `parse(schema, req.body)`.
- Use `notFound` / `badRequest` / `HttpError` from `../errors.js`.
- Do multi-row writes inside `db.tx`.
- Replace child lists wholesale.

Register it in `server/src/app.ts` right after `trainingRoutes(app, db)`.

### 4.1 Row types and read helpers

```ts
interface SplitRow { id: number; name: string; preset: string | null; is_active: 0 | 1; created_at: string }
interface DayRow { id: number; split_id: number; name: string; position: number }
interface PlannedRow {
  id: number; split_day_id: number; exercise_id: number; position: number;
  target_sets: number; target_reps: number;
  name: string; category: string; is_archived: 0 | 1;   // joined from exercises
}

/** A split with its days (by position) and each day's planned lifts (by position). */
export function getSplit(db: Db, id: number): SplitRow & { days: (DayRow & { exercises: PlannedRow[] })[] }

/** One day with its planned lifts, or throws notFound('split day'). */
export function getSplitDay(db: Db, dayId: number): DayRow & { exercises: PlannedRow[] }

function activeSplit(db: Db): SplitRow | undefined   // SELECT * FROM splits WHERE is_active = 1

/** Most recent working (non-warmup) set's weight for an exercise, in kg; null if never done. */
export function lastWeightKg(db: Db, exerciseId: number): number | null
```

SQL for the planned lifts of a day:

```sql
SELECT x.*, e.name, e.category, e.is_archived
  FROM split_day_exercises x JOIN exercises e ON e.id = x.exercise_id
 WHERE x.split_day_id = ?
 ORDER BY x.position ASC, x.id ASC
```

`lastWeightKg` defines "last weight used". Pin this definition with a test:

```sql
SELECT s.weight_kg
  FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
 WHERE s.exercise_id = ? AND s.is_warmup = 0
 ORDER BY w.performed_on DESC, w.id DESC, s.position DESC, s.id DESC
 LIMIT 1
```

The query takes the **last working set of the most recent session**, which is the literal reading
of "the most recent logged set" in the design. Warmups are skipped, because a warmup weight is
not the working weight. The value is returned in kg, as stored. **Never convert it on the
server.**

Performance: this is one query per planned exercise, at most about 6 per request, against an
indexed column (`idx_sets_exercise`). That is fine. Do not batch it yet.

### 4.2 `GET /api/splits/presets`

This returns `SPLIT_PRESETS` as-is. It makes no database calls. The shape is
`{ key, name, days: { name, exercises: string[] }[] }[]`.

### 4.3 `POST /api/splits` → 201, returns `getSplit(db, newId)`

1. `const input = parse(splitCreateSchema, req.body)`.
2. Resolve the source days:
   - If `'preset' in input`: use `findPreset(input.preset)`. The split name is the preset's
     `name`, and the `preset` column is the key.
   - Otherwise: use `input.days.map(name => ({ name, exercises: [] }))`. The split name is
     `input.name`, and `preset` is `null`.
3. Check that day names are unique when compared case-insensitively
   (`new Set(names.map(n => n.toLowerCase())).size === names.length`). If not, throw
   `badRequest('day names must be unique within a split')`.
4. Check that `start_day < days.length`. If not, throw
   `badRequest('start_day is out of range')`. Then rotate the list:
   `days = [...days.slice(start), ...days.slice(0, start)]`.
5. Inside `db.tx(() => { ... })`:
   - `UPDATE splits SET is_active = 0 WHERE is_active = 1`. Old splits are **kept, not deleted**.
   - `INSERT INTO splits (name, preset, is_active) VALUES (?, ?, 1)`.
   - For each day at index `i`, insert a `split_days` row with `position = i`.
   - For each exercise name at index `j`, run
     `SELECT id FROM exercises WHERE name = ?` (exact match, no `COLLATE NOCASE`). **If no row
     is found, throw**
     `new HttpError(500, \`split preset "${key}" names an exercise that does not exist: "${name}"\`)`.
     Because the throw happens inside `db.tx`, everything is rolled back: no half-created split,
     and the previously active split stays active. Then insert the
     `split_day_exercises` row with `position = j` and the default targets.
6. Return 201 with the new split.

A missing preset exercise is a 500, not a 400, because it is a bug in shipped data and not bad
input. Do not skip the missing exercise and carry on. The design says to fail loudly here.

### 4.4 `GET /api/splits/active` → `{ split: Split | null }`

Return `{ split: active ? getSplit(db, active.id) : null }`. The result is wrapped so that "no
split yet" is a normal 200 the UI can render, not a 404 that shows up as an error.

### 4.5 `PUT /api/splits/days/:id` → returns `getSplitDay(db, id)`

This is where decision 1 lives.

1. Convert `id` to a number. If it is not an integer, return `notFound('split day')`.
2. Call `getSplitDay(db, id)` first, so an unknown day returns 404 before any write.
3. `parse(splitDayExercisesInputSchema, req.body)`.
4. Check that every `exercise_id` exists:
   `SELECT id FROM exercises WHERE id IN (...)`. If any is missing, throw
   `badRequest(\`exercise ${id} not found\`)`. Without this check, the foreign key raises a raw
   "FOREIGN KEY constraint failed" error, which surfaces as a 500.
5. In `db.tx`, run `DELETE FROM split_day_exercises WHERE split_day_id = ?`, then insert each
   exercise with `position = index`.
6. An empty list is allowed: a day can have no planned lifts. The day row is kept.

Edits are allowed on days that belong to an inactive split. Nothing in the UI does this, and
blocking it would gain nothing.

### 4.6 `PUT /api/splits/:id/order` → returns `getSplit(db, id)`

This is the reorder route that `Splits.tsx` needs. It is not in the design's route table (see
Deviations).

1. Call `getSplit(db, id)`. If the split does not exist, this returns 404.
2. `parse(splitDayOrderSchema, req.body)`.
3. Check that `day_ids` is an exact permutation of the split's day ids: same length, no
   duplicates, and every id belongs to this split. If not, throw
   `badRequest('day_ids must list every day of the split exactly once')`.
4. In `db.tx`, run `UPDATE split_days SET position = ? WHERE id = ?` for each day, using the
   day's index in `day_ids` as the position.

### 4.7 `GET /api/training/next?day_id=` → `TrainingNext`

This is the one request the Train screen needs. It assembles everything.

```ts
interface TrainingNext {
  split: { id: number; name: string } | null;
  days: { id: number; name: string; position: number }[];   // for the picker
  suggested_day_id: number | null;                          // the rotation's answer
  last_logged: { day_id: number; performed_on: string } | null;
  day: {                                                    // requested day, else suggested
    id: number; name: string; position: number;
    exercises: {
      exercise: { id: number; name: string; category: string; is_archived: 0 | 1 };
      position: number;
      target_sets: number;
      target_reps: number;
      last_weight_kg: number | null;   // kg. Never converted server-side.
    }[];
  } | null;
}
```

Logic:

1. If there is no active split, return
   `{ split: null, days: [], suggested_day_id: null, last_logged: null, day: null }` with status
   200.
2. Load the days ordered by position. There is always at least one, because creation requires
   `min(1)` and no route deletes days.
3. Find the most recent workout that belongs to this split:

   ```sql
   SELECT d.id AS day_id, d.position, w.performed_on
     FROM workouts w
     JOIN split_days d ON d.split_id = $split_id AND d.name = w.name COLLATE NOCASE
    WHERE w.created_at >= $split_created_at
    ORDER BY w.performed_on DESC, w.id DESC
    LIMIT 1
   ```

   The query scopes by `created_at`. See Deviations for why.

4. Pick the suggested day with `nextPosition(match?.position ?? null, days.length)`, then take
   the day at that index in the position-ordered list. Use the index, not the raw `position`
   value, so that gaps in positions cannot break it.

   ```ts
   /** The day after the last one logged; the first day when nothing has been logged yet. */
   export function nextPosition(lastIndex: number | null, dayCount: number): number {
     return lastIndex === null ? 0 : (lastIndex + 1) % dayCount;
   }
   ```

   Note that `match.position` must first be mapped to the day's index in the ordered list. The
   simplest way is `days.findIndex(d => d.id === match.day_id)`.

5. Choose which day to return:
   - If `day_id` is present: if it is not an integer, or not one of this split's days, throw
     `notFound('split day')`.
   - Otherwise, return the suggested day.
6. For each planned exercise of that day, attach `last_weight_kg: lastWeightKg(db, exercise_id)`.

Ordering by `performed_on` rather than `id` means a session back-filled for last Tuesday does not
jump ahead of one logged for yesterday. Calendar gaps do not matter (decision 4): if the owner
logged Pull three weeks ago and nothing since, the answer is still Legs.

### 4.8 `server/src/app.ts`

Add `import { splitRoutes } from './routes/splits.js';` and call `splitRoutes(app, db);` after
`trainingRoutes(app, db);`.

### 4.9 `server/src/routes/export.ts`

Add `'splits'`, `'split_days'` and `'split_day_exercises'` to `TABLES`, after `'cardio_log'`.
The comment on that file promises that export covers every table. Keep the `backupDir()` usage
exactly as it is. This feature does not touch backups.

## 5. `workouts.name`: confirmed safe to use

The design asks you to confirm that nothing depends on `workouts.name` staying null. Findings:

- `server/src/routes/stats.ts` never reads it.
- `getWorkout` passes it through unchanged.
- `Train.tsx` renders `w.name || 'Workout'`.

The design says the UI never sets the field, but that is not quite right: `WorkoutBuilder`
already has a free-text "Name (optional)" input. That has one consequence. If the owner has
typed a name like "Push" or "pull" into a past workout, it matches a split day (the match is
case-insensitive). That is the intended behaviour, and the `created_at` scope limits it to
sessions logged since the split was created.

## 6. Web — NOT IN THIS STAGE

Deliberately deferred. Do not create or modify anything under `web/` in this run: no
`Splits.tsx`, no `PlannedSession.tsx`, no `WorkoutBuilder` extraction or `seed` prop, no
`api.ts` additions. The server half lands and gets reviewed first; the web half is planned
separately afterwards.

## 7. Edge cases and error handling (checklist)

| Case | Behaviour |
|---|---|
| No active split | `/training/next` returns `split: null` (200). The Train screen shows "Choose a split". `/splits/active` returns `{ split: null }`. |
| Nothing logged since the split was created | The suggestion is the first day by position. |
| Last logged day is the final day | Wraps to the first day (`% dayCount`). |
| A workout logged under the same day name before this split existed | Ignored, because of the `created_at >= split.created_at` scope. |
| Free-text workout name matches a day name in different case | Counts, via `COLLATE NOCASE`. |
| Back-filled session with an older `performed_on` | Does not affect the suggestion unless it is the latest by `performed_on`. |
| Two workouts on the same date | Tie broken by `w.id DESC`. |
| `day_id` not in the active split, or not numeric | 404 `split day not found`. |
| Preset names an exercise that is missing | 500 that names the preset and the exercise. The transaction rolls back and the old split stays active. |
| Duplicate day names (case-insensitive) in a custom split | 400. |
| `start_day` out of range | 400. |
| Unknown `exercise_id` in `PUT /splits/days/:id` | 400 `exercise N not found` (checked before the foreign key can fire). |
| Same exercise twice in one day | 400 from the zod refine. |
| Empty exercise list for a day | Allowed. The day stays, and Start seeds an empty builder with the picker closed. |
| Reorder ids that are not an exact permutation | 400. |
| Exercise never done (`last_weight_kg` null) | Seeded rows have no weight, and Save is blocked until the owner enters one (0 is valid). |
| Most recent session for an exercise was warmups only | `lastWeightKg` falls through to the latest working set from earlier sessions, or null. |
| Archived exercise in a plan | Still listed and loggable. There is no exercise-archive UI today, so this is not special-cased. |
| Plan write-back fails after the workout saved | The workout is kept, and the toast says the plan was not updated. |
| Two active splits | Impossible: the partial unique index rejects it, and creation deactivates the old split in the same transaction. |
| Switching splits | The old split row and its days are kept (`is_active = 0`). There is no reactivation UI (out of scope). |

## 8. Tests

The server uses vitest with `app.inject` against `openDb(':memory:')`, the same setup as
`server/test/training.test.ts`. Copy that file's `beforeEach` / `afterEach` and its `Any` alias.
The web package has no test harness, and adding one is out of scope.

### 8.1 New: `server/test/splits.test.ts`

Helpers:

```ts
const exerciseId = (name: string) =>
  app.db.get<{ id: number }>('SELECT id FROM exercises WHERE name = ?', [name])!.id;

async function createSplit(payload: object) { /* POST /api/splits, expect 201, return json */ }

async function logDay(date: string, name: string, sets: { exercise: string; reps: number; kg: number; warmup?: 0 | 1 }[] = [])
  { /* POST /api/workouts with name; default one Bench Press set if sets is empty */ }
```

Cases:

**`describe('presets')`**

- `GET /api/splits/presets` returns the four keys, `ppl, upper_lower, bro, ppl_ul`, and PPL+UL
  has days `['Push','Pull','Legs','Upper','Lower']`.
- **Every preset exercise exists in the seeded library.** For every name in every preset, look
  it up with an exact match in a fresh database and expect a row. This catches a typo in
  `splitPresets.ts` before the owner ever sees it.

**`describe('creating a split')`**

- Creating from `ppl` copies its days and lifts. `GET /api/splits/active` returns 3 days in
  order Push/Pull/Legs, Push has 5 lifts in preset order, and every lift has `target_sets` 3 and
  `target_reps` 10.
- `start_day: 2` on `ppl` gives the order Legs, Push, Pull.
- **Creating a second split deactivates the first and keeps it.** Create `ppl` then
  `upper_lower`. `/active` returns Upper/Lower, and
  `SELECT COUNT(*) FROM splits WHERE is_active = 1` is 1. The PPL row still exists with
  `is_active = 0` and still has its 3 days.
- Custom split: `{ name: 'Mine', days: ['A', 'B'] }` creates 2 days with no lifts.
  `preset` is null.
- Duplicate day names `['Push', 'push']` return 400. `start_day: 5` on a 3-day split returns 400.
- **A preset naming a missing exercise fails loudly.** Create `upper_lower` first. Then run
  `app.db.run("DELETE FROM exercises WHERE name = 'Face Pull'")`; this is safe on a fresh
  database because nothing references it yet. POST `{ preset: 'ppl' }` and expect status 500 with
  an error containing `Face Pull`. Then check that the transaction rolled back: `/active` still
  returns Upper/Lower, and no split with `preset = 'ppl'` exists.

**`describe('editing a day')`** (the regression test for decision 1)

- Create `ppl`. Take the Pull day and PUT its lifts without Lat Pulldown and with Dumbbell Curl
  appended. Re-fetch `/api/splits/active`: Pull has no Lat Pulldown, Dumbbell Curl is last, and
  the other days are unchanged.
- **Edits persist into the next planned session.** After that edit,
  `GET /api/training/next?day_id=<pull>` lists exactly the edited lifts.
- An unknown day id returns 404. An unknown exercise id returns 400. A duplicate exercise id
  returns 400. An empty list returns 200, and the day has 0 lifts.

**`describe('reordering')`**

- PUT `/api/splits/:id/order` with the reversed ids reverses the rotation.
- A non-permutation (a missing id, a duplicate, or an id from another split) returns 400.

**`describe('GET /api/training/next')`**

- No split: returns `split: null` and `day: null`.
- **Nothing logged: returns the first day.** For `ppl`, `day.name` is `'Push'` and
  `suggested_day_id` is Push's id.
- **Returns the day after the last one logged.** Log `'Push'` on 03-01 and the suggestion is
  Pull. Then log `'Pull'` on 03-03 and the suggestion is Legs.
- Wraps around: log `'Legs'` and the suggestion is Push.
- Calendar gaps do not matter: log `'Push'` on 01-01, and on any later "today" the suggestion is
  still Pull. The route uses no date input, so just assert the suggestion.
- Uses `performed_on`, not insert order: log `'Pull'` on 03-05, then back-fill `'Push'` on
  03-01. The suggestion is Legs.
- Ignores non-matching workouts: an unnamed workout or `'Cardio day'` logged after `'Push'`
  leaves the suggestion at Pull.
- Name matching is case-insensitive: logging `'pull'` gives a suggestion of Legs.
- Only counts sessions since the split was created: log `'Push'`, then run
  `UPDATE workouts SET created_at = '2000-01-01 00:00:00'` and create `ppl`. The suggestion is
  Push (the first day), not Pull.
- `?day_id=` returns that day even when it is not the suggestion, and `suggested_day_id` is
  unchanged. A `day_id` from an inactive split returns 404.

**`describe('last_weight_kg')`**

- **It comes from the most recent logged set of that exercise.** Bench 3×10 @ 60 on 03-01, then
  sets of 62.5 and 65 on 03-08. On the Push day, Bench has `last_weight_kg` 65 (the last working
  set of the latest session).
- **It is null when there is none.** Overhead Press, never logged, gives `null`.
- Warmups are ignored: the latest session has a warmup at 40 after a working set at 60, so the
  value is 60.
- It is in kg regardless of the units setting: PATCH `/api/settings { units: 'imperial' }`,
  log 100 kg, and expect `last_weight_kg` to be exactly 100.
- It is independent of the split: a Bench set logged under any workout name counts.

### 8.2 Modified: `server/test/api.test.ts`

Line 56: change `db: 2` to `db: 3`. This change is expected. It is a migration count, not a
storage-rule failure. **Do not touch any other assertion in this file or in
`server/test/recipes.test.ts`.** If either file fails for any other reason, the change is wrong.

### 8.3 Optional: `server/test/export.test.ts`

Add one assertion that `GET /api/export.json` includes the `splits`, `split_days` and
`split_day_exercises` keys.

### 8.4 Must stay green unchanged

`training.test.ts`, `recipes.test.ts`, `nutrition.test.ts`, `units.test.ts`, and the rest of
`api.test.ts` and `export.test.ts`.

## 9. Implementation order

Each step leaves the tree green. Run `npm test` from the root and `npx tsc --noEmit` in
`server/` and `web/` after each one.

1. **Migration and count bump.** Add `003_lifting_splits.sql` and set `db: 3` in
   `api.test.ts`. Run the tests.
2. **Shared schemas.** Add the schemas and constants in `shared/src/schemas.ts`.
3. **Presets.** Add `server/src/splitPresets.ts`, `GET /api/splits/presets`, and the
   "every preset exercise exists" test.
4. **Create and read.** Add `POST /api/splits`, `GET /api/splits/active` and `getSplit`. Write
   the tests for creation, deactivation and fail-loudly.
5. **Edit and reorder.** Add `PUT /api/splits/days/:id` and `PUT /api/splits/:id/order`. Write
   the decision-1 regression tests.
6. **Next.** Add `GET /api/training/next`, `lastWeightKg` and `nextPosition`. Write the rotation
   and last-weight tests.
7. **Export.** Add the three tables to `export.ts`, plus the optional assertion.
8. **Stop here.** The web steps (builder extraction, api client, seed prop, Train wiring,
   Splits page, manual phone check) are a separate stage and are not part of this run.

14. **Docs.**
    - In `roadmap.md`, replace the "Lifting splits — designed, ready to build" entry with a
      short "built" note pointing at this plan, or remove it, matching how finished work moves
      to the plan or design files. Add the follow-ups listed below as new roadmap bullets
      rather than starting a separate list.
    - Change the status line of `design-lifting-splits.md` to "built" only after the owner
      agrees.

## Deviations from the design (for the owner to accept or veto)

1. **Rotation counts only workouts created since the split was created**
   (`w.created_at >= splits.created_at`).
   - The design says that just after switching splits, nothing matches and the first day is
     offered. That assumption fails when splits share day names: going from PPL to PPL+UL, both
     have "Push".
   - Without this scope, the chosen starting day would also be overridden by any old session
     with a matching name.
   - The change uses an existing column and adds no pointer, so "the log is the state" still
     holds within a split.
   - To revert: delete the `WHERE` line and the matching test.
2. **Two additions to the API.**
   - `PUT /api/splits/:id/order`, because the design's `Splits.tsx` "reorder days" needs a
     route, and none of the five does that.
   - `POST /api/splits` takes a `start_day` value, and its "empty" form takes day names. A split
     with zero days could never be filled in, because there is no add-day route.
3. **`?day_id=` on `GET /api/training/next`,** so the day picker gets the chosen day's lifts and
   last weights in one request, the same as the suggested day.
4. **The seed is an object**, `{ dayId, dayName, exercises }`, not a bare list, because the
   write-back and `workouts.name` need the day.
5. **Write-back happens on Save, not on each tap.** Cancelling a planned session leaves the plan
   untouched. Only adding or removing lifts writes back; changing reps or weight does not.
6. **The Bro split lift lists are this plan's choice.** The design only said "4–5 each".
7. **Day names must be unique within a split** (case-insensitive), because rotation matches on
   name. This rules out a six-day PPL×2 with repeated names. Add that to the roadmap as a known
   gap if the owner wants it.

## Out of scope (unchanged from the design)

Out of scope:

- Progression schemes, deloads and periodisation.
- Muscle-group folders. Sequence them after this work; that migration becomes `004`.
- Any food-side change.

Also not built here (list them in `roadmap.md`):

- Reactivating a previous split.
- Renaming a split or its days.
- Adding or removing days on an existing split.
- Editing target sets and reps from the UI. The column and route support it; only the UI is
  missing.
