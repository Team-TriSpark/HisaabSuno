# Decisions

- **No LLM in Round 2.** Money fields come from a deterministic parser. Why: we can test it, it works with no keys, and "AI never touches your numbers" is the trust story.
- **Browser speech by default, Sarvam optional.** Why: judges run with no keys, and the rules say the app must work without them.
- **SQLite, not Supabase.** Why: no external service and no keys, and a single docker compose.
- **Code builds the read-back text.** Why: what she hears always matches what is stored.
- **Submission from `main`, tagged `r2-submission`; Round 3 on `dev` until after 2 Dec.** Why: judges test the repo during evaluation.
