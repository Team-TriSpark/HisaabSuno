# HisaabSuno · हिसाब सुनो

> **Hear your money, then say yes.** Voice-first meeting book for women's self-help groups (SHGs).
> Scaler × Wispr Flow *India Runs on Voice*, Round 3 (finale) · Theme: Livelihoods and small business · Team TriSpark (Karnataka)

| | |
|---|---|
| **Live demo** | <https://hisaabsuno.onrender.com> (Chrome, allow the microphone; each visitor gets their own demo group) |
| **Round 2 video** | <https://www.youtube.com/watch?v=Lnw9YlxP8F8> (2:55) |
| **Run locally** | `docker compose up` then <http://localhost:3000>. No `.env`, no keys |
| **Tests** | `npm test`: 1401 tests in 27 files |

**The pitch.** At the weekly meeting the SHG bookkeeper speaks each member's entry ("सौ बचत पाँच सौ किस्त"). The app
reads it back, and each member hears her own entry in her own language (11 languages: Hindi, English, Marathi, Bengali, Kannada, Telugu, Tamil, Malayalam, Gujarati, Punjabi, Odia)
with her new balance, so a woman who cannot read can still check her money before it is saved. She says "haan" to
confirm or corrects it. **No AI touches the money**: amounts come from a rule-based parser we wrote, all maths is plain
TypeScript, and the read-back is built from the stored numbers. The book is sealed with a hash chain, so an edited
record is caught. On top of that sit loans with a vote, a bank-ready Panchsutra score, a view for the CRP who visits many
groups, minutes, a passbook she can share on WhatsApp, and a CSV export for LokOS.

## 90-second judge walkthrough (live link)

Open <https://hisaabsuno.onrender.com> in Chrome. First load can take about a minute if the free host was asleep.
Allow the microphone. No microphone? Every step also works from the typed box under the mic (same parser, same read-back).

1. **Meeting by voice.** Tap the big **मीटिंग शुरू करें / Start meeting** button. Sunita Devi is highlighted. Tap the mic and
   say **"सौ बचत पाँच सौ किस्त"** (or type `Sunita 100 bachat 500 kisht`). She hears the read-back with her new balances.
   Say **"हाँ"**, or tap the tick. It saves and moves on.
2. **Off-script phrase.** Try something we did not plan: "haan ji to likho, savings hundred, kisht five hundred",
   "रेखा आज नहीं आई", "Kamla ne 50 fine diya", "ढाई हज़ार बचत". It either parses right or asks you ("सुनीता या सुनैना?").
   It never saves a guessed amount.
3. **Kannada.** Pick Lakshmi Gowda and say or type **"ಲಕ್ಷ್ಮಿ ನೂರು ಉಳಿತಾಯ ಐನೂರು ಕಂತು"**. The read-back comes in Kannada.
4. **Loan request and vote.** Say **"Shabnam ko 5000 loan chahiye"**. Then tap **कुल हिसाब / Summary**. The app reads
   "शबनम जी ने पाँच हज़ार का लोन माँगा है। मंज़ूर?". Say **"मंज़ूर"** or tap approve. The loan is paid out, cash out is counted in
   the expected cash, and a 25-week schedule is made. Say the cash in hand to finish the cash check, then close the meeting.
5. **Bank-ready score.** Home, **स्कोर / Score**: five Panchsutra bars (0 to 20 each), grade A, B or C, and the one thing to fix.
6. **CRP view.** Home, **सीआरपी व्यू / CRP view**: six groups sorted by "needs a visit". Yours is marked.
7. **Minutes.** Open the closed meeting, then **Minutes**. Hindi or English, built from the meeting data, printable.
8. **Share passbook.** Home, **पासबुक / Passbook**, pick a member, **WhatsApp पर भेजें**. The link opens a read-only page that
   speaks her passbook in her language.
9. **हिं / EN switch** (top right). English shows English labels, listens for English and reads back in English.
10. **Home voice commands.** On Home tap the voice mic: "सुनीता की पासबुक", "स्कोर बताओ", "रजिस्टर दिखाओ", "लोन दिखाओ",
    "नया सदस्य पूजा शर्मा, बचत दो हज़ार".

The Register page shows a **book is sealed** mark. `GET /api/group/verify` re-computes the chain.

## Features

**Meeting by voice**

