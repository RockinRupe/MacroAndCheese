# Design note: organise exercises by muscle group

Status: **built 2026-12-28**, with one primary muscle group per exercise. Written 2026-10-11 as
an idea; what was built is described in `roadmap.md`.

## What is wanted

Browse exercises in folders by muscle group — chest, back, legs, shoulders, arms, core — and
find the specific exercise inside its folder, rather than scrolling one flat list.

## Why it is worth doing

`002_seed_exercises.sql` took the library from 2 exercises to 53. `ExercisePicker`
(`web/src/routes/Train.tsx:395`) renders them as a single flat list ordered by
`last_performed_on DESC, set_count DESC, name`, with a search box above it. That ordering is
good for the exercises you use often — the ones you did last week float to the top — but the
tail is now ~45 entries you scroll past, and there is no way to answer "what back exercises
do I have?" without knowing the names already.

Note the existing `category` column is **equipment**, not muscle: `barbell`, `dumbbell`,
`machine`, `cable`, `bodyweight`, `other`. It cannot be reused for this. Muscle group is a
second, independent dimension.

## The one real decision

**One primary muscle group per exercise, or many?**

Most exercises work several muscles: a bench press is chest, triceps and front delts. So:

- **One primary mover per exercise** (a `muscle_group` column). Gives literal folders, every
  exercise in exactly one place, trivial to implement and to reason about. The cost is that
  Bench Press appears under Chest only — if you are hunting for triceps work, you will not
  find it there.
- **Many per exercise** (a join table, muscles as tags). Truthful to how training works, and
  "show me everything that hits triceps" becomes possible. But it is no longer folders: an
  exercise appears in several places, the UI becomes filters rather than a tree, and every
  exercise needs several tags assigned instead of one.

Recommendation: **start with one primary mover.** It matches what was asked for, it is a
single nullable column plus a backfill, and it can grow into tags later by adding the join
table without discarding the column. Do not build the join table first on the chance it is
wanted.

## Sketch, if the single-column option is taken

**Schema** — a new numbered migration (never edit an applied one):

- `ALTER TABLE exercises ADD COLUMN muscle_group TEXT` with a `CHECK` over a fixed list, in
  the same style as `category`'s constraint. Candidate list: `chest`, `back`, `shoulders`,
  `biceps`, `triceps`, `quads`, `hamstrings`, `glutes`, `calves`, `core`, `full_body`.
  Whether to split arms and legs that finely is a judgement call — coarser (`arms`, `legs`)
  means fewer, fuller folders.
- Backfill the 53 seeded exercises in the same migration. This is the bulk of the work and it
  is manual: each name needs a muscle assigned by hand.
- Leave the column **nullable**. Exercises created from the picker pass only a name and
  `'other'` as category, so they will have no muscle group until edited, and the UI needs an
  "Unassigned" folder rather than hiding them.

**API** — `exerciseInputSchema` (`shared/src/schemas.ts:127`) gains an optional
`muscle_group`; `POST /api/exercises` accepts it; `GET /api/exercises` returns it. The
existing search parameter keeps working unchanged.

**UI** — `ExercisePicker` groups the list under collapsible muscle headings when the search
box is empty, and stays a flat ranked list while searching, because search already answers
the question folders are for. Worth keeping the "recently performed" exercises visible above
the folders: the most common case is still "what did I do last time", and burying that behind
a folder tap would be a regression in daily use.

Assigning a muscle group to an existing exercise needs an edit path, and there isn't one —
exercises can be created and listed but not updated. That likely wants `PUT /api/exercises/:id`
and is shared with the "Edit workouts" item in `roadmap.md`.

## Things to know before starting

- The health endpoint reports the **count** of applied migrations, and a test asserts the
  exact number (`server/test/api.test.ts`). Adding a migration means updating that number —
  it caught us on `002`.
- CI fails if an already-applied migration file is modified, so the backfill has to be right
  the first time or be corrected by a further migration.
- No schema change may touch `food_log`'s snapshot behaviour or the per-100 g rule; this work
  is confined to the training tables and does not go near them.

## Out of scope

- Workout templates or routines (Starting Strength, PPL). Still no concept of a reusable
  routine in the app; that is a separate, larger feature.
- Any muscle-volume analytics ("sets per muscle per week"). A muscle group column would make
  it possible, but it is not part of this.
