import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const strips = resolve(web, 'public/exercise-demos/previews');
const lengths = resolve(web, 'src/previewSeconds.json');

/** Serves the page that films the demos, and saves what it sends back. See render.ts. */
export default defineConfig({
  root: web,
  resolve: { alias: { '@shared': resolve(web, '../shared/src') } },
  // Not reachable from other machines, unlike the app's dev server: this one writes files.
  server: {
    host: 'localhost',
    port: 5177,
    open: '/previews/index.html',
    // The page imports the file that every save rewrites, and must not reload halfway.
    watch: { ignored: [lengths] },
  },
  plugins: [
    {
      name: 'save-previews',
      configureServer(server) {
        server.middlewares.use('/save-preview', (req, res) => {
          const query = new URL(req.url ?? '', 'http://localhost').searchParams;
          const clip = query.get('clip') ?? '';
          const seconds = Number(query.get('seconds'));
          if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(clip) || !(seconds > 0)) {
            res.statusCode = 400;
            res.end('Bad request');
            return;
          }
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            mkdirSync(strips, { recursive: true });
            writeFileSync(resolve(strips, `${clip}.webp`), Buffer.concat(chunks));
            const all = JSON.parse(readFileSync(lengths, 'utf8')) as Record<string, number>;
            all[clip] = seconds;
            const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
            writeFileSync(lengths, `${JSON.stringify(sorted, null, 2)}\n`);
            res.end('Saved');
          });
        });
      },
    },
  ],
});
