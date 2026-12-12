# HisaabSuno: Round 3 build spec (the final prompt)

Written 2026-12-12 for the Scaler × Wispr Flow finale. This is the brief every build agent works from. Read it, then
`docs/SPEC.md` (the Round 2 spec, still binding unless this file changes it) and `docs/DECISIONS.md`.

## 0. How we are judged (build to this)

Finale, round 1, by mentors (everyone): **build depth 50%** (logic, data and fallbacks built beyond the APIs),
**live reliability 20%** (mentors use it themselves, off-script, and it holds up), **voice-first flow 15%** (how much of
the core task runs on voice), **user fit for voice 15%** (clear user, real pain, why voice wins).

Finale, round 2, jury (top 15): problem and market 25%, competitive edge and adoption 25%, technical depth 25%, risks 25%.

So: every new feature must be (a) real logic we wrote, with tests, (b) usable by voice, (c) survive a stranger
saying odd things, and (d) fail soft (a clear message and a fallback, never a crash or a blank screen).

## 1. Who and why (unchanged)

The user is the SHG bookkeeper (often a member with Class 5–10 schooling) running a weekly meeting of 10–20 women in a
tier-2/3 town or village, on a cheap Android phone, often shared, often on a weak network. Members often cannot read.
Voice wins because the bookkeeper's hands are counting cash, and because members can only check their own record by
hearing it. The CRP (community resource person) who visits 10–30 groups is the second user.

## 2. Non-negotiables (carry over)

- `docker compose up` on port 3000 starts with no keys; every key-dependent feature degrades to a message.
- **No AI touches the money.** Amounts come from our deterministic parser; any model output (STT text) is parsed and
  read back before anything is saved. The read-back + "हाँ" confirm stays on every money write.
- Money is integer rupees. The ledger fails closed (refuse, explain, offer a choice) rather than guess.
- Mobile-first, about 360–480 px; touch targets at least 56 px; works at 360 px width.
- Hindi first; English UI switch stays. Fonts bundled, no runtime network fetch.
- Per-browser demo copy stays, so judges never collide. A judge opening the live link lands in a working demo in
  one tap, no login wall.
- Never commit keys. `.env.example` lists every variable.

## 3. What Round 3 adds (the feature list)

Each item names its owner. Owners commit their own work (see §6).

### A. Backend, data, integrations — owner **Pratyush** (`PratyushMishra-2nd`)

A1. **Meeting history in the demo.** Seed the demo group with 12 closed past weekly meetings (realistic: one absence,
    one late instalment, one fine, one loan disbursed) so trends, passbook history and the score have data. Seeding
    must be fast (one transaction) and deterministic.

A2. **Loans module.** A loan request recorded in a meeting becomes a `loans` row with status `requested`. At the summary
    the group approves or rejects it (by voice or tap; see B5). On approval: `disbursed`, the member's `loan_left`
    increases by the amount, cash out is recorded on that meeting (expected cash subtracts disbursements), and an
    instalment schedule is generated (flat monthly interest, default 1% per month, configurable per group; equal weekly
    instalments over N weeks, default 25). The ledger and cash check include disbursements. Tests for schedule
    maths, rounding (instalments sum exactly to principal) and cash.

A3. **Bank-ready score (Panchsutra).** A pure module computing, from the last 12 meetings, the five NRLM Panchsutra
    measures: regular meetings, regular savings, regular inter-loaning, timely repayment, books up to date. Each 0–20,
    total 0–100, with grade A (≥80) / B (60–79) / C (<60), plus the single biggest improvement in plain words
    ("3 members missed savings twice" style). API `GET /api/group/score`. Full unit tests with fixtures for each grade.

A4. **Exports.** `GET /api/meetings/[id]/export?format=csv|json` and `GET /api/group/export?format=csv` (all members,
    balances, loans). Columns modelled on the LokOS / e-Shakti member-ledger fields (member name, savings, loan
    outstanding, instalment paid, interest, fine, meeting date, attendance). Say honestly in docs that LokOS has no
    public write API; this is the file the bookkeeper or CRP uploads, and an API integration needs the State Mission.

