# Implementation plan — hardening macro-and-cheese for daily use

Source design: `design-daily-use-hardening.md`. This plan is self-contained; you should not need to re-read the
design doc to implement it.

---

## 1. Summary

`macro-and-cheese` is feature complete (Fastify + `node:sqlite` server in `server/`, React PWA in
`web/`, shared math in `shared/`) with 110 passing tests, but has never been relied on daily. Five
gaps separate it from a tool that can be trusted for years — four operational, one a real bug:

| # | Task | Why |
|---|------|-----|
| 1 | `MAC_BACKUP_DIR` env var to relocate backups | Database and all 14 backups currently live on the same drive; one disk failure loses everything |
| 2 | Windows autostart scripts | Nothing starts the server after a reboot; the app is silently down until someone notices |
| 3 | Trends bug: server error renders as "no data" | A 500 currently renders as *"Nothing to summarise yet"* — a confident wrong answer about the owner's own data |
| 4 | Pin Node to 24.x | `node:sqlite` is experimental; a routine Node upgrade could break the data layer with no clue why |
| 5 | Add `CLAUDE.md` | Three storage rules keep the numbers correct and are invisible from a casual read |

**No feature changes. No schema changes. No data migration.**

### Ground rules (apply to every task)

1. **Do not modify, migrate, or delete anything under `data/`.** It holds trial data the owner may
   reset by hand. No migrations are needed.
2. **Do not weaken the three storage rules** (per-100 g macros, log entries snapshot their macros,
   storage is metric). They are documented in `README.md` and formalised in Task 5.
3. **All 110 existing tests must still pass** — `npm test` from the repo root.
4. **Both packages must typecheck clean** — `npx tsc --noEmit` in `server/` and in `web/`.
5. Match surrounding style: comments explain *why*, not *what*, and only where the reasoning is
   non-obvious. The codebase is dense with good *why* comments — imitate them, don't add narration.
6. **One commit per task**, so any one can be reverted alone.

---

## 2. Files at a glance

| File | Action | Task |
|------|--------|------|
| `server/src/routes/export.ts` | modify | 1 |
| `server/test/export.test.ts` | modify (add 4 tests) | 1 |
| `web/src/api.ts` | modify (add `backupNow`, `backups`, `weeklyStats`, `WeekStat`) | 1, 3 |
| `web/src/routes/Settings.tsx` | modify (backup mutation + show dir) | 1, 3 |
| `scripts/install-autostart.ps1` | **create** | 2 |
| `scripts/uninstall-autostart.ps1` | **create** | 2 |
| `.gitignore` | modify (add `logs/`) | 2 |
| `web/src/routes/Trends.tsx` | modify (use api client, drop local `Week`) | 3 |
| `package.json` | modify (`engines`) | 4 |
| `server/package.json` | modify (`engines`) | 4 |
| `web/package.json` | modify (`engines`) | 4 |
| `.nvmrc` | **create** | 4 |
| `.npmrc` | **create** | 4 |
| `server/src/index.ts` | modify (log `process.version`) | 4 |
| `CLAUDE.md` | **create** | 5 |
| `README.md` | modify (3 separate sections) | 1, 2, 4 |

Do **not** create or overwrite: the design doc, anything in `data/`, any migration file.

---

## 3. Task 1 — Let backups live off the database's drive

### The trap

`server/src/routes/export.ts` computes the backup directory **twice, independently**:

- `makeBackup()` line 73 — `const dir = join(dirname(dbPath), 'backups')`
- the `GET /api/backup` route, line 123 — the identical expression again

If only one learns about the env var, backups get written to one place and listed from another: the
UI reports "no backups" while quietly filling a folder. **Extract one helper; use it in both.**

### 3.1 `server/src/routes/export.ts`

Add the helper immediately above `makeBackup` (after the `const KEEP_BACKUPS = 14;` line is fine;
the design places it "near `DB_PATH`'s import" — either reads well, keep it adjacent to its users):

```ts
/**
 * Where snapshots go. Overridable so backups can live on a different physical drive from
 * the database — a backup on the same disk does not survive that disk failing.
 */
export function backupDir(dbPath: string = DB_PATH): string {
  return process.env.MAC_BACKUP_DIR?.trim() || join(dirname(dbPath), 'backups');
}
```

