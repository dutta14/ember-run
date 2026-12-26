# Ember Run as a research instrument: audit

[← Research lane](README.md) · Principal Researcher, 2026-12-25; numbers refreshed 2026-12-26 against `main` at `5066904` (M8 merged).

**Verdict:** the project already has two rare research assets: a deterministic, seeded simulation with an autopilot, and an unusually complete record of how an AI team was directed. Neither is research-ready yet. The record's formats vary, attribution isn't consistent, cost and time aren't tracked, and playtests are informal. Each gap is cheap to close going forward and only moderately expensive to backfill.

## What's already strong

| Asset | Where | Why it matters for research |
| --- | --- | --- |
| **Decision records with reasoning** | `docs/milestones/*/decisions.md` (decision counts in the [extracted dataset](../../research/data/README.md)); `docs/design/decisions.md` (D1–D12 + log) | Primary data on how decisions get made in a human–agent team: options considered, why, and often who raised it |
| **Fixed role pipeline** | AGENTS.md; the global team pipeline (Architect → PM → Designer → Copywriter → Engineer → QA → Code Review → fix) | A stable "treatment" across milestones, comparable to role-play multi-agent systems studied on toy tasks |
| **QA reports mapping criteria to tests** | 14 `qa-report.md` files | Where defects were found and by whom |
| **Owner rules with dates and quotes** | AGENTS.md, docs/README.md ("owner rule, 2026-12-2x") | Each rule is an observable human intervention in the process |
| **Deterministic, seeded sim + autopilot** | `src/sim` (pure, `deriveRng`), the `window.__ember` autopilot, `fastForward` | Thousands of reproducible headless runs: automated playtesting at no human cost |
| **Pinned behaviour-preserving tests** | GOLDEN (`world.test.ts`), call trace, render and terrain parity, config snapshot (M6, M7; planned for M9.5) | A natural experiment in guarding agent-driven refactors |
| **Typed diagnostics seam** | `__ember.diagnostics()` (M5) | Renderer facts measurable without screenshots |
| **Fidelity audits** | `docs/fidelity-audit.md`, including owner-found findings after M4.93 | Owner vs. agent judgments of visual quality, with dates |
| **Public history** | GitHub repo, CI since M4.92 | A reproducible, citable source for every claim |

## Gaps

| # | Gap | Evidence | Effect on research | Fix |
| --- | --- | --- | --- | --- |
| 1 | **Decision logs use at least four formats** | Tables with "Raised by" (M8, M4.5), tables without it (M4.9), numbered lists in per-engineer sections (M3.7, M4); M4.92 and M4.93 have no decisions file | Decisions can't be counted or compared without manual coding | One schema going forward; one backfill coding pass ([R1](instrumentation.md#r1-decision-provenance-schema)) |
| 2 | **Attribution vocabulary is inconsistent** | "Raised by" values include Owner, Architect, Architecture, Review, Review:, Code review, QA, PM, Engineer and free text | Who-decides-what claims would be unreliable | A fixed vocabulary, and a second coder for the backfill |
| 3 | **No defect ledger** | Bugs live in prose inside QA reports, READMEs and commit messages | "Where are defects caught?" can't be answered | A structured ledger ([R2](instrumentation.md#r2-defect-ledger)) |
| 4 | **No time or cost per milestone** | Nothing records agent wall time, owner time or model usage | No efficiency claims, even descriptive ones | A per-milestone effort record ([R3](instrumentation.md#r3-effort-and-cost-record)) |
| 5 | **Agent transcripts aren't linked to the record** | Agent conversations live, if anywhere, in local Copilot session history; nothing in the repo points to them | Decisions show outcomes, not the deliberation behind them | An owner-curated, redacted transcript archive per milestone (decided: RD5) |
| 6 | **Playtests are informal** | Owner playtest quotes in `presentation.md`; "the fun test failed on visuals" (M1) | Player experience can't be compared across milestones | A fixed playtest protocol ([R6](instrumentation.md#r6-playtest-protocol)) |
| 7 | **The fire model isn't checked against any reference** | `design/systems.md` §3.2 describes rules; no reference comparison | Any claim that the game teaches real fire behaviour is unsupported | A qualitative check against fire-science concepts (paper 5) |
| 8 | **The case study's claims lack metrics** | MARKETING.md plans an evidence table and an essay; nothing is measured yet | The story is persuasive but not evidential | Papers 1–2 provide the numbers |
| 9 | **Self-study bias** | The owner directs the team, judges quality and would co-author; the researcher agent is itself in the pipeline | Reviewers will question objectivity | Autoethnography framing, a pre-registered coding scheme, a second coder |
| 10 | **No player data and no ethics path** | M30 plans 3 cold playtesters on the local network | Human-subjects papers need consent and possibly ethics review | A consent note now; a university collaborator before M30 (RD7) |
