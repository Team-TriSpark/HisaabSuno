# Progress

## State
- 2026-11-30: `design/hallmark-pilot` merged to `main` (fast-forward) and pushed. Live-link work on `main` (`3e56466`):
  per-browser demo copies, optional Turso store, `/api/health`, `scripts/smoke.mjs`, `render.yaml`. Verified: 265
  tests, tsc, lint, build; smoke test 22/22 on `next start` and on `docker compose up --build`; libsql loads in the
  image. Not verified yet: the Turso path (needs the team's database) and the Render deploy.
- 2026-11-28: M1 to M5 built and committed on `main` (not pushed). M6 (design pass in a browser), M7 (adversarial
  review by a fresh agent) and M8 (video, deck, live link) are not done.

## Verified (by command, 2026-11-28)
- `npm test`: 251 tests in 6 files pass (parser numbers 50, entry parser 115, ledger and warnings 24, read-back 24,
  voice fallback and Sarvam request shapes 18, full-meeting end-to-end 20).
- `npm run lint` and `npx tsc --noEmit`: clean. `npm run build`: passes.
- `docker compose up --build -d` on a tree with no `.env`: container healthy, `GET /` returns the real Home HTML (group
  name, Start meeting), `GET /api/group` returns the 8 demo members, `/api/stt` and `/api/tts` return 503
  `{"error":"key not set"}`. `docker compose down` afterwards.
- Built standalone server answers 200 for `/`, `/meeting/1`, `/meeting/1/summary`, `/meetings/1/register`, `/members/1`
  and 404 for unknown ids.
- End-to-end test: full meeting through the real route handlers on a temp SQLite file (8 members, absentee, a correction
  with history, name choice, kisht-or-bachat choice, summary, cash mismatch, close, final balances, lock, register,
  passbook, reset).

## NOT verified
- **No browser was opened** (instruction). The meeting screen, mic button animation, speech recognition, speech
  synthesis, keypad sheet, print layout and the phone-width layout have never been seen. They compile, lint and build, and
  the server side they call is tested, but the interactive state machine in
  `src/components/meeting/MeetingScreen.tsx` needs a manual run in Chrome (M3 "manual voice check").
- Web Speech `hi-IN` accuracy on real Indian accents, and whether the machine has a hi-IN voice installed.
- The Sarvam keyed path (**not verified with a real call**, no key). Request shapes are from the official docs, see
  `docs/SARVAM_FACTS.md`. Note the docs list `saaras:v4` for speech-to-text and `bulbul:v3` for text-to-speech, not the
  "Saarika" named in SPEC §4.
- Marathi and Bengali read-back voices (the text is tested; voice depends on the browser).
- Clean-clone `docker compose up` by someone else, and linux/arm64 (Apple Silicon) images. The Dockerfile copies the whole
  `better-sqlite3` package into the runtime stage so the arm64 prebuilt binary is present, but only linux/amd64 was built.

## Next
1. Run the app in Chrome with a microphone, walk the README steps, fix what the first real run shows (M3 manual check).
2. Design pass at phone and desktop widths with the user's OK to open a browser (M6).
3. Adversarial review by a fresh agent (M7); log findings.
4. Video script, deck, optional live link (M8).

## Checklist (hackathon kickoff)
- [ ] video scripted by 29 Nov
- [ ] keep-warm running for the judging window (only if live link)
- [x] no keys committed; .env.example only
- [ ] first deploy with first milestone (optional live link)
- [ ] adversarial review by a fresh agent, findings fixed with tests
- [ ] every count in the docs recounted after the last change
- [ ] clean clone + `docker compose up` by someone else before submit
- [ ] repo public before submit; tag r2-submission
