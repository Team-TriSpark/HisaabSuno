# Progress

## State (2026-12-12, Round 3 finale, branch `dev`)
Round 3 is built on `dev` and merged from the three owner branches (backend, voice, UI). `main` still holds the Round 2
submission (tag `r2-submission`) and was not touched.

## Done
- **Backend (Pratyush):** 12 seeded past meetings, loans with schedules and payout as cash out, Panchsutra score,
  hash-chained book with verify, real groups with code and PIN, CRP cluster (5 shared groups), idempotent saves
  (`clientId`), signed passbook share links, CSV and JSON exports, richer `/api/health`.
- **Voice (Dhruv):** Kannada, off-script parser (340 phrases plus a fuzz test), engine chain Wispr, Sarvam, browser,
  typed with `STT_ORDER`, home voice commands, loan vote in five languages, minutes, `scripts/bench` (70 phrases).
- **UI (Anushika):** home with one big action and spoken first-visit intro, motion feedback, Loans, Score, Group,
  CRP, Minutes, Share and Bench screens, PWA, offline queue and in-browser parser.
- Browser check fixes: Kannada font bundled, net cash out shown on the summary, name tags, Hindi score details.
- Docs: README, DECISIONS, WISPR_FACTS, R3_SPEC.

## Verified (by command, 2026-12-12)
- `npm test`: 1401 tests in 27 files pass.
- `npm run lint`: clean.
- Not re-run in this docs pass: `npx tsc --noEmit`, `npm run build`, `node scripts/smoke.mjs`, `node scripts/offscript.mjs`.

## Not verified yet
- **Wispr Flow with a real key.** No key existed; the path is tested with fake responses only. Wispr's docs do not
  name hi, mr, bn or kn, so its accuracy for them is unknown.
- **Sarvam with a real call** (speech-to-text, text-to-speech, v4 Flash model name).
- **Bench numbers.** `scripts/bench` has never run against a real engine; no accuracy or latency figure exists.
- **Kannada, Marathi and Bengali wording** by a native speaker.
- Real-voice accuracy of Chrome `hi-IN` and `kn-IN` on real accents and in a noisy room.
- `docker compose up` from a clean clone by someone else, and linux/arm64 images.
- The Turso path and the Render deploy of the Round 3 build; smoke and off-script against the live link after deploy.
- Phone-width layout on a real low-end Android phone.

## Next
1. Deploy `dev` to the live link; run `node scripts/smoke.mjs` and `node scripts/offscript.mjs` against it
   (`SMOKE_SKIP_CREATE=1` on the live link).
2. If Wispr or Sarvam keys arrive: run `scripts/bench`, set `STT_ORDER` from the result, update the "Honest limits".
3. `docker-compose.yml` passes only `SARVAM_API_KEY`; add `WISPR_API_KEY`, `STT_ORDER`, `SHARE_SECRET` to it if the
   keys are used with compose. `.env.example` lists `WISPR_API_KEY` and `STT_ORDER` twice; tidy it.
4. Native-speaker review of the Kannada read-back.
5. Clean-clone `docker compose up` by a teammate; record the final demo video.

## Checklist (hackathon kickoff)
- [x] no keys committed; .env.example only
- [x] every count in the docs recounted after the last change (1401 tests, 27 files)
- [ ] clean clone + `docker compose up` by someone else before submit
- [ ] keep-warm monitor running for the judging window
- [ ] live link redeployed from the Round 3 build and smoke-tested
- [ ] adversarial review by a fresh agent, findings fixed with tests
