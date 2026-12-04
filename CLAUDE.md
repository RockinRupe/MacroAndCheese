# CLAUDE.md

Guidance for coding sessions working in this repo. `README.md` covers the same ground for a
human; this file exists because the rules below are invisible from a casual read and the
natural "helpful" refactor breaks one of them.

## Food tracking is shelved

Food tracking (foods, log, recipes, USDA lookup, macro targets) was removed from the code on
2026-12-04. Its tables (`foods`, `recipes`, `recipe_items`, `food_log`, `targets`) are **still
in the database with real history in them** — do not write a migration that drops them, and
keep them in the JSON export's `TABLES` list. The last commit with the full food code is
`dc37a83`. The plan to restore it, and the rules it must follow when it comes back, are in
`roadmap.md` under "Bring back food tracking".

## Storage rules

- **Storage is metric** (kg, cm, km). Imperial exists only at the display edge, via
  `shared/src/units.ts`. Never store a value in whatever unit was typed.
- Shared math (the weight-trend `ema`, `mean`) lives in `shared/src/stats.ts`, imported by both
  server and web so the two cannot disagree. New shared math goes in `shared/`, not in a route
  or a component.

## Also worth knowing

- Dates are `'YYYY-MM-DD'` in local time via `shared/src/dates.ts`. Never `toISOString()` for a
  day key — a 9pm workout would file under tomorrow for anyone west of UTC.
- Every `node:sqlite` call is confined to `server/src/db.ts` so the driver can be swapped in one
  file. Do not import `node:sqlite` anywhere else.
- There is no authentication. Tailscale is the entire access control. Do not add anything
  that assumes an authenticated user, and do not suggest exposing the server publicly
  without adding auth first.
- The GitHub repo is public. Never commit a database, a backup, a `.env` or anything else
  from `data/`. Screenshots come from the demo database (`npm run demo:seed`), never from
  real data.
- Planned work and known gaps are listed in `roadmap.md`. Check it before proposing new
  features, and add to it rather than starting a parallel list.
- Backups honour `MAC_BACKUP_DIR`. `server/src/routes/export.ts` must compute the backup
  directory through `backupDir()` in exactly one place — writing and listing from two separate
  computations is how they silently disagree.

## Commands

- `npm run dev` — both servers, hot reload
- `npm run build && npm start` — production
- `npm test` — from the repo root
- `npx tsc --noEmit` — per package (`server/`, `web/`)

## Layout

- `server/` — API + migrations
- `web/` — PWA
- `shared/` — schemas and math
- `data/` — gitignored database and backups
