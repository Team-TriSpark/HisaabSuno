# HisaabSuno · हिसाब सुनो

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
named Docker volume; "Reset demo" on the Home screen restores it.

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
7. Tap **समरी / Summary**. Listen to the totals, then say or type the cash in hand, e.g. "दो हज़ार दो सौ". It speaks
   "₹50 कम है" or "हिसाब बराबर है". **Close the meeting**: balances update and it locks. Open the **Register** and print it.
   Open a member's **passbook** from Home and tap **सुनिए / Listen**.

**No microphone, or not Chrome?** Every step works from the typed box under the mic ("type the phrase"). It goes through
exactly the same server-side parser as the voice path. Type `Sunita 100 bachat 500 kisht`, then `haan` (or tap ✓). The
number keypad (button below the typed box) also opens by itself after two failed recognitions.

## Works without keys

| Feature | No keys (default) | With `SARVAM_API_KEY` |
|---|---|---|
| App, SQLite, demo data, register, passbook | works | same |
| Speech to text | browser Web Speech API (`hi-IN`, Chrome/Edge) | Sarvam, falls back to the browser on any error |
| Read-back voice | browser `speechSynthesis` (hi-IN voice if installed, else default voice; text always shown) | Sarvam, falls back to the browser on any error |
| Parser, ledger, read-back text | our own TypeScript, no LLM | same |
| Typed phrase box, number keypad | works | same |
| Marathi and Bengali read-back | text always; voice if the browser has one (Marathi falls back to a Hindi voice) | Sarvam voices (not verified) |
| `/api/stt`, `/api/tts` | HTTP 503 `{"error":"key not set"}` | proxy to Sarvam (**not verified with a real call**) |

Browser speech recognition needs Chrome or Edge and an internet connection (the browser sends audio to its own speech
service). Firefox shows a banner and the typed box and keypad keep working.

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
npm test          # vitest: parser (200+ phrases), ledger, warnings, read-back, voice fallback, full-meeting e2e
npm run build
npm run lint
```

The end-to-end test (`tests/e2e.test.ts`) runs a full meeting through the real route handlers on a temporary SQLite
file: start, 8 members (an absentee, a correction with history, a name choice, a kisht-or-bachat choice), summary, a cash
mismatch, close, final balances, the lock, register, passbook and reset.

## Round 3 roadmap (from SPEC §8)

- Offline queue and sync
- Stored audio
- WhatsApp voice notes
- Field-worker dashboard for many groups
- LokOS export
- Multiple groups and logins
- LLM-written meeting minutes
- Loan approval voting
