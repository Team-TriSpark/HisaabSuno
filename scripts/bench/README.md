# Voice bench

Which speech engine hears an SHG bookkeeper best, and does our parser still read the result? This folder answers that
with numbers, not with a guess. Everything here is for measuring; nothing in the app depends on it.

## What is here

| File | What it does |
| --- | --- |
| `phrases.json` | 70 reference phrases: hi 22, en 12, mr 12, bn 12, kn 12. Each has the text to read aloud, the member highlighted on screen (`current`) and what our parser must produce (`expect`). |
| `phrases-<code>.json` | 12 phrases for one language pack (`phrases-te.json` is Telugu), with the Edge voice to use. Every script below reads `phrases.json` plus all of these. See `docs/ADDING_A_LANGUAGE.md`. |
| `make-audio.mjs` | Speaks every phrase with Sarvam Bulbul and saves 16 kHz WAV files to `bench/audio/<id>.wav` (git-ignored). Needs `SARVAM_API_KEY`. |
| `run.mjs` | Sends each WAV to each keyed engine and scores it. Writes `bench/results.json` and `bench/results.md`. |
| `score.mjs` | The pure maths: WER, CER, percentiles, exact field match, roster. Tested in `tests/bench.test.ts`. |
| `make-audio-edge.py` | Same 70 phrases in Microsoft Edge neural voices (`pip install edge-tts`, ffmpeg) to `bench/audio-edge/`, so Sarvam is not only tested on its own voice. |
| `make-noisy.mjs` | Mixes babble (other clips from the folder) under each clip at `--snr` dB into `bench/audio-noisy<snr>/`. `--lang te` writes only that language's clips. |
| `whisper-local.py` | Free, self-hosted baseline: faster-whisper on CPU, writes `bench/transcripts/whisper-<model>.json`. |
| `load.mjs` | Reads `.env` (never prints it) and loads the app's own TypeScript through Vite, so the bench runs the shipped parser and clients. |

## Run it

```
# keys go in .env or the environment: SARVAM_API_KEY, WISPR_API_KEY (either one is enough)
node scripts/bench/make-audio.mjs            # once; add --lang hi,kn --limit 10 for a quick try, --force to redo
node scripts/bench/run.mjs                   # all keyed engines
node scripts/bench/run.mjs --engines sarvam --lang kn
```

A run with `--lang` is a partial report and writes `bench/results-<langs>.json` and `.md` (`results-te.md`,
`results-te@audio-noisy10.md`), so it never replaces the full `bench/results.md`. Saved transcripts are merged, not
replaced, and a language-pack language keeps its own file (`bench/transcripts/sarvam-te.json`).

Output, per engine: transcript WER and CER against the reference text, field accuracy (our parser on the transcript
gives exactly the expected member and amounts; a failed call counts as a miss), and p50 and p95 latency of the call
(one request at a time, 15 s timeout). A `reference` row is always present: our parser on the reference text itself.
That is the ceiling; it is 70 of 70 and `tests/bench.test.ts` keeps it there.

An engine with no key is skipped and the report lists it under "Skipped". If neither key is set, the run still
writes the reference row and says plainly that no engine was measured.

Saved transcripts: a live run saves each engine's transcripts to `bench/transcripts/<engine>.json`
(`<engine>@<folder>.json` for another audio set). `--cached` scores those files instead of calling the engine, so a
paid engine is not billed twice. Latest results and the decision: `docs/VOICE_ENGINES.md`.

## Read the numbers honestly

- `make-audio.mjs` is synthetic speech. Engines read it better than a real voice in a market hall. Treat that run as a
  ceiling. For the real number, record yourselves reading `phrases.json` and save the clips as
  `bench/audio-real/<id>.wav` (16 kHz mono WAV is best; any PCM WAV works), then
  `node scripts/bench/run.mjs --audio bench/audio-real`.
- WER is harsh here: an engine may write `100` where the phrase says `सौ`. Field accuracy is the number that matters,
  because it is what decides whether a wrong amount gets saved or the app asks again.
- Wispr's docs do not name Hindi, Marathi, Bengali or Kannada among their languages (they say "100+"), so its quality
  for them is unknown until this runs. See `docs/WISPR_FACTS.md`.
- Sarvam was measured with a real key on 2026-12-12 (`bench/results.md`, `docs/VOICE_ENGINES.md`). Wispr has no key
  yet, so its client is exercised with fake responses only (`tests/voice-chain.test.ts`).

## Contract for the `/bench` page (UI)

The page lets someone read a phrase aloud and compare engines live. It uses one server route and the browser.

`POST /api/bench/transcribe` (multipart form)

- `file`: the recording. Convert it to 16 kHz PCM16 WAV in the browser first (`toWav16k(blob)` in
  `src/lib/voice/server.ts`), because Wispr cannot read WebM. A non-WAV clip still works for Sarvam; Wispr then
  reports `error` for that row.
- `lang`: speech tag such as `hi-IN`, `mr-IN`, `bn-IN`, `kn-IN`, `en-IN` (default `hi-IN`).
- Limit 10 MB.

Response `200`:

```json
{
  "results": [
    { "engine": "wispr",  "text": "सौ बचत", "ms": 912 },
    { "engine": "sarvam", "text": "सौ बचत", "ms": 640 },
    { "engine": "wispr",  "text": "", "ms": 8000, "error": "timeout" }
  ],
  "skipped": [{ "engine": "wispr", "reason": "key not set" }]
}
```

- `results` has one row per keyed server engine (`wispr`, `sarvam`), run in parallel on the same bytes. A failure is a
  row with `error`, never a thrown request. `text` is `""` on error.
- `skipped` lists engines with no key. Show them greyed out ("no key"), not as failures.
- `400 {error}` bad request or no file, `413 {error}` clip over 10 MB.

Browser engine, live: run Web Speech (`BrowserSpeechInput` in `src/lib/voice/browser.ts`, or `webkitSpeechRecognition`
directly) on the same utterance while the clip records, so the page shows three transcripts side by side:
`wispr`, `sarvam`, `browser`. The browser engine has no server latency; time it from end of speech to final result.

Per-engine tally on the page, for the phrase being read:

1. Take each engine's `text`, run it through `parseUtterance(text, { roster, currentMemberId })` from
   `src/lib/parse/entry.ts`, and compare with the phrase's `expect` using `fieldsMatch(expect, parsed)` from
   `scripts/bench/score.mjs` (or the same rule: intent `entry`, same member, same set fields, no `ambiguousAmount`).
2. Keep `{ tries, fieldHits, werSum, msList }` per engine in page state. Show field accuracy
   (`fieldHits / tries`), mean WER and median `ms`. An `error` row counts as a try and a miss.
3. `phrases.json` can be imported directly (`import phrases from '../../scripts/bench/phrases.json'`); `id` is stable.

Health and engine order for the page header: `GET /api/voice` returns
`{ engine, sarvamKeySet, wisprKeySet, sttOrder, ttsOrder }`, and `useVoiceHealth()` from
`src/lib/voice/useVoiceHealth.ts` gives the client record of the last 20 calls.
