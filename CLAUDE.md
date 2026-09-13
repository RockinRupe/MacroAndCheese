# CLAUDE.md

Guidance for coding sessions working in this repo. `README.md` covers the same ground for a
human; this file exists because the three rules below are invisible from a casual read and the
natural "helpful" refactor breaks one of them.

## The three storage rules

1. **Food macros are stored per 100 g, never per serving.** `serving_grams` converts. The food
   form accepts label values per serving and converts on save — that conversion is the only
   place it happens. See the header comment in `shared/src/nutrition.ts` and
   `web/src/routes/FoodForm.tsx`.
2. **`food_log` rows snapshot their macros.** Correcting a food must never rewrite history.
   Recipes are the deliberate exception: they are a living definition, so totals are computed on
   read and fixing an ingredient fixes the recipe. **Both behaviours are pinned by tests in
   `server/test/api.test.ts` and `server/test/recipes.test.ts` — if a change makes those fail,
   the change is wrong, not the tests.**
3. **Storage is metric** (kg, cm, km). Imperial exists only at the display edge, via
   `shared/src/units.ts`. Never store a value in whatever unit was typed.

## Also worth knowing

- All macro arithmetic lives in `shared/src/nutrition.ts`, imported by both server and web so
  the two cannot disagree about a daily total. New macro logic goes there — not in a route, not
  in a component.
- `round1()` carries a deliberate `1e-9` epsilon (`shared/src/nutrition.ts:43-47`). Not
  superstition: identical arithmetic reached by different routes can land on either side of a
  `.x5` boundary in binary floating point — `9.5/150*100*0.75` is `4.749999999999999`, not
  `4.75` — which once made one recipe read 4.8 g of fat on one screen and 4.7 on another. **Do
  not "simplify" it.**
- Dates are `'YYYY-MM-DD'` in local time via `shared/src/dates.ts`. Never `toISOString()` for a
  day key — a 9pm meal would file under tomorrow for anyone west of UTC.
- Every `node:sqlite` call is confined to `server/src/db.ts` so the driver can be swapped in one
  file. Do not import `node:sqlite` anywhere else.
- There is no authentication. Tailscale is the entire access control, and the GitHub repo is
  private. Do not add anything that assumes an authenticated user, and do not suggest exposing
  the server publicly without adding auth first.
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
