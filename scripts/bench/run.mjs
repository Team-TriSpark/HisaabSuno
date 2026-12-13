#!/usr/bin/env node
// Voice bench: how well does each speech engine hear SHG entries, and how well does our parser read what it heard?
//
//   node scripts/bench/run.mjs [--engines sarvam,wispr] [--lang hi,kn] [--limit 20] [--audio bench/audio] [--cached]
//
// Phrases: scripts/bench/phrases.json plus every scripts/bench/phrases-<code>.json (one per language pack).
// A run with --lang writes bench/results-<langs>.json and .md, so benching one language never overwrites the full report.
// Transcripts of a language-pack language are kept in their own file (bench/transcripts/<engine>-<code>.json).
//
// --cached scores saved transcripts (bench/transcripts/<engine>.json, {id: {text, ms}}) instead of calling the
// engine, so a paid engine is not billed again (a set other than bench/audio uses <engine>@<folder>.json); any engine name works this way (e.g. whisper-small, written by
// scripts/bench/whisper-local.py). A live run of sarvam or wispr also saves its transcripts there.
//
// For each keyed engine and each phrase with a WAV file in the audio folder:
//   - transcript quality: WER and CER against the reference text
//   - field accuracy: our parser on the transcript must give exactly the expected member and amounts
//   - latency: p50 and p95 of the request, one call at a time
// The "reference" row is always run: our parser on the reference text itself, the ceiling any engine can reach.
// Engines without a key are skipped and the report says so. Writes bench/results.json and bench/results.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { benchRoster, cer, fieldsMatch, setFields, summarizeRows, wer } from './score.mjs';
import { ROOT, loadApp, loadEnv, loadPhrases, parseArgs } from './load.mjs';

loadEnv();
const args = parseArgs(process.argv.slice(2));
const CALL_TIMEOUT_MS = 15000;

const audioDir = path.resolve(ROOT, typeof args.audio === 'string' ? args.audio : 'bench/audio');
const wantEngines = (typeof args.engines === 'string' ? args.engines : 'sarvam,wispr').split(',').map((s) => s.trim());
const langs = typeof args.lang === 'string' ? args.lang.split(',') : null;
const all = loadPhrases();
let phrases = all.phrases;
if (langs) phrases = phrases.filter((p) => langs.includes(p.lang));
if (args.limit) phrases = phrases.slice(0, Number(args.limit));

const app = await loadApp();
const roster = benchRoster(app.demo.DEMO_MEMBERS);
// Paid calls only with --spend (13 Dec: the first Rs 100 went fast); --cached never calls an engine.
const keys = { sarvam: args.spend && !args.cached ? (process.env.SARVAM_API_KEY ?? '').trim() : '', wispr: (process.env.WISPR_API_KEY ?? '').trim() };

/** One parser pass, shaped for the report. */
function read(transcript, p) {
  const r = app.parse.parseUtterance(transcript, { roster, currentMemberId: p.current });
  return { ok: fieldsMatch(p.expect, r), intent: r.intent, memberId: r.memberId, fields: setFields(r.fields), asked: !!r.ambiguousAmount };
}

const engines = [];
const skipped = [];

// 1. reference: parser ceiling on the exact reference text, no audio involved
engines.push({
  engine: 'reference',
  note: 'our parser on the reference text itself (no speech engine): the best any engine can score',
  rows: phrases.map((p) => ({ id: p.id, lang: p.lang, text: p.text, transcript: p.text, wer: 0, cer: 0, ms: 0, ...read(p.text, p) })),
});

// 2. speech engines
async function callEngine(engine, blob, tag) {
  const signal = AbortSignal.timeout(CALL_TIMEOUT_MS);
  if (engine === 'sarvam') return app.sarvam.sarvamTranscribe(blob, tag, keys.sarvam, fetch, { signal });
  return app.wispr.wisprTranscribe(blob, tag, keys.wispr, { signal });
}

