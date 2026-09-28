# Roadmap

What's next for macro-and-cheese, roughly in priority order. Completed work lives in
`design.md` and `plan-daily-use-hardening.md`; this file is only what hasn't been done.

## Fix autostart so the server survives a logon

The scheduled task starts the server at logon and the server then dies within a minute,
every time. Observed twice, identically: 2026-09-14 (logon 13:56, dead by 13:57) and
2026-09-18 (logon 13:19, dead by 13:19). Both exited `0xC000013A` — STATUS_CONTROL_C_EXIT —
and `logs/server.log` ends in `^C^C^C` both times. Between 09-18 and 09-28 the app was
simply down, which is the failure the autostart work existed to prevent.

Two wrong assumptions are baked into `scripts/install-autostart.ps1`:

- **`-Hidden` does not hide the console window.** It only hides the task in the Task
  Scheduler UI. The action is `cmd.exe /c npm start`, and the principal is `Interactive`, so
  a console window opens at logon. The default terminal here is "Let Windows decide", which
  on Windows 11 means Windows Terminal. Closing that window sends Ctrl+C to everything in
  it, which matches the exit code and the log exactly.
- **`-RestartCount 3` does not restart a server that exits after starting.** Task Scheduler
  applied no restart on either occasion; the task simply sat in `Ready` for days. The
  setting appears to cover a task that fails to *start*. `README.md` currently promises
  "restarting up to 3 times if it crashes" — that sentence is wrong and should be corrected
  along with the fix.

Candidate approaches, neither yet tried:

- ~~Launch through `conhost.exe --headless`~~ — **tried 2026-09-28, does not work.** The
  server started fine, but a Windows Terminal tab titled `npm start` still appeared: with
  Windows Terminal as the default terminal, it takes the console handoff anyway. Closing
  that tab still kills the server, so this changes nothing.
- Register the task to run whether or not the user is logged on, which runs it
  non-interactively with no console at all. This is now the leading candidate. Check first
  whether it can be registered without admin rights and without storing a password — the
  install script is deliberately non-elevated.
- Failing that, a supervisor that runs the server detached from any console (a service
  wrapper such as NSSM, or a small hidden launcher) — heavier, but it also solves the
  no-restart-on-crash half of the problem.

Note the console appears as a tab in whatever Windows Terminal window is already open, which
is why it looks like an ordinary tab worth closing. Until this is fixed, the server dies
whenever that tab is closed.

Verification has to include a real logoff and logon, then confirming the server is still up
several minutes later. That is the check the original work skipped: it was verified with
`Start-ScheduledTask` in an already-open session, which never produces the window.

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