Notes on the implementation:
- Read `process.env` **at call time**, not at module load. Tests set and unset the variable between
  cases; a module-level constant would freeze whatever was set when the module was first imported.
- `?.trim() || …` (not `??`) is deliberate: an empty or whitespace-only value falls back to the
  default rather than resolving to the process CWD.

Then three edits:

1. In `makeBackup()`, replace
   `const dir = join(dirname(dbPath), 'backups');` with
   `const dir = backupDir(dbPath);`
   Everything downstream (`mkdirSync`, the `VACUUM INTO`, the `KEEP_BACKUPS` prune, the `return
   target`) already operates on `dir` and needs no change.

2. In the `GET /api/backup` route, replace
   `const dir = join(dirname(dbPath), 'backups');` with
   `const dir = backupDir(dbPath);`

3. Change the `POST /api/backup` handler:

```ts
app.post('/api/backup', async () => {
  const path = makeBackup(db, dbPath);
  return { ok: true, path, dir: backupDir(dbPath) };
});
```

**Leave `GET /api/backup` returning a plain array.** Existing tests assert that shape; there is no
reason to churn them.

After this edit, `dirname` may still be needed for the fallback inside `backupDir` — it is; keep the
`node:path` import as-is.

### 3.2 `web/src/api.ts`

Add to the `api` object, near the other data-export-adjacent entries (after `saveUsdaKey` is fine,
or grouped with `settings`):

```ts
backupNow: () => send<{ ok: boolean; path: string; dir: string }>('POST', '/backup'),
backups: () =>
  request<{ name: string; size: number; created: string }[]>('/backup'),
```

`backups()` is not consumed by any screen yet — add it anyway, it is the listing counterpart and
keeps `fetch` out of components if a backups list is ever added.

### 3.3 `web/src/routes/Settings.tsx`

Coordinate with Task 3 — the mutation body is rewritten there. Final shape (implement it once, in
whichever task you do second; if you do Task 1 first, write the `api.backupNow()` version now and
Task 3 becomes a no-op for this file):

```tsx
const backup = useMutation({
  mutationFn: () => api.backupNow(),
  onSuccess: () => toast.show('Backup saved'),
});
```

In the "Your data" card, after a successful backup, show the directory so the owner can confirm at a
glance that snapshots are landing off `D:`. Put it directly under the existing `<ErrorNote
error={backup.error} />`, before the static "last 14 are kept" paragraph:

```tsx
{backup.isSuccess && (
  <p className="entry-sub" style={{ marginTop: 10, wordBreak: 'break-all' }}>
    Saved to <code>{backup.data.dir}</code>
  </p>
)}
```

`wordBreak` matters: a Windows path like `C:\Users\<you>\OneDrive\macro-and-cheese-backups` will
otherwise overflow a phone-width card.

### 3.4 `README.md`

Under the existing **"Your data"** section, after the bullet about `data/backups/`, document the
variable:

- What it does: sets where snapshots are written and listed from.
- That it is optional; unset behaves exactly as today.
- A Windows example: `MAC_BACKUP_DIR=C:\Users\<you>\OneDrive\macro-and-cheese-backups`
- Say plainly *why*: a backup on the same disk as the database does not survive that disk failing.

### 3.5 Tests — `server/test/export.test.ts`

Add four tests to the existing `describe('backup', …)` block. The file already does the right setup:
`beforeEach` creates a real temp dir via `mkdtempSync(join(tmpdir(), 'mac-test-'))` and builds the
app with `{ dbPath, serveWeb: false }`; `afterEach` closes and `rmSync`s it. Follow that pattern.

**Env isolation is mandatory.** Vitest shares a process across the tests in a file, so a leaked
`process.env.MAC_BACKUP_DIR` would silently redirect every later test — including the four existing
backup tests. Two acceptable approaches; pick one and use it consistently:

```ts
// Per-test try/finally — matches the design doc's instruction directly.
const alt = mkdtempSync(join(tmpdir(), 'mac-backup-'));
process.env.MAC_BACKUP_DIR = alt;
try {
  // …assertions…
} finally {
  delete process.env.MAC_BACKUP_DIR;
  rmSync(alt, { recursive: true, force: true });
}
```

