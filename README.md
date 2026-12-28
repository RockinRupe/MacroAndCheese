# macro-and-cheese

[![CI](https://github.com/RockinRupe/MacroAndCheese/actions/workflows/ci.yml/badge.svg)](https://github.com/RockinRupe/MacroAndCheese/actions/workflows/ci.yml)

A self-hosted training and bodyweight tracker, built to be used one-handed between sets.
It runs on your own PC, installs on your phone as an app, and keeps every number in one
SQLite file you own. No account, no cloud, no subscription.

<p>
  <img src="docs/screenshots/train.png" width="16%" alt="Train: the next planned session from the active split, with targets and last weights">
  <img src="docs/screenshots/workout.png" width="16%" alt="A workout in progress: sets logged on the exercise card as they are tapped">
  <img src="docs/screenshots/body.png" width="16%" alt="Body: a weigh-in with its time and scale, above a 7-day trend line">
  <img src="docs/screenshots/strength.png" width="16%" alt="One-rep maxes with their total, each editable, and milestones">
  <img src="docs/screenshots/achievements.png" width="16%" alt="Achievements: milestones unlocked, total weight lifted towards the next goal, and the clubs">
  <img src="docs/screenshots/trends.png" width="16%" alt="Trends: weekly training volume, sessions and weight change">
</p>

<sub>Screenshots use the generated demo data (`npm run demo:seed`), not anyone's real history.</sub>

## What it does

- **Training splits.** Pick Push/Pull/Legs, Upper/Lower, a bro split or PPL+UL. The app works
  out which day is next and lays out its lifts with set and rep targets and the weight you
  used last time. You can also edit the plan or write your own.
- **Logging built for the gym floor.** Tap a set as you start it and it lands on that
  exercise's card, already filled in from the same set last session. A half-finished workout
  is kept on the phone, so switching apps or iOS reloading the page does not lose it.
- **3D demos.** A "How to" button on nearly every built-in lift shows the movement in 3D: turn
  it, slow it down, pick out one muscle, or see a common mistake. If you know the movement but
  not its name, browse the lifts by what they look like, each one playing on a loop.
- **Bodyweight trend.** Daily weigh-ins drawn against a 7-day moving average, because the
  number on the scale is mostly water. Each weigh-in records the time and which scale it was
  on (home, gym, doctor, or one you name), since a morning and an evening reading, or two
  scales, can differ by more than a week's real change. Tap a past day to correct it.
- **Tape measurements.** Neck, shoulders, chest, waist, hips, and both arms, thighs and
  calves, logged a day at a time with only the ones you measured filled in. Each shows its
  latest reading, the change since you last measured it and the change overall. Last
  time's numbers sit in the empty boxes as a guide, and tapping a past day edits it.
- **One-rep maxes and milestones.** Record tested maxes for squat, bench, deadlift and overhead
  press, and edit or delete them later. They unlock plate milestones ("three plate squat")
  and total clubs (600, 800 and 1,000 lb, then every 100 lb after that), with a celebration the moment one is reached.
- **Achievements.** Its own tab: every milestone grouped by club and lift, the date each was
  unlocked, and a progress bar for the rest. Past 1,000 lb only the next club is shown
  (1,100, then 1,200, and so on). **Total weight lifted** adds up every working set ever logged and
  chases one goal that moves up every 500,000 lb, with no end.
- **Weekly trends.** Training volume, sessions, cardio and weight change, week by week.
- **Your data, always.** A JSON export of every table, and automatic daily backups made with
  SQLite's `VACUUM INTO`, so they are always consistent.
- **Imperial or metric**, switchable at any time without converting anything stored.

## Built with

| | |
|---|---|
| Server | Node 24, [Fastify](https://fastify.dev), the built-in `node:sqlite`, plain SQL migrations |
| Web | React 19, Vite, TanStack Query, React Router, installable PWA (`vite-plugin-pwa`) |
| Shared | TypeScript and [zod](https://zod.dev) schemas, imported by both server and web |
| Tests | Vitest, run in CI on Ubuntu and Windows |

## Design decisions worth a look

- **One validation layer for both sides.** Request schemas live in `shared/` and are imported
  by the server (to reject bad input) and the web app (to type its calls). The weight-trend
  maths is shared the same way, so the chart and the API cannot disagree.
- **Storage is metric. Pounds exist only on screen.** Everything is stored in kg and cm, and
  converted in exactly one module at display time, so switching units never rewrites history.
  The one deliberate exception, milestone thresholds compared in pounds, is
  [explained in the roadmap](roadmap.md#one-rep-maxes-and-milestones--built).
- **Dates are local calendar days, not UTC timestamps.** A 9pm workout files under today,
  not tomorrow, for anyone west of Greenwich.
- **Milestones are computed on read** from best-ever maxes. Fixing a typo fixes the badges,
  and nothing can be "lost" by a bad day later. A save compares state before and after the
  write to decide what was just unlocked, so reinstalling the app cannot re-fire every
  celebration at once. Unlock dates are replayed from the full history of maxes, so a total
  is dated by the day its third lift went in.
- **The database driver is confined to one file** (`server/src/db.ts`). `node:sqlite` is
  still experimental, and swapping it for `better-sqlite3` is a one-file change.
- **Backups are written and listed through one function.** That rules out the classic bug
  where they are saved to one folder and looked for in another. A test pins it.

The reasoning behind larger features is written up in [`docs/`](docs/), and planned work
and known gaps are in the [roadmap](roadmap.md).

## Try it

Requires **Node 24** (`.nvmrc` pins the exact version, and `npm install` refuses a
mismatch). It runs on Windows, macOS and Linux.

```bash
git clone https://github.com/RockinRupe/MacroAndCheese.git
cd MacroAndCheese
npm run install:all
npm run build
```

To look around with ten weeks of made-up history:

```bash
npm run demo:seed   # writes data/demo.db
npm run demo        # serves it at http://localhost:5176
```

The demo uses its own database, backup folder and port, so it never touches real data.

To start using it for real:

```bash
npm start           # http://localhost:5175, database at data/macro-and-cheese.db
```

For development, `npm run dev` runs the API and the Vite dev server together with hot reload.

## Getting it on your phone

The server binds `0.0.0.0:5175`. The simplest private way to reach it from a phone is
[Tailscale](https://tailscale.com/download) (the free personal plan is enough):

1. Install Tailscale on the computer running the server and on your phone, signed in to the
   same account on both.
2. On the phone, open `http://<computer-tailscale-name>:5175`.
3. Add it to the home screen. It installs as an app and opens full-screen.

> [!WARNING]
> There is **no authentication**. Tailscale, or your home network, is the only access
> control. Do not expose the server to the internet (port forwarding, a tunnel, a VPS)
> without putting authentication in front of it first.

The computer has to be awake and the server running for the phone to reach it.

### Start it automatically (Windows)

```powershell
npm run build
powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1
```

This registers a Scheduled Task that starts the server at logon for the current user and
re-checks every 5 minutes, so a crash recovers on its own. No administrator rights are
needed. It launches through `scripts\start-hidden.vbs` so the server has no console window
that could be closed by accident. Logs go to `logs\server.log`.

To remove it: `powershell -ExecutionPolicy Bypass -File scripts\uninstall-autostart.ps1`.

On macOS or Linux, run `npm start` under whatever you already use (launchd, systemd, pm2).

## Your data

- Everything is in `data/macro-and-cheese.db`: plain SQLite that any SQLite tool can open.
- A backup is taken at startup and once a day after that, into `data/backups/` (last 14 kept).
- Set `MAC_BACKUP_DIR` to keep backups somewhere else, such as a synced folder. A backup on
  the same disk as the database does not survive that disk failing.
- **Settings → Your data** downloads every table as JSON.

| Variable | Default | |
|---|---|---|
| `PORT` | `5175` | Port the server listens on |
| `HOST` | `0.0.0.0` | Interface it binds |
| `MAC_DB_PATH` | `data/macro-and-cheese.db` | Database file |
| `MAC_BACKUP_DIR` | `backups/` next to the database | Where backups are written and listed |

## Project layout

```
server/    Fastify API, SQL migrations, tests, demo seed
web/       React PWA
shared/    zod schemas, unit and date helpers, shared maths
docs/      design notes and archived plans
data/      the database and backups (gitignored)
```

## Tests

```bash
npm test
```

Covers every API route, unit conversion, the trend maths, split rotation, milestone rules
and unlock dates, the lifetime volume goal, and backup integrity: a backup must reopen as a real database with the same rows.

## Status

This is a personal project in daily use. Food and macro tracking existed earlier and is
shelved for now. Its tables and data are kept, and bringing it back is
[on the roadmap](roadmap.md#bring-back-food-tracking).

## Licence

[MIT](LICENSE)

The 3D exercise player, body and movements are from
[talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises), and the gym
machines in them from [gym3d](https://github.com/devteamdrew/gym3d). Both are MIT; their
licences are in `web/public/exercise-demos/`.
