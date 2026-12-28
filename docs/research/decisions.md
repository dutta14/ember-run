# Research decisions

[← Research lane](README.md)

## Decisions

| ID | Question | Decision |
| --- | --- | --- |
| RD1 | Does Ember Run get a research lane? | **Decided (owner, 2026-12-26):** yes, alongside the game and asset lanes, never blocking them. Activated in [AGENTS.md](../../AGENTS.md#research-lane) |
| RD2 | Where does research work happen? | **Decided (owner, 2026-12-26):** in the main `ember-run` folder, no separate worktree or branch. Research commits touch only `docs/research/` and `research/`. (The lane was first drafted in a separate worktree, `../ember-run-research`; it was fast-forwarded into local `main` and removed.) |
| RD3 | Which papers are committed? | **Decided (owner, 2026-12-26):** 1–4; 5–8 stretch ([papers](papers.md)) |
| RD4 | How are research needs built into the game? | **Decided (owner, 2026-12-26):** as requests R1–R8, considered in a Research requests table at each kickoff from M9 ([instrumentation](instrumentation.md)) |
| RD5 | May agent session transcripts be used? | **Decided (owner, 2026-12-26):** yes. The owner redacts them first; they're kept outside the repo; papers quote short excerpts only |
| RD6 | Who second-codes decisions and defects? | **Decided (owner, 2026-12-26):** a research coder persona on one fixed model, coding blind. No human second coder. **Threat:** agreement between a researcher agent and a coder agent may be inflated if both share a model's biases. **Mitigation:** the two coders run on different models where possible; agreement is reported per dimension with examples of disagreements; the limitation is stated in papers 1 and 2 |
| RD7 | Player studies? | **Decided (owner, 2026-12-26):** owner playtests (fixed protocol, R6) and autopilot runs only for now; look for a university collaborator before M30's cold playtests |
| RD8 | Authorship and naming the AI | **Decided (owner, 2026-12-26):** the owner is sole author; the AI agents are acknowledged; methods name the models; milestone READMEs record models used from now on |
| RD9 | Timing | **Decided (owner, 2026-12-26):** living drafts from today; each paper is published (preprint, then venue) when its gate's data is ready |
| RD10 | Public or private | **Decided (owner, 2026-12-26):** drafts and coded data are public in the repo; transcripts and playtest notes never are |
| RD11 | Who codes first? | **Decided (Principal Researcher, 2026-12-26):** the Principal Researcher, not the owner, because most decisions being coded are the owner's |
| RD12 | Does re-extraction redraw the pilot? | **Decided (Principal Researcher, 2026-12-27):** no. The pilot sample is drawn once (seed 20261226, from the M1–M8 pool of 565 units) and frozen; `extract-decisions.mjs` keeps an existing `pilot-sample.json` and fails if any of its ids stop resolving. Redrawing from a pool that grows every milestone would silently swap the sample between coders or passes |
| RD13 | Do milestone `decisions.md` rows alone measure what the owner decided? | **Decided (owner, 2026-12-27):** no. Only 59 of 673 rows (9%) name the owner, while the owner's decisions are mostly recorded elsewhere and reach further. Add a second pool of owner-level units from five sources (design decisions, owner log entries, kickoff questions the owner resolved, dated owner rules, owner-requested ROADMAP rows; `extract-owner-decisions.mjs`, mechanical match rules recorded per unit) and an A6 level dimension (direction, rule, plan, local) in codebook v1.3. Shares are reported per pool and per level. Raised by the owner: "I have taken so many decisions here" |
| RD14 | Does research run on its own clock, or with each milestone? | **Decided (owner, 2026-12-27):** with each milestone. The lane fell five milestones behind on its own clock (dataset at M8, pilot uncoded, R6 nearly late for M9.9). Research prerequisites are checked at kickoff; a research closeout (extract, code both pools and R2 rows, the ROADMAP row's research work, paper data status) lands on the milestone's branch and pull request before ✅. Supersedes RD1's "never blocking them". Both coders run on fixed models from different families: coder 1 `claude-opus-5.6`, research coder `gpt-6.1-sol` (closes the RD6 gap from the pilot, whose coder 1 model wasn't recorded). The catch-up branch became M9.6's research closeout. Raised by the owner: "both workstreams should go hand-in-hand" |
| RD15 | How is the A6 and owner-unit pilot drawn? | **Decided (Principal Researcher, 2026-12-27):** 15 milestone units by simple random sampling (excluding the v1.1 pilot) and 15 owner-level units **stratified by source**, proportional with at least one each (6 kickoff questions, 5 log entries, 2 owner rules, 1 design decision, 1 ROADMAP row); seed 20261227, frozen (`draw-a6-pilot.mjs`, `pilot-a6-sample.json`). **Disclosed:** a first, unstratified draw was seen and discarded before any coding: it held 12 kickoff questions and no design decision or log entry (a 0.15% outcome for an unbiased sampler, checked over 2,000 seeds), so it couldn't test the codebook on every source. The rule changed, not the seed; no label existed for either draw |
| RD16 | Is codebook v1.3 ready for the full pass? | **Decided (Principal Researcher, 2026-12-27):** no; v1.4 first. The A6, owner-unit and Part B pilot found A6 level (κ 0.53), multi (0.55), B3 severity (0.37) and B4 escaped (0.05) below target, each traced to a missing rule that both coders named; rules R-k to R-r and B-a to B-e answer them. A second pilot isn't run: each rule settles a disagreement whose two readings are both recorded, and the full pass reports κ per dimension again, before adjudication ([pilot report](pilot.md#a6-owner-unit-and-part-b-pilot-v13)) |
| RD17 | How is the full pass run? | **Decided (Principal Researcher, 2026-12-27, before any unit is coded; M9.8 decision 5):** every unit on codebook v1.4, pilot units included (they were coded on v1.1 and v1.3): 838 decision units (682 milestone units, 156 live owner-level units; 2 retired excluded) in 17 batches of 50 or fewer in the raw files' order (milestone pool, then owner pool), and all 40 R2 rows as one Part B batch, extracted at `e0f906e`. Both pinned coders code every batch blind, as subagents; each writes its labels to its own file and reports only counts, so the orchestrator's context never carries one coder's labels into another's prompt. κ per dimension per batch and pooled, before adjudication. Adjudication by the orchestrator, every disagreement logged; papers report both pre- and post-adjudication results, and how often the final code matched each coder |

## Open questions

None.

## Decision log

| Date | Change | Source |
| --- | --- | --- |
| 2026-12-25 | Research lane drafted: audit, landscape, eight papers, instrumentation requests | Owner: "become the Principal Researcher in the ember-run project, and do the same activity" |
| 2026-12-25 | No research milestone started; context only | Owner |
| 2026-12-26 | Lane activated; RD1–RD11; branch rebased on `main` after the M8 merge; AGENTS.md, docs/README.md and the design decision log updated | Owner: "bring it in, activate the agent, and start compiling the research papers" |
| 2026-12-26 | Lane fast-forwarded into local `main`; separate worktree removed; research now works in the one `ember-run` folder (RD2) | Owner: "we'll try to work on this one folder" |
| 2026-12-27 | Catch-up: dataset re-extracted through M9.6 (673 units, 20 milestones; pilot frozen, RD12); R6 re-pointed to M9.9 and R4 to M9.95; paper data status refreshed; pilot coded by both coders and κ reported | Owner: "is the research tracking running in parallel wherever it needs to?" |
| 2026-12-27 | RD13: owner-level pool (152 units) and A6 level, codebook v1.3 | Owner: "what does it mean nearly every decision is agent? I have taken so many decisions here.." |
| 2026-12-27 | RD14: research closeout joins every milestone's definition of done; coder models fixed; catch-up folded into PR #16 as M9.6's closeout | Owner: "This should be a part of the coding process, both workstreams should go hand-in-hand" |
| 2026-12-27 | RD15: A6 pilot drawn (stratified owner pool, first draw disclosed); E6 pre-registered; defect extractor (25 R2 rows, M9–M9.6) | M9.7 research closeout |
| 2026-12-27 | RD16: A6, owner-unit and Part B pilot coded by both pinned coders; κ before adjudication; codebook v1.4 | M9.7 research closeout |
| 2026-12-27 | R6 re-pointed from M9.9 to M15.5: the owner moved the outside playtest to after the first-minute onboarding; the protocol is piloted on the owner's own sessions (M10 onward) first | Owner: "wouldn't M9.9 make more sense after M15?" |
| 2026-12-27 | RD17: full-pass procedure fixed before coding (838 decision units in 17 batches, 40 defects in one) | M9.8 kickoff (decision 5) |