Use `delete process.env.MAC_BACKUP_DIR` rather than assigning `''` or `undefined` — assigning
`undefined` stringifies to `"undefined"` on some platforms and would make the "default is unchanged"
test pass for the wrong reason. (An `afterEach(() => { delete process.env.MAC_BACKUP_DIR; })` at
describe scope is a fine belt-and-braces addition.)

The four tests:

1. **Honours the env var**
   Set `MAC_BACKUP_DIR` to a second temp dir → `POST /api/backup` → assert
   `res.json().path` starts with that dir (compare with `path.dirname(path) === alt`, not string
   `includes`, so a substring coincidence can't pass it) and `existsSync(path)` is true. Also assert
   `res.json().dir === alt`.

2. **Writing and listing agree** — *the regression test for the trap; the most important one here.*
   With the env var set: `POST /api/backup`, capture `basename(path)`, then `GET /api/backup` and
   assert the returned array contains an entry whose `name` equals that basename. Seed first
   (`await seed()`) so the file has real content.

3. **Prunes in the configured directory**
   With the env var set, call `makeBackup(app.db, dbPath)` 18 times, then
   `readdirSync(alt).filter(f => f.endsWith('.db'))` and assert `length <= 14`.
   **Assert `<=`, never `=== 14`.** The filename stamp has one-second resolution
   (`new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)`), so a tight loop can write the same
   filename repeatedly and leave far fewer than 18 files. The existing "prunes old backups" test has
   the same property; match it rather than trying to fix it here.

4. **Default is unchanged**
   With the env var **unset**, `POST /api/backup`, and assert the file lands in
   `join(dir, 'backups')` (`dir` being the per-test temp dir from `beforeEach`).

### Edge cases and error handling — Task 1

- **`MAC_BACKUP_DIR` set to an unwritable or nonexistent-parent path.** `mkdirSync(dir, {recursive:
  true})` throws → `POST /api/backup` returns 500 through the existing `setErrorHandler`, and the
  Settings `ErrorNote` shows it. This is correct behaviour — do not swallow it. The startup and
  daily backups in `server/src/index.ts` are already wrapped in try/catch and log a warning, so a bad
  path degrades to "no backups" rather than a boot failure. Leave both as they are.
- **Env var set but the directory does not exist yet at list time.** `GET /api/backup` already
  try/catches `readdirSync` and returns `[]`. No change needed.
- **Cross-drive `VACUUM INTO`.** Works fine — SQLite writes an ordinary file at the given absolute
  path. No special handling.
- **Relative path in `MAC_BACKUP_DIR`.** Resolves against the server's CWD. Not worth guarding; the
  README example is absolute.
- **Trailing separator / quotes in the env value.** `.trim()` handles whitespace; a trailing `\` is
  harmless to `join`. Don't over-engineer.

**Done when:** `MAC_BACKUP_DIR` relocates backups; write and list always agree; unset behaviour is
byte-identical to today; the four new tests pass alongside the existing 110.

---

## 4. Task 2 — Start the server automatically on logon

Two PowerShell scripts registering/removing a Windows Scheduled Task. **Nothing here is unit
testable** — Task Scheduler is the system under test. Verification is manual (§4.4).

### 4.1 Create `scripts/install-autostart.ps1`

The `scripts/` directory does not exist yet — create it.

Behaviour, in order:

1. **Resolve the repo root from the script's own location**, so it works from any CWD:
   ```powershell
   $repo = (Resolve-Path "$PSScriptRoot\..").Path
   ```
2. **Refuse to install if `web/dist` is missing:**
   ```powershell
   if (-not (Test-Path (Join-Path $repo 'web\dist'))) {
     Write-Error 'Run "npm run build" first'
     exit 1
   }
   ```
   *Why:* the task runs the production server, which serves the built PWA. Installing without a build
   produces a server that starts and serves nothing — a confusing failure to diagnose months later.
3. **Ensure the log directory exists** before the task can append to it:
   `New-Item -ItemType Directory -Force (Join-Path $repo 'logs') | Out-Null`
4. **Unregister any existing task of the same name first**, so re-running the script updates rather
   than erroring:
   ```powershell
   $name = 'macro-and-cheese'
   if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
     Unregister-ScheduledTask -TaskName $name -Confirm:$false
   }
   ```
5. **Build and register the task:**
   - **Action:** `cmd.exe /c npm start >> logs\server.log 2>&1`, with `-WorkingDirectory $repo`.
     *Route through `cmd.exe`* because `npm` is a `.cmd` shim on Windows and Task Scheduler will not
     execute it directly. *Append* (`>>`) rather than overwrite so a crash loop leaves a readable
     history.
     ```powershell
     $action = New-ScheduledTaskAction -Execute 'cmd.exe' `
       -Argument '/c npm start >> logs\server.log 2>&1' -WorkingDirectory $repo
     ```
   - **Trigger:** `New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME` — current user only.
   - **Principal:** current user, `-RunLevel Limited`.
     ```powershell
     $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" `
       -LogonType Interactive -RunLevel Limited
     ```
     **No administrator rights are needed or wanted** — this serves personal data on a private
     network. The script must run and succeed from a normal, non-elevated PowerShell.
   - **Settings:**
     ```powershell
     $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
       -DontStopIfGoingOnBatteries -RestartCount 3 `
       -RestartInterval (New-TimeSpan -Minutes 1) `
       -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden
     ```
     `-ExecutionTimeLimit ([TimeSpan]::Zero)` matters: the default kills long-running tasks after
     three days, which would look exactly like a random outage. `-Hidden` keeps a console window from
     appearing at logon.
   - Register with `Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger
     -Principal $principal -Settings $settings`.
6. **Print on success:** the task name, the full log file path (`$repo\logs\server.log`), and
   `http://localhost:5175`.