const cacheDir = path.join(ROOT, 'bench/transcripts');
// transcripts of another audio set are kept apart: sarvam.json (bench/audio), sarvam@audio-edge.json, ...
// --stt-lang hi-IN|unknown: send one listening language for every clip (what the app does) instead of each phrase's own
const sttOverride = typeof args['stt-lang'] === 'string' ? args['stt-lang'] : null;
const audioTag = (path.basename(audioDir) === 'audio' ? '' : `@${path.basename(audioDir)}`) + (sttOverride ? `~${sttOverride}` : '');
/** Where one language's transcripts live: the shared file for the five core languages, its own file for a pack language. */
const cacheFileFor = (engine, lang) => path.join(cacheDir, `${engine}${all.packLangs.includes(lang) ? `-${lang}` : ''}${audioTag}.json`);
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
for (const engine of wantEngines) {
  const cacheFiles = [...new Set(phrases.map((p) => cacheFileFor(engine, p.lang)))];
  const cacheFile = cacheFiles[0] ?? cacheFileFor(engine, '');
  if (args.cached || (engine !== 'sarvam' && engine !== 'wispr')) {
    if (!cacheFiles.some((f) => existsSync(f))) {
      skipped.push({ engine, reason: `no saved transcripts at ${cacheFiles.map((f) => path.relative(ROOT, f)).join(', ')}` });
      continue;
    }
    const saved = Object.assign({}, ...cacheFiles.map(readJson));
    const rows = phrases
      .filter((p) => saved[p.id])
      .map((p) => {
        const { text: transcript, ms } = saved[p.id];
        return { id: p.id, lang: p.lang, text: p.text, transcript, wer: wer(p.text, transcript), cer: cer(p.text, transcript), ms, ...read(transcript, p) };
      });
    engines.push({ engine, note: `${rows.length} of ${phrases.length} phrases, saved transcripts (${path.relative(ROOT, cacheFile)})`, rows });
    continue;
  }
  if (engine !== 'sarvam' && engine !== 'wispr') {
    skipped.push({ engine, reason: 'unknown engine (use sarvam or wispr)' });
    continue;
  }
  if (!keys[engine]) {
    skipped.push({ engine, reason: `${engine.toUpperCase()}_API_KEY is not set` });
    continue;
  }
  const withAudio = phrases.filter((p) => existsSync(path.join(audioDir, `${p.id}.wav`)));
  if (withAudio.length === 0) {
    skipped.push({ engine, reason: `no ${path.relative(ROOT, audioDir)}/<id>.wav files (run make-audio.mjs, or record them)` });
    continue;
  }
  const rows = [];
  for (const p of withAudio) {
    const blob = new Blob([readFileSync(path.join(audioDir, `${p.id}.wav`))], { type: 'audio/wav' });
    const t0 = performance.now();
    try {
      const transcript = await callEngine(engine, blob, sttOverride ?? app.lang.SPEECH_TAGS[p.lang]);
      const ms = Math.round(performance.now() - t0);
      rows.push({ id: p.id, lang: p.lang, text: p.text, transcript, wer: wer(p.text, transcript), cer: cer(p.text, transcript), ms, ...read(transcript, p) });
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      const error = e && typeof e === 'object' && 'status' in e ? `HTTP ${e.status}` : String(e?.name ?? 'error');
      rows.push({ id: p.id, lang: p.lang, text: p.text, transcript: '', wer: 1, cer: 1, ms, ok: false, error });
    }
    process.stdout.write('.');
  }
  process.stdout.write('\n');
  engines.push({ engine, note: `${withAudio.length} of ${phrases.length} phrases had audio`, rows });
  mkdirSync(cacheDir, { recursive: true });
  // merge into what is saved, so a run of one language (or --limit) keeps the other transcripts
  for (const file of cacheFiles) {
    const mine = rows.filter((r) => !r.error && cacheFileFor(engine, r.lang) === file);
    if (!mine.length) continue;
    const merged = { ...readJson(file), ...Object.fromEntries(mine.map((r) => [r.id, { text: r.transcript, ms: r.ms }])) };
    writeFileSync(file, JSON.stringify(merged, null, 1) + '\n');
  }
}
await app.close();

