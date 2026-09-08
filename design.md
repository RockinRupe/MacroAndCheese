# Hardening macro-and-cheese for daily use

## Context

`macro-and-cheese` is a personal food/bodyweight/training tracker: a Fastify + SQLite server
(`server/`), a React PWA (`web/`), and shared logic imported by both (`shared/`). It is feature
complete and committed at `c88e509`, with 110 passing tests. It has not yet been put into real
daily use.

Five gaps stand between "working demo" and "tool you can rely on for years". They were found by
reviewing the running system, not by reading the code, and they are listed here in priority order.
Four are operational; one is a real bug in shipped code.

**None of this work changes the app's features, its database schema, or any existing data.**

---

## Ground rules

These hold for every task below.

1. **Do not modify, migrate, or delete anything in `data/`.** It currently holds trial data the
   owner may still reset by hand. No migrations are needed for any task here.
2. **Do not weaken the three storage rules** (documented in `README.md` and formalised in Task 5):
   macros per 100 g, log entries snapshot their macros, storage is metric.
3. **All 110 existing tests must still pass.** Run `npm test` from the repo root.
4. **Both packages must typecheck clean**: `npx tsc --noEmit` in `server/` and in `web/`.
5. Match the surrounding code's style: comments explain *why*, not *what*, and only where the
   reasoning is non-obvious.
6. Commit each task separately so any one can be reverted alone.

---

## Task 1 — Let backups live off the database's drive

### Problem

`data/macro-and-cheese.db` and every backup in `data/backups/` are both on `D:`. The backup system
protects against corruption and mistaken edits, but not against the drive failing — that takes the
database and all 14 retained backups together. For data meant to accumulate over years, this is the
most consequential gap.

### Goal

An optional `MAC_BACKUP_DIR` environment variable that relocates backups anywhere — another drive,
a OneDrive/Dropbox folder. Default behaviour is unchanged when it is unset.

### The trap to avoid

`server/src/routes/export.ts` computes the backup directory **twice, independently**:

- `makeBackup()` — `const dir = join(dirname(dbPath), 'backups')`
- the `GET /api/backup` route — the same expression again

If only one learns about the env var, backups will be written to one place and listed from another,
and the UI will report "no backups" while quietly filling a folder. **Extract a single helper and
use it in both places.**

### Changes

**`server/src/routes/export.ts`**

Add an exported helper near `DB_PATH`'s import, above `makeBackup`:

```ts
/**
 * Where snapshots go. Overridable so backups can live on a different physical drive from
 * the database — a backup on the same disk does not survive that disk failing.
 */
export function backupDir(dbPath: string = DB_PATH): string {
  return process.env.MAC_BACKUP_DIR?.trim() || join(dirname(dbPath), 'backups');
}
```

Then:

- In `makeBackup()`, replace `const dir = join(dirname(dbPath), 'backups')` with
  `const dir = backupDir(dbPath)`. Everything else in the function (the `VACUUM INTO`, the
  `KEEP_BACKUPS` prune) already operates on `dir` and needs no change.
- In the `GET /api/backup` route, replace its `join(dirname(dbPath), 'backups')` with
  `backupDir(dbPath)`.
- Change the `POST /api/backup` response from `{ ok: true, path }` to
  `{ ok: true, path, dir: backupDir(dbPath) }` so the UI can show where snapshots landed.

Leave `GET /api/backup` returning a plain array — existing tests assert that shape and there is no
reason to churn them.

**`web/src/api.ts`** — add to the `api` object, near the export entries:

```ts
backupNow: () => send<{ ok: boolean; path: string; dir: string }>('POST', '/backup'),
backups: () =>
  request<{ name: string; size: number; created: string }[]>('/backup'),
```

**`web/src/routes/Settings.tsx`** — in the "Your data" card, after a successful backup show the
directory, so the owner can confirm at a glance that snapshots are going somewhere off `D:`.
(The mutation itself is rewritten in Task 3; coordinate the two edits.)

**`README.md`** — under "Your data", document `MAC_BACKUP_DIR`: what it does, that it is optional,
and a Windows example such as `C:\Users\<you>\OneDrive\macro-and-cheese-backups`.