Implementation notes:
- Start the file with `$ErrorActionPreference = 'Stop'` so a failed cmdlet aborts rather than
  half-installing.
- If `-Hidden` on the settings set is not sufficient on the target machine, hiding is also achievable
  via the principal; do not add a second mechanism unless the manual check in §4.4 shows a window.
- The script is invoked as `powershell -ExecutionPolicy Bypass -File …`, so it must not depend on the
  user's execution policy or profile.

### 4.2 Create `scripts/uninstall-autostart.ps1`

```powershell
$name = 'macro-and-cheese'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false
  Write-Host "Removed scheduled task '$name'."
} else {
  Write-Host "No scheduled task named '$name' — nothing to remove."
}
```

`-Confirm:$false` is required: `Unregister-ScheduledTask` prompts otherwise, and the script may be
run non-interactively.

### 4.3 `.gitignore` and `README.md`

**`.gitignore`** — add `logs/` (a new line alongside `node_modules/`, `dist/`, `data/*.db`).

**`README.md`** — a short **"Run it automatically"** section placed under the Tailscale instructions
("Getting it on your phone"), before or after "Optional: USDA food search":

````markdown
### Run it automatically

```powershell
npm run build
powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1
```
````

The prose must state:
- The task starts the server **at logon, for the current user only**, hidden, restarting up to 3
  times if it crashes. No administrator rights are needed.
- **It runs only while you are logged in and the PC is awake.** This is a desktop, not a server; the
  phone cannot reach a sleeping machine.
- `logs/server.log` is the first place to look if the phone cannot connect.
- Removal: `powershell -ExecutionPolicy Bypass -File scripts\uninstall-autostart.ps1`.

### 4.4 Verification (manual)

1. `npm run build`, then run the install script from a **non-elevated** PowerShell.
2. `Get-ScheduledTask -TaskName macro-and-cheese` shows it registered.
3. `Start-ScheduledTask -TaskName macro-and-cheese`, then
   `curl http://localhost:5175/api/health` returns `{"ok":true,...}`.
4. `logs/server.log` exists and contains startup output.
5. Re-run the install script — it must succeed (update, not error).
6. Run the uninstall script; `Get-ScheduledTask` no longer finds it. Run it a second time; it says so
   rather than failing.

### Edge cases — Task 2

- **Port 5175 already in use** (a dev server is running): the task's server exits; the reason lands in
  `logs/server.log`. Expected — that is what the log is for.
- **A stale task from an older repo path.** Step 4 unregisters by name before registering, so moving
  the repo and re-running the installer fixes the path.
