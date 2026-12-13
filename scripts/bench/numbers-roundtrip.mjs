#!/usr/bin/env node
// Check a language pack's number words by ear: Sarvam Bulbul speaks each spelling, Sarvam Saaras writes down what it
// heard, and the value Saaras wrote (it usually writes digits) must equal the value in the pack.
//
//   node scripts/bench/numbers-roundtrip.mjs --lang te [--all-spellings] [--limit 20]
//
// Why: tests/lang-packs.test.ts catches broken packs, but not a well-formed word with the wrong value (500 written as
// 600). Only someone who hears the word can catch that, and we have no native speaker for most languages.
// Verdicts per word:
//   ok          Saaras wrote digits equal to the pack value
//   WRONG       Saaras wrote digits for a different value: fix or remove the spelling
//   unverified  Saaras wrote words, not digits; parsing them would just echo the pack, so this proves nothing
//   no-audio    TTS failed
// Audio is cached in bench/numbers-audio/<lang>/ (git-ignored), so a re-run costs only the speech-to-text calls.
// Cost: about 110 short clips per language, a few rupees of Sarvam credit. Writes bench/numbers-<lang>.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadApp, loadEnv, parseArgs } from './load.mjs';

loadEnv();
const args = parseArgs(process.argv.slice(2));
const lang = typeof args.lang === 'string' ? args.lang : '';
// Paid calls: refuse without --spend, so a bench run never burns the team's Sarvam credit by accident (13 Dec).
if (!args.spend) {
  console.error('This calls Sarvam and costs credit. Re-run with --spend if you mean it (or use --cached).');
  process.exit(2);
}
const key = (process.env.SARVAM_API_KEY ?? '').trim();
if (!lang || !key) {
  console.error('usage: --lang <pack code>, with SARVAM_API_KEY set');
  process.exit(2);
}

const app = await loadApp();
const pack = app.lang.packFor(lang);
if (!pack) {
  console.error(`no registered pack for "${lang}"`);
  await app.close();
  process.exit(2);
}
const tag = pack.bcp47;
const items = [];
const rows = [...pack.numbers.table, ...pack.numbers.hundreds, ...pack.numbers.multipliers];
for (const [value, spellings] of rows) {
  const words = spellings.split(/\s+/).filter(Boolean);
  for (const w of args['all-spellings'] ? words : words.slice(0, 1)) items.push({ value, word: w });
}
const list = args.limit ? items.slice(0, Number(args.limit)) : items;
const audioDir = path.join(ROOT, 'bench/numbers-audio', lang);
mkdirSync(audioDir, { recursive: true });

async function speak(word, file) {
  if (existsSync(file)) return readFileSync(file);
  for (const choice of app.sarvam.ttsPlan(tag, process.env)) {
    const { url, init } = app.sarvam.buildTtsRequest(word, tag, key, choice);
    const body = { ...JSON.parse(init.body), output_audio_codec: 'wav', speech_sample_rate: 16000 };
    const res = await fetch(url, { ...init, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!res) return null;
    if (!res.ok) {
      if ([400, 404, 422].includes(res.status)) continue;
      return null;
    }
    const b64 = (await res.json()).audios?.[0];
    const wav = b64 ? app.wav.normalizeWav16k(new Uint8Array(Buffer.from(b64, 'base64'))) : null;
    if (!wav) return null;
    writeFileSync(file, wav);
    return wav;
  }
  return null;
}

const out = [];
try {
  for (const [i, it] of list.entries()) {
    const file = path.join(audioDir, `${i}-${it.value}.wav`);
    const wav = await speak(it.word, file);
    if (!wav) {
      out.push({ ...it, transcript: '', verdict: 'no-audio' });
      continue;
    }
    let transcript = '';
    try {
      transcript = await app.sarvam.sarvamTranscribe(new Blob([wav], { type: 'audio/wav' }), tag, key, fetch, { signal: AbortSignal.timeout(15000) });
    } catch (e) {
      out.push({ ...it, transcript: '', verdict: 'no-audio', error: String(e?.status ?? e) });
      continue;
    }
    const digits = app.normalize.asciiDigits(transcript).replace(/[,\s](?=\d{2,3}\b)/g, '');
    const m = digits.match(/\d+(?:\.\d+)?/);
    const heard = m ? Number(m[0]) : null;
    const verdict = heard === null ? 'unverified' : heard === it.value ? 'ok' : 'WRONG';
    out.push({ ...it, transcript, heard, verdict });
    process.stdout.write(verdict === 'ok' ? '.' : verdict === 'WRONG' ? 'X' : '?');
  }
} finally {
  await app.close();
}
process.stdout.write('\n');
const count = (v) => out.filter((o) => o.verdict === v).length;
const lines = [
  `# Number words by ear: ${pack.names.en} (${lang})`,
  '',
  `Sarvam Bulbul speaks each pack spelling, Saaras (${tag}) writes it down. ${out.length} words: ` +
    `${count('ok')} ok, ${count('WRONG')} WRONG, ${count('unverified')} unverified (written as words), ${count('no-audio')} no audio.`,
  '',
  '| Value | Spelling | Saaras wrote | Verdict |',
  '| ---: | --- | --- | --- |',
  ...out.filter((o) => o.verdict !== 'ok').map((o) => `| ${o.value} | ${o.word} | ${o.transcript || '-'} | ${o.verdict} |`),
];
writeFileSync(path.join(ROOT, `bench/numbers-${lang}.md`), lines.join('\n') + '\n');
console.log(lines[2]);
console.log(`wrote bench/numbers-${lang}.md (lists everything that is not ok)`);
process.exit(count('WRONG') ? 1 : 0);