### Tests

Add to `server/test/export.test.ts`, in the existing `describe('backup', …)` block. That file
already creates a real temp directory per test (`mkdtempSync`) — follow that pattern, and always
restore `process.env.MAC_BACKUP_DIR` in a `finally` so one test cannot leak into another.

1. **Honours the env var** — set `MAC_BACKUP_DIR` to a second temp directory, `POST /api/backup`,
   assert the returned `path` is inside it and the file exists.
2. **Writing and listing agree** — with the env var set, `POST /api/backup` then `GET /api/backup`;
   the list must contain the file just written. *This is the regression test for the trap above and
   is the most important one here.*
3. **Prunes in the configured directory** — with the env var set, call `makeBackup` 18 times and
   assert at most 14 `.db` files remain there.
4. **Default is unchanged** — with the env var unset, the backup still lands in
   `<dbdir>/backups`.

### Done when

`MAC_BACKUP_DIR` relocates backups; write and list always agree; unset behaviour is identical to
today; new tests pass alongside the existing 110.

---

## Task 2 — Start the server automatically on logon

### Problem

Nothing starts the server. After any reboot the app is silently down, and the owner discovers it
while standing in a restaurant trying to log lunch. This single gap decides whether the app gets
used at all.

### Goal

Two PowerShell scripts that register and remove a Windows Scheduled Task running the server at
logon, hidden, restarting if it crashes.

### Changes

Create `scripts/install-autostart.ps1`:

- Resolve the repo root from the script's own location (`$PSScriptRoot\..`), so it works from
  anywhere.
- **Refuse to install if `web/dist` is missing**, printing `Run "npm run build" first`. The task
  runs the production server, which serves the built PWA; installing without a build produces a
  server that starts and serves nothing, which is a confusing failure to diagnose later.
- Register a task named `macro-and-cheese`:
  - Action: `cmd.exe /c npm start >> logs\server.log 2>&1`, working directory = repo root.
    Route through `cmd.exe` because `npm` is a `.cmd` shim on Windows and Task Scheduler will not
    execute it directly. Append rather than overwrite so a crash loop leaves a readable history.
  - Trigger: `-AtLogOn` for the current user only.
  - Principal: current user, `-RunLevel Limited`. **No administrator rights are needed or wanted** —
    this serves personal data on a private network.
  - Settings: `-AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3
    -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)`.
    The zero time limit matters: the default kills long-running tasks after three days.
  - Hidden, so no console window appears at logon.
- If a task of that name already exists, unregister it first so re-running the script updates
  rather than erroring.
- Print, on success: the task name, the log file path, and `http://localhost:5175`.

Create `scripts/uninstall-autostart.ps1`: unregister the task if present, say so if it was not.

**`.gitignore`** — add `logs/`.

**`README.md`** — a short "Run it automatically" section under the Tailscale instructions:

```powershell
npm run build
powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1
```

State plainly that the task runs only while the user is logged in and the PC is awake — this is a
desktop, not a server, and the phone cannot reach a sleeping machine. Mention `logs/server.log` as
the first place to look if the phone cannot connect, and reference the uninstall script.

### Verification (manual — Task Scheduler cannot be unit tested)

1. `npm run build`, then run the install script.
2. `Get-ScheduledTask -TaskName macro-and-cheese` shows it registered.
3. `Start-ScheduledTask -TaskName macro-and-cheese`, then confirm
   `curl http://localhost:5175/api/health` returns `{"ok":true,...}`.
4. Confirm `logs/server.log` exists and contains startup output.
5. Run the uninstall script; confirm the task is gone.

### Done when

Both scripts work, are idempotent, need no admin rights, and the README documents install,
uninstall, and where the log lives.

---

## Task 3 — Fix Trends reporting a server error as "no data"

### Problem — this is a real bug

`web/src/routes/Trends.tsx:26` bypasses the API client:

```ts
queryFn: () => fetch('/api/stats/weekly?weeks=12').then((r) => r.json()),
```