- **`npm` not on PATH in the Task Scheduler environment.** The task inherits the user's environment
  at logon, so a normally-installed Node works. If step 3 of verification fails with "npm is not
  recognized", that is the cause — note it in the README troubleshooting line if you hit it.
- **`logs/` created but the task can't write it** — will not happen for a user-owned repo dir; do not
  add handling.

**Done when:** both scripts work, are idempotent, need no admin rights, and the README documents
install, uninstall, and where the log lives.

---

## 5. Task 3 — Fix Trends reporting a server error as "no data"

### The bug

`web/src/routes/Trends.tsx:26`:

```ts
queryFn: () => fetch('/api/stats/weekly?weeks=12').then((r) => r.json()),
```

No `r.ok` check. On a 500 the body `{error: "..."}` parses fine, `stats.data.weeks` is `undefined`,
line 29's `[...(stats.data?.weeks ?? [])]` yields `[]`, the query resolves **successfully**, and the
screen renders **"Nothing to summarise yet"**. A server failure is indistinguishable from an empty
history — a confident wrong answer about the owner's own data.

`web/src/routes/Settings.tsx:34` has the same shape. It *does* check `r.ok`, so it is not silently
wrong, but it throws a bare `Error('Backup failed')` and loses the API client's offline message.

`web/src/api.ts`'s `request()` already handles all of this: it distinguishes a network failure
("Can't reach the server. Is your PC awake and Tailscale connected?") from an HTTP error and surfaces
the server's own `error` field. Both call sites should use it.

### 5.1 `web/src/api.ts`

Move the `Week` interface out of `Trends.tsx` and export it here as the canonical shape, named
`WeekStat`, placed beside the other response interfaces (near `DayLog` / after `CardioEntry` reads
naturally):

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

This mirrors `WeekBucket` in `server/src/routes/stats.ts:5-15` exactly — keep the field order and
nullability identical so a future divergence is obvious in a diff.

Add to the `api` object (next to the other read endpoints, e.g. after `day`/`targets`):

```ts
weeklyStats: (weeks = 12) =>
  request<{ from: string; to: string; weeks: WeekStat[] }>(`/stats/weekly?weeks=${weeks}`),
```

The `{ from, to, weeks }` envelope is what `GET /api/stats/weekly` actually returns
(`server/src/routes/stats.ts:122-128`) — type the whole envelope, not just the array.

### 5.2 `web/src/routes/Trends.tsx`

- Delete the local `interface Week { … }` (lines 7–17).
- Import the type: `import { api, type WeekStat } from '../api.js';` (the file already imports
  `api` from `'../api.js'` — extend that import rather than adding a second).
- Replace the query:
  ```ts
  const stats = useQuery({
    queryKey: ['stats', 'weekly'],
    queryFn: () => api.weeklyStats(12),
  });
  ```
  Drop the explicit `useQuery<{ weeks: Week[] }>` generic — the return type is now inferred from
  `api.weeklyStats`. If you keep an explicit generic, it must be
  `useQuery<{ from: string; to: string; weeks: WeekStat[] }>`.
- `const weeks = [...(stats.data?.weeks ?? [])].reverse();` stays as-is and still typechecks;
  `weeks` is now `WeekStat[]`.
- Keep `<ErrorNote error={stats.error} />` exactly where it is (line 41). It already renders
  correctly once a real error propagates — before this change it never received one.
- **Guard the empty state on success only.** Line 43 already reads
  `{stats.isSuccess && weeks.length === 0 && (…)}` — **confirm it still gates on `isSuccess` after
  your edit.** That gate plus a `queryFn` that actually throws *is* the fix; everything else is
  plumbing.
- If `WeekStat` ends up referenced only in a type position and lint complains, use
  `import type { WeekStat }`. With the generic dropped it may not be referenced at all — in that case
  don't import it.

### 5.3 `web/src/routes/Settings.tsx`

Replace the raw `fetch` mutation (lines 32–39) with `api.backupNow()` and show the returned `dir` —
see §3.3 for the exact code. Do this edit once; §3.3 and this section describe the same change.

### 5.4 Invariant to check after the task

```bash
grep -rn "fetch(" web/src --include=*.tsx
```

