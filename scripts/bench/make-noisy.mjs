// Noisy-room copies of the bench audio, to measure speech-to-text the way a meeting hall sounds.
//   node scripts/bench/make-noisy.mjs [--from bench/audio] [--snr 10] [--lang te,ta]
// --lang writes only the clips of those languages (ids start with "<code>-"); the babble still comes from every clip
// in the folder.
// Babble = four other phrases from the set (other voices and languages) overlapped and looped, so the noise is
// people talking, not hiss. It is mixed under each phrase at the given signal-to-noise ratio (10 dB = a busy room,
// 5 dB = loud chatter) and written to bench/audio-noisy<snr>/<id>.wav. Needs ffmpeg on PATH.
// Same method as public entries' noise tests: synthetic voices plus crowd noise. Real voices: bench/audio-real-*.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const ROOT = path.resolve(import.meta.dirname, '../..');
const from = path.resolve(ROOT, opt('from', 'bench/audio'));
const snr = Number(opt('snr', '10'));
const out = path.join(ROOT, `bench/audio-noisy${snr}`);
mkdirSync(out, { recursive: true });

const files = readdirSync(from).filter((f) => f.endsWith('.wav')).sort();
const only = opt('lang', '') ? opt('lang', '').split(',') : null;
const wanted = (f) => !only || only.some((code) => f.startsWith(`${code}-`));
// speech level is set by loudnorm to -23 LUFS; babble goes snr dB below it
const babbleLufs = -23 - snr;
let written = 0;
files.forEach((f, i) => {
  if (!wanted(f)) return;
  written++;
  // four OTHER clips. With the full set the offsets are already distinct; in a small folder (one language's twelve
  // clips) step past repeats and the clip itself, so the babble is still four different voices' worth of speech.
  const picked = [];
  for (const k of [7, 19, 31, 53]) {
    let j = (i + k) % files.length;
    for (let tries = 0; tries < files.length && (j === i || picked.includes(j)); tries++) j = (j + 1) % files.length;
    picked.push(j);
  }
  const others = picked.map((j) => path.join(from, files[j]));
  const inputs = [path.join(from, f), ...others].flatMap((p) => ['-i', p]);
  const filter =
    '[0:a]aresample=16000,loudnorm=I=-23:TP=-2,apad=pad_dur=0.6[s];' +
    others.map((_, k) => `[${k + 1}:a]aresample=16000,aloop=loop=-1:size=2e6,adelay=${150 + k * 370}|${150 + k * 370}[b${k}]`).join(';') +
    `;${others.map((_, k) => `[b${k}]`).join('')}amix=inputs=${others.length}:normalize=1,loudnorm=I=${babbleLufs}:TP=-2[n];` +
    '[s][n]amix=inputs=2:duration=first:normalize=0[m]';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '[m]', '-ac', '1', '-ar', '16000', path.join(out, f)]);
  process.stdout.write('.');
});
console.log(`\n${written} files -> ${path.relative(ROOT, out)} (babble ${snr} dB under speech)`);