There is no `r.ok` check. When the server returns a 500, the body `{error: "..."}` parses fine,
`stats.data.weeks` is `undefined`, and line 29's `[...(stats.data?.weeks ?? [])]` yields an empty
array. The screen then renders **"Nothing to summarise yet"** — a server failure is indistinguishable
from an empty history. That is the worst failure mode available: a confident wrong answer about the
owner's own data.

`web/src/routes/Settings.tsx:34` has the same shape. It does check `r.ok`, so it is not silently
wrong, but it throws a bare `Error('Backup failed')` and loses the API client's offline message.

`web/src/api.ts` already handles all of this correctly — it distinguishes a network failure
("Can't reach the server. Is your PC awake and Tailscale connected?") from an HTTP error and
surfaces the server's own message. Both call sites should use it.

### Changes

**`web/src/api.ts`**

Move the `Week` interface out of `Trends.tsx` and export it here as the canonical shape, named
`WeekStat`, placed beside the other response interfaces:

```ts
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
```

Add to the `api` object:

```ts
weeklyStats: (weeks = 12) =>
  request<{ from: string; to: string; weeks: WeekStat[] }>(`/stats/weekly?weeks=${weeks}`),
```

**`web/src/routes/Trends.tsx`**

- Delete the local `Week` interface; import `type WeekStat` from `../api.js`.
- Replace the `queryFn` with `() => api.weeklyStats(12)`.
- Keep `<ErrorNote error={stats.error} />` where it is — it already renders correctly once a real
  error propagates.
- **Guard the empty state on success only.** It currently reads
  `{stats.isSuccess && weeks.length === 0 && …}`; confirm it still gates on `isSuccess`, so an error
  can never render as "Nothing to summarise yet". This is the actual fix; the rest is plumbing.

**`web/src/routes/Settings.tsx`**

- Replace the raw `fetch` in the `backup` mutation with `api.backupNow()` (added in Task 1).
- On success, show the returned `dir` as described in Task 1.

After this, `grep -rn "fetch(" web/src --include=*.tsx` must return nothing — `web/src/api.ts` should
be the only place in the web app that calls `fetch`.

### Verification (manual — the web package has no test harness)

There is deliberately no web-side test setup, and adding one is out of scope. Verify by hand:

1. Start the server, open `/trends`, confirm weeks render as before.
2. **Stop the server**, reload `/trends`. It must show *"Can't reach the server. Is your PC awake and
   Tailscale connected?"* — **not** "Nothing to summarise yet". This is the bug; confirm it directly.
3. With the server running but the database empty of logged data, `/trends` must still show
   "Nothing to summarise yet" — a genuinely empty history and an error must remain distinguishable.
4. Confirm Settings → "Back up now" still works and reports the directory.

### Done when

No `fetch(` remains outside `web/src/api.ts`, a stopped server produces the offline message on
Trends, and an empty history still reads as empty.

---

## Task 4 — Pin the Node version

### Problem

The data layer uses Node's built-in `node:sqlite`, which still prints
`ExperimentalWarning: SQLite is an experimental feature and might change at any time` on the
installed v24.13.1. Its API is explicitly permitted to change between major versions. There is no
`engines` field and no `.nvmrc`, so a routine Node upgrade could break database access with no
indication of why.

### Changes

**`package.json`, `server/package.json`, `web/package.json`** — add to each:

```json
"engines": { "node": ">=24.0.0 <25" }
```

**`.nvmrc`** at the repo root, containing exactly `24.13.1`.

**`.npmrc`** at the repo root, containing `engine-strict=true`, so `npm install` refuses rather than
warns on a mismatched runtime.

**`server/src/index.ts`** — after the existing `app.log.info(\`database: ${DB_PATH}\`)`, log the
runtime version:

```ts
app.log.info(`node ${process.version}`);
```

A **log line, not a hard version check.** Node 25 may well work; failing to boot on a guess would be
worse than the problem. This just puts the version in `logs/server.log` next to any failure, which is
what makes the connection obvious later.

**`README.md`** — in "Running it", state that Node 24.x is required and why: the app uses the
built-in `node:sqlite`, whose API is not yet stable across majors. Reiterate that the driver is
confined to `server/src/db.ts`, so moving to `better-sqlite3` is a one-file change if it ever breaks.

