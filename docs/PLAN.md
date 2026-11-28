# Plan: Round 2 (deadline 30 Nov 2026, 11:59 pm IST; one submission only; aim to submit by noon)

Each milestone is tested and committed, and leaves `main` ready to submit.

| # | Milestone | Done when |
|---|---|---|
| M1 | Skeleton: Next.js + SQLite + demo data + Dockerfile + compose | `docker compose up` on a clean clone shows Home on :3000 with no .env |
| M2 | Parser + ledger + read-back + warnings (pure TS) | unit tests green (≥60 parser phrases) |
| M3 | Meeting screen: mic (Web Speech), typed fallback, read-back (speechSynthesis), confirm/correct, commands | full meeting by typed phrases passes the e2e API test; manual voice check in Chrome |
| M4 | Summary + cash check + close + register page + passbook | e2e test covers close and balances |
| M5 | Optional Sarvam STT/TTS behind key, with fallback | "key not set" path tested; real call logged in docs/SANDBOX_LOG.md if a key is given |
| M6 | Design pass + README judge walkthrough | phone and desktop widths checked (browser only with the user's OK) |
| M7 | Adversarial review by a fresh agent, fixes with tests | findings logged |
| M8 | Live link (optional), video, deck PDF | after M1–M7 |

Branches: work on `main` until submission, then tag `r2-submission`. Round 3 work goes on `dev` and is not merged to
`main` before results (2 Dec).