// 3. report
/**
 * The dangerous miss: the parser read an entry with amounts that are wrong, and did not ask again. Read-back still
 * stands between this and the book, but it is the number to keep at zero. A miss that asks back or reads nothing is safe.
 */
function confidentWrong(rows) {
  return rows.filter((x) => !x.ok && !x.error && x.intent === 'entry' && !x.asked && x.fields && Object.keys(x.fields).length > 0).length;
}

const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);
const ms = (x) => (x == null ? 'n/a' : `${x} ms`);
const results = {
  generatedAt: new Date().toISOString(),
  phraseCount: phrases.length,
  audioDir: path.relative(ROOT, audioDir),
  engines: engines.map((e) => ({ engine: e.engine, note: e.note, summary: { ...summarizeRows(e.rows), confidentWrong: confidentWrong(e.rows) }, rows: e.rows })),
  skipped,
};
const outDir = path.join(ROOT, 'bench');
mkdirSync(outDir, { recursive: true });
// a --lang run is a partial report: results-te.json, results-te@audio-noisy10.json
const outName = `results${langs ? `-${langs.join('+')}` : ''}${audioTag}`;
writeFileSync(path.join(outDir, `${outName}.json`), JSON.stringify(results, null, 2) + '\n');
writeFileSync(path.join(outDir, `${outName}.md`), toMarkdown(results));

function toMarkdown(r) {
  const L = [];
  L.push('# Voice bench results', '');
  L.push(`Run ${r.generatedAt}. ${r.phraseCount} reference phrases (${[...new Set(phrases.map((p) => p.lang))].join(', ')}), audio from \`${r.audioDir}\`.`, '');
  const measured = r.engines.filter((e) => e.engine !== 'reference');
  if (measured.length === 0) L.push('**No speech engine was measured in this run.** Only the parser ceiling below is real; see "Skipped".', '');
  L.push('| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const e of r.engines) {
    const s = e.summary;
    L.push(`| ${e.engine} | ${s.n} | ${s.failed} | ${pct(s.wer)} | ${pct(s.cer)} | ${pct(s.fieldAccuracy)} | ${s.confidentWrong} | ${ms(s.p50)} | ${ms(s.p95)} |`);
  }
  L.push('', 'Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.', 'Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.', '');
  for (const e of r.engines) L.push(`- **${e.engine}**: ${e.note}`);
  L.push('');
  for (const e of r.engines) {
    L.push(`## ${e.engine} by language`, '', '| Language | Clips | Failed | WER | CER | Field accuracy |', '| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const [lang, s] of Object.entries(e.summary.byLang)) L.push(`| ${lang} | ${s.n} | ${s.failed} | ${pct(s.wer)} | ${pct(s.cer)} | ${pct(s.fieldAccuracy)} |`);
    L.push('');
    const miss = e.rows.filter((x) => !x.ok).slice(0, 12);
    if (miss.length) {
      L.push(`First ${miss.length} misses:`, '', '| id | reference | heard | result |', '| --- | --- | --- | --- |');
      for (const x of miss) L.push(`| ${x.id} | ${x.text} | ${x.transcript || '(nothing)'} | ${x.error ?? (x.asked ? 'asked back' : JSON.stringify(x.fields))} |`);
      L.push('');
    }
  }
  if (r.skipped.length) {
    L.push('## Skipped', '');
    for (const s of r.skipped) L.push(`- ${s.engine}: ${s.reason}`);
    L.push('');
  }
  return L.join('\n');
}

for (const e of results.engines) {
  const s = e.summary;
  console.log(`${e.engine.padEnd(9)} n=${s.n} failed=${s.failed} WER=${pct(s.wer)} CER=${pct(s.cer)} fields=${pct(s.fieldAccuracy)} confidentWrong=${s.confidentWrong} p50=${ms(s.p50)} p95=${ms(s.p95)}`);
}
for (const s of skipped) console.log(`skipped ${s.engine}: ${s.reason}`);
console.log(`wrote bench/${outName}.json and .md`);
