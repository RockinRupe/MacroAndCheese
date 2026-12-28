# TalktoFit exercise player (vendored)

From [cihataykas/talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises),
v2.0.2, commit `bb23e63`, `web/src/player`. MIT, see `LICENSE` here.

Changed from upstream:

- `index.ts` is named `ExercisePlayer.ts`, so its build chunk has a name `vite.config.ts` can
  leave out of the offline cache.
- Downloads go through `demoFile` in `web/src/api.ts`, the only place allowed to call `fetch`.
- `@ts-nocheck` at the top of each file.

The motion files, body and equipment are in `web/public/exercise-demos`, copied unchanged from
upstream's `data/`. The `gym-*` equipment is from [gym3d](https://github.com/devteamdrew/gym3d),
also MIT; `equipment/gym3d-LICENSE.txt` has to stay with it.

## Adding an exercise

1. Copy `clips/<id>-male.bin` from upstream.
2. Add its entry to `web/src/exerciseDemos.ts` from upstream's `data/catalog.json`.
3. Run `npm test`. `server/test/demos.test.ts` lists any body or equipment file still missing.