| Feature | Notes |
|---|---|
| Spoken entries | savings, instalment, interest, fine, absent, loan request, "next", "previous", "end meeting" |
| Parser | Hindi, Hinglish, Marathi, Bengali, Kannada, English. Number words, "dedh sau", "ढाई हज़ार", "500/-", Devanagari digits, glued STT text ("500बचत"). 340 off-script phrases plus a fuzz test: junk never throws and never yields an amount the text did not contain |
| Corrections | "नहीं, किस्त 400" changes only the spoken field |
| Home commands | start meeting, open a passbook, tell the score, show the register or loans, add a member by voice |
| Spoken cash check | say the cash in hand; it says "कम है" or "बराबर है" |

**Trust and safety**

| Feature | Notes |
|---|---|
| Read-back and confirm | nothing is saved without a read-back and a yes (voice or tap) |
| Fail-closed ledger | ambiguous name, ambiguous category, instalment above the loan left, an amount above 10 crore: it stops and asks |
| Sealed book | each save and each close is a record in a per-group SHA-256 chain; `GET /api/group/verify` reports the first break. It catches edited, removed, added and re-ordered records. It cannot stop someone with full database access who recomputes every later hash |
| Idempotent saves | a repeated `clientId` changes nothing, so the offline queue can retry safely |

**Group finance**

| Feature | Notes |
|---|---|
| Loans with schedules | request, vote at the summary, payout counted as cash out, flat 1% a month over 25 weeks by default (set per group), instalments sum exactly to the principal |
| Panchsutra score | the five NRLM measures from the last 12 meetings, 0 to 20 each, total 0 to 100, grade A/B/C, and the biggest fix in plain words. Every number can be recomputed from the register (`src/lib/score.ts`) |
| Past meetings | the demo group starts with 12 closed weekly meetings, so the score and passbooks have data |
| Real groups | create a group, get a 6-character code, protect it with a 4-digit PIN (scrypt, 5 wrong tries lock the code for 10 minutes), join from another device |

**Reach**

| Feature | Notes |
|---|---|
| Read-back in 11 languages | Hindi, English, Marathi, Bengali, Kannada, plus Telugu, Tamil, Malayalam, Gujarati, Punjabi and Odia as language packs (synthetic voices only, no native review yet; see Limits). Each member hears her own language. A language is one pack file: `docs/ADDING_A_LANGUAGE.md` |
| CRP cluster view | groups with last meeting, score and grade, cash mismatches in the last 4 meetings, members with overdue loans |
| WhatsApp share | signed link, 30 days, read-only page that speaks one member's passbook |
| Minutes | Hindi and English, template-built, printable |
| LokOS-style CSV export | per meeting and per group, columns modelled on the LokOS / e-Shakti member ledger. UTF-8 with BOM so Excel opens Hindi |

**Reliability**

| Feature | Notes |
|---|---|
| Voice engine chain | listening: Wispr Flow, then Sarvam, then the browser, then typed box and keypad. Speaking: browser voice, then Sarvam, then text on screen. 8 s listening and 6 s speaking timeouts, automatic fallback, a failed engine is retried after a minute, last 20 calls shown in the voice chip |
| Offline | confirmed entries wait in an IndexedDB queue and sync when the network returns; if the parse API is unreachable, the same parser runs in the browser from the cached roster |
| PWA | manifest, icons, service worker caching the app shell, offline banner, fonts bundled (no runtime fetch) |
| Per-browser demo copy | a cookie gives each visitor their own demo group; "Reset demo" resets only yours |
| Phones | built for 360 px width, 56 px touch targets, `aria-live` status |

## Architecture

```
 Browser (Chrome, PWA)                              Server (Next.js standalone, Node 22)
 ┌────────────────────────────────┐                ┌──────────────────────────────────────────────┐
 │ Meeting / Home / Summary screens│  /api/*       │ route handlers (thin)                        │
 │ voice chain:                    │ ────────────► │   │                                          │
 │  listen: Wispr > Sarvam >       │               │   ▼                                          │
 │          browser > typed/keypad │               │ service.ts  (use cases)                      │
 │  speak:  browser > Sarvam > text│ ◄──────────── │   ├─ parse/*     intent, fields, names, vote │
 │ offline queue (IndexedDB)       │  fields,      │   ├─ commands.ts home voice commands         │
 │ in-browser parser (same TS)     │  balances,    │   ├─ ledger.ts   balances, cash, totals      │
 │ service worker                  │  read-back    │   ├─ loans.ts    schedule, payout            │
 └───────────────┬─────────────────┘               │   ├─ score.ts    Panchsutra                  │
                 │ audio                           │   ├─ chain.ts    hash chain, verify          │
                 ▼                                 │   ├─ readback.ts hi/mr/bn/kn/en templates    │
   /api/stt  ─► Wispr Flow, Sarvam (if keyed)      │   └─ export, minutes, share, groups, cluster │
   /api/tts  ─► Sarvam Bulbul (if keyed)           │                                              │
   (503 "key not set" without keys)                │ better-sqlite3 ► /data/hisaabsuno.db         │
                                                   │ live link only: libsql ► Turso               │
                                                   │ proxy.ts: cookie ► this browser's group      │
                                                   └──────────────────────────────────────────────┘
```