must return **nothing**. `web/src/api.ts` (line 26) becomes the only place in the web app that calls
`fetch`. Note the `--include=*.tsx` filter deliberately exempts `api.ts`; a broader
`grep -rn "fetch(" web/src` should return exactly that one line.

### 5.5 Verification (manual)

There is deliberately no web-side test harness, and **adding one is out of scope.** Verify by hand
against the **production** server (`npm run build && npm start`, everything on :5175), not the Vite
dev server — see the edge-case note below.

1. Server running: open `/trends`, confirm weeks render exactly as before.
2. **Stop the server**, reload `/trends`. It must show *"Can't reach the server. Is your PC awake and
   Tailscale connected?"* — **not** "Nothing to summarise yet". This is the bug; confirm it directly.
3. Server running, no logged data (e.g. point `MAC_DB_PATH` at a scratch database): `/trends` must
   still show "Nothing to summarise yet". A genuinely empty history and an error must remain
   distinguishable in both directions.
4. Settings → "Back up now" still works, shows the toast, and reports the directory.
5. Settings → "Back up now" with the server stopped shows the offline message, not "Backup failed".

### Edge cases — Task 3

- **Verifying under `npm run dev` gives a different message.** Vite proxies `/api` → `localhost:5175`
  (`web/vite.config.ts:44`). With the API server stopped but Vite up, the browser's fetch *succeeds*
  and the proxy returns a 500, so you get `Request failed (500)` rather than the offline text. Both
  are correct and neither is the empty state — but step 2 above only shows the exact expected string
  when the whole production server is down. Verify in production mode.
- **React Query retries once** (`web/src/main.tsx:15`, `retry: 1`), so the error takes ~2 request
  timeouts to appear. Not a bug; don't "fix" it.
- **A 204 or empty body** from the stats route: `request()` returns `undefined` for 204, and
  `stats.data?.weeks ?? []` still yields the empty state. The route never returns 204 today.
- **Do not add a `retry: 0`, a fallback value, or a `placeholderData`** to the Trends query. Any of
  those would reintroduce the "error looks like empty" failure mode.

**Done when:** no `fetch(` remains outside `web/src/api.ts`, a stopped server produces the offline
message on Trends, and an empty history still reads as empty.

---

## 6. Task 4 — Pin the Node version

The data layer uses `node:sqlite`, which still prints
`ExperimentalWarning: SQLite is an experimental feature and might change at any time` on the
installed v24.13.1 (suppressed in the npm scripts via `--disable-warning=ExperimentalWarning`). Its
API is explicitly permitted to change between majors. There is no `engines` field and no `.nvmrc`, so
a routine Node upgrade could break database access with no indication of why.

### 6.1 `engines` in all three package.json files

Add to `package.json`, `server/package.json`, and `web/package.json`:

```json
"engines": { "node": ">=24.0.0 <25" }
```

Place it after `"type": "module"` and before `"scripts"` in each, to match conventional ordering.

### 6.2 `.nvmrc` (repo root, new)

Contents: exactly `24.13.1` (a single line; a trailing newline is fine, nothing else — nvm and fnm
both read the whole file).

### 6.3 `.npmrc` (repo root, new)

Contents: `engine-strict=true`

So `npm install` **refuses** rather than warns on a mismatched runtime. Note this only governs
installs run from the repo root; `server/` and `web/` have their own lockfiles and are installed via
`npm run install:all` from the root, which is where the `.npmrc` applies.

### 6.4 `server/src/index.ts`

After the existing `app.log.info(\`database: ${DB_PATH}\`)` (line 13, inside the `try`), add:

```ts
app.log.info(`node ${process.version}`);
```

This is a **log line, not a hard version check.** Node 25 may well work; refusing to boot on a guess
would be worse than the problem. The point is that the runtime version sits in `logs/server.log` next
to any failure, which is what makes the connection obvious later.

### 6.5 `README.md`

In **"Running it"**, state that **Node 24.x is required** and why: the app uses the built-in
`node:sqlite`, whose API is not yet stable across major versions. Reiterate that the driver is
confined to `server/src/db.ts`, so moving to `better-sqlite3` is a one-file change if it ever breaks.
The existing "Notes" bullet at the bottom of the README already says the second half — cross-reference
rather than duplicating it verbatim.

### Edge cases — Task 4

