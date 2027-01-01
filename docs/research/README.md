# Research lane

[← Docs](../README.md) · [Game design](../GAME_DESIGN.md) · **Owner:** Principal Researcher. **Status:** active (owner, 2026-12-26). Rules and role preambles: [AGENTS.md § Research lane](../../AGENTS.md#research-lane).

Ember Run is a calm browser game built by a team of AI agents directed by one owner (D9). That makes it two research objects at once:

1. **A game** with a readable wildfire model, a hazard director, procedural nature, and a seeded, deterministic simulation that an autopilot can play.
2. **A process**: a fully documented record of a human directing an AI engineering team on a real, long-horizon project. Through the M8 merge (`5066904`, 2026-12-19 to 2026-12-26): 161 commits, 19 milestone folders, 14 QA reports, about 37k production lines with 99 unit-test files and 20 E2E specs. Decision counts come from the extracted dataset ([research/data/](../../research/data/README.md)).

The research lane turns both into papers without slowing the game, and gives the portfolio case study (MARKETING.md) evidence that holds up to scrutiny.

## Files

| File | What it is |
| --- | --- |
| [audit.md](audit.md) | Ember Run assessed as a research instrument: what's strong, what's missing |
| [landscape.md](landscape.md) | Research threads this project touches; what can be used and what can't |
| [papers.md](papers.md) | The eight papers, their gates, data and venues; 1–4 committed |
| [papers/](papers/) | Living drafts of papers 1–4 |
| [codebook.md](codebook.md) | The coding scheme for decisions and defects, committed before any coding; v1.2 after the pilot, v1.4 for the full pass, v1.5 (M13) answering the full pass's 39 gaps |
| [v1.5-recode-plan.md](v1.5-recode-plan.md) | The v1.5 recode: scope (decision 18, final after the Architect's RD20 rulings), 18 batches with seeds, coders, outputs, how to run a batch, and the mechanical owner `duplicate` re-pointing |
| [full-pass.md](full-pass.md) | The full coding pass on codebook v1.4 (M9.8): every unit, κ per dimension and batch before adjudication, blind third-model adjudication, gaps for v1.5 |
| [pilot.md](pilot.md) | The 30-unit codebook pilot: agreement before adjudication, the disagreements, the rules they produced, and the adjudication bias |
| [instrumentation.md](instrumentation.md) | Research requests R1–R8, considered at each milestone's kickoff |
| [decisions.md](decisions.md) | Research decisions and their log |
| [../../research/](../../research/README.md) | Extraction tools and coded data |

## How the lane runs

- **Travels with every milestone (owner, 2026-12-27; RD14).** Research prerequisites are checked at kickoff, and a research closeout (extract, code with both coders, the research work the ROADMAP row names, paper data status) lands on the milestone's own branch and pull request before it's ticked ✅ ([AGENTS.md](../../AGENTS.md#research-lane)). It still edits only `docs/research/` and `research/`, and its findings advise, never overrule, a game decision.
- **Asks through the Architect.** From M9, each kickoff's `architecture.md` (a light record, from M9.7: the README's Kickoff checks) has a Research requests table; accepted requests are built by the game lane.
- **Argues in writing.** Disagreements about a request are recorded as numbered threads in the milestone's `decisions.md`.
- **Codes, never edits, the record.** Milestone docs are frozen; research extracts and codes them into `research/data/`.
- **Two coders.** The Principal Researcher codes first; both run as subagents on fixed, recorded models from different families (coder 1 `claude-opus-5.6`, research coder `gpt-6.1-sol`; RD14), and the research coder codes blind; agreement is reported.
- **Transcripts stay out of the repo.** The owner redacts agent session transcripts; they're kept outside the repo, in a folder the owner chooses, and papers quote short excerpts only.
- **The researcher is part of the system it studies.** Every process paper says so.