Money fields come from the deterministic parser. STT text, from any engine, is parsed and read back before anything
is saved. Design decisions are in [`docs/DECISIONS.md`](docs/DECISIONS.md), the Round 3 brief in
[`docs/R3_SPEC.md`](docs/R3_SPEC.md), and engine API facts with source URLs in
[`docs/SARVAM_FACTS.md`](docs/SARVAM_FACTS.md) and [`docs/WISPR_FACTS.md`](docs/WISPR_FACTS.md).

## What works without keys

| Feature | No keys (default) | With keys |
|---|---|---|
| App, SQLite, demo data with 12 past meetings | works | same |
| Parser, ledger, loans, score, sealed book, exports, minutes, share links, CRP view, real groups | works | same |
| Read-back text in 11 languages | works | same |
| Typed box, number keypad, offline queue, PWA | works | same |
| Speech to text | browser Web Speech (Chrome or Edge) | Wispr Flow and Sarvam first, browser last |
| Read-back voice | browser `speechSynthesis` if the device has a voice for the language, text always shown | Sarvam Bulbul when the browser has no voice |
| Wispr Flow and Sarvam engines | `/api/stt` and `/api/tts` answer 503 `{"error":"key not set"}`; the chain skips them and falls back | used, with timeout and fallback |

Everything except the Wispr and Sarvam engines works with no keys.

## Environment variables

All optional. Copy `.env.example` to `.env` to use them. Never commit a real key.

| Variable | What it does |
|---|---|
| `SARVAM_API_KEY` | turns on Sarvam speech-to-text and text-to-speech |
| `WISPR_API_KEY` | turns on Wispr Flow speech-to-text (server side only; Wispr access is by approval) |
| `STT_ORDER` | engines to try first for listening, comma separated. Default `wispr,sarvam,browser`. `browser` always stays as the last fallback |
| `SARVAM_TTS_MODEL` | Sarvam speech model. Default tries `bulbul:v4-flash`, then `bulbul:v3` |
| `TTS_ORDER` | read-back voices to try, comma separated. Default `browser,sarvam` (free voices first) |
| `SHARE_SECRET` | signs passbook share links (8+ characters). If empty, a random secret is made at each start and old links stop working |
| `DATABASE_PATH` | SQLite file. Docker sets `/data/hisaabsuno.db` (a named volume) |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | live link only: real groups (created with a code and PIN) are kept in hosted SQLite so they survive restarts; demo copies stay in the local file. Turso opens on first use, never at start-up or on `/api/health`. If Turso is unreachable the app falls back to its local file |

`docker compose` passes every variable above from your `.env` into the container. `/api/health` shows only true or
false for each key, never the key.

## How to run

```bash
docker compose up --build        # http://localhost:3000, no .env needed
```

The demo group ("Jai Maa Durga SHG", 9 members) loads on first start into a named Docker volume.

```bash
npm install
npm test                          # 1401 tests in 27 files (vitest)
npm run lint
npm run build

node scripts/smoke.mjs http://localhost:3000       # full meeting, loans, score, exports, groups, cluster, share
node scripts/offscript.mjs http://localhost:3000   # 50 odd utterances: no 5xx, no amount the text did not contain
node scripts/bench/run.mjs                         # voice engine benchmark (needs keys, see scripts/bench/README.md)
```

`scripts/smoke.mjs` and `scripts/offscript.mjs` also run against the live link. Set `SMOKE_SKIP_CREATE=1` to skip the
step that creates a real group. The bench has 70 reference phrases across hi, en, mr, bn and kn, plus 12 per
language pack (Telugu so far, `scripts/bench/phrases-te.json`), and an in-app page
at `/bench` where a person reads phrases aloud and compares engines.

## Project layout

