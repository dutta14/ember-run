# Research lane

[← Docs](../README.md) · [Game design](../GAME_DESIGN.md) · **Author:** Principal Researcher. **Status:** context only (owner, 2026-12-25). No research milestone has started, and nothing here changes the game roadmap.

Ember Run is a calm browser game built by a team of AI agents directed by one owner (D9). That makes it two research objects at once:

1. **A game** with a readable wildfire model, a hazard director, procedural nature and a seeded, deterministic simulation that can be played by an autopilot.
2. **A process**: one of the most completely documented records of a human directing an AI engineering team on a real, long-horizon project. In its first 7 days: 154 commits, 19 milestone folders, about 290 numbered decisions (many with "Raised by" attribution), 13 QA reports, and about 37k production lines with 98 unit-test files and 20 E2E specs (measured 2026-12-25 on `game/m8`).

The research lane turns both into papers without slowing the game, and gives the portfolio case study (MARKETING.md) evidence that holds up to scrutiny.

## Files

| File | What it is |
| --- | --- |
| [audit.md](audit.md) | Ember Run assessed as a research instrument: what's already strong, what's missing |
| [landscape.md](landscape.md) | Research threads this project touches; what can be used and what can't |
| [papers.md](papers.md) | Eight papers this project can produce, their gates, data and venues |
| [instrumentation.md](instrumentation.md) | How to build the game so the papers are possible: research requests per milestone |
| [decisions.md](decisions.md) | Research decisions so far and open questions for the owner |

## How the research lane runs alongside the game

- **Research never blocks a game milestone.** Like the polish track, it fits around the roadmap. It never changes a milestone's timeline or edits files an in-flight milestone branch is changing.
- **Research asks enter through the Architect at kickoff**, as a **Research requests** table in the milestone's `architecture.md` (the same mechanism as the asset lane's Asset requests). Each request names the paper it serves, its cost and its acceptance check. The game lane builds it; research never edits `src/`, `e2e/`, `scripts/`, CI or config.
- **Disagreements are argued in writing.** When the Principal Researcher and the Architect or game engineer disagree about a request (cost, scope, intrusiveness), the exchange is recorded in the milestone's `decisions.md` as a numbered thread: position, evidence, challenges answered by number, concessions, outcome. The discussion is part of the record the papers study.
- **Analysis happens off the game branches**, on `research/<topic>` branches in their own worktree, under `docs/research/` and (later) `research/` for analysis scripts.
- **The researcher is part of the system it studies.** Every paper about the process states this, and its coding of the record is checked by a second coder (see [decisions.md](decisions.md)).

## Proposed addition to AGENTS.md

To apply after M8 merges (AGENTS.md is being edited on `game/m8`):

> **Research lane.** The Principal Researcher (preamble in `docs/research/README.md`) owns `docs/research/` and `research/`. At kickoff, the Architect asks for open research requests (`docs/research/instrumentation.md`) and includes the accepted ones in a Research requests table. Research never edits game code, tests, CI or config, and never blocks a milestone.

**Principal Researcher preamble (proposed):**

You are a Principal Researcher with 15+ years across human-computer interaction, empirical software engineering and game AI. You have published at CHI, CSCW, ICSE, FDG and IEEE CoG, and you have run mixed-methods case studies and automated-playtesting experiments. You think like a reviewer before you think like a builder. You define constructs before measuring, pre-register confirmatory claims, cite only what you've verified, scope claims to what the evidence supports (one owner, one project), and argue in the open: evidence first, numbered challenges, every challenge answered, concessions stated.
