# Papers

[← Research lane](README.md) · Principal Researcher. Papers come out when their data exists, gated on game milestones; each milestone's research closeout keeps their data current (RD14).

## Commitment

**Committed (owner, 2026-12-26): 1–4. Stretch or with collaborators: 5–8.** Each paper is published as a preprint and then at a venue when its gate's data is ready (RD9). Living drafts: [papers/](papers/).

Papers 1, 2 and 3 can start from the existing record (M1–M8) after the backfill coding pass. Paper 4 needs the autopilot batch harness, which fits M13 (difficulty curve).

## The eight papers

| # | Working title | Research question | Data and method | Gate | Venue | Commitment |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | **What the human did: directing an AI engineering team through a 30-milestone game** | What does the human actually contribute when an agent team builds a real product? Which decisions stay with the owner (taste, scope, rules), and how does that change over time? | Mixed methods: every decision coded by origin, kind and outcome ([R1](instrumentation.md#r1-decision-provenance-schema)); owner rules as interventions; curated transcripts; autoethnographic reflection. Second coder | Backfill now; final at M30 | CSCW; CHI; ICSE SEIS | Committed |
| **2** | **Where defects get caught in an agent pipeline** | Which stage (engineer self-check, unit tests, QA, code review, CI, owner playtest) catches which kinds of defects, and what escapes to the owner? | Defect ledger ([R2](instrumentation.md#r2-defect-ledger)), backfilled from QA reports, READMEs and commits | M15 (enough milestones; was M12, re-pointed by the owner 2026-12-30 when M10–M12 moved after M24.1, [D21](../design/decisions.md)) | MSR; FSE industry track | Committed |
| **3** | **Pinned tests as guardrails for agent-driven refactoring** | Do golden, trace and parity tests let agents restructure a large codebase without behaviour change? What did the pinned tests catch that other tests missed? | M6, M7 and M9.5 refactors; log of every pinned-test failure during them with cause ([R5](instrumentation.md#r5-pinned-test-failure-log)); line and module metrics before and after | M9.5 | ICSE SEIP; ICSME | Committed |
| **4** | **Automated playtesting of a hazard director** | Does the fire director keep pressure in the intended band across seeds, biomes and skill levels, and do simulated difficulty curves match the owner's and players' felt difficulty? | Autopilot personas (cautious, greedy, fast) over thousands of seeded headless runs ([R4](instrumentation.md#r4-headless-playtest-harness)); compare with structured playtests ([R6](instrumentation.md#r6-playtest-protocol)) | M13 (curve), re-run at M20 (biomes and weather) | FDG; IEEE CoG; AIIDE | Committed |
| 5 | **A calm wildfire game: does reading the fire teach real fire behaviour?** | Do players come away understanding wind, slope, fuel moisture, crown fire and backburning in the right direction, and does the hopeful tone affect engagement? | Pre/post concept check with consented players; the fire model checked qualitatively against references | M30 (cold playtesters) | CHI PLAY; Games for Change; FDG | Stretch: needs a collaborator and ethics path |
| 6 | **Taste in the loop: can agents judge visual fidelity?** | How often did agents call a visual "done" that the owner then rejected, and on which dimensions? Can a rubric close the gap? | Agent fidelity self-assessments recorded before owner review ([R7](instrumentation.md#r7-fidelity-judgment-record)); fidelity-audit history (M4.5–M4.96) | M16 (authored content) | CHI late-breaking work; FDG | Stretch |
| 7 | **Specs as shared memory for agent teams** | Does keeping specs current (the 2026-12-23 owner rule) reduce rework? How many conflicts does the kickoff check catch? | Kickoff conflict lists, spec edits per milestone, rework commits ([R8](instrumentation.md#r8-kickoff-conflict-record)) | M20 | AIware; FSE ideas track | Stretch |
| 8 | **The minimal kernel of a gather–carry–deliver hazard runner** | What is the smallest set of seams that expresses this genre, and does a second game built only on it prove them? | M9.5 kernel and the forager proof game | M9.5 | FDG short paper | Stretch |

## Rules

- **Every paper keeps a living draft** in [papers/](papers/): question, hypotheses, related work, method, data status, figures needed, threats.
- **Pre-register coding schemes and hypotheses** before analyzing the data that tests them (papers 1, 2 and 4 especially).
- **Scope claims:** one owner, one project, one agent stack. Descriptive, not causal.
- **Paper 1 and the portfolio case study share data, not text.** MARKETING.md's evidence table is built from the same coded record; the paper is the rigorous version.
