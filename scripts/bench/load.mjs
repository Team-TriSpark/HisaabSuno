// Shared setup for the bench scripts: read .env without printing it, and load the app's own TypeScript modules
// (parser, Sarvam and Wispr clients, WAV helpers) through Vite so the bench measures exactly the code the app ships.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** KEY=value lines from .env.local then .env. Values already in the environment win. Never logs a value. */
export function loadEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(ROOT, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!m || line.trim().startsWith('#')) continue;
      const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
      if (v && !process.env[m[1]]) process.env[m[1]] = v;
    }
  }
}

/** Minimal CLI parsing: `--flag`, `--key value`, `--key=value`. */
export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) out[a.slice(2)] = argv[++i];
    else out[a.slice(2)] = true;
  }
  return out;
}

/** Start a Vite module loader over src/. Call `close()` when done. */
export async function loadApp() {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { '@': path.join(ROOT, 'src') } },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (p) => server.ssrLoadModule(p);
  return {
    close: () => server.close(),
    parse: await load('/src/lib/parse/entry.ts'),
    demo: await load('/src/lib/demo.ts'),
    sarvam: await load('/src/lib/sarvam.ts'),
    wispr: await load('/src/lib/voice/wispr.ts'),
    wav: await load('/src/lib/voice/wav.ts'),
  };
}
