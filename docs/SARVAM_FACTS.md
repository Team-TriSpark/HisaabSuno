# Sarvam API facts (checked 2026-11-28)

Read from the official docs on 2026-11-28. The pages were fetched with a page-to-text tool, so the field lists below are
what that tool returned. Nothing here has been exercised with a real key. **Keyed path: not verified with a real call.**

SPEC §4 and the first plan say "Saarika" (speech-to-text) and "Bulbul" (text-to-speech). The current docs list
different model names (see below), which is why the code reads from this file and not from memory.

## Speech-to-text

- Source: https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe
- `POST https://api.sarvam.ai/speech-to-text`
- Auth header: `api-subscription-key: <key>`
- Content type: `multipart/form-data`
- Fields:
  - `file` (required): audio. Works best at 16 kHz; multi-channel is merged to mono.
  - `model` (optional): `saaras:v4` (default, recommended) or `saaras:v3` (legacy). The page does not mention "saarika".
  - `mode` (optional, saaras only): `transcribe` (default), `translate`, `verbatim`, `translit`, `codemix`.
  - `language_code` (optional): `unknown`, `hi-IN`, `bn-IN`, `mr-IN`, `en-IN`, and the other Indian languages.
  - `input_audio_codec` (optional): required only for raw PCM (16 kHz).
- Accepted formats include WAV, MP3, AAC, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA and **WebM** (what `MediaRecorder` produces in Chrome).
- 200 response: `{ request_id, transcript, language_code, timestamps?, language_probability? }`.
- Errors: 400, 403, 429, 500, 503 with `{ error: { request_id, message, code } }`.

What we use: `file` (WebM blob from MediaRecorder), `model=saaras:v4`, `mode=transcribe`, `language_code=hi-IN`. We read `transcript`.

## Text-to-speech

- Source: https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert
- `POST https://api.sarvam.ai/text-to-speech`
- Auth header: `api-subscription-key: <key>`
- Content type: `application/json`
- Body:
  - `text` (required): 1 to 2,500 characters.
  - `language_code` (required): `hi-IN`, `mr-IN`, `bn-IN`, `en-IN`, and others. (The field is `language_code`; there is no `target_language_code`.)
  - `model` (optional): `bulbul:v3` (default) or `bulbul:v4-flash`.
  - `speaker` (optional): lowercase, must match the model. For `bulbul:v3` the default is `shubh`; others include `priya`, `ritu`, `neha`, `pooja`, `kavya`, `ishita`, `shreya`, `roopa`.
  - `pace` 0.5 to 2.0 (default 1.0), `speech_sample_rate` (default 22050), `output_audio_codec` (default `wav`; also `mp3`, `opus`, `flac`, `aac`...).
- 200 response: `{ request_id, audios: [<base64 audio>] }`. Format is WAV unless `output_audio_codec` is set.
- Errors: 400, 403, 422, 429, 500.

What we use: `{ text, language_code, model: "bulbul:v3", speaker: "priya", output_audio_codec: "mp3" }`, decode `audios[0]`.
The speaker `priya` is a female voice listed for `bulbul:v3`. Whether it speaks Marathi and Bengali well is unverified.

## Status in this repo

| Path | Status |
|---|---|
| `/api/stt` and `/api/tts` with `SARVAM_API_KEY` empty: HTTP 503 `{"error":"key not set"}` | tested (tests/sarvam.test.ts) |
| Request building (URL, header, fields) | tested against the shapes above with a mocked `fetch` |
| Real call with a key | **not verified with a real call** (no key was available) |
| Client falls back to browser voice on any Sarvam error | implemented; fallback logic unit-tested, not exercised against the live API |

If a key is supplied later, log the real call ids in `docs/SANDBOX_LOG.md`.