### Done when

`npm install` fails clearly on Node ≠ 24, the version appears in the server log, and the README
explains the constraint.

---

## Task 5 — Add CLAUDE.md

### Problem

Three storage rules keep this app's numbers trustworthy, and all three are invisible from a casual
read of the code. The natural mistake — writing per-serving macros into a column that means
per-100 g — produces data that looks completely normal in the UI and is wrong forever. `README.md`
states the rules for a human reading the project; nothing states them where a coding session will
reliably see them.

### Changes

Create `CLAUDE.md` at the repo root, kept short enough to actually be read. Cover:

**The three rules, stated as rules with their reasons** (the reasons are what stop someone
"helpfully" refactoring them away):

1. Food macros are stored **per 100 g**, never per serving; `serving_grams` converts. The food form
   accepts label values per serving and converts on save — that conversion is the only place it
   happens.
2. `food_log` rows **snapshot** their macros. Correcting a food must never rewrite history.
   Recipes are the deliberate exception: they are a living definition, so totals are computed on
   read and fixing an ingredient fixes the recipe. Both behaviours are pinned by tests in
   `server/test/api.test.ts` and `server/test/recipes.test.ts` — if a change makes those fail, the
   change is wrong, not the tests.
3. Storage is **metric** (kg, cm, km); imperial exists only at the display edge via
   `shared/src/units.ts`. Never store a value in whatever unit was typed.

**Also record:**

- All macro arithmetic lives in `shared/src/nutrition.ts`, imported by both server and web so the
  two cannot disagree about a daily total. New macro logic goes there, not in a route or a component.
- `round1()` carries a deliberate `1e-9` epsilon. It is not superstition: identical arithmetic by
  different routes can land either side of a `.x5` boundary in binary floating point, which once made
  one recipe read 4.8 g of fat on one screen and 4.7 on another. Do not "simplify" it.
- Dates are `'YYYY-MM-DD'` in **local** time via `shared/src/dates.ts`. Never `toISOString()` for a
  day key — a 9pm meal would file under tomorrow for anyone west of UTC.
- Every `node:sqlite` call is confined to `server/src/db.ts` so the driver can be swapped in one
  file. Do not import `node:sqlite` anywhere else.
- **There is no authentication.** Tailscale is the entire access control, and the GitHub repo is
  private. Do not add anything that assumes an authenticated user, and do not suggest exposing the
  server publicly without adding auth first.
- Commands: `npm run dev`, `npm run build && npm start`, `npm test`, and `npx tsc --noEmit` per
  package.
- Layout: `server/` API + migrations, `web/` PWA, `shared/` schemas and math, `data/` gitignored
  database and backups.

### Done when

`CLAUDE.md` exists, states all three rules with their reasoning, and names the tests that enforce
rules 1 and 2.

---

## Final verification

Run all of these from the repo root before considering the work complete:

```bash
npm test
```

```bash
cd server && npx tsc --noEmit && cd ../web && npx tsc --noEmit
```

```bash
npm run build
```

Then confirm:

- [ ] All 110 original tests pass, plus the four new backup tests from Task 1
- [ ] Both packages typecheck clean; the production build succeeds
- [ ] `grep -rn "fetch(" web/src --include=*.tsx` returns nothing
- [ ] `MAC_BACKUP_DIR` relocates backups, and `GET /api/backup` lists what `POST` just wrote
- [ ] Trends shows the offline message with the server stopped, and "nothing to summarise" only when
      the history is genuinely empty
- [ ] The autostart scripts install, start, serve, and uninstall cleanly
- [ ] `git status` is clean, with one commit per task
- [ ] **`data/macro-and-cheese.db` is untouched** — same row counts as before the work started
      (`foods=3 recipes=1 food_log=2 weight_log=10 exercises=2 workouts=2 targets=1`)

## Out of scope

Do not undertake these as part of this work:

- Resetting or migrating the trial data — the owner will decide when to do that
- Adding authentication
- Adding an offline write queue for logging
- A test harness for the web package
- Any change to the database schema