- **`engine-strict=true` can break an unrelated install.** After adding it, run `npm run install:all`
  once on the current Node 24.13.1 to confirm all three packages still install cleanly.
- Devcontainers/CI are not in play here (there is no CI config); don't add any.
- Do **not** add a runtime `process.version` assertion or a `preinstall` guard. The design is
  explicit that this is a log line only.

**Done when:** `npm install` fails clearly on Node ≠ 24, the version appears in the server log, and
the README explains the constraint.

---

## 7. Task 5 — Add `CLAUDE.md`

Three storage rules keep this app's numbers trustworthy, and all three are invisible from a casual
read. The natural mistake — writing per-serving macros into a column that means per-100 g — produces
data that looks completely normal in the UI and is wrong forever. `README.md` states the rules for a
human reading the project; nothing states them where a coding session will reliably see them.

Create `CLAUDE.md` at the repo root. **Keep it short enough to actually be read.** Every claim below
is verified against the current code — cite the files as given.

### Required content

**The three rules, stated as rules with their reasons.** The reasons are what stop someone
"helpfully" refactoring them away.

1. **Food macros are stored per 100 g, never per serving.** `serving_grams` converts. The food form
   accepts label values per serving and converts on save — *that conversion is the only place it
   happens*. (See the header comment in `shared/src/nutrition.ts`, and `web/src/routes/FoodForm.tsx`.)
2. **`food_log` rows snapshot their macros.** Correcting a food must never rewrite history. Recipes
   are the deliberate exception: they are a living definition, so totals are computed on read and
   fixing an ingredient fixes the recipe. **Both behaviours are pinned by tests in
   `server/test/api.test.ts` and `server/test/recipes.test.ts` — if a change makes those fail, the
   change is wrong, not the tests.**
3. **Storage is metric** (kg, cm, km). Imperial exists only at the display edge, via
   `shared/src/units.ts`. Never store a value in whatever unit was typed.

**Also record:**

- All macro arithmetic lives in **`shared/src/nutrition.ts`**, imported by both server and web so the
  two cannot disagree about a daily total. New macro logic goes there — not in a route, not in a
  component.
- **`round1()` carries a deliberate `1e-9` epsilon** (`shared/src/nutrition.ts:43-47`). Not
  superstition: identical arithmetic reached by different routes can land on either side of a `.x5`
  boundary in binary floating point — `9.5/150*100*0.75` is `4.749999999999999`, not `4.75` — which
  once made one recipe read 4.8 g of fat on one screen and 4.7 on another. **Do not "simplify" it.**
- **Dates are `'YYYY-MM-DD'` in local time** via `shared/src/dates.ts`. Never `toISOString()` for a
  day key — a 9pm meal would file under tomorrow for anyone west of UTC.
- **Every `node:sqlite` call is confined to `server/src/db.ts`** so the driver can be swapped in one
  file. Do not import `node:sqlite` anywhere else.
- **There is no authentication.** Tailscale is the entire access control, and the GitHub repo is
  private. Do not add anything that assumes an authenticated user, and do not suggest exposing the
  server publicly without adding auth first.
- **Commands:** `npm run dev` · `npm run build && npm start` · `npm test` (from the root) ·
  `npx tsc --noEmit` per package.
- **Layout:** `server/` API + migrations · `web/` PWA · `shared/` schemas and math · `data/`
  gitignored database and backups.

Optionally (cheap and useful, consistent with Tasks 1–4): a one-liner that backups honour
`MAC_BACKUP_DIR` and that `server/src/routes/export.ts` must compute the directory through
`backupDir()` in exactly one place.

**Done when:** `CLAUDE.md` exists, states all three rules with their reasoning, and names the tests
that enforce rules 1 and 2.

---

## 8. Suggested implementation order

Ordered so each step is independently committable and the riskiest coupling (`Settings.tsx`, touched
by both Task 1 and Task 3) is handled once.

1. **Task 5 — `CLAUDE.md`.** Pure documentation, zero risk, and it is the thing that keeps the rest of
   the work honest. Commit: `docs: add CLAUDE.md with the three storage rules`.
2. **Task 4 — pin Node.** Also nearly pure config. Do it before touching code so `npm run install:all`
   and `npm test` are exercised on the pinned runtime from here on. Run `npm run install:all` once
   after adding `.npmrc`. Commit: `chore: pin Node to 24.x`.
