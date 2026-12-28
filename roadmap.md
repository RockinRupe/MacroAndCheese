# Roadmap

What's next for macro-and-cheese, roughly in priority order. Food tracking is shelved —
see [Bring back food tracking](#bring-back-food-tracking). Completed work lives in
`docs/archive/`; this file is only what hasn't been done.

## Training-focused revamp and going public — done 2026-12-04

One day's work, in four parts:

- **Food tracking shelved.** Removed from the code, kept in the database; see
  [Bring back food tracking](#bring-back-food-tracking).
- **Restyled** to a true-black, flat look: black ground, `#111` cards, a white pill for the
  one primary action per screen, Inter, and lime (`#c6f24e`) used only on data (the trend
  line, the lead stat, earned milestones). Light mode follows the system with the same rules
  and a darker green. New tab icons for Train, Body and Settings. Train is the home screen,
  and its planned-session card leads with "Next up", the lifts with targets and last weights,
  and "Start {day}".
- **Phone fixes (PR #3):** every delete had been failing (a JSON content-type sent with no
  body), an unsaved workout now survives switching tabs and iOS reloading the PWA, each set
  is logged on its own exercise card, and date inputs no longer spill out of their card on
  iOS.
- **Repo made public** as a portfolio piece: a visitor-facing README with screenshots, an MIT
  licence, and demo data (`npm run demo:seed`, then `npm run demo` on :5176) so screenshots
  never show real history. The demo keeps its own database, backup folder and port. Commits
  now use the GitHub no-reply address. Decided against starting a fresh repo to hide the
  history: the history is part of what the portfolio shows. Claude stays as co-author on
  commits, and the README deliberately has no separate note about AI assistance. Only `main`
  remains; access was checked (sole admin, no collaborators, deploy keys or webhooks; fork
  PRs need approval to run CI). Stop `npm run demo` before re-running `demo:seed`, or the
  open database file cannot be replaced.

Known gaps:

- **The iOS date-input fix is untested on an iPhone.** It was checked only in Chromium at
  phone width; open Body and Train in Safari and confirm the date box stays inside its card.
- **The unsaved-workout draft lives on one device** (localStorage). Starting a session on the
  phone and opening the app elsewhere shows nothing in progress.
- **README screenshots go stale** whenever the UI changes. They were captured with a
  throwaway headless-Chrome script at 390×844, 2× scale, against the demo; a committed
  `npm run screenshots` would make refreshing them one command.

## Editable maxes and an Achievements tab — done 2026-12-05

A recorded max can now be edited (weight and date; the lift stays fixed) or deleted, from
the "edit" link under each lift on Body. Before this, a lift with only one max had no way
to reach its delete button. A fourth tab, Achievements, lists all 14 milestones grouped by
clubs and by lift, with the date each was unlocked (replayed from max history, so a total
is dated by the day its third lift went in) and progress bars for the rest.
Above them, **Total weight lifted**: lifetime volume (working sets, weight × reps, warm-ups
out) chasing one goal that moves up every 500,000 lb forever, with the date the last step was
passed. It is not counted in the 14.
Clubs are now 600, 800 and 1,000 lb, then every 100 lb with no end (`clubsPast` in
`shared/src/strength.ts`): past 1,000 the list holds the clubs already passed plus the next
one, so the 14 grows by one per club passed and there is always a next milestone.

Known gap: the Milestones card on Body shows "Next: 1,000 lb club" and then the 1,000 lb
club again underneath when the club is also the closest milestone.

## Weigh-in time and scale — done 2026-12-05

Each weigh-in now records the time it was taken (defaults to now, editable) and which scale
it was on (migration 006, both nullable so older rows stay "not recorded"). The scale picker
lists names already used, most recent first, then Home / Gym / Doctor, plus "New scale…".
Tapping a History row loads it back into the form, which is how a past day's time or scale
gets corrected. Still one weigh-in per day.

Known gaps:

- **The trend ignores which scale was used.** Two scales a kilo apart make a step in the line
  on the day you switch. A per-scale offset, or a trend drawn from one chosen scale only,
  would fix it once there is enough mixed-scale history to see how big the offsets are.
- **Changing the date in the form does not load that day's existing entry**, so saving
  overwrites it with what is in the form. Tap the History row instead to edit a day.

## Body measurements — done 2026-12-07

A Measurements card on Body, under the weigh-in history: neck, shoulders, chest, waist,
hips, and left/right arm, thigh and calf. The `measurements` table and site list had been
in `001_init.sql` from the start with no screen, so this needed no migration. A day is
saved as a whole (`PUT /api/measurements/day`): a site left blank is removed from that day,
so clearing a box actually clears it. Picking a date that already has measurements loads
them into the form, which avoids the overwrite gap the weigh-in form still has. Each site
compares against its own previous reading ("since last") and its first ("overall"), via
`summarizeMeasurements` in `shared/src/measurements.ts`. Re-saving a day in inches sends
untouched boxes back as the stored cm, so they do not drift through rounding. The demo seed
measures every other week.

Known gaps:

- **No chart.** Each site shows numbers only; a small per-site trend line would show a
  slow waist change better than "since last".
- **README screenshots predate it.** The Body screenshot does not show the new card.

## 3D exercise demos — done 2026-12-28

A "How to" button on the exercise card opens the lift in 3D. It began as a five-lift trial and
now covers 167 of the 169 built-in exercises. The player and its files are copied from
talktofit-3d-exercises (MIT) at a fixed version; how to add a lift is in
[the vendored README](web/src/vendor/talktofit/README.md). The files are 47 MB in the repo, but
a phone downloads only the demos it opens. Migrations 007 and 008 added
that library's 112 dumbbell lifts the app did not have.

Known gaps:

- **Push Press and Glute Ham Raise have no demo.** The library has none for them.
- **Some demos are the nearest match, not the exact lift.** Standing Calf Raise shows the
  machine version, for one.
- **Only the male body is included.** The female one would roughly double the size.
- Demos need the server, like everything else; they are left out of the offline cache.

## Find an exercise by movement — done 2026-12-28

For when you know what a lift looks like but not what it is called. "Find by movement" in the
exercise picker, and "Browse exercises by movement" on Train, open a wall of 19 movements
("Squat down", "Pull toward your body"), each playing on a loop. Tapping one shows its lifts,
also playing, and tapping a lift opens its 3D demo, with "Add to workout" if one is open.

The movements are in `web/src/movements.ts`, one per lift. The loops are strips of 20 stills
filmed from the 3D demos, because a screen of live ones is more than a phone can animate; how
to film a new lift is in [the vendored README](web/src/vendor/talktofit/README.md).

Known gaps:

- **Push Press, Glute Ham Raise and lifts typed in by hand are not in it**, having no demo.
- **The loops run at about 5 frames a second.** Smoother ones would need bigger files.

## Fix autostart so the server survives a logon — awaiting a real logon to confirm

The scheduled task started the server at logon and the server died within a minute, three
times: 2026-09-14, 09-18 and 09-28, each exiting `0xC000013A` (STATUS_CONTROL_C_EXIT) with
`^C^C^C` in `logs/server.log`. The app was down from 09-18 to 09-28.

Cause: a task action of `cmd.exe` is handed a console, and with Windows Terminal as the
default terminal that console appears as a *tab in whatever Terminal window is already
open* — indistinguishable from an ordinary tab worth closing. Closing it sends Ctrl+C.
`-Hidden` never prevented this; it only hides the task in the Task Scheduler UI.

### Done on 2026-09-28

- The task now runs `wscript.exe scripts/start-hidden.vbs`, which starts the server with a
  hidden window. Verified: triggering the task adds no Windows Terminal tab, and the server
  serves on localhost and over Tailscale.
- `scripts/start-server.cmd` holds a port check so a second server is never started. This is
  needed because the hidden launcher returns immediately, so Task Scheduler's own
  one-instance rule cannot see the running server.
- A second trigger re-runs the task every 5 minutes, which is the real crash recovery.
  `-RestartCount 3` never fired once in three failures — it applies to a task that fails to
  *start*, not one that exits later. `README.md` promised that behaviour and has been
  corrected.

### Ruled out

- `conhost.exe --headless` — Windows Terminal still takes the console handoff.
- `-LogonType S4U` ("run whether the user is logged on or not"), which would avoid a console
  entirely: **`Register-ScheduledTask` fails with Access denied** without administrator
  rights, and the install is deliberately non-elevated. Revisit only if elevating the
  install becomes acceptable; it is the only option that would also survive logging off.

### Still to verify

Everything above was tested with `Start-ScheduledTask` inside an open session. The failure
only ever appeared after a **real logoff and logon**, so it is not fixed until: log off, log
back on, confirm no terminal tab appears, and confirm the server is still serving several
minutes later. Kill the server by hand afterwards and confirm it returns within 5 minutes.

Note this still runs only while you are logged on and the PC is awake. S4U was the part that
would have changed that, and it is unavailable without admin.

## Edit workouts

Today a logged workout can only be created or deleted — a typo in a set means deleting the
whole workout and re-entering it.

Both halves of the plumbing already exist: `PUT /api/workouts/:id`
(`server/src/routes/training.ts:210`) replaces a workout's sets, and `api.updateWorkout`
(`web/src/api.ts:248`) calls it. An earlier version of this entry claimed the api client had no
`updateWorkout` — that was wrong, it was there all along. The gap is only the UI:

- `web/src/routes/Train.tsx` never calls `api.updateWorkout`; it creates and deletes only.

So the work is an `updateWorkout` entry in the api client plus an edit path in `Train.tsx`,
most naturally by reusing the existing set-entry form pre-filled with the workout's sets.

Worth deciding when starting: whether editing a workout's date moves it between days, and
what happens to the PR history in `GET /api/exercises/:id/history` when a set is edited
down. Unlike the (shelved) food log, workouts are not snapshot data, so editing one genuinely rewrites
what the history shows.

## Lifting splits — built

Choose a split (PPL, Upper/Lower, Bro split, PPL+UL), pick the starting day, and have each
session load its planned lifts as a list of sets to tap as you start them, each prefilled from
the matching set of last session; the next
session defaults to the next day in rotation. Designed in
[design-lifting-splits.md](docs/archive/design-lifting-splits.md), planned in
[plan-lifting-splits.md](docs/archive/plan-lifting-splits.md).

**Built:** migration `003_lifting_splits.sql`, presets, the split routes, and
`GET /api/training/next` (`server/src/routes/splits.ts`), with tests in
`server/test/splits.test.ts`.

**Web built** ([plan-lifting-splits-web.md](docs/archive/plan-lifting-splits-web.md)): `WorkoutBuilder`
extracted to `web/src/components/` with a `seed` prop and remove-exercise, `PlannedSession` card on
Train, a `/splits` page linked from Settings, and plan write-back on save. Still wants the manual
phone check in section 7 of the web plan.

**Per-lift targets and switching** (migration `004_rep_ranges.sql`): a planned lift carries its
own sets and an optional rep range (`target_reps_max`), so PPL+UL ships the owner's real routine
rather than a uniform 3x10. `GET /api/splits` and `PUT /api/splits/:id/activate` make every
split switchable from the Splits page, and Train links to it.

**Tap-to-log sets** replaced the pre-filled session. Starting a planned day no longer drops
`target_sets` finished rows into the log; the exercise cards list the planned sets as chips you
tap as you start each one, and a tapped set appears on that same card with reps and weight
editable in place. `position` is the tap order across all cards, so a saved session reads back
the way it was actually performed — supersets and all. Each chip is prefilled from the matching
working set of last session rather than from one weight for the whole exercise, so a ramp or a
drop comes back as it was. Warmups do not count against the plan, and an exhausted plan offers
"+ Extra set".

Known gaps:

- Renaming a split or its days.
- Adding or removing days on an existing split.
- Editing target sets, reps or the rep range from the UI (the columns and route support it).
- Changing a preset does not change splits already created from it; start a fresh one to
  pick up the new lifts.
- Day names must be unique within a split (case-insensitive), so a six-day PPL x 2 with
  repeated names is not possible.

## One-rep maxes and milestones — built

A place to record tested one-rep maxes for the big four — Back Squat, Bench Press, Deadlift,
Overhead Press — on the Body page, with the milestones they unlock.

These are **typed in after an actual attempt**, deliberately not the `e1rm` that
`server/src/routes/training.ts` derives from logged sets. That one exists to rank sets against
each other and its header says it is never to be shown as a number to go and attempt; this is
what was actually lifted for a single.

**Built:** migration `005_one_rep_max.sql` (the `one_rep_max` table, plus `exercises.rm_order`
carrying both which lifts are tracked and the order they display in), `server/src/routes/
strength.ts`, the milestone rules in `shared/src/strength.ts`, and `web/src/components/
OneRepMax.tsx`. Tests in `server/test/strength.test.ts`.

Milestone thresholds are in **pounds**, which is not a lapse in the metric storage rule: the
1,000 lb club is a proper noun and "three plates" counts 45 lb plates. Comparing in pounds via
`kgToLb` also dodges a rounding trap — three maxes each typed in pounds and stored as kg
rounded to the milligram can sum a gram under a kg threshold while the screen reads exactly
1,000. There is a test pinning a total of exactly 1,000.

A total needs all three of squat, bench and deadlift recorded. A 500 squat and a 600 deadlift
are 1,100 lb and still not a club, because nobody has benched yet — the badge arrives the day
the third number does rather than having to be taken back. Milestones are computed on read from
best-ever maxes, so they cannot be lost to a bad day later, and fixing a typo in a max fixes the
badges with it.

Unlocking one raises a full-screen announcement with confetti, dismissed by hand. `PUT
/api/one-rep-max` works out what was unlocked by comparing the state either side of the write,
so a reinstalled phone cannot re-fire every badge at once.

Known gaps:

- No UI for which lifts are tracked or in what order; `rm_order` is set by migration, so
  changing the four means SQL.
- Bodyweight-relative milestones (a bodyweight bench, a 2x bodyweight deadlift) are not in.
  The weigh-in data is there, but a milestone that can be lost by gaining weight needs a
  stored "achieved" record rather than being computed on read.
- The celebration fires only on the device that recorded the max. Hitting a milestone and
  then opening the app elsewhere shows the badge without the announcement.
- Nothing links a recorded max to the session it was hit in.

## Organise exercises by muscle group — done 2026-12-28

The exercise picker shows the last six lifts done, then the whole library in twelve folders, one
per muscle group. Searching still gives a flat ranked list. Each exercise has one folder, for its
prime mover, so Bench Press is under Chest and not Triceps; the reasoning is in
[design-muscle-groups.md](docs/archive/design-muscle-groups.md).

**Built:** migration `009_muscle_groups.sql` (`exercises.muscle_group`, filled in from the
hardest-working muscle in `web/src/exerciseDemos.ts`, with twelve set by hand), `PATCH
/api/exercises/:id` to move one, and `web/src/components/ExercisePicker.tsx`. "Move" in the
picker changes an exercise's folder. Tests in `server/test/muscle-groups.test.ts`.

Known gaps:

- An exercise typed into the picker starts in "Unassigned" until it is moved.
- An exercise cannot be renamed or archived from the app.
- "Sets per muscle per week" is now possible, but not built.

## Bring back food tracking

Shelved on 2026-12-04 to focus the app on training and bodyweight. **Removed from the code,
not from the database**: `foods`, `recipes`, `recipe_items`, `food_log` and `targets` still hold
every row logged before that date, and the JSON export still includes them. No migration
dropped anything, and none should.

The full implementation is in git at commit `dc37a83` — restore from there rather than
rewriting:

- Server: `server/src/routes/{foods,log,recipes,targets}.ts`, `server/src/usda.ts`, the
  `PUT /api/settings/usda-key` route, the food-log CSV export (`/api/export.csv`, `toCsv`,
  `foodLogRows`), and the calorie/protein averages and `days_logged` in
  `server/src/routes/stats.ts`.
- Shared: `shared/src/nutrition.ts` (macro math; `ema` and `mean` now live in
  `shared/src/stats.ts`) and the food, log, recipe, meal and target schemas in
  `shared/src/schemas.ts`.
- Web: `Today`, `AddFood`, `Foods`, `FoodForm`, `Recipes`, `MacroBars`, the targets and USDA
  cards in Settings, the calorie rows in Trends, and the Today and Foods tabs.
- Tests: `server/test/recipes.test.ts`, and the food, log, snapshot and target suites in
  `server/test/api.test.ts`, `export.test.ts` and `nutrition.test.ts`.

Rules it must come back with — each was learned the hard way:

1. **Macros stored per 100 g, never per serving.** `serving_grams` converts; the food form
   converts label values on save and that is the only place it happens.
2. **`food_log` rows snapshot their macros** — correcting a food must never rewrite history.
   Recipes are the deliberate exception: totals computed on read, so fixing an ingredient
   fixes the recipe. Both are pinned by tests at `dc37a83`; restore those tests first.
3. **`round1()` keeps its `1e-9` epsilon.** Identical arithmetic reached by different routes
   lands either side of a `.x5` boundary (`9.5/150*100*0.75` is `4.749999999999999`), which
   once showed one recipe as 4.8 g fat on one screen and 4.7 on another.
4. Targets stay date-effective, so raising a target does not recolour past days.

Worth deciding on the way back: where it lives in the nav now that Train is the home screen,
and whether the restyled design (done after the shelving) needs its own take on the macro
bars.

## Already known, not yet scheduled

Carried over from the daily-use hardening — these were documented as gaps, not fixed:

- **Offline errors don't surface.** With the server unreachable, no screen shows an error:
  Body shows stale cached numbers as if live, Trends renders blank. The
  "Can't reach the server" message in `web/src/api.ts` has therefore never been displayed.
- **No offline write queue.** Logging requires the server to be reachable, so there is no
  way to log a set in a gym basement with no signal.
