# Plan: lifting splits — web half

The server half is built and pushed (`a9b8e8f`). This plan covers only `web/`, plus the two
doc updates at the end. Implements the UI described in `design-lifting-splits.md`.

Read §0 before starting; several constraints here are not guessable from the code.

## 0. Constraints that must hold

- **No `fetch(` outside `web/src/api.ts`.** CI fails on a `fetch(` in any `.tsx`. Every call
  goes through the `api` object.
- **Weights: kg in state, converted only for display.** `Draft.weight_kg` is kg.
  `last_weight_kg` from the API is kg. Seeding is therefore a direct copy with **no
  conversion**. `displayWeight` / `storeWeight` from `@shared/index.js` are used only where a
  number is shown to or typed by the owner — `ExerciseBlock` already does this correctly;
  copy its approach, do not invent a second one.
- **A seeded session must save `name` = the day's name** (`'Push'`). The server's rotation
  matches `workouts.name` against day names, so a planned session saved without its name
  breaks "what's next" silently. This is the single most important line in this plan.
- Dates come from `todayStr()` / `addDays()`, never `toISOString()`.
- No test harness exists in `web/`, and adding one is out of scope. Verification is
  `npm --prefix web run typecheck` and `npm run build`, both of which must pass, plus the
  manual checklist in §7 which the owner will run.

## 1. `web/src/api.ts` — types and methods

Add beside the other response interfaces:

```ts
export interface SplitDayExercise {
  id: number;
  exercise_id: number;
  name: string;
  category: string;
  is_archived: number;
  position: number;
  target_sets: number;
  target_reps: number;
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

export interface SplitPreset {
  key: string;
  name: string;
  days: { name: string; exercises: string[] }[];
}

/** One planned lift, ready to log. last_weight_kg is kg and null when never done. */
export interface PlannedLift {
  exercise: Exercise;
  position: number;
  target_sets: number;
  target_reps: number;
  last_weight_kg: number | null;
}

export interface TrainingNext {
  split: { id: number; name: string } | null;
  days: { id: number; name: string; position: number }[];
  suggested_day_id: number | null;
  last_logged: { day_id: number; performed_on: string } | null;
  day: { id: number; name: string; position: number; exercises: PlannedLift[] } | null;
}
```

Methods on the `api` object, grouped with the other training entries:

```ts
splitPresets: () => request<SplitPreset[]>('/splits/presets'),
activeSplit: () => request<{ split: Split | null }>('/splits/active'),
createSplit: (input: { preset: string; start_day: number } | { name: string; days: string[]; start_day: number }) =>
  send<Split>('POST', '/splits', input),
updateSplitDay: (
  dayId: number,
  exercises: { exercise_id: number; target_sets: number; target_reps: number }[],
) => send<SplitDay>('PUT', `/splits/days/${dayId}`, { exercises }),
reorderSplitDays: (splitId: number, dayIds: number[]) =>
  send<Split>('PUT', `/splits/${splitId}/order`, { day_ids: dayIds }),
trainingNext: (dayId?: number) =>
  request<TrainingNext>(`/training/next${dayId === undefined ? '' : `?day_id=${dayId}`}`),
```

Verify the response field names against `server/src/routes/splits.ts` as you go rather than
trusting this plan — if they disagree, the server is right.

## 2. Move `WorkoutBuilder` out of `Train.tsx` first, unchanged

`Train.tsx` is 563 lines. Create `web/src/components/WorkoutBuilder.tsx` and move
`WorkoutBuilder`, `ExerciseBlock` and `ExercisePicker` into it **with no behaviour change**,
exporting `WorkoutBuilder` (and `type Draft`). `Train.tsx` imports it.

Do this as its own step and confirm `npm --prefix web run typecheck` passes before touching
behaviour. A pure move that typechecks is a safe baseline; mixing the move with the new
feature makes a regression impossible to locate.

## 3. `WorkoutBuilder` gains an optional `seed` prop

```ts
seed?: {
  dayId: number;
  dayName: string;
  exercises: PlannedLift[];
};
```

Behaviour when `seed` is present:

- `name` initialises to `seed.dayName` (not the empty string). The existing name input stays
  editable and visible.
- `picked` initialises to `seed.exercises.map((x) => x.exercise)`, so the exercise cards render
  immediately and `picking` starts `false` rather than `true`.
- `sets` initialises to `target_sets` draft rows per exercise, each
  `{exercise_id, position, reps: target_reps, weight_kg: last_weight_kg, rpe: null, is_warmup: 0}`.
  **Where `last_weight_kg` is null, generate no rows for that exercise** — the card still
  appears, with its own inputs, and the owner types the first weight. Seeding `weight_kg: 0`
  would log real 0 kg sets, which is worse than an empty card.
- Initialise this state once, in `useState`'s initialiser, keyed so a later refetch does not
  clobber edits in progress. Mirror the `seeded` latch `ExerciseBlock` already uses rather than
  adding a `useEffect`.

Also add, for both seeded and unseeded use:

- A remove-exercise control on each `ExerciseBlock` (`onRemoveExercise`), dropping the exercise
  from `picked` and its rows from `sets`. Today only individual sets can be removed, so a
  planned lift cannot be dropped — which is half of what the owner asked for.

