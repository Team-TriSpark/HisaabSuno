# HisaabSuno: project notes

Voice-first SHG meeting book. Scaler × Wispr Flow "India Runs on Voice", Round 2 (deadline 30 Nov 2026, 11:59 pm IST).
Wedge: an SHG bookkeeper at the weekly meeting speaks each entry, and each member hears it read back. Spec: docs/SPEC.md. Plan: docs/PLAN.md.
Research and Round 1 texts: ../wispr-india-runs-on-voice/.

# Hackathon / competition playbook

Copy this file to the root of a competition repo (or merge it into the project's CLAUDE.md). It applies to any
coding competition: performance contests, judged builds, CTF-style tasks, leaderboard challenges.

## 1. Understand how you are scored

- Read the official rules, specs, scoring code and judging criteria yourself. Never work from a summary.
- Write the score formula down and compute what a 10% change on each axis is worth. Identify which axes only
  cost (size, dependencies) and which are capped.
- Find the **exact aggregation** the final score uses (best run, mean, median, middle-N, max memory of N runs,
  hidden test set, holdout seed). Every decision is projected through this rule, not through the best single
  run on a leaderboard.
- Identify the **ground-truth environment** (scoring machine, CI, judges' setup). Local results are hypotheses
  until confirmed there. Calibrate each local proxy (wall time, instruction count, memory) per task against it
  before trusting it.
- Record team facts once: commit identity, co-author trailers, attribution rules, language, allowed images
  and dependencies, submission and visibility requirements.

## 2. Research before building

- Survey prior art: official references, starter code, papers, libraries, and any public entries or write-ups
  the rules allow you to read. Repeat the survey; new material keeps appearing.
- Learn ideas, write your own code, and credit the source in the docs. Never copy another team's code.
- Ask for **2-3 designs, including one from scratch**. "Improve the current code" anchors everyone on it.
- Estimate each option in score points (formula arithmetic), with risk and effort, before building it.
- Explore architecture-level options before investing in tuning; tuning a wrong design is wasted work.

## 3. Keep an evidence log, and audit it

- One running experiment log: every change, its measurement, its run IDs, the decision and why.
- For every rejection record **how strong the evidence was**: number of runs, measured where, and whether
  several changes were bundled. Never pass a bare verdict ("X failed") to a later agent or session.
- Regularly run a **rejection audit**: re-open any decision based on
  - a probe or change that bundled several things (it measures the sum, not the part you blame or credit),
  - a single run inside the noise,
  - local-only evidence,
  - a self-imposed rule applied beyond where it was proven,
  - a study framed as "trim this" instead of "should this exist".
- Re-open old decisions when the code around them changes.

## 4. Agent orchestration

- Parallelise independent work; serialise anything that shares a resource (the scoring queue, the main branch).
- **One hypothesis per agent, per branch, per git worktree.** Never two agents in one working tree.
- Model split. Set model and effort explicitly on every agent. Never rely on inherited effort. Names are as of
  2026-11; for the current lineup see https://claude.dev/blog/which-claude-model-should-you-build-with/.
  - Research, design and review: Opus 5.5 at `medium`, then `high`. For the hardest designs, major refactors, or a
    lead running many subagents, use Fable 5.2 at `medium`, then `high`.
  - Before raising effort past `high`, test the next model up at `medium` or `high` on the same task. In the
    guide, Fable 5.2 at `high` scored about level with Opus 5.5 at `max` for roughly half the cost. Choose by score points.
  - Implementation against a clear spec, tests, gates and docs: Sonnet 5.5 at `medium`.
  - Search, log reading and summaries: Haiku 5.5. Pass `model: "haiku"` even to Explore, which now runs on the
    session's model.
  - Keep code edits and judgment calls on the strong model, and keep its context lean. Give cheap models the work
    where a mistake is easy to spot.
  - When an agent falls short, in this order: first give it a way to check its own work (a test, a build or a
    script), then raise effort one level, then move up one model at a lower effort.
  - Switch the main model only at a natural break: `/compact` first, or hand over a short written plan. The prompt
    cache does not carry across models.
- Give data, not your conclusion. An agent handed a hypothesis tends to confirm it.
- Ask before spawning agents if the user asked for that; respect token budgets; don't spawn for lookups you
  can do in a few tool calls.
- **Brief template for every agent:**
  1. goal in terms of the real score, with the formula and aggregation rule;
  2. context: files, specs, logs to read;
  3. hard constraints (spec, correctness) vs preferences, each preference with its cost in points;
  4. history with the evidence strength of each past conclusion;
  5. what is off-limits (files, branches, pushing, the shared environment);
  6. deliverable: ranked options with point arithmetic, risks, validation plan, or a gated commit;
  7. gates it must pass;
  8. stop rule (deliver the best gated state, don't chase stretch goals past it).
- Use **independent reviewers**: a critic (quality, technique), an attacker (correctness, concurrency, edge
  cases, hidden-test safety) and a docs judge, none of them seeing the author's reasoning.

## 5. Correctness is a hard gate

- A wrong answer usually scores zero. No speed or feature gain justifies an unverified change.
- Gates before anything reaches the scored branch: multiple seeds or datasets, the spec's own examples, edge
  and adversarial inputs, malformed inputs, forced fallback paths, concurrency stress (hundreds of runs), and a
  fixed end-to-end regression suite in the repo.
- Hidden test sets: rely only on guarantees the spec states. List every fixed limit in the code and check it
  against those guarantees. No tuning to the public data.
- Probabilistic shortcuts (hash identity, sampling) are a priced decision: state the failure odds and the
  evidence, and let the user decide.
- Check the artifact, not only the source: compiled output (objdump), the config actually in effect, the
  binary type. Source intent and generated code can differ.

## 6. Measuring on a shared, noisy ground truth

- Know the noise: run the same build several times before believing any difference.
- Decide on **paired runs** (candidate, then production, then candidate again), at least two pairs, more for
  close calls. Never on one run.
- Project candidates through the final aggregation rule (e.g. worst memory of N, middle-N time) before
  adopting.
- Probes (deliberately partial builds measured in the real environment) find where cost goes, but remove one
  thing at a time, and consider whether failed runs are visible to judges before using them.
- Scripts that push candidates must: take a lock, refuse to start on a dirty tree, restore production after
  each candidate, and never leave the branch on a candidate. When stopping a background job, kill its child
  processes explicitly and confirm none remain.
- Never push while a candidate run is queued unless you accept losing that measurement.

## 7. Integration and the scored branch

- Combine only individually proven pieces, one at a time; re-run gates after every merge. Merges can break
  semantics without a textual conflict.
- Ship exactly what was tested: freeze candidates (git archive of the tested commit) and adopt from those.
- Keep the scored branch shippable at every moment, with a known-good fallback commit.
- Before submission: confirm `HEAD == origin` and that its content equals the last verified build (`git diff`
  empty), stop all automation that could push, and make no further pushes.

## 8. Judges and documentation

- Judging criteria are often a large share of the score and invisible on any leaderboard. Treat them as an axis.
- Docs must match the shipped code exactly. Every performance claim carries its run ID or is labelled local.
- Log failed experiments with numbers and the lessons; judges reward evidence of decisions, not effort.
- Credit every external idea honestly. No AI attribution where the user's rules forbid it.
- Comments are often free in size metrics: use them for SAFETY notes, invariants and why, not for golfing code.
- Add a repo-level test suite (outside size-counted folders if size is scored).
- Run judge-style reviews while there is still room to fix what they find.

## 9. If the entry itself calls Claude

- Pick the model and effort by measuring, not by name. Run real tasks that have outcome checks on each candidate
  model at two or three effort levels, recording cost from `usage`. Plot score against spend. Keep a multi-model
  setup only if it beats every single-model point.
- Know whether the entry's model cost is scored or judged. If it isn't, choose for quality and speed. If it is,
  compare models on cost per finished task, not price per token, and price the hardest tasks as well as the
  typical ones.
- When outputs can be checked automatically, run at `low` and re-run only the failures at `high`. In the guide's
  test this passed more tasks for less money than running everything at `high`.
- When the routing rule is simple (one model per step type), let code pick the model, not a model.
- Before writing API code, load the `claude-api` skill for current model IDs, prices and request rules. Newer
  models return 400 errors for some older patterns. Haiku 5.5 rejects non-default `temperature`, `top_p` and
  `top_k`, and replaces `budget_tokens` with effort. Sonnet 5.5, Opus 5.5 and Fable 5.2 reject a forced `tool_choice`.
  Opus 5.5 and Fable 5.2 reject turning thinking off. Fable 5.2 rejects any change to history before one of its
  thinking blocks. Build every request for the strictest model you might switch to.

## 10. Communication with the user

- Report findings and numbers, not activity. Give rank changes with their source.
- Be honest about what is out of reach and why; give the expected value of each bet.
- Keep a handover note (state, decisions, next steps) that a fresh session can resume from.
- After the event: post-mortem (which evidence misled us, which constraint cost most, what was outside the
  frame we drew) and update this playbook.

## 11. Judged builds: stand out, stay up (post-mortem, PayPal AI Hackathon 2026)

Evidence: 4,787 entries. About 460 built the same idea as ours (spending guardrails for AI agents), and about 50
were named "Leash". Everyone has the same AI assistants, so the obvious answer to a brief is what most teams build.
Innovation was one of five judging criteria, and we gave it away before writing code.

- **Originality check before committing to an idea, before any code.**
  - Ask an LLM "what would 100 teams build for this brief, and what would they call it?" If our idea or name is in
    its top answers, it is crowded. Ideas handed to us as documents (a PDF brief, an AI idea list) count as crowded
    by default.
  - Search Devpost (this event and past ones), GitHub and Product Hunt for the concept and the name.
  - If the gallery is public during the event, re-check it halfway through and adjust the pitch.
- **Win the crowded idea by narrowing it, not by abandoning it.** Pick one specific audience and workflow (e.g. "café
  owners restocking from one supplier") and put it in the title. A specific wedge scores on Innovation *and* Impact;
  a generic platform scores on neither.
- **Distinctive name.** Check it is not taken in the event gallery, on GitHub and as a domain before using it.
  Avoid the first metaphor that comes to mind (leash, guard, shield, pilot, mandate).
- **Lead with what is hard to copy.** Concept and polished docs are cheap now; working integrations and proof are
  not. The title, tagline, first screen and first 20 seconds of video show the proof (real captures, an attack
  that fails live, a tamper test), not the concept sentence every similar entry uses.
- **Spike every external platform before any code, from the account and region we will demo with.** PayPal Vault
  was refused (403 on the India app, then `NOT_ENABLED_TO_VAULT_PAYMENT_SOURCE` on the US app) and cost a redesign
  late. Build the fallback path alongside the main one, not after the main path fails.
- **Ask the budget question before any code.** "Free only" changed hosting (Render free + Neon), LLMs (Gemini and
  Groq free tiers) and the deploy files. Find out before writing `render.yaml`, not after.
- **Free tiers fail in ways judges see.**
  - Free LLMs return 503/429 under load: design a second provider in from the start, failing over only on
    availability errors.
  - Free hosting sleeps (our demo took 32 s to wake), and free databases can expire (Render Postgres: 30 days).
  - Plan a keep-warm schedule that fits the quotas for the whole judging window. Judging can outlast the
    close of submissions by a long way.
- **Credentials:** never through chat apps or screenshots. Look-alike characters in a transcribed secret cost
  hours, and every shared key must be rotated before the repo goes public.
- **The video is a whole criterion.** Script it halfway through, with the hard-to-copy proof in the first 20 seconds.

## 12. Building a judged entry (what worked on Leash, and what came too late)

For judged builds (criteria scored by people, not a leaderboard). §5 and §8 still apply; §6 mostly does not.

**Plan and track**
- `docs/PLAN.md` first: milestones, each one tested, committed and demoable on its own. The demo path comes first, then
  depth. Every milestone leaves `main` in a state you could submit.
- Keep `PROGRESS.md` (state, verified / not verified yet, next steps), `docs/DECISIONS.md` (each choice with why)
  and a project `CLAUDE.md` current. A fresh session must be able to resume from them alone.
- Record every external API fact with its source URL (`docs/<PLATFORM>_FACTS.md`) and every real call with its ids
  (`docs/SANDBOX_LOG.md`). Never build on a remembered API shape.

**Make the claims provable**
- Map each claim on the submission page to a test (`docs/SECURITY.md`-style table: guarantee, mechanism, test).
- Mutation check (`scripts/mutation-check.sh`): remove each guard in turn and confirm its test fails. It found
  guards whose tests passed anyway. Run it after any change to a guard and quote the result ("20 of 20 killed").
- Real integrations, never faked: without credentials the server refuses money moves; fakes live only in tests.
- An independent adversarial review by a fresh agent that never saw the author's reasoning, before submission,
  while there is room to fix. Ours found 13 issues (4 high); fix each with a regression test and log it.

**Make the demo judge-proof**
- A deterministic one-click demo with a reset (our red team: the same 6 results every run), so judges and the
  video see the claims work. Live AI runs are extra and labelled "varies".
- **Deploy to the real host with the first milestone**, not at the end, and re-deploy at every milestone. We
  deployed last; host limits (sleep, DB expiry, memory, paid-plan defaults in the blueprint) surfaced only then.
- Smoke script (`scripts/smoke.ts <url>`) that drives the deployed app end to end; run it after every deploy and
  again when judging opens.
- Fail closed everywhere the demo touches money or security, and make the failure visible in the UI.

**Design and presentation**
- UI design pass well before submission, with a design skill and browser checks at desktop and phone widths. It
  must read as a product (the Design criterion), not a proof of concept.
- Submission docs written from the code as shipped: README with a judge walkthrough, a security write-up, a
  Devpost draft, a video script with timings. Recount every number (tests, mutants) after the last change.

## 13. Leaderboard-style ML tracks with hidden tests (post-mortem, Yugaantar DevForge 2026, Track 2, Round 1)

Outcome: qualified (top 10 of about 20 working entries). Our private rival benchmark did not predict the qualifier list:
a team we rated 50.7/70 qualified, and several we rated 67–69 did not.

- **Build your benchmark on the hidden test's distribution, not on the last year you have.** The judge used dates after
  2023; we benchmarked everyone on 2021. Two strong rivals ran a blind 2023–24 test and could quote it. If later data
  is obtainable with the official builder, hold out a slice of it from day 1.
- **Rival benchmarking is a weak proxy: cap it.** Brief, integrity scan and hidden windows reorder teams. One scan per
  few hours is enough; scans every 30 minutes cost hours of attention near the deadline and changed no decision.
- **Judge leakage from every component, not one file.** A rival's stats file said "train to 2018", but one ensemble
  member trained through the test year and its blend weights were fitted on it. Read the provenance doc, every
  checkpoint's training range and every fitted weight (blend, calibration, thresholds) before calling a score fair.
- **Settle identity and visibility on day 1, not in the last hour.** Per-member commit authors, the AI-attribution
  rule, "no rival names in the repo" and public vs private were all decided in the final 90 minutes, through two
  force-pushes of history. Apply the §1 team facts to the first commit, keep rival notes outside the repo from the
  start, and make the repo public (or schedule it) as soon as a secrets scan passes.
- **History rewrites on Windows:** preserve line endings (`grep -U` inside `filter-branch`), compare the final tree
  with the pre-rewrite tag (`git diff --stat` must be empty), keep a local backup tag, push with
  `--force-with-lease=<branch>:<old sha>`.
- **Run other teams' code on the judge's OS.** A rival repo with a file named `aux.npy` cannot be checked out on
  Windows at all; clone and score inside the Linux sandbox, not on the host.
- **Windows demo trap:** `localhost` added about 2 s per call (IPv6 fallback first); default every client to `127.0.0.1`.
- **Write the limits list from the code and the data, early.** Late, we found that the demo had fixed start states,
  one demo event sat inside the training years, and risk calibration overlapped the demo years. Check every demo
  asset's date against the train/test split, and say each limit to judges before they find it.
- **Never state a fact about shipped data from memory.** Read the file ("all 6 events are from 2020–21" was wrong).
- **The experiment log paid off:** every "why didn't you try X?" had a number (damping, calibration, more data, extra
  inputs). Keep logging rejected ideas with their held-out result.

## Anti-patterns

Bundled experiments; verdicts without evidence strength; unpriced absolute rules; trimming the current design instead
of questioning it; single runs as proof; laptop-only rejections; surveying prior work late; reviewers who share the
author's assumptions; automation left running near submission; docs that describe an older build; pushing effort past
`high` instead of testing the next model up; strong models doing bulk reading that a cheap subagent could do; building
the first idea an AI suggests without checking how many others will build it; a generic name and tagline; a demo that
sleeps when a judge opens it; discovering platform access limits after the design is built on them; benchmarking on
a different period than the hidden test; calling a rival "fair" from one config file; deciding commit authors,
attribution and repo visibility in the last hour; frequent competitor scans that change no decision.
