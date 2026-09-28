# macro-and-cheese

A personal food, bodyweight and training tracker. Single user, self-hosted, phone-first.
All your data lives in one SQLite file you own.

## What it does

- **Food log** — daily calories and macros against date-effective targets, grouped by meal.
- **Food library** — the things you actually eat. Enter label values per serving; the app
  converts and stores them per 100 g.
- **USDA lookup** — optional. Searches FoodData Central when your library has no match.
- **Recipes** — build a meal once, log it by the bowl.
- **Bodyweight** — daily weigh-ins with a 7-day trend line, because the raw number is mostly water.
- **Training** — workouts, sets, PRs, and "what did I do last time" for every exercise. Plus cardio.
- **Trends** — weekly rollups of calories, weight change and training volume.
- **Export** — JSON of every table, CSV of the food log, and automatic daily backups.

## Running it

```bash
npm run install:all
```

Development (two servers, hot reload):

```bash
npm run dev
```

Production (one server, serves the built app):

```bash
npm run build
npm start
```

The server listens on **:5175** and binds `0.0.0.0` so it is reachable from your phone.
The database is written to `data/macro-and-cheese.db`.

**Requires Node 24.x.** The server uses the built-in `node:sqlite`, whose API is not yet
stable across major versions — see [Notes](#notes) below. `.nvmrc` pins the exact version;
`engine-strict=true` in `.npmrc` makes `npm install` refuse rather than warn on a mismatch.

## Getting it on your phone

1. Install [Tailscale](https://tailscale.com/download) on this PC and on your phone, and
   sign in on both. The free personal plan is enough.
2. Run `npm run build && npm start` on the PC.
3. On your phone, open `http://<your-pc-tailscale-name>:5175`.
4. Add it to your home screen. It installs as a PWA and opens fullscreen.

No ports are opened to the internet — Tailscale is the only way in, and it is also the only
access control this app has. **If you ever expose it another way (Cloudflare Tunnel, a VPS),
add authentication first.** There is none built in.

The PC has to be awake and the server running for the phone to reach it.

### Run it automatically

```powershell
npm run build
powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1
```

This registers a Windows Scheduled Task that starts the server **at logon, for the current
user only**, and re-checks every 5 minutes, so a crash recovers within five minutes. No
administrator rights are needed.

The task launches the server through `scripts\start-hidden.vbs`, which starts it with no
window. That indirection is the point: a task that runs `cmd.exe` directly is handed a
console, and Windows Terminal adopts it as a tab in whatever window you already have open.
Closing that tab sends Ctrl+C and kills the server — which is how the app sat silently dead
for ten days once.

**It runs only while you are logged in and the PC is awake.** This is a desktop, not a
server; the phone cannot reach a sleeping machine.

If the phone cannot connect, `logs\server.log` is the first place to look.

To remove it: `powershell -ExecutionPolicy Bypass -File scripts\uninstall-autostart.ps1`.

### Optional: USDA food search

Get a free key at [fdc.nal.usda.gov/api-key-signup](https://fdc.nal.usda.gov/api-key-signup),
then paste it into **Settings → USDA food search**. It is stored on your own server and never
sent back to the browser. You can also set `USDA_API_KEY` in the environment instead, which
takes precedence.

Without a key everything else works; you just enter foods by hand.

## Your data

- Everything is in `data/macro-and-cheese.db` — plain SQLite, openable with any tool.
- A backup is taken when the server starts and once a day after that, into `data/backups/`
  (last 14 kept). They are made with `VACUUM INTO`, so they are always consistent.
- Set `MAC_BACKUP_DIR` to write and list backups from somewhere else — a backup on the same
  disk as the database does not survive that disk failing. Optional; unset behaves exactly
  as above. Windows example:
  `MAC_BACKUP_DIR=C:\Users\<you>\OneDrive\macro-and-cheese-backups`
- **Settings → Your data** exports the full database as JSON, or the food log as CSV.

## Design rules

Three rules the code holds to everywhere. They are why the numbers stay trustworthy:

1. **Food macros are stored per 100 g.** Never per serving. `serving_grams` converts.
2. **Log entries snapshot their macros.** Correcting a food next year does not rewrite last
   March's totals. Recipes are the deliberate exception — they are a living definition, so
   fixing an ingredient fixes the recipe.
3. **Storage is metric; imperial exists only at the display edge.** kg, cm, km in the
   database; lb and inches are a rendering choice.

Targets are date-effective for the same reason: raising your calories in June must not
retroactively mark May as a failure.

## Layout

```
server/    Fastify API + SQLite (node:sqlite) + migrations
web/       React PWA
shared/    zod schemas, nutrition math, unit and date helpers — imported by both
data/      the database and its backups (gitignored)
```

`shared/src/nutrition.ts` holds every macro calculation, imported by the server and the web
app alike, so the two can never disagree about a daily total.

## Tests

```bash
npm test
```

114 tests covering the nutrition math, unit conversions, every API route, and the two things
that would silently corrupt history if they broke: log snapshots and backup integrity.

## What's next

Planned work and known gaps live in [roadmap.md](roadmap.md) — editing workouts, seeding the
exercise library, and the two offline shortcomings. Add to it freely; it is a plain list, not
a schedule.

## Notes

- The server uses Node's built-in `node:sqlite`, which is still flagged experimental. It is
  confined to `server/src/db.ts`, so swapping to `better-sqlite3` is a one-file change. The
  database file is ordinary SQLite either way.
- Logging requires the server to be reachable; there is no offline queue yet. If you find
  yourself logging in a gym basement with no signal, that is the feature to add next.