## 4. Write the plan back on save — decision 1

When `seed` is present, `save` compares the final exercise ids in `picked` against
`seed.exercises`. If the set of ids differs (added or removed, order included), then **after**
the workout saves successfully, call:

```ts
api.updateSplitDay(seed.dayId, picked.map((ex) => {
  const planned = seed.exercises.find((x) => x.exercise.id === ex.id);
  return {
    exercise_id: ex.id,
    target_sets: planned?.target_sets ?? DEFAULT_TARGET_SETS,
    target_reps: planned?.target_reps ?? DEFAULT_TARGET_REPS,
  };
}))
```

Rules:

- **On save only, never on each tap.** Cancelling a planned session must leave the plan
  untouched.
- The workout save is what matters; a failed write-back must not lose the logged session.
  Save the workout first, then write back, and surface a write-back failure as a toast
  ("Workout saved, but the plan wasn't updated") rather than an error that implies the
  workout was lost.
- Changing reps or weight does **not** change the plan. Only the exercise list does. Editing
  target sets/reps from the UI is out of scope.
- Invalidate `['training']` and `['splits']` query keys on success.

`DEFAULT_TARGET_SETS` / `DEFAULT_TARGET_REPS` are exported from `@shared/index.js`.

## 5. `web/src/components/PlannedSession.tsx`

A card for the Train screen, rendered above the existing workout list:

- Queries `api.trainingNext(selectedDayId)` with `queryKey: ['training', 'next', selectedDayId]`.
- **No active split** (`split === null`): a single line offering setup, linking to `/splits`.
  Nothing else — do not nag.
- With a split: *"Next: Pull"*, a day `<select>` listing every day (so any day can be chosen),
  a one-line summary of the lifts (`Deadlift, Barbell Row, Lat Pulldown…`), and a **Start**
  button that calls `onStart(seed)` with the current day.
- Show when the last matching session was logged if `last_logged` is present (`friendlyDate`),
  since "did I already do Pull this week" is the natural next question.
- `<ErrorNote error={...} />` for the query, matching every other screen. Do not render the
  no-split state on an error — an unreachable server must not look like "no split configured".

Only render this card when `date === todayStr()`. Starting a planned session onto a past date
would record a day name against a date the rotation then reads back, and the owner browsing
history should not be invited to log into it.

## 6. `Train.tsx` and `Splits.tsx`

**`Train.tsx`**: hold `const [seed, setSeed] = useState<Seed | null>(null)`. Render
`<PlannedSession onStart={(s) => { setSeed(s); setAdding('lift'); }} />`, and pass `seed` to
`WorkoutBuilder`. Clear `seed` in both `onDone` and `onCancel`. The existing "+ Lift" button
keeps working and passes no seed, so ad-hoc workouts are unchanged.

**`web/src/routes/Splits.tsx`** (new), route `/splits` in `App.tsx`, **no new nav tab** — the
tab bar has five and is full. Link to it from Settings, under a "Training" heading, and from
`PlannedSession`'s no-split state.

The page shows:

- The active split, its days in rotation order, and each day's lifts.
- A preset chooser: the four presets from `api.splitPresets()`, each with its day names, and a
  day `<select>` for which day to start on, then a Create button calling `api.createSplit`.
- A warning before creating when a split already exists: creating deactivates the current one.
  The current plan is kept, not deleted, but there is no UI to bring it back — say so plainly.
- Reorder controls (up/down per day) calling `api.reorderSplitDays`. Keep it to buttons; drag
  and drop on a phone is not worth it here.
- Editing a day's lifts happens inside a planned session (§4). Do not build a second editor.

## 7. Verification

Run and pass:

```
npm --prefix web run typecheck
npm run build
npm test
```

`npm test` must still report 141 passing — this plan changes no server code. Then confirm by
reading, not guessing:

- `grep -rn "fetch(" web/src --include=*.tsx` returns nothing.
- `grep -rn "toISOString" web/src` returns nothing new.

Manual checklist for the owner (do not attempt this yourself; no browser is available):

1. Settings → Splits → choose PPL starting on Pull → Train shows *"Next: Pull"*.
2. Start it: five cards, three rows each at 10 reps, weights pre-filled from history in the
   owner's units; Back Squat and Bench Press have real numbers, the rest are empty cards.
3. Remove Face Pull, save. Train now suggests Legs.
4. Reopen Pull from the picker: Face Pull is gone — the edit stuck.
5. Switch units to metric in Settings: the same weights read in kg, and the logged values are
   unchanged in the database.

## 8. Docs

- `roadmap.md`: replace the "server built, web still to do" entry with a short built note, and
  keep the known-gaps list (reactivating a previous split, renaming, adding/removing days,
  editing target sets/reps, unique day names).
- `design-lifting-splits.md`: leave the status line alone. The owner marks it built, not you.

## 9. Out of scope

Do not build: progression schemes, deloads, muscle-group folders, any food-side change, a web
test harness, drag-and-drop reordering, or a second day editor outside the planned session.
