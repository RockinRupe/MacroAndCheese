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

110 tests covering the nutrition math, unit conversions, every API route, and the two things
that would silently corrupt history if they broke: log snapshots and backup integrity.

## Notes

- The server uses Node's built-in `node:sqlite`, which is still flagged experimental. It is
  confined to `server/src/db.ts`, so swapping to `better-sqlite3` is a one-file change. The
  database file is ordinary SQLite either way.
- Logging requires the server to be reachable; there is no offline queue yet. If you find
  yourself logging in a gym basement with no signal, that is the feature to add next.
