# Instrumentation: building the game so the papers are possible

[← Research lane](README.md) · Principal Researcher. Each item is a **research request**: offered to the Architect at the kickoff of the milestone it fits, argued if needed, and built by the game lane only if accepted. None changes gameplay, and none may cost a measurable frame or bundle budget.

| ID | Request | Serves | Fits | Cost (estimate) |
| --- | --- | --- | --- | --- |
| R1 | Decision provenance schema | 1, 7 | Next kickoff (docs only) | Small; backfill is a few hours per coder |
| R2 | Defect ledger | 2 | Next kickoff (docs only) | Small |
| R3 | Effort and cost record | 1 | Next kickoff (docs only) | Small, per milestone |
| R4 | Headless playtest harness | 4 | M9.95 (was M13; re-pointed 2026-12-27) | Medium |
| R5 | Pinned-test failure log | 3 | M9 / M9.5 | Small |
| R6 | Playtest protocol | 4, 5 | **M15.5** (first outside playtest; was M10, then M9.9; re-pointed 2026-12-27) | Small |
| R7 | Fidelity judgment record | 6 | M16 | Small |
| R8 | Kickoff conflict record | 7 | Next kickoff | Small |

## R1 Decision provenance schema

Every new `decisions.md` row uses one table: `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`.

- **Raised by** (fixed vocabulary): `owner`, `architect`, `pm`, `designer`, `copywriter`, `engineer`, `qa`, `code-review`, `ci`, `playtest`, `asset-agent`, `researcher`. Joint origins are joined with `+`.
- **Kind:** `product`, `design`, `architecture`, `process`, `scope`, `rule`.
- **Supersedes:** the decision ID this replaces, if any.
- **Backfill (research lane, off-branch):** M1–M8 are extracted into `research/data/decisions.raw.jsonl` and coded with the [codebook](codebook.md) by the Principal Researcher, then blind by the research coder persona (RD6). Agreement (Cohen's κ) is reported per dimension; the milestone docs themselves are never edited (they're frozen).

## R2 Defect ledger

One row per defect found from now on: milestone, finder (`engineer-self`, `unit`, `e2e`, `qa`, `code-review`, `ci`, `owner`, `playtest`), stage found, severity, area (sim, render, ui, audio, tests, docs), escaped-to (the latest stage it reached), fix commit. It lives in each `qa-report.md` (a light record, from M9.7: the README's Defect ledger section) as a table; backfill M1–M8 from QA reports, READMEs and commits.

## R3 Effort and cost record

Each milestone README adds (a light record has an Effort section for it): start and end dates, owner hours (estimate), number of agent sessions, models used, and the number of review/fix loops. Descriptive only.

## R4 Headless playtest harness

A script that runs the autopilot headlessly over N seeds × biomes × personas (cautious, greedy, fast) and writes one row per run: seed, persona, distance, animals saved, heat over time, close calls, cause of end, director interventions. It reuses `fastForward` and the deterministic sim; no rendering. Results go to a git-ignored output folder; summaries go in the milestone docs.

**Re-pointed to M9.95 (2026-12-27).** M9.95's seeded batch runner with a real agent interface is this harness, so R4 is offered at the M9.95 kickoff instead of being built again at M13. What R4 needs from it, beyond the roadmap row:

- **Ember Run, not only the forager.** The runner covers Ember Run's headless sim from the start ("where it's cheap" in the row is the minimum the research lane accepts: seed, policy, distance, animals saved, cause of end).
- **Per-run row fields:** seed, game, policy (the R4 personas map to named policies: cautious, greedy, fast, plus autopilot and random), build commit, distance, animals saved, deliveries, cause of end, steps; heat over time, close calls and director interventions where the sim exposes them, as summary numbers (min, max, time above a threshold), not traces.
- **Accepted at the M9.95 kickoff (2026-12-27), with one change:** Ember Run is covered at the minimum above (a `random` policy and a fair `autopilot`), and its cautious, greedy and fast personas move to **M13**, where paper 4's analysis gate is ([M9.95 decision 2](../milestones/m9.95/decisions.md)). Agents observe what a player could see, not the full world state ([decision 3](../milestones/m9.95/decisions.md)).
- **Biomes** join when M17+ adds them; paper 4's analysis gate stays at M13 (difficulty curve), with a re-run at M20.

## R5 Pinned-test failure log

During refactor milestones (M9, M9.5, and any later), every failure of GOLDEN, the call trace or a parity test during development is noted in `decisions.md`: which test, what change triggered it, real regression or expected re-pin, and how it was fixed. It's cheap and impossible to reconstruct later.

## R6 Playtest protocol

**Re-pointed to M9.9, then M15.5 (2026-12-27).** The outside playtest with the owner's friends is the first playtest anyone outside has done, and a session can't be observed again later. The owner moved it from M9.9 to **M15.5**, right after the first-minute onboarding, because a friend's first play is single-use. R6 must be ready at the M15.5 kickoff. M10's phone runs and every owner playtest before then use the same protocol, so it's piloted on the owner's own sessions first.

Every playtest (owner, M15.5 friends, and the M30 cold playtests) records: build commit, device, duration, a fixed 5-question form (felt difficulty 1–7, readability of fire, of animals, what confused you, moment you'd remember), and free notes. Cold playtesters sign a consent note before any data is kept.

**What M15.5 adds to the form** (from the Temple Run comparison, 2026-12-27, and the roadmap row): seconds from first input to the **first refuge banked**; whether they **could say why a run ended** (yes, partly, no, plus their words); whether they **asked for another run** unprompted, and **why**, in their words, coded as world (a new biome, revisiting their forest), mastery (another strategy, a better score), care (saving more animals), Zen-only, or none ("beautiful, but I've seen enough") (owner, 2026-12-27); and the **moments of hesitation, confusion, boredom or being stuck**, each with a timestamp and what was on screen.

**Data handling** (RD10 applies): raw notes and consent stay with the owner, outside the repo. The repo gets one anonymised row per session (`P1`…`P5`, device class, build commit, the form answers, the coded observations) in `research/data/playtests.jsonl`, plus the triage in the M15.5 README. No names, ages or contact details are recorded anywhere in the repo.

## R7 Fidelity judgment record

Before the owner reviews a visual change, the engineer or art director records a fidelity self-assessment against a fixed rubric (form, material, light, motion, readability; 1–5 each). The owner's verdict is recorded next to it.

## R8 Kickoff conflict record

The Architect's kickoff conflict list (owner rule, 2026-12-23) is kept as a numbered table in `architecture.md`, with how each was resolved. On a light-record milestone (from M9.7) the same table is in the README's Kickoff checks.
