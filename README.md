# HisaabSuno · हिसाब सुनो

> **Hear your money, then say yes.** Voice-first meeting book for women's self-help groups.
> Scaler × Wispr Flow *India Runs on Voice*, Round 2 · Theme: Livelihoods and small business · Team TriSpark (Karnataka)

| | |
|---|---|
| **Live demo** | LIVE_URL_PENDING (Chrome, allow the microphone; each visitor gets their own demo group) |
| **Demo video** | VIDEO_URL_PENDING (under 3 minutes) |
| **Run locally** | `docker compose up` → <http://localhost:3000>, no `.env` and no keys |
| **Pitch deck** | submitted as a PDF with the entry |

**A voice-first meeting book for India's women's self-help groups.** At the weekly meeting the bookkeeper speaks each
member's entry in Hindi or Hinglish ("सौ बचत पाँच सौ किस्त"). A rule-based parser, with no AI near the money, pulls out
the amounts. The app reads the entry back aloud with the member's new balances, so a woman who cannot read can still check
her own money before it is saved. She confirms by voice ("haan") or corrects it ("nahi, kisht 400"). At the end there is a
spoken cash check, a printable register in the layout of the paper book, and a passbook that reads each member's balance aloud.

## Run it

```bash
docker compose up --build
# open http://localhost:3000 in Chrome
```

No `.env` file and no keys are needed. The demo group ("Jai Maa Durga SHG", 8 members) loads on first start into a
named Docker volume. **Each browser gets its own copy of the demo group** (a cookie), so two people testing at once
never see each other's entries; "Reset demo" on the Home screen resets only your copy.

**हिं / EN switch** (top right of every screen): Hindi shows Hindi labels with a small English line; English shows
English only, listens in English (`en-IN`: "100 savings 500 instalment", "yes", "no, instalment 400", "next") and reads
every entry back in English. In Hindi mode each member hears her own language (Hindi, Marathi or Bengali).

