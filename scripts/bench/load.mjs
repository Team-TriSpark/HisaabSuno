// Shared setup for the bench scripts: read .env without printing it, and load the app's own TypeScript modules
// (parser, Sarvam and Wispr clients, WAV helpers) through Vite so the bench measures exactly the code the app ships.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

/**
 * Every reference phrase: scripts/bench/phrases.json (hi, mr, bn, kn, en) plus one phrases-<code>.json per language
 * pack, so a new language only adds a file. `packLangs` are the codes that came from a per-language file; their
 * transcripts and results are saved per language too (two people benching two languages never write the same file).
 * `edgeVoice` maps a pack language to its Edge neural voice, when its file names one.
 */
export function loadPhrases() {
  const dir = path.join(ROOT, 'scripts/bench');
  const phrases = JSON.parse(readFileSync(path.join(dir, 'phrases.json'), 'utf8')).phrases;
  const packLangs = [];
  const edgeVoice = {};
  for (const name of readdirSync(dir).filter((f) => /^phrases-[a-z]{2}\.json$/.test(f)).sort()) {
    const code = name.slice('phrases-'.length, -'.json'.length);
    const doc = JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
    for (const p of doc.phrases) {
      if (p.lang !== code || !String(p.id).startsWith(`${code}-`)) throw new Error(`${name}: phrase ${p.id} must have lang "${code}" and an id starting with "${code}-"`);
      phrases.push(p);
    }
    packLangs.push(code);
    if (doc.edgeVoice) edgeVoice[code] = doc.edgeVoice;
  }
  return { phrases, packLangs, edgeVoice };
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
    normalize: await load('/src/lib/parse/normalize.ts'),
    // speech tags of every language, language packs included (SPEECH_TAGS, packFor)
    lang: await load('/src/lib/lang/registry.ts'),
  };
}
