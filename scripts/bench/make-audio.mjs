#!/usr/bin/env node
// Make test audio for the bench: speak every phrase in phrases.json and phrases-<code>.json with Sarvam Bulbul and save 16 kHz WAV files to
// bench/audio/<id>.wav (git-ignored). Needs SARVAM_API_KEY.
//
//   node scripts/bench/make-audio.mjs [--lang hi,mr] [--limit 10] [--force] [--out bench/audio]
//
// Caveat: this is synthetic speech. Engines usually read it better than a real voice in a noisy room, so treat the
// numbers as a ceiling and add real recordings (see README.md) before quoting them.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadApp, loadEnv, loadPhrases, parseArgs } from './load.mjs';

loadEnv();
const args = parseArgs(process.argv.slice(2));
// Paid calls: refuse without --spend, so a bench run never burns the team's Sarvam credit by accident (13 Dec).
if (!args.spend) {
  console.error('This calls Sarvam and costs credit. Re-run with --spend if you mean it (or use --cached).');
  process.exit(2);
}
const key = (process.env.SARVAM_API_KEY ?? '').trim();
if (!key) {
  console.error('SARVAM_API_KEY is not set (environment or .env). Nothing to generate.');
  process.exit(2);
}

const outDir = path.resolve(ROOT, typeof args.out === 'string' ? args.out : 'bench/audio');
mkdirSync(outDir, { recursive: true });
const langs = typeof args.lang === 'string' ? args.lang.split(',') : null;
let { phrases } = loadPhrases();
if (langs) phrases = phrases.filter((p) => langs.includes(p.lang));
if (args.limit) phrases = phrases.slice(0, Number(args.limit));

const app = await loadApp();
let made = 0;
let skipped = 0;
let failed = 0;
try {
  for (const p of phrases) {
    const file = path.join(outDir, `${p.id}.wav`);
    if (existsSync(file) && !args.force) {
      skipped++;
      continue;
    }
    const tag = app.lang.SPEECH_TAGS[p.lang];
    if (!tag) {
      console.error(`${p.id}: no speech tag for language "${p.lang}" (is its language pack registered?)`);
      failed++;
      continue;
    }
    let done = false;
    // same plan the app uses (v4 Flash, then v3), but asking for 16 kHz WAV so Wispr and Sarvam both accept it
    for (const choice of app.sarvam.ttsPlan(tag, process.env)) {
      const { url, init } = app.sarvam.buildTtsRequest(p.text, tag, key, choice);
      const body = { ...JSON.parse(init.body), output_audio_codec: 'wav', speech_sample_rate: 16000 };
      const res = await fetch(url, { ...init, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (!res) break;
      if (!res.ok) {
        if ([400, 404, 422].includes(res.status)) continue;
        console.error(`${p.id}: TTS ${res.status}`);
        break;
      }
      const j = await res.json();
      const b64 = j.audios?.[0];
      if (!b64) break;
      const wav = app.wav.normalizeWav16k(new Uint8Array(Buffer.from(b64, 'base64')));
      if (!wav) {
        console.error(`${p.id}: TTS returned audio that is not a readable WAV`);
        break;
      }
      writeFileSync(file, wav);
      made++;
      done = true;
      console.log(`${p.id}: ${choice.model} ok`);
      break;
    }
    if (!done) failed++;
  }
} finally {
  await app.close();
}
console.log(`audio: ${made} made, ${skipped} already there, ${failed} failed -> ${path.relative(ROOT, outDir)}`);
process.exit(failed ? 1 : 0);
