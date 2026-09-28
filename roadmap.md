# Roadmap

What's next for macro-and-cheese, roughly in priority order. Completed work lives in
`design.md` and `plan-daily-use-hardening.md`; this file is only what hasn't been done.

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
