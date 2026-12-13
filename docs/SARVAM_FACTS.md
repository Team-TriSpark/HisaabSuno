# Sarvam API facts (re-checked 2026-12-12; first written 2026-11-28)

Read from the official docs. The pages were fetched with a page-to-text tool, so the field lists below are what that
tool returned. Nothing here has been exercised with a real key. **Keyed path: not verified with a real call.**

SPEC section 4 and the first plan say "Saarika" (speech-to-text) and "Bulbul" (text-to-speech). The current docs list
different model names (below), which is why the code reads from this file and not from memory.

## Models (2026-12-12)

- Source: https://docs.sarvam.ai/api-reference-docs/getting-started/models
- **STT: Saaras v4 is the default and recommended model**: 23 languages (22 Indian plus English), including `kn-IN`,
  `mr-IN`, `bn-IN`, `hi-IN`, `en-IN`. Modes: transcribe, translate, verbatim, translit, codemix. Saaras v3 is legacy.
- **TTS: Bulbul v4 Flash is the latest** (200+ persona voices; Hindi, English, English-Hindi, Bengali, Gujarati,
  Kannada, Marathi, Punjabi, Tamil, Telugu; same request contract as v3). **Bulbul v3** is still active and is the API
  default when `model` is omitted (11 languages including Odia, 30+ named speakers).

## Speech-to-text

- Source: https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe
- `POST https://api.sarvam.ai/speech-to-text`, header `api-subscription-key: <key>`, `multipart/form-data`.
- Fields:
  - `file` (required): WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, **WebM**, PCM. Best at 16 kHz.
    Multi-channel is merged to mono. PCM needs `input_audio_codec` and 16 kHz.
  - `model`: `saaras:v4` (default) or `saaras:v3`.
  - `mode`: `transcribe` (default), `translate`, `verbatim`, `translit`, `codemix` (saaras only).
  - `language_code`: `unknown`, `hi-IN`, `bn-IN`, `kn-IN`, `mr-IN`, `en-IN` and the rest.
  - **`keyterms`** (new since 2026-11-28): JSON-encoded array of up to 50 strings, each up to 64 characters; biases
    recognition toward names and terms; `saaras:v4` only. We send the roster's first names and the category words.
  - `timestamp_granularity` (`word`|`segment`, v4), `with_timestamps` (older, to be deprecated). Not used.
- REST is meant for audio under 30 s (our utterances are 3-6 s). Longer audio: Batch API. There is a WebSocket
  streaming API as well (not used).
- 200: `{ request_id, transcript, language_code, language_probability? ... }`. Errors 400, 403, 429, 500, 503 with
  `{ error: { request_id, message, code } }`.
- What we send: `file` (WAV from the browser when it can convert, else WebM), `model=saaras:v4`, `mode=transcribe`,
  `language_code=<member's tag>`, `keyterms` when hints are given. We read `transcript`.

## Text-to-speech

- Source: https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert
- `POST https://api.sarvam.ai/text-to-speech`, header `api-subscription-key`, `application/json`.
- Body: `text` (1-2,500 chars), `language_code` (`hi-IN`, `mr-IN`, `bn-IN`, `kn-IN`, `en-IN`, `gu-IN`, `ml-IN`,
  `od-IN`, `pa-IN`, `ta-IN`, `te-IN`), `model` (`bulbul:v3` default, or `bulbul:v4-flash`), `speaker` (lowercase,
  **must match the model**; a mismatch is a 400 that lists the valid speakers), `pace` 0.5-2.0, `pitch`, `loudness`,
  `temperature` 0.01-1.0, `speech_sample_rate`, `output_audio_codec` (`wav` default; `mp3` etc.),
  `enable_preprocessing` (normalises numbers and dates), `dict_id`, `enable_cached_responses` (beta).
- `bulbul:v3` speakers: shubh, aditya, ritu, priya, neha, rahul, pooja, rohan, simran, kavya, amit, dev, ishita,
  shreya, ratan, varun, manan, sumit, roopa, kabir, aayan, ashutosh, advait, anand, tanya, tarun, sunny, mani, gokul,
  vijay, shruti, suhani, mohit, kavitha, rehan, soham, rupali.
- `bulbul:v4-flash` speakers are `<name>_<lang>_<style>`. The ones we use (all from the schema list in the docs):
  Hindi `ritu_hi_conversation`, Marathi `ishita_mr_conversational`, Bengali `roopa_bn_conversational`, Kannada
  `chaitra_kn_conversation`, English `simran_en_conversation`.