A5. **Tamper-evident book.** Each saved entry gets `hash = sha256(prev_hash + canonical entry json)` per group; closing
    a meeting stores the meeting hash. `GET /api/group/verify` re-computes the chain and reports the first break.
    Shown as a "book is sealed" mark on the register. Tests: editing a row in the DB is detected.

A6. **Real groups (beyond the demo).** `POST /api/groups` creates a group (name, weekly saving, members list) and
    returns a 6-character group code; a 4-digit bookkeeper PIN (hashed, scrypt) protects it on another device
    (`POST /api/groups/join {code, pin}` sets the group cookie). The demo copy stays the default. Members can be added
    by voice (see B4) via `POST /api/members`.

A7. **CRP cluster view.** `GET /api/cluster` returns a read-only list of groups for a CRP: name, last meeting date,
    score and grade, cash mismatches in the last 4 meetings, members with overdue loans. The demo seeds 5 shared
    read-only cluster groups (once, not per browser) plus the visitor's own demo group.

A8. **Offline-safe saves.** `POST /api/meetings/[id]/entries` accepts an optional `clientId` (uuid); a repeat with the
    same `clientId` is a no-op returning the same result (idempotent), so the client's offline queue can retry safely.

A9. **Passbook share.** `GET /api/members/[id]/share` returns a signed, unguessable token; `/p/[token]` is a public
    page that shows and speaks that member's passbook in her language (for WhatsApp share via `wa.me`), read-only,
    expiring after 30 days.

A10. Health: `/api/health` adds `voice: {sarvam: boolean, wispr: boolean}` and DB latency. Smoke test extended to cover A2–A9.

### B. Voice engine and languages — owner **Dhruv** (`Spiritsfuse`)

B1. **Kannada.** Add `kn` to `Lang`; Kannada read-back templates, Kannada number words (ಒಂದು…ಸಾವಿರ, ಲಕ್ಷ),
    Kannada category, confirm/reject and command words, `kn-IN` speech tag. Add one Kannada-speaking demo member
    (Lakshmi Gowda / ಲಕ್ಷ್ಮಿ ಗೌಡ). We are a Karnataka team: this matters.

B2. **Off-script robustness.** Mentors will say things we never planned. Grow the parser test set from about 60 to at
    least 200 phrases, generated from real variations: word orders, filler ("haan ji to likho", "sunita ka"),
    English-Hindi mixing ("savings hundred, kisht five hundred"), number forms ("dedh sau", "ढाई हज़ार", "1.5 हज़ार",
    "पाँच-सौ", "500/-", "₹500", "five hundred rupees"), STT artefacts (numbers glued to words "500बचत", repeated words,
    Devanagari digits), Marathi and Bengali and Kannada phrasing. Every phrase must either parse correctly or produce
    an explicit ask (never a silent wrong amount). Add a fuzz test: random junk never throws and never yields an
    amount the text did not contain.

B3. **Voice engine chain with health.** STT order: Wispr Flow API (when `WISPR_API_KEY` is set; read
    https://api-docs.wisprflow.ai/ first, REST `POST /api` or WebSocket `/ws`; the sponsor's engine, so it matters
    at the finale) → Sarvam Saaras v4 (when `SARVAM_API_KEY` is set) → browser Web Speech → typed/keypad. TTS order:
    browser speechSynthesis when a voice for the language exists (free) → Sarvam Bulbul (v4 Flash if available, else
    v3) → on-screen text. A server env `STT_ORDER` (e.g. `wispr,sarvam,browser`) lets us switch after the benchmark. Per-call timeout (STT 8 s, TTS 6 s), automatic
    fallback on error or timeout, and a small client-side health record (last 20 calls: engine, latency, ok) shown in
    the voice chip. Re-check facts against current Sarvam docs (docs/SARVAM_FACTS.md) before changing request shapes.

