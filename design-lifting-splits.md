# Design: lifting splits

Status: **designed, not built.** Written 2026-10-26. The decisions below were made by the
owner, not assumed.

## What it does

Pick a split (PPL, Upper/Lower, Bro split, PPL+UL), choose which day to start on, and the
training screen loads that day's planned lifts ready to log — each defaulting to 3 sets of 10
with a weight field. Add or remove lifts, log it, and next time the screen offers the next day
in the rotation, with any day selectable instead.

The point is to remove the "what am I doing today, and what did I lift last time" setup that
currently happens in the owner's head before any logging starts.

## Decisions

| Question | Decision |
|---|---|
| Do edits to a day stick? | **Yes — editing a day edits the plan.** Delete Lat Pulldown from Pull and it is gone from Pull from then on. The split is a living plan, not a pristine template. |
| Weight default | **Last weight used for that exercise.** `GET /api/exercises/:id/history` already returns it. |
| Split definitions | **Built-in presets, then editable.** Ship four; the owner reshapes from there. |
| What is "next"? | **The day after the last one logged**, regardless of calendar gaps. Any day can be chosen instead. |

Decisions 1 and 3 together mean presets are **seed data, not live definitions**. A preset is
copied into the owner's own plan when selected, and nothing reads the preset again afterwards —
otherwise an edit would have nowhere to live. This mirrors the existing split between recipes
(a living definition) and `food_log` rows (snapshots): here the *plan* is living, and each
logged workout stays a snapshot of what was actually done.

## Data model

Three new tables. No change to `workouts` or `workout_sets`, so logged sessions and every
existing test stay exactly as they are.

```sql
-- The chosen split. At most one row is active; old ones are kept so switching splits does not
-- erase the previous plan.
CREATE TABLE splits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,              -- 'Push / Pull / Legs', or a name typed by the owner
  preset     TEXT,                          -- the preset it was copied from, or NULL
  is_active  INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- The days in rotation order. position IS the rotation: 0, 1, 2, ...
CREATE TABLE split_days (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  split_id INTEGER NOT NULL REFERENCES splits (id) ON DELETE CASCADE,
  name     TEXT    NOT NULL,                -- 'Push'
  position INTEGER NOT NULL
);

-- The planned lifts for one day, in order. target_sets/target_reps carry the 3x10 default.
CREATE TABLE split_day_exercises (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  split_day_id INTEGER NOT NULL REFERENCES split_days (id) ON DELETE CASCADE,
  exercise_id  INTEGER NOT NULL REFERENCES exercises (id),
  position     INTEGER NOT NULL,
  target_sets  INTEGER NOT NULL DEFAULT 3 CHECK (target_sets > 0),
  target_reps  INTEGER NOT NULL DEFAULT 10 CHECK (target_reps > 0)
);
```

`workouts.name` already exists and the UI never sets it. A logged session records its day there
(`'Push'`), which is what makes "the day after the last one logged" answerable without a new
column. Confirm during implementation that nothing depends on `name` staying null.

**Rotation**: find the most recent workout whose `name` matches a day in the active split, take
that day's `position`, and offer `(position + 1) % day_count`. No pointer column, so the
rotation cannot drift out of step with reality — the log *is* the state. When nothing matches
(first use, or just after switching splits) offer the first day; the owner picks a starting day
during setup, which is really just reordering the days.

## API

| Route | Purpose |
|---|---|
| `GET /api/splits/presets` | The four presets with their days and lift names. Static, no DB. |
| `POST /api/splits` | Create a plan from a preset (`{preset: 'ppl'}`) or empty. Deactivates any previously active split. |
| `GET /api/splits/active` | The active plan with its days and planned lifts. |
| `PUT /api/splits/days/:id` | Replace a day's planned lifts wholesale — the same approach as `PUT /api/workouts/:id` and recipe ingredients. Short lists, simpler code. |
| `GET /api/training/next` | What to log next: the suggested day, its planned lifts, and each lift's last weight. One request, so the screen assembles nothing itself. |

`GET /api/training/next` does the real work. For each planned exercise it returns `target_sets`,
`target_reps` and `last_weight_kg` (nullable) — exactly what the logging form pre-fills from.
Weight stays in **kg** in the response: storage is metric and `shared/src/units.ts` converts at
the display edge. That is storage rule 3, and it is the easy thing to get wrong in a new route
that is entirely about weights.

## UI

`web/src/routes/Train.tsx` is 563 lines and already holds `WorkoutBuilder`, `ExerciseBlock`,
`ExercisePicker` and `CardioForm`. This work should not grow it further:

- `web/src/routes/Splits.tsx` — choose a preset, reorder days, pick the starting day. Reached
  from Settings or a link on Train, not a new nav tab.
- Train gains a planned-session header: *"Next: Pull"* with a day picker, and a Start button
  that seeds `WorkoutBuilder` with that day's lifts instead of opening the empty picker.
- `WorkoutBuilder` gains an optional `seed` prop: a list of
  `{exercise, target_sets, target_reps, last_weight_kg}`. Adding or removing lifts inside a
  seeded builder writes back to the plan through `PUT /api/splits/days/:id` — that write is
  where decision 1 actually lives.

Seeding generates `target_sets` draft rows per exercise at `target_reps`, pre-filled with the
last weight, so logging a planned session is confirm-and-adjust rather than typing. Every field
stays editable; nothing is forced.

## Preset content

Four presets drawn from the 53 seeded exercises. Starting points, editable immediately:

- **PPL** — Push: Bench Press, Overhead Press, Incline Dumbbell Press, Lateral Raise, Cable
  Tricep Pushdown. Pull: Deadlift, Barbell Row, Lat Pulldown, Face Pull, Barbell Curl. Legs:
  Back Squat, Romanian Deadlift, Leg Press, Leg Curl, Standing Calf Raise.
- **Upper / Lower** — Upper: Bench Press, Barbell Row, Overhead Press, Lat Pulldown, Barbell
  Curl, Cable Tricep Pushdown. Lower: Back Squat, Romanian Deadlift, Leg Press, Leg Curl,
  Standing Calf Raise.
- **Bro split** — Chest, Back, Shoulders, Arms, Legs, with 4–5 lifts each from the same pool.
- **PPL + Upper/Lower** — the five days above, in that order.

Every name must match an `exercises` row exactly. Presets reference exercises **by name** and
resolve to ids when copied, so a preset cannot break when ids differ between databases. An
unmatched name is a bug to fail loudly on, never to skip silently.

## Tests

Server-side, in a new `server/test/splits.test.ts`:

- Creating from a preset copies its days and lifts, and deactivates a previously active split.
- Editing a day's lifts persists — *the regression test for decision 1.*
- `GET /api/training/next` returns the day after the last logged one, and the first day when
  nothing matches.
- `last_weight_kg` comes from the most recent logged set of that exercise, and is null when
  there is none.
- A preset naming a missing exercise fails loudly.

Adding a migration changes the asserted migration count in `server/test/api.test.ts` (`db: 2`
becomes `3`). Expected, and not a storage-rule failure. The web package has no test harness and
adding one stays out of scope.

## Out of scope

- Progression schemes (adding 2.5 kg a week, percentage-based programmes).
- Deload weeks, mesocycles, periodisation.
- Muscle-group folders — separate note in `design-muscle-groups.md`. Both touch the exercise
  picker, so sequence them rather than interleaving.
- Any food-side change. That side is deliberately on the backburner.