The live link runs the same code on free hosting (see [Live link and hosting](#live-link-and-hosting)). The
microphone works there because the link is HTTPS.

## 60-second judge walkthrough

1. `docker compose up --build`, then open **Chrome** at <http://localhost:3000>. The Home screen shows the group, its
   savings and loans.
2. Tap **मीटिंग शुरू करें / Start meeting**. Sunita Devi is highlighted.
3. Tap the big mic and **allow the microphone**. Say: **"सौ बचत पाँच सौ किस्त"**. The card shows ₹100 savings and ₹500
   instalment, then the app reads back: *"सुनीता जी, आज आपने 100 रुपये बचत और 500 रुपये किस्त जमा की। अब आपकी कुल बचत
   2,400 रुपये और बाकी लोन 3,000 रुपये है। सही है?"*
4. Say **"हाँ"** (it listens for 5 seconds after the read-back), or tap ✓. It saves with a short tone and moves on.
5. Try a correction: say "100 बचत 400 किस्त", then after the warning ("आम तौर पर किस्त 500 रुपये होती है") say
   **"नहीं, किस्त 500"**. Only the instalment changes and it reads back again.
6. Try the others:
   - "रेखा आज नहीं आई" (absent)
   - "Kamla ne 50 fine diya" (switches to Kamla)
   - "Shabnam ko 5000 loan chahiye" (loan request)
   - "बचत सौ, ब्याज पैंतीस"
   - "500 दिए" for a member with a loan (asks किस्त या बचत?)
   - "Sunena 100 bachat" (asks सुनीता या सुनैना?)
   - Commands: "अगला", "पिछला", "मीटिंग खत्म"
7. Tap **कुल हिसाब / Summary**. Listen to the totals, then say or type the cash in hand, e.g. "दो हज़ार दो सौ". It speaks
   "₹50 कम है" or "हिसाब बराबर है". **Close the meeting**: balances update and it locks. Open the **Register** and print it.
   Open a member's **passbook** from Home and tap **सुनिए / Listen**.

**No microphone, or not Chrome?** Every step works from the typed box under the mic ("type the phrase"). It goes through
exactly the same server-side parser as the voice path. Type `Sunita 100 bachat 500 kisht`, then `haan` (or tap ✓). The
number keypad (button below the typed box) also opens by itself after two failed recognitions.

## Works without keys

| Feature | No keys (default) | With `SARVAM_API_KEY` |
|---|---|---|
| App, SQLite, demo data, register, passbook | works | same |
| Per-browser demo copy, Reset demo | works | same |
| Speech to text | browser Web Speech API (`hi-IN`, Chrome/Edge) | Sarvam, falls back to the browser on any error |
| Read-back voice | browser `speechSynthesis` (hi-IN voice if installed, else default voice; text always shown) | Sarvam, falls back to the browser on any error |
| Parser, ledger, read-back text | our own TypeScript, no LLM | same |
| Typed phrase box, number keypad | works | same |
| Marathi and Bengali read-back | text always; voice if the browser has one (Marathi falls back to a Hindi voice) | Sarvam voices (not verified) |
| `/api/stt`, `/api/tts` | HTTP 503 `{"error":"key not set"}` | proxy to Sarvam (**not verified with a real call**) |

Browser speech recognition needs Chrome or Edge and an internet connection (the browser sends audio to its own speech
service). Firefox shows a banner and the typed box and keypad keep working.

## Project layout

```
src/app/            pages (Home, meeting, summary, register, passbook) and /api/* route handlers
src/components/     meeting screen state machine, keypad, summary, shared UI
src/lib/parse/      numbers.ts (Hindi / Hinglish / English number words), entry.ts (intent, fields, names)
src/lib/            ledger.ts (balances, totals, cash), readback.ts (hi / mr / bn templates), service.ts (use cases),
                    db.ts (SQLite or Turso), sandbox.ts (per-browser demo groups), voice/ (browser and Sarvam engines)
src/proxy.ts        gives each browser its demo-group cookie
tests/              vitest suites;  scripts/smoke.mjs  end-to-end check against any running URL
docs/               SPEC (build spec), DECISIONS, PLAN, SARVAM_FACTS
```

## Architecture

```
 Browser (Chrome)                                   Server (Next.js standalone, Node 22)
 ┌──────────────────────────────┐                  ┌───────────────────────────────────────────────┐
 │ Meeting screen (state        │  POST /parse     │ route handlers /api/*  (thin)                 │
 │ machine: idle>listening>     │ ───────────────► │   │                                           │
 │ parsed>readback>awaiting>    │  {text,memberId} │   ▼                                           │
 │ saved>next)                  │                  │ service.ts  (use cases, SQLite via db.ts)     │
 │                              │ ◄─────────────── │   │                                           │
 │ SpeechInput / SpeechOutput   │  fields, balances│   ├─ parse/numbers.ts  number words -> ints   │
 │   ├ Web Speech (default)     │  warnings,       │   ├─ parse/entry.ts    intent, fields, names  │
 │   └ Sarvam (optional) ───────┼─► /api/stt,tts ─►│   ├─ ledger.ts         balances, totals, cash │
 │ typed box = same parse path  │   (503 no key)   │   └─ readback.ts       hi / mr / bn templates │
 │ keypad after 2 failures      │                  │                                               │
 └──────────────────────────────┘                  │ better-sqlite3  ──►  /data/hisaabsuno.db      │
                                                   │                      (named Docker volume)    │
                                                   │ live link only: libsql replica ──► Turso      │
                                                   │ proxy.ts: cookie ──► this browser's group     │
 Pages: / · /meeting/[id] · /meeting/[id]/summary  └───────────────────────────────────────────────┘
        /meetings/[id]/register · /members/[id]
```

No LLM anywhere. Money fields come from the deterministic parser, all maths is plain TypeScript in pure modules, and
the read-back sentence is built from the stored numbers, so what she hears is exactly what is saved. Nothing is saved
without a read-back and a confirmation. Design decisions are in `docs/DECISIONS.md`, the full spec in `docs/SPEC.md`,
and the Sarvam API facts (with source URLs) in `docs/SARVAM_FACTS.md`.

## Tests

```bash
npm install
npm test          # vitest, 265 tests: parser (200+ phrases), ledger, warnings, read-back, voice fallback,
                  # sandbox isolation, full-meeting e2e
npm run build
npm run lint
```

The end-to-end test (`tests/e2e.test.ts`) runs a full meeting through the real route handlers on a temporary SQLite
file: start, 8 members (an absentee, a correction with history, a name choice, a kisht-or-bachat choice), summary, a cash
mismatch, close, final balances, the lock, register, passbook and reset.

Against a running app (local or the live link):

```bash
node scripts/smoke.mjs http://localhost:3000
```

It runs a full meeting through the same API the screen uses (8 members, absentee, fine, interest, Bengali and Marathi
read-backs), the cash check, close, the register and passbook pages, then checks that a second browser cannot open the
first one's meeting and that `/api/tts` says "key not set".

## Live link and hosting

| Part | What we use (free, no time limit) | Why |
|---|---|---|
| App | Render free web service, Docker, Singapore (`render.yaml`) | builds this same Dockerfile; HTTPS, so the mic works |
| Data | Turso free (hosted SQLite), via `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` set in Render only | Render's free disk is wiped on every restart; Turso keeps the data. Same SQL as local |
| Awake | a free uptime monitor calls `/api/health` every 10 minutes | Render free sleeps after 15 minutes idle (about a minute to wake). 31 days x 24 h = 744 h, inside Render's 750 free hours a month for one service |
| Health | `GET /api/health` returns `{ ok, store }` (`turso` or `local`), never the URL or key | for Render's health check and the monitor |

If Turso cannot be reached the app falls back to its local file and keeps working (`store: "local"` on `/api/health`);
entries then last until the next restart. `docker compose up` never uses Turso and needs no key.

What the free tiers do **not** change: voice input and read-back run in the browser, the parser and all money maths are
our own code, so every feature works on the live link. Limits we accept for a demo: one small instance (slow if many
people use it at once) and Render's free monthly bandwidth. Real groups' money is personal financial data (DPDP Act
2023): it belongs on a paid plan with backups and logins, not on a free demo tier.

## Built for Round 2 vs planned for Round 3

Built and tested now: voice entry with read-back and confirmation, corrections, name and category choices, warnings
(including an instalment above the loan left), absent, fines, interest, loan requests, agla / pichhla / meeting khatam,
spoken cash check, close and lock, printable register, spoken passbook, Hindi / Marathi / Bengali read-back text,
typed box and keypad fallbacks, per-browser demo copies, optional Sarvam engines (code ready, not verified without a key).

## Round 3 roadmap (from SPEC §8)

- Sarvam voices switched on and measured against the browser voice on real accents

- Offline queue and sync
- Stored audio
- WhatsApp voice notes
- Field-worker dashboard for many groups
- LokOS export
- Multiple groups and logins (real groups instead of per-browser demo copies)
- LLM-written meeting minutes
- Loan approval voting