B4. **Voice everywhere in the core task.** Home voice commands: "मीटिंग शुरू करो", "सुनीता की पासबुक", "स्कोर बताओ",
    "रजिस्टर दिखाओ". Add-member by voice: "नया सदस्य पूजा शर्मा, बचत दो हज़ार" → read back → confirm. Cash count
    already by voice. Pure command parser module with tests; UI wires it.

B5. **Loan vote by voice.** At the summary, for each loan request: read "रेखा जी ने पाँच हज़ार का लोन माँगा है। मंज़ूर?"
    and accept "मंज़ूर / हाँ / pass" or "नामंज़ूर / नहीं / reject" (+ tap). Parser words and read-back templates in
    all five languages.

B6. **Benchmark.** `scripts/bench/` with (a) a phrase set (`phrases.json`: text, language, expected fields) of 60+
    meeting phrases across hi/mr/bn/kn/en; (b) `make-audio.mjs` that synthesises each phrase with Sarvam TTS in two
    speakers (when the key is set) into `bench/audio/`; (c) `run.mjs` that sends each clip to every keyed STT engine (Wispr, Sarvam) and runs the
    transcript through our parser, scoring transcript WER, **amount accuracy** (fields exactly right) and latency,
    writing `bench/results.json` and a markdown table. And (d) an in-app page `/bench` where a person reads phrases
    aloud: the browser engine, Sarvam and Wispr all transcribe the same recording (MediaRecorder → server engines, Web
    Speech live), and the page tallies field accuracy per engine. This gives us real numbers for the pitch.

B7. **Meeting minutes.** Template-generated minutes (कार्यवाही) in Hindi and English from meeting data: attendance,
    totals, loans approved, fines, cash match. Deterministic, no LLM. Printable with the register and spoken on request.

### C. UI/UX — owner **Anushika** (`Anushika06`)

Users are not tech-savvy. Keep every screen to one job, big type, icons with words, colour that means something
(green saved, turmeric needs attention, red refuse), and motion that explains, never decorates.

C1. **First screen = one big action.** Home: the group's card, a giant "मीटिंग शुरू करें" mic button, then a short row
    of big icon tiles (Passbook, Register, Score, Loans, Group). A one-time 3-step spoken intro for first visitors
    (what the demo group is; press the mic; say "100 बचत 500 किस्त"), skippable, remembered.

C2. **Feedback motion.** On save: the member's coin drops into the group box and her balance counts up (≤600 ms,
    transform/opacity only, reduced-motion fallback). Mic: live level ring while listening. Read-back: the words
    highlight as they are spoken (where TTS gives boundaries; else a progress bar). Warnings slide in with an icon.

C3. **New screens** for A2–A9 and B4–B7: Loans (requests, vote, schedule), Score (five Panchsutra bars, grade, the one
    thing to fix, spoken summary), Group setup (create group by voice or form; members list; code + PIN), CRP cluster
    (list of groups sorted by "needs a visit"), Minutes, Share passbook (WhatsApp button), Bench page shell.

C4. **PWA + offline.** Web manifest, icons, service worker caching the app shell; an offline banner; a client
    IndexedDB queue for confirmed entries (with `clientId`) that syncs when back online; when the parse API is
    unreachable, run the same pure parser in the browser (it is dependency-free TS) using the cached roster. Voice
    needs a network in Chrome; offline the typed box and keypad carry the meeting, and the app says so plainly.

C5. **Accessibility and low-end phones.** 360 px layout check on every screen; contrast AA; `aria-live` for status;
    no layout shift; JS bundle for the meeting route kept lean (no new heavy libraries; CSS animations only).

## 4. API contract for the new endpoints (UI builds against this)

All JSON. Errors: `{ error: string }` with 4xx. All scoped to the current group cookie unless public.