- 200: `{ request_id, audios: [<base64>] }`; WAV unless `output_audio_codec` is set. Errors 400, 403, 422, 429, 500.
- Language packs (checked against the API's own speaker list in a 400 answer, 2026-12-13): `bulbul:v4-flash` has
  `kavitha_te_conversation` (Telugu), `pooja_gu_conversational` (Gujarati) and `harpreet_pa_narration` (Punjabi). Tamil
  has only male v4 voices, and Malayalam and Odia have none, so those three speak with `bulbul:v3` `priya`. A pack
  names its speaker in `voice.v4Speaker` (`src/lib/lang/packs/<code>.ts`). Telugu was verified with real calls: 12
  clips spoken by `kavitha_te_conversation` and read back by `saaras:v4` (`bench/results-te.md`).
- **Hindi voice (13 Dec):** the v4 Flash list has `roopa_hi_conversational`, `roopa_hi_narration`, `roopa_hi_companion`,
  `roopa_hi_market`, `roopa_hi_recovery` (from the API's own 400 answer). One 123-character read-back spoken by
  `roopa_hi_conversational` (1.6 s), `roopa_hi_narration` (1.6 s) and v3 `roopa` (2.4 s) came back through `saaras:v4`
  with every amount exact (100, 500, 2400, 3000). Default: `roopa_hi_conversational`, then v3 `roopa`.
- `language_code` matters for STT: told `hi-IN`, Saaras writes Telugu speech as Hindi words; told `unknown` it writes
  the same Telugu text as with `te-IN` (four clips, 2026-12-13).
- What we send: `{ text, language_code, model, speaker, output_audio_codec: "mp3", enable_preprocessing: true }`.
  **Plan: Bulbul v4 Flash with the language's speaker first; if Sarvam refuses the model or speaker (400, 404, 422) the
  same request is repeated with `bulbul:v3` and speaker `priya`.** Other errors (401, 429, 5xx) are not retried: the
  chain moves to the next engine. `SARVAM_TTS_MODEL=bulbul:v3` skips v4 Flash.

## Price (from the voice research of 2026-12-12; https://www.sarvam.ai/api-pricing)

STT Rs 0.49 per minute (Rs 29.40 per hour). TTS: Bulbul v4 Flash Rs 2.00 per 1,000 characters, v3 Rs 3.00. Rs 100 free
credit at signup. Reading the read-back with the free browser voice (our first TTS stage) avoids about 90% of the bill.

## Status in this repo

| Path | Status |
|---|---|
| `/api/stt` and `/api/tts` with no key: HTTP 503 `{"error":"key not set"}` | tested (tests/voice.test.ts) |
| Request building (URL, header, fields, keyterms, v4 Flash plan, v3 fallback) | tested against the shapes above with a fake `fetch` |
| Timeouts (STT 8 s per engine, TTS 6 s) and engine-to-engine fallback | tested with fake fetch |
| Real call with a key | **not verified with a real call** (no key was available). Run `node scripts/bench/make-audio.mjs` then `run.mjs` when one is. |

If a key is supplied later, log the real call ids in `docs/SANDBOX_LOG.md`.

## Price and limits (read 2026-12-12)

Read from https://www.sarvam.ai/api-pricing and https://docs.sarvam.ai/api-reference-docs/getting-started/ratelimits
on 2026-12-12 by a research pass; re-check before quoting a number to anyone outside the team.

- Speech-to-text (Saaras): about Rs 30 per hour of audio (Rs 0.49 to 0.50 a minute), billed per second.
- Text-to-speech: Bulbul v3 Rs 30 per 10,000 characters; Bulbul v4 Flash Rs 20 per 10,000.
- Sign-up credit: Rs 100, which is about 200 minutes of speech-to-text. Pay-as-you-go limit 150 requests a minute.
- Startup Program: 6 to 12 months of credits (amount not published), with a "Powered by Sarvam" badge.
  https://www.sarvam.ai/startup-program
- What this means for us: one SHG uses about 16 minutes of speech a month (15 members, about 4 spoken entries each a
  week, 4 s each, with retries), so about Rs 8 per group per month. The live link caps Sarvam per day
  (`SARVAM_STT_SECONDS_PER_DAY`, `SARVAM_TTS_CHARS_PER_DAY`, `src/lib/voice/budget.ts`).
