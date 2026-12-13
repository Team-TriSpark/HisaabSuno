# Progress

## State (2026-12-13, Round 3 finale, branch `dev`)
Round 3 is built, merged from the three owner branches (backend, voice, UI) and live. `dev`, `main`, `origin/dev` and
`origin/main` were all at `2d8257f` on the morning of 13 Dec; Render auto-deploys `main` and the live link serves the
Round 3 build. The Round 2 submission is kept as tag `r2-submission` (`8ab689c`).

Local `dev` is 2 commits ahead of `origin/dev` and not deployed yet: `c547101` (Stop bar at the bottom; say plainly
when a demo copy was reset) and `994fe6a` (Listen buttons become Stop; favicon).

## Done
- **Backend (Pratyush):** 12 seeded past meetings, loans with schedules and payout as cash out, Panchsutra score,
  hash-chained book with verify, real groups with code and PIN, CRP cluster (5 shared groups), idempotent saves
  (`clientId`), signed passbook share links, CSV and JSON exports, richer `/api/health`. Split store: demo copies in
  the local file, real groups in Turso. Daily Sarvam budget cap with a free fallback.
- **Voice (Dhruv):** Kannada, off-script parser (340 phrases plus a fuzz test), engine chain Wispr, Sarvam, browser,
  typed with `STT_ORDER`, home voice commands, loan vote in five languages, minutes, `scripts/bench` (70 phrases).
  Since the merge: member names as speech hints, natural read-back voice with a TTS cache, spoken questions answered
  from the ledger (balance, today, group totals, pending), one Stop for all speech.
- **UI (Anushika):** home with one big action and spoken first-visit intro, motion feedback, Loans, Score, Group,
  Cluster, Minutes, Share and Bench screens, PWA, offline queue and in-browser parser. Since the merge: today's
  entries on the dashboard during a meeting, LokOS entry sheet for the VO e-bookkeeper, language choice in the intro,
  spotlight tours, member language chips, Stop bar, "Working out what you said" while the speech service runs.
- Browser check fixes: Kannada font bundled, net cash out shown on the summary, name tags, Hindi score details.
- Docs: README, DECISIONS, WISPR_FACTS, SARVAM_FACTS, VOICE_ENGINES, R3_SPEC. Team reference
  (`private/`, not in git) status marks updated on 13 Dec.

- **Loan brief before the vote (13 Dec, live at `286d734`; smoke 47 pass with create skipped, off-script pass on re-run after one 502 from the host on `/api/groups/join`):** `src/lib/loanbrief.ts`. Before a loan vote the phone reads
  the borrower's record from the book: savings, what she still owes, instalments missed in the last 12 meetings, past
  loans versus members with no loan yet (fairness), the new weekly instalment and the loan as a multiple of savings
  (warning above 4x). Shown as a card on the vote and spoken before "Approve?". Facts only; the group still decides.
  `GET /api/loans` adds `brief` to requests. Tests: `tests/loanbrief.test.ts` (12); browser-checked at 390 px (Hindi) and 1366 px (English), no console errors.
  Kickoff recheck (13 Dec): Sangha Bol already warns on loan > 4x savings and loan > cash in hand. Repayment record and
  turn fairness were not found in any rival README (6 checked), so the pitch leads with those.

## Verified (by command, 2026-12-13)
- `npm test`: 2583 tests in 51 files pass (13 Dec, after hands-free, import, Hindi mode).
- `npm run lint`: clean. `npx tsc --noEmit`: clean.
- Live link (`https://hisaabsuno.onrender.com`, build `2d8257f`):
  - `SMOKE_SKIP_CREATE=1 node scripts/smoke.mjs <url>`: 47 checks pass (real-group create skipped);
  - `node scripts/offscript.mjs <url>`: pass (128 requests, no 5xx, no invented amount);
  - `/api/health`: `store: turso`, Sarvam keyed, Wispr not keyed.
- Bench (12 Dec, `bench/results.md`, 70 synthetic clips): Sarvam 97.1% field accuracy, 0 confident-wrong, p50 197 ms;
  best free Whisper (large-v3 with prompt) 54.3%.
- Not re-run: `npm run build` locally (Render built it).

## Not verified yet
- **Wispr Flow with a real key.** No key exists; the path is tested with fake responses only. Wispr's docs do not
  name hi, mr, bn or kn, so its accuracy for them is unknown. Not in the bench.
- **Bench with real voices** on `/bench` (the run above used synthetic audio, which is cleaner than a meeting).
- **Kannada, Marathi and Bengali wording** by a native speaker.
- Real-voice accuracy of Chrome `hi-IN` and `kn-IN` on real accents and in a noisy room.
- Real-group create and join on the live link (Turso write path); the smoke skipped it.
- `docker compose up` from a clean clone by someone else, and linux/arm64 images.
- Phone-width layout on a real low-end Android phone.
- The 2 unpushed commits on the live link.

## Next
1. Push `dev` and land it on `main` so the live link gets `c547101` and `994fe6a`; re-run smoke and off-script after
   the deploy.
2. Run the smoke once without `SMOKE_SKIP_CREATE` (creates one real group in Turso) to prove the write path live.
3. Real voices on `/bench`; if a Wispr key arrives, bench it and set `STT_ORDER` from the result.
4. Native-speaker review of the Kannada read-back.
5. Clean-clone `docker compose up` by a teammate; record the final demo video.

## Checklist (hackathon kickoff)
- [x] no keys committed; .env.example only
- [x] every count in the docs recounted after the last change (1514 tests, 36 files, README included)
- [ ] clean clone + `docker compose up` by someone else before submit
- [ ] keep-warm monitor running for the judging window (README describes it; not confirmed running)
- [x] live link redeployed from the Round 3 build and smoke-tested (13 Dec, `2d8257f`)
- [ ] adversarial review by a fresh agent, findings fixed with tests
