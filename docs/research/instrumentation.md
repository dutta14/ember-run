# Instrumentation: building the game so the papers are possible

[← Research lane](README.md) · Principal Researcher. Each item is a **research request**: offered to the Architect at the kickoff of the milestone it fits, argued if needed, and built by the game lane only if accepted. None changes gameplay, and none may cost a measurable frame or bundle budget.

| ID | Request | Serves | Fits | Cost (estimate) |
| --- | --- | --- | --- | --- |
| R1 | Decision provenance schema | 1, 7 | Next kickoff (docs only) | Small; backfill is a few hours per coder |
| R2 | Defect ledger | 2 | Next kickoff (docs only) | Small |
| R3 | Effort and cost record | 1 | Next kickoff (docs only) | Small, per milestone |
| R4 | Headless playtest harness | 4 | M13 | Medium |
| R5 | Pinned-test failure log | 3 | M9 / M9.5 | Small |
| R6 | Playtest protocol | 4, 5 | M10 (first phone playtest) | Small |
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

## R5 Pinned-test failure log

During refactor milestones (M9, M9.5, and any later), every failure of GOLDEN, the call trace or a parity test during development is noted in `decisions.md`: which test, what change triggered it, real regression or expected re-pin, and how it was fixed. It's cheap and impossible to reconstruct later.

## R6 Playtest protocol

Every owner playtest (and the M30 cold playtests) records: build commit, device, duration, a fixed 5-question form (felt difficulty 1–7, readability of fire, of animals, what confused you, moment you'd remember), and free notes. Cold playtesters sign a consent note before any data is kept.

## R7 Fidelity judgment record

Before the owner reviews a visual change, the engineer or art director records a fidelity self-assessment against a fixed rubric (form, material, light, motion, readability; 1–5 each). The owner's verdict is recorded next to it.

## R8 Kickoff conflict record

The Architect's kickoff conflict list (owner rule, 2026-12-23) is kept as a numbered table in `architecture.md`, with how each was resolved. On a light-record milestone (from M9.7) the same table is in the README's Kickoff checks.
