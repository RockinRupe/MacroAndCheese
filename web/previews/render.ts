/**
 * Films every 3D demo into a strip of small stills for the "find by movement" screen, and
 * hands each strip to the dev server in vite.config.ts beside this file, which saves it.
 *
 * Open with `npm --prefix web run previews`. Lifts that already have a strip are skipped;
 * add ?all to the address to film everything again.
 */
import { EXERCISE_DEMOS } from '../src/exerciseDemos.js';
import { PREVIEW_FRAMES } from '../src/movements.js';
import seconds from '../src/previewSeconds.json';
import { ExercisePlayer } from '../src/vendor/talktofit/ExercisePlayer.js';

const SIZE = 240;
const QUALITY = 0.5;

const status = document.querySelector<HTMLParagraphElement>('#status')!;
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
// Drawn at twice the size and scaled down, so thin things such as a barbell stay smooth.
canvas.style.width = canvas.style.height = `${(SIZE * 2) / Math.min(2, devicePixelRatio)}px`;

// The player keeps these to itself. A strip needs each frame drawn on demand, not on the clock.
type Inside = {
  renderer: { render(scene: unknown, camera: unknown): void };
  scene: unknown;
  camera: unknown;
  controls: { autoRotate: boolean };
};

const player = new ExercisePlayer(canvas, { data: '/exercise-demos', accent: '#c6f24e' });
const inside = player as unknown as Inside;

const strip = document.createElement('canvas');
strip.width = SIZE;
strip.height = SIZE * PREVIEW_FRAMES;
const ctx = strip.getContext('2d')!;
ctx.imageSmoothingQuality = 'high';

const all = new URLSearchParams(location.search).has('all');
const demos = Object.values(EXERCISE_DEMOS).filter((d) => all || !(d.clip in seconds));

try {
  for (const [n, demo] of demos.entries()) {
    status.textContent = `${n + 1} of ${demos.length}: ${demo.clip}`;
    await player.load(
      demo.clip,
      'male',
      demo.muscles.map((m) => m.share),
    );
    player.pause();
    inside.controls.autoRotate = false;
    ctx.clearRect(0, 0, strip.width, strip.height);
    for (let i = 0; i < PREVIEW_FRAMES; i++) {
      player.seek((i * player.frames) / PREVIEW_FRAMES);
      inside.renderer.render(inside.scene, inside.camera);
      ctx.drawImage(canvas, 0, i * SIZE, SIZE, SIZE);
    }
    const blob = await new Promise<Blob | null>((done) =>
      strip.toBlob(done, 'image/webp', QUALITY),
    );
    // Safari cannot write WebP and quietly makes a PNG instead.
    if (blob?.type !== 'image/webp') throw new Error('This browser cannot write WebP. Use Chrome.');
    const length = (player.frames / player.fps).toFixed(2);
    const res = await fetch(`/save-preview?clip=${demo.clip}&seconds=${length}`, {
      method: 'POST',
      body: blob,
    });
    if (!res.ok) throw new Error(await res.text());
  }
  status.textContent = `Done: ${demos.length} filmed.`;
} catch (e) {
  status.textContent = `Failed: ${e instanceof Error ? e.message : String(e)}`;
}