```
src/app/            pages (home, meeting, summary, register, passbook, loans, score, group, cluster, minutes, bench, /p/<token>)
src/app/api/        route handlers (meetings, entries, loans, group, export, verify, cluster, share, stt, tts, voice, health)
src/components/     meeting screen, summary and loan vote, home voice, screens, shared UI
src/lib/parse/      numbers, lexicon, names, transliteration, entry parser, vote parser (five core languages; packs add the rest)
src/lib/lang/       language packs: one file per added language (te, ta, ml, gu, pa, od), read by the parser and the read-back
src/lib/voice/      engine chain, browser engines, Wispr and Sarvam clients, engine order, health record
src/lib/offline/    IndexedDB queue, sync, in-browser parse preview
src/lib/            ledger, loans, score, chain (hash chain), history (seed), groups, auth, export, minutes, share,
                    readback, commands, service, db (SQLite or Turso), sandbox (per-browser copies)
src/proxy.ts        gives each browser its demo-group cookie
public/             manifest, service worker, icons
tests/              vitest suites
scripts/            smoke.mjs, offscript.mjs, bench/
docs/               SPEC (Round 2), R3_SPEC, DECISIONS, PLAN, SARVAM_FACTS, WISPR_FACTS
```

## Live link and hosting

| Part | What we use | Why |
|---|---|---|
| App | Render free web service, Docker, Singapore (`render.yaml`) | builds this same Dockerfile; HTTPS, so the mic works |
| Data | Turso free (hosted SQLite) via `TURSO_*` set in Render only | Render's free disk is wiped on restart |
| Awake | a free uptime monitor calls `/api/health` every 10 minutes | Render free sleeps after 15 minutes idle |

`GET /api/health` returns `{ ok, store, voice: {sarvam, wispr}, dbMs }`. `docker compose up` never uses Turso.

## Honest limits

- **11 languages, at three levels of evidence.** Measured on the 70-phrase bench: Hindi, English, Marathi, Bengali, Kannada (`docs/VOICE_ENGINES.md`). Language packs, each with its own tests and 12 bench phrases, and every number word checked by ear (Sarvam Bulbul speaks it, Saaras writes it down, the digits must match, `scripts/bench/numbers-roundtrip.mjs`): **Telugu** (phrases 12/12 clean and at 10 dB babble; numbers 109 ok, 0 wrong), **Gujarati** (phrases 11/12 clean, 12/12 Microsoft voice; numbers 0 wrong after 2 spellings were dropped), **Punjabi** (phrases 11/12; numbers 0 wrong after 4 dropped). Built and unit-tested but the voice checks were cut short when the Sarvam credit ran out: **Tamil, Malayalam, Odia** (number check partly done, phrase bench not run). Spellings that the ear check heard as a different number were removed, so those numbers make the app ask again rather than risk a wrong amount. No native speaker has reviewed any of the six packs.
- **Listening language.** The screen is only Hindi or English, and the app used to tell Sarvam `hi-IN` for every clip. Measured on 82 clips in 6 languages, that gave 62.2% fields right with 11 confidently wrong amounts (Marathi 5/12, Kannada 5/12, Telugu 3/12). Sarvam now detects the language (`unknown`): 95.1% with 1 confidently wrong (`bench/results~unknown.md`). `SARVAM_STT_LANG=request` restores the old behaviour. The browser fallback still needs a tag and uses the screen language.
- **Kannada wording needs native review.** The templates and number words are ours; a native Kannada speaker has not signed them off. Same care is due for Marathi and Bengali.
- **Wispr and Sarvam paths are tested with fakes.** No Wispr key existed when this was written and the Sarvam keyed path has not been verified with a real call. Request shapes come from the official docs (`docs/WISPR_FACTS.md`, `docs/SARVAM_FACTS.md`). No engine accuracy or latency number exists yet; `scripts/bench` produces them once keys are added.
- **Wispr's docs do not name Hindi, Marathi, Bengali or Kannada.** Its quality for them is unknown until the bench runs.
- **LokOS has no public write API.** We export a file the bookkeeper or CRP uploads or keys in. A direct integration needs the State Mission.
- **Voice recognition in Chrome needs internet** (Chrome sends audio to its own speech service). Offline, the typed box and keypad carry the meeting and the app says so.
- **The hash chain is tamper-evident, not tamper-proof** against someone with full database access.
- **The demo copy is not a login.** Real groups use a 4-digit PIN with a rate limit. Real members' money is personal financial data (DPDP Act 2023) and belongs on a paid host with backups, not a free demo tier.
- **Expected cash can show as net cash out** when loans paid out exceed collections, because the app does not track the cash box between meetings.
- One small free instance: slow if many people use it at once.
