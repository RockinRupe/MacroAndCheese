# Roadmap

What's next for macro-and-cheese, roughly in priority order. Completed work lives in
`design.md` and `plan-daily-use-hardening.md`; this file is only what hasn't been done.

## Edit workouts

Today a logged workout can only be created or deleted — a typo in a set means deleting the
whole workout and re-entering it.

The server side already exists: `PUT /api/workouts/:id` (`server/src/routes/training.ts:210`)
replaces a workout's sets. The gap is entirely in the web app:

- `web/src/api.ts` has `createWorkout` and `deleteWorkout`, but no `updateWorkout`.
- `web/src/routes/Train.tsx` has no edit flow — only the create form and a delete button.

So the work is an `updateWorkout` entry in the api client plus an edit path in `Train.tsx`,
most naturally by reusing the existing set-entry form pre-filled with the workout's sets.

Worth deciding when starting: whether editing a workout's date moves it between days, and
what happens to the PR history in `GET /api/exercises/:id/history` when a set is edited
down. Unlike the food log, workouts are not snapshot data, so editing one genuinely rewrites
what the history shows.

## Add a bunch of exercises

The exercise library starts empty — `server/migrations/001_init.sql` creates the `exercises`
table but seeds no rows, so every exercise has to be typed in before it can be used. There
are currently 2 exercises in the live database.

`POST /api/exercises` already dedupes by name (`COLLATE NOCASE`), so adding the same name
twice is safe.

Open question for whoever picks this up: whether the list ships as seed data in a new
migration (every install gets it; needs a migration, and applied migrations are never
edited afterwards) or is just entered once through the UI on this machine. A migration is
the better answer if the list is long, since it survives starting from a fresh database.
Also needs a decision on the `category` values, which are free text today.

## Already known, not yet scheduled

Carried over from the daily-use hardening — these were documented as gaps, not fixed:

- **Offline errors don't surface.** With the server unreachable, no screen shows an error:
  Body shows stale cached numbers as if live, Today spins, Trends renders blank. The
  "Can't reach the server" message in `web/src/api.ts` has therefore never been displayed.
- **No offline write queue.** Logging requires the server to be reachable, so there is no
  way to log a meal in a gym basement with no signal.
