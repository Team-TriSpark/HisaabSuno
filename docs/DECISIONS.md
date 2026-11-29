# Decisions

- **No LLM in Round 2.** Money fields come from a deterministic parser. Why: we can test it, it works with no keys, and "AI never touches your numbers" is the trust story.
- **Browser speech by default, Sarvam optional.** Why: judges run with no keys, and the rules say the app must work without them.
- **SQLite, not Supabase.** Why: no external service and no keys, and a single docker compose.
- **Code builds the read-back text.** Why: what she hears always matches what is stored.
- **Submission from `main`, tagged `r2-submission`; Round 3 on `dev` until after 2 Dec.** Why: judges test the repo during evaluation.
- **Sarvam model names come from the docs, not from the spec.** SPEC §4 says Saarika and Bulbul; the docs read on 2026-11-28 list `saaras:v4` (speech-to-text) and `bulbul:v3` (text-to-speech). Why: never build on a remembered API shape. See docs/SARVAM_FACTS.md.
- **Parser pairing rule: left-to-right adjacent number/keyword pairs.** "100 bachat 500 kisht" and "bachat 100 kisht 500" both resolve; a number with no keyword is the "ambiguous amount" case. Why: it handles both word orders with one rule and is easy to test.
- **Number with no keyword and a member with a loan: ask, never guess.** Why: instalment and savings change different balances.
- **A bare "loan 500" with no request verb (chahiye, lena, mangta...) is not a loan request.** Why: a loan request moves no money; an instalment does. The number then falls into the ambiguous-amount path.
- **Name matching compares like with like (Devanagari to Devanagari first names, roman to roman) through a loose sound key.** Exact key match wins; a fuzzy match needs a 0.15 lead over the runner-up, else ask "सुनीता या सुनैना?". Why: no transliteration table to maintain.
- **A correction merges only the spoken fields onto the draft; the draft is dropped when she names a different member.** Why: SPEC §6.7.
- **Read-back text has two forms**: on-screen with Indian grouping (2,400), spoken without commas (2400). Why: voices read plain digits more reliably.
- **After saving a member other than the highlighted one (she named Kamla while Sunita was highlighted), the highlight stays on Sunita.** Why: Sunita is still pending.
- **`npm ci --ignore-scripts` in Docker.** better-sqlite3 ships prebuilt binaries but its implicit `node-gyp rebuild` install step needs Python and a compiler; skipping scripts uses the prebuilt file and keeps the image small.
- **Pages read the database directly in server components; the meeting, summary and cash screens are client components that call the API.** `cacheComponents`, which create-next-app enables, was switched off: every page here is request-time data.
- **Per-browser demo copies (2026-11-30).** A random cookie (`src/proxy.ts`) maps to the browser's own copy of the demo group; Reset demo resets only that copy; ids from another copy are 404; copies unseen for 7 days (1 day if no meeting) are swept. Why: on a public live link one shared demo group means judges overwrite each other. Not authentication: real groups need logins (Round 3).
- **Live link on Render free + Turso free, not Railway (2026-11-30).** Railway's free credit is a trial that runs out, and the Railway account on this machine belongs to another project. Render free never expires but sleeps after 15 min and wipes its disk on restart: a 10-minute ping to `/api/health` keeps it awake (744 h of the 750 free hours a month), and Turso (hosted SQLite, same SQL) keeps the data. Why: always live at $0 with no feature lost.
- **SQLite stays the local default; Turso only when `TURSO_*` is set.** The rules require `docker compose up` with no keys; SQLite was our choice for that, not a rule. libsql has the better-sqlite3 API, so one code path serves both. If Turso fails at start, the app falls back to its local file instead of going down.