3. **Task 1 — `MAC_BACKUP_DIR`.** Server change + tests + `api.ts` additions + `README.md`. Write the
   Settings mutation in its final `api.backupNow()` form here (§3.3), which means Task 3's
   `Settings.tsx` edit is already done. Run `npm test` — expect 114 passing. Commit:
   `feat: allow backups to live outside the database directory`.
4. **Task 3 — Trends fix.** `api.ts` (`WeekStat` + `weeklyStats`) and `Trends.tsx`. Run
   `npx tsc --noEmit` in `web/` and the grep check. Verify manually against a production build.
   Commit: `fix: surface server errors on Trends instead of an empty state`.
5. **Task 2 — autostart scripts.** Last, because it is the only step that changes machine state and
   its verification requires a finished `npm run build` of everything above. Commit:
   `feat: add Windows autostart scripts`.

Rationale for 1–2 before 3–5: the docs and the runtime pin are the cheapest to review and the least
likely to need revision, so they don't sit unmerged behind a code change. Rationale for 1 before 4:
`web/src/api.ts` gains entries in both, and doing Task 1's additions first avoids a conflicting edit
to the same region of the `api` object.

---

## 9. Tests

### New tests (the only automated tests in this work)

`server/test/export.test.ts`, in `describe('backup', …)` — the four cases specified in §3.5:

1. Honours `MAC_BACKUP_DIR`.
2. **Writing and listing agree** — the regression test for the two-independent-computations trap.
   This is the one that matters most; if you write only one, write this one.
3. Prunes inside the configured directory (`<= 14`, per §3.5).
4. Default (env unset) behaviour is unchanged.

Expected total after this work: **114 passing**.

### Existing tests

No existing test should need editing. In particular:
- The four existing `describe('backup')` tests must keep passing untouched — they exercise the
  default path, which `backupDir()` must reproduce exactly.
- `GET /api/backup` keeps returning a plain array precisely so `'lists backups newest first'` and
  `'reports no backups before any have been made'` need no change.
- `server/test/api.test.ts` and `server/test/recipes.test.ts` pin storage rules 1 and 2. If a change
  makes them fail, the change is wrong.

If you find yourself editing an existing test to make a change pass, stop and re-read the ground
rules.

### No web tests

The web package has no test harness and **adding one is out of scope.** Task 3 is verified manually
per §5.5.

---

## 10. Final verification

From the repo root:

```bash
npm test
```

```bash
cd server && npx tsc --noEmit && cd ../web && npx tsc --noEmit
```

```bash
npm run build
```

Then confirm every box:

- [ ] All 110 original tests pass, plus the four new backup tests (114 total)
- [ ] Both packages typecheck clean; the production build succeeds
- [ ] `grep -rn "fetch(" web/src --include=*.tsx` returns nothing
- [ ] `MAC_BACKUP_DIR` relocates backups, and `GET /api/backup` lists what `POST` just wrote
- [ ] Trends shows the offline message with the server stopped, and "nothing to summarise" only when
      the history is genuinely empty
- [ ] The autostart scripts install, start, serve, and uninstall cleanly, without admin rights
- [ ] `npm run install:all` still succeeds on Node 24.13.1 with `engine-strict=true`
- [ ] `git status` is clean, with one commit per task
- [ ] **`data/macro-and-cheese.db` is untouched** — same row counts as before the work started:
      `foods=3 recipes=1 food_log=2 weight_log=10 exercises=2 workouts=2 targets=1`

Check the last box by querying the database read-only *before* starting and again at the end. Note
that simply **running the server takes a backup** (startup backup in `server/src/index.ts:26`) — that
writes into `data/backups/` but does not alter the database, so it is fine. Prefer pointing manual
verification at a scratch database via `MAC_DB_PATH` where practical.

---

## 11. Out of scope

Do not undertake any of these:

- Resetting or migrating the trial data — the owner will decide when
- Adding authentication
- Adding an offline write queue for logging
- A test harness for the web package
- Any change to the database schema
- "Fixing" the one-second resolution of backup filenames, the `round1` epsilon, or the
  `GET /api/backup` array response shape