- `GET /api/group/score` → `{ total, grade, parts: [{key:'meetings'|'savings'|'interloan'|'repayment'|'books', score, max:20, detail}], fix: {hi, en}, meetingsCounted }`
- `GET /api/loans` → `{ loans: [{id, memberId, memberName, amount, status:'requested'|'approved'|'rejected'|'disbursed'|'closed', requestedMeetingId, weeks, ratePctMonth, weeklyInstalment, outstanding}] }`
- `POST /api/loans/[id]/decide` body `{ decision: 'approve'|'reject', meetingId }` → `{ loan, schedule?: [{week, due, principal, interest}] }`
- `GET /api/loans/[id]` → `{ loan, schedule, payments }`
- `GET /api/meetings/[id]/export?format=csv|json`, `GET /api/group/export?format=csv` → file download
- `GET /api/group/verify` → `{ ok, entries, firstBreak?: {meetingId, memberId} }`
- `POST /api/groups` body `{ name, weeklySaving, pin, members:[{nameHi,nameEn,lang,savings?,loanLeft?}] }` → `{ groupId, code }`
- `POST /api/groups/join` body `{ code, pin }` → `{ groupId }` (sets cookie)
- `POST /api/members` body `{ nameHi, nameEn?, lang?, savings?, loanLeft? }` → `{ member }`
- `GET /api/cluster` → `{ groups: [{id, name, village, lastMeeting, score, grade, cashMismatches, overdueMembers, own:boolean}] }`
- `POST /api/meetings/[id]/entries` adds optional `clientId`
- `GET /api/members/[id]/share` → `{ url }`; page `/p/[token]`
- `GET /api/meetings/[id]/minutes?lang=hi|en` → `{ text, lines: string[] }`
- `/api/health` → `{ ok, store, voice: { sarvam, wispr }, dbMs }`

## 5. Testing (rigorous, and run before every commit)

- `npm test` (vitest) green; target 400+ tests after Round 3. `npm run lint` and `npx tsc --noEmit` clean.
- `npm run build` succeeds; `docker compose up` with no `.env` serves the home page on 3000.
- `node scripts/smoke.mjs <url>` passes locally and on the live link after deploy.
- An off-script script: `scripts/offscript.mjs <url>` sends 50 odd utterances through `/parse` and asserts no 5xx
  and no amount the text did not contain.
- Browser checks only with the user's yes in that turn.

## 6. Commits and authors

Work on branch `dev`. Each owner's agent commits only its own files, as its owner:

- Pratyush: `git -c user.name="Pratyush Mishra" -c user.email="pratyushm704@gmail.com" commit ...`
- Dhruv: `git -c user.name="Dhruv Sharma" -c user.email="180669400+Spiritsfuse@users.noreply.github.com" commit ...`
- Anushika: `git -c user.name="Anushika Chauhan" -c user.email="180333817+Anushika06@users.noreply.github.com" commit ...`

Small, meaningful commits (one feature or fix each), message in plain English, ending with the line
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. File ownership:

- Pratyush: `src/lib/db.ts`, `src/lib/service.ts`, `src/lib/demo.ts`, new `src/lib/{loans,score,export,chain,groups,auth,cluster,share}.ts`,
  everything under `src/app/api/**`, `scripts/smoke.mjs`, `scripts/offscript.mjs`, their tests.
- Dhruv: `src/lib/types.ts`, `src/lib/parse/**`, `src/lib/readback.ts`, `src/lib/minutes.ts`, `src/lib/voice/**`,
  `src/lib/sarvam.ts`, `src/lib/commands.ts`, `scripts/bench/**`, their tests.
- Anushika: `src/app/**` pages and layouts (not `api`), `src/components/**`, CSS, `public/**` (manifest, service worker,
  icons), `src/lib/offline/**`.

Shared-file rule: if you must touch another owner's file, keep the change minimal and say so in the commit message.
