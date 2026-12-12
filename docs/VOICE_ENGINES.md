# Voice engines: what we measured, what it costs, what we chose (2026-12-12)

## Decision

- **Listening: Sarvam Saaras v4, then the browser's Web Speech, then typing.** Wispr Flow goes first only if the
  sponsor gives us an API key (`WISPR_API_KEY`). Without a key it is skipped: the app never calls Wispr unkeyed.
- **Speaking: the phone's own voice first (free), then Sarvam Bulbul, then text on screen.**
- **A daily cap on Sarvam** (`SARVAM_STT_SECONDS_PER_DAY`, default 30 min; `SARVAM_TTS_CHARS_PER_DAY`, default
  10,000). The live link is public, so without it anyone could use up the credit. Past the cap the app falls back to
  the free engines by itself (`src/lib/voice/budget.ts`, `tests/voice-budget.test.ts`).
- No free or open engine we could run came close. Details below.

## What we measured

70 phrases (Hindi 22, English 12, Marathi, Bengali and Kannada 12 each), each with the member and amounts our parser
must get. Two synthetic voice sets: Sarvam Bulbul (`bench/audio`) and Microsoft Edge neural voices
(`bench/audio-edge`), so Sarvam is not only tested on its own voice. Scripts: `scripts/bench/`. Raw transcripts:
`bench/transcripts/`.

**Field accuracy** = our parser on the engine's transcript gives exactly the right member and amounts. **Confident
wrong** = wrong amounts that the app would read back without asking again. That is the number to keep at 0.

| Engine | Voice set | Field accuracy | Confident wrong | Median time per clip | Runs where |
| --- | --- | ---: | ---: | ---: | --- |
| Sarvam Saaras v4 | Sarvam | **97.1%** (68/70) | **0** | 197 ms | Sarvam's API |
| Sarvam Saaras v4 | Microsoft | **100%** (70/70) | **0** | 194 ms | Sarvam's API |
| Whisper large-v3 (open, MIT) | Sarvam | 50.0% | 6 | 7.0 s | our CPU, about 2 GB RAM |
| Whisper large-v3 with a names prompt | Sarvam | 54.3% | 7 | 8.8 s | our CPU, about 2 GB RAM |
| Whisper small (open, MIT) | Sarvam | 24.3% | 0 | 4.2 s | our CPU, about 0.9 GB RAM |

- Whisper large-v3 by language: Hindi 64%, English 92%, Marathi 33%, Bengali 17%, Kannada 33%.
- Sarvam's two misses (on its own voice) both asked again: "fifty fine" heard as "55" and "वीस" heard as "वीज".
- Whisper times are on a 24-core desktop with int8. Render's free server has 512 MB, so no Whisper model that can read
  Indic languages fits there at all.
- **Limit:** all of this is synthetic speech. Real voices in a meeting hall will score lower for every engine. The
  next step is recording ourselves reading `phrases.json` (`bench/audio-real`, see `scripts/bench/README.md`).
- WER looks high for every engine because engines write `100` where the phrase says `सौ`; field accuracy is what
  decides whether a wrong amount gets saved.

Spend for this whole bench: about 2,800 characters of Bulbul and about 7 minutes of Saaras, roughly Rs 10.

## Other engines (researched, not run)

Published Indic WER from the "Voice of India" benchmark (https://arxiv.org/html/2604.19151, lower is better):

| Engine | hi | bn | mr | kn | Price / free tier | Why not now |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Sarvam (Saarika 2.5) | 6.2 | 8.2 | 10.0 | 16.4 | Rs 0.49/min, Rs 100 credit | chosen |
| AWS Transcribe | 6.8 | 9.1 | 11.3 | 18.6 | 60 min/month free for 12 months | needs a card; best second vendor for a pilot |
| ElevenLabs Scribe | 7.7 | 10.0 | 12.9 | 19.2 | 4.5 h free | commercial use on free tier unclear |
| AI4Bharat IndicConformer (MIT) | 8.2 | 10.7 | 13.1 | 21.4 | free weights | 600M parameters, needs a bigger server; no English |
| Azure Speech | 11.4 | 25.4 | 31.9 | n/a | 5 h/month free | weak on bn and mr |
| Deepgram Nova-3 | n/a | n/a | 43.7 | 53.7 | $200 credit | weak on Indic |

- **Bhashini (Government of India):** free, but for proof-of-concept use only; production needs an agreement
  (https://dibd-bhashini.gitbook.io/bhashini-apis). It is run by Digital India Corporation, the same body that runs
  LokOS, which makes it the natural route at scale. Approval time is not published, so we did not depend on it.
- **Groq Whisper:** cheap and fast, but Whisper is weak on Marathi, Bengali and Kannada (our own run above agrees).
- **Vosk:** small and offline, but only Hindi and Indian English models exist.
- **Meta MMS:** non-commercial licence.
- **Browser Web Speech on Android:** free, but sends audio to Google and has no offline Indic packs. We keep it as the
  free fallback; its Indic accuracy has to be measured on a real phone.

## Cost and business impact

One SHG: 15 members, about 4 spoken entries each a week, 4 s each, with retries, is about 16 minutes of speech a month.

| Scale | Sarvam STT a month | Per member a month |
| --- | ---: | ---: |
| 1 group | about Rs 8 | about Rs 0.5 |
| 1,000 groups | about Rs 7,840 | |
| 1,00,000 groups | about Rs 7.8 lakh | |

- Read-back uses the phone's free voice first, so text-to-speech adds little.
- India has about 94.5 lakh SHGs under DAY-NRLM (DD News, Aug 2026). Voice cost stays under Rs 1 per member per month
  even at 1 lakh groups, so it does not decide the business case; the price we charge, and who pays it, does.
- The Rs 100 sign-up credit is about 200 minutes: roughly 13 group-months of real use, or about 40 full demos.
- Path: Sarvam pay-as-you-go plus the Sarvam Startup Program for the pilot; AWS Transcribe as a second vendor;
  Bhashini through the DAY-NRLM / Digital India Corporation channel, and self-hosted IndicConformer, to bring the cost
  down at scale.

## Wispr Flow

- The Wispr Flow **API** is by approval only ("Your organization must be approved by the Flow team",
  https://api-docs.wisprflow.ai/quickstart). Pricing is per token and not published.
- A Wispr Flow **Pro** subscription is the consumer app. It does not include the API, and its terms forbid giving
  others access to the account, reaching the service other than through its supported interfaces, and reselling it
  (https://wisprflow.ai/terms, sections 1, 3A and 4). So the team's Pro account can be used by the team, for
  example to dictate our own docs, but it cannot sit behind HisaabSuno for other people.
- The code path for the API is built and tested with fakes (`docs/WISPR_FACTS.md`); it turns on when the sponsor
  issues a key.
