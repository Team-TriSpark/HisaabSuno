# Wispr Flow API facts (checked 2026-12-12)

Read from the official docs on 2026-12-12 (pages fetched as markdown through a page-to-text tool, so field lists are
what that tool returned). **Keyed path: not verified with a real call.** No Wispr key existed when this was written.
Index of every page: https://api-docs.wisprflow.ai/llms.txt

## What it is

- "Voice interface API": audio in, text out, with Wispr's formatting on top (filler words removed, names corrected,
  punctuation, tone kept). Source: https://api-docs.wisprflow.ai/ (introduction)
- It is **speech-to-text only**. There is no text-to-speech.
- "100+ languages" is claimed. The docs do not list them, and do **not** name Hindi, Marathi, Bengali or Kannada
  specifically. Whether the quality is good for those languages is unknown: that is what `scripts/bench` measures.
  Language is requested with ISO 639-1 codes (`hi`, `mr`, `bn`, `kn`, `en`).

## Getting a key

- Log in to the Developer Platform https://platform.wisprflow.ai, then **API Keys > Create new key**. The key is shown
  once. Source: https://api-docs.wisprflow.ai/quickstart
- **Access is by exclusive approval**: "Flow API is available only by exclusive access. Your organization must be
  approved by the Flow team before you can use the dashboard." Contact: enterprise@wisprflow.ai.
  For the hackathon, ask the organisers (Scaler x Wispr Flow) for access or credits.

## Price

- "All models are charged based on usage tokens" (`generated_tokens` comes back in each response). Billing is monthly
  after any credits run out, from the Billing section of the Developer Platform.
- **No per-token or per-minute rate is published in the docs.** No free tier is mentioned. Unknown until the sponsor says.
  Source: https://api-docs.wisprflow.ai/usage_billing
- Not the consumer plan: Wispr Flow Pro (US$12 per user per month) is a different product from the API.

## REST: what we use

- `POST https://platform-api.wisprflow.ai/api/v1/dash/api` (OpenAPI: server `https://platform-api.wisprflow.ai/api/v1/dash`,
  path `/api`). Sources: https://api-docs.wisprflow.ai/rest_api_transcribe , https://api-docs.wisprflow.ai/openAPI/rest_api_v2.yaml
- Auth: `Authorization: Bearer <API key>`. Keep the key on the server. (Wispr also offers short-lived client tokens for
  browsers: https://api-docs.wisprflow.ai/client_side_auth_basics . We do not use them: our server proxy keeps the key
  hidden and lets us fall back to Sarvam.)
- JSON body:
  - `audio` (required): **base64 of a 16 kHz PCM16 WAV**, max 25 MB or about 6 minutes.
  - `language`: array of ISO 639-1 codes. One code forces that language; empty = auto-detect over all languages
    ("less accurate"). We always send one code.
  - `context` (optional): `app.type` (`ai|email|other`), `dictionary_context` (array of uncommon names and terms to
    improve accuracy; we send the roster's first names and the category words), `textbox_contents`, `conversation`, etc.
  - `properties`: deprecated, replaced by `context`. (The OpenAPI file still marks it required; the prose says
    deprecated. The v2 spec lists `audio`, `language`, `context` as required. We send `context` and no `properties`.)
- 200 response: `{ id, text, detected_language, total_time (ms), generated_tokens }`. We read `text`.
- Errors: 400 (no audio), 401, 413 (over 25 MB), 500.
- **MediaRecorder gives WebM/Opus, which Wispr cannot read.** The quickstart says to convert to WAV in the browser.
  We do it: `src/lib/voice/server.ts` decodes the recording, resamples it to 16 kHz mono and encodes PCM16 WAV
  (`src/lib/voice/wav.ts`). If the browser cannot decode (old WebView), the server skips Wispr and uses Sarvam, which
  accepts WebM.

## Warm-up

- `GET https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash` with the bearer key returns `{"status":"warmed"}` and
  keeps a connection ready so the next call is faster. We call it (best effort) when the app asks `/api/voice`.
  Source: https://api-docs.wisprflow.ai/warm_up_api

## WebSocket (not used, recorded for later)

- `wss://platform-api.wisprflow.ai/api/v1/dash/ws?api_key=Bearer%20<KEY>` (server key) or
  `.../client_ws?client_key=Bearer%20<CLIENT_KEY>` (client token, lowest latency; token from "Generate Access Token").
- Messages: `auth`, `append` (base64 16 kHz mono PCM16 WAV chunks, about 1 s each, with `position`), `commit` (with
  `total_packets`). Replies: `{status:"text", final, body:{text, detected_language}}`; partials about every 30 s.
- Why REST for us: an SHG entry is a 3-6 second utterance, which REST handles in one call, and the WebSocket docs are
  inconsistent (the example says `auth`, the table says a start message). Revisit if the benchmark shows latency matters.
  Source: https://api-docs.wisprflow.ai/websocket_api

## Status in this repo

| Path | Status |
|---|---|
| Request builder (URL, bearer header, base64 WAV, one language, dictionary) | unit-tested with a fake `fetch` (tests/voice-chain.test.ts) |
| Non-WAV audio is refused before any network call (415) and the chain moves to Sarvam | tested |
| Timeout 8 s per call, automatic fall-through to Sarvam, empty answer gets a second opinion | tested |
| Key never sent to the browser, never in a response body | tested |
| Real call with a key | **not verified** (no key). Run `node scripts/bench/run.mjs` once a key exists. |
