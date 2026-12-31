# Paper 1: What the human did

**Working title:** *What the human did: directing an AI engineering team through a 30-milestone game*
**Target venues:** CSCW; CHI; ICSE SEIS. **Gate:** backfill coding with M9.7–M9.8, then each milestone's research closeout codes its own units (RD14); final analysis at M30. **Status (2026-12-27, M9.7 closeout):** 682 milestone units and 156 owner-level units extracted (2 retired, RD13–RD14). Two pilots done: v1.1 (κ origin 0.77, trigger 0.70, kind 0.86, authority 0.48) and the A6 and owner-unit pilot on pinned coders (origin 0.96, trigger 0.86, kind 0.83, authority 0.77, A6 level 0.53, multi 0.55; [report](../pilot.md#a6-owner-unit-and-part-b-pilot-v13)). E6 pre-registered. Codebook v1.4; full pass with M9.8.

## Question

When one person directs a team of AI agents to build a real product over many milestones, what does the person actually contribute? Which decisions stay with the human, which move to the agents, and how does that division change as the human's rules accumulate?

## Contribution (intended)

1. A coded, public dataset of every recorded decision in a long-horizon, human-directed, multi-agent software project (565 units for M1–M8 so far), with origin, trigger, kind and authority.
2. A descriptive account of the human's role: where owner decisions concentrate, what triggers them, and how they change over time.
3. Evidence on **owner rules as a mechanism**: whether written rules in AGENTS.md and docs/README.md replace repeated interventions.
4. A reflexive account of directing the team, from the owner's own perspective (autoethnography), alongside the coded record.

## Method

- **Data:** two pools. **Milestone decisions:** `research/data/decisions.raw.jsonl` (675 units, M1–M9.6). **Owner-level decisions** (RD13): `research/data/owner-decisions.raw.jsonl` (154 units: 12 design decisions, 52 owner log entries, 63 kickoff questions and conflicts the owner resolved, 17 dated owner rules in AGENTS.md and docs/README.md, 10 owner-requested ROADMAP rows and phase intros). Plus redacted agent session transcripts kept outside the repo (RD5); milestone READMEs.
- **Coding:** [codebook](../codebook.md) Part A (origin, trigger, kind, authority, flags; from v1.3 **A6 level**: direction, rule, plan, local). Primary coder: Principal Researcher; blind second coder: research coder persona (RD6). Pilot of 30, then a full pass.
- **Analysis:** distributions of origin × kind and trigger × kind; owner-origin share by milestone, compared with the dated introduction of each owner rule; qualitative reading of the transcripts for decisions the record attributes to the owner.
- **Pre-registered expectations:** E1–E3 ([codebook](../codebook.md#pre-registered-expectations)).

## Data status

| Source | Status |
| --- | --- |
| Decision units M1–M8 | Extracted: 565 units; 399 with attribution text; 1 kept raw (`cellMismatch`) |
| Decision units M9–M9.6 | Extracted: 110 units (M9 60, M9.5 38, M9.6 12, with M9.6's closeout decisions 11–12), all in the R1 schema with `Raised by`, `Kind` and `Supersedes` |
| Codebook | v1 committed (`fdf4a82`) before any coding; v1.1 (light-record context); v1.2 (pilot rules R-a to R-j) |
| Pilot | 30 units (seed 20261226, frozen: RD12), coded by both coders and adjudicated ([pilot report](../pilot.md)). A1–A3 meet κ ≥ 0.6; A4 0.48 (PABAK 0.91). The adjudicator kept their own code in 22 of 25 disagreements |
| Owner-level decisions | Extracted (RD13): 156 live units (2 retired) from five sources outside `decisions.md`; A6 level added in codebook v1.3 and piloted in M9.7 (v1.4) |
| **Full pass (M9.8)** | **Coded:** all 682 milestone units through M9.7 and 156 owner-level units, both pinned coders, blind, codebook v1.4 ([full-pass report](../full-pass.md)). κ before adjudication: origin 0.94, trigger 0.86, kind 0.86, authority 0.92, level 0.79, multi 0.68, **supersedes 0.52 (unreliable)**. 577 disagreements adjudicated blind by a third model (RD18): 51% matched coder 1, 49% coder 2. Data: `research/data/decisions.*.v1.4-full.jsonl`. 3 units keep origin `abstain` until v1.5 adds `researcher` |
| Milestone closeouts | **M9.8:** 25 new units (`*.v1.4-m9.8.jsonl`). **M9.95:** 36 units (21 milestone, 15 new or changed owner-level, including the re-coded D6 and D14), both pinned coders, blind; κ origin 0.69, trigger 0.79, kind 0.96, authority 0.94, level 0.86, multi 0.48, supersedes 0.65; 37 disputed codes on 24 units adjudicated blind (RD18), 25 matched coder 1 and 12 coder 2. Data: `research/data/*.v1.4-m9.95.jsonl`. 1 unit keeps kind `abstain` (a bot-policy decision; A3 gap for v1.5). **M9.96:** 26 units (11 milestone, 15 new or changed owner-level: D16 to D18, six design-log entries, the Phase 5.7 intro, the M9.96 to M9.99 and M16 rows), both pinned coders, blind; κ origin 0.86, trigger 0.80, kind 0.90, authority 1.00, level 0.68, multi 0.52, supersedes 0.70; 23 disputed codes on 13 units adjudicated blind (RD18), 17 matched coder 1 and 6 coder 2; no `abstain` left. Data: `research/data/*.v1.4-m9.96.jsonl`. **M9.97:** 35 units (34 milestone, the amended M9.97 roadmap row), both pinned coders, blind; κ origin 1.00, trigger 0.85, kind 0.87, authority 1.00, level 0.76, multi 0.64, supersedes 1.00; 13 disputed decision codes adjudicated blind with 7 defect codes (20 in all on 16 units; 12 matched coder 1, 7 coder 2, 1 neither); no `abstain` left. Data: `research/data/*.v1.4-m9.97.jsonl` **S0 (studio row):** 38 units (18 milestone from `docs/studio-milestones/s0/`, 20 new or changed owner-level from the M9.97 follow-up docs PR, which had no closeout of its own), both pinned coders, blind; κ origin 0.91, trigger 0.78, kind 0.86, authority 0.76, level 0.71, multi 0.68, supersedes 0.53; 46 disputed decision codes adjudicated blind with 13 defect codes (59 in all on 41 units; 32 matched coder 1, 27 coder 2); no `abstain` left. Three owner scope cuts in one milestone (decisions 5, 14, 18). Data: `research/data/*.v1.4-s0.jsonl` **S1 (studio row):** 34 milestone units, no owner-level change; both pinned coders, blind; κ origin 0.96, trigger 0.84, kind 0.96, authority 1.00, level 0.69, multi 0.65, supersedes 1.00; 10 disputed decision codes adjudicated blind with 8 defect codes (18 in all on 16 units; 13 matched coder 1, 5 coder 2). The owner gave one instruction and delegated every judgment (decision 3): 33 of 34 units are the Architect's, engineer's or QA's. Data: `research/data/*.v1.4-s1.jsonl` **S1.1:** 19 units (15 milestone, 4 new or changed owner-level from the M9.985 and P12–P15 plan changes), both pinned coders, blind; κ origin 1.00, trigger 0.93, kind 1.00, authority 1.00, level 0.88, supersedes 0.87, multi 0.46. 27 disputed codes on 25 units, decisions and defects together, adjudicated blind (seed 20261241): 25 matched coder 1, 2 coder 2. 5 of 19 units are the owner's: the parent owl as a fifth animal, and the four plan changes from his first session using the studio. The rest are agents'. Data: `research/data/*.v1.4-s1.1.jsonl` **M9.975:** 38 units: 34 milestone, plus 4 new or changed owner-level (D1's retirement note, the two owner rules on docs-only changes and "Fits best with" IDs, and M9.985 gaining P16–P19). Both pinned coders, blind; κ origin 0.96, trigger 0.80, kind 0.74, authority 0.90, level 0.77, multi 1.00, supersedes 1.00. 21 disputed codes on 16 units, decisions and defects together, were adjudicated blind (seed 20261242): 17 matched coder 1, 4 coder 2. The owner had authority over 5 of 38 units, and none came from his kickoff. Two were mid-build interventions: the re-pin approval, when the Architect asked, and the scope cut for the 2D settings migration, unprompted. Two are process rules he set while the work ran. The other 33 are agents': the engineer 17, the Architect 10 (one, the re-pin, under the owner's authority). Data: `research/data/*.v1.4-m9.975.jsonl` **M9.98:** 91 units: 76 milestone, plus 15 new or changed owner-level (D13 and D16 amended, D20 textures, D21's move of the performance phase, the new M9.982 row, and roadmap rows re-pointed by D21). Both pinned coders, blind; κ origin 0.87, trigger 0.77, kind 0.80, authority 0.98, level 0.86, multi 0.55, supersedes 0.75. 77 disputed codes on 52 units, decisions and defects together, were adjudicated blind (seed 20261243): 45 matched coder 1, 32 coder 2. 4 `origin` codes stay `abstain`: the physics consultant's decisions 9–12 have no origin code (v1.5 gap 28). The owner had authority over 29 of 91 units (3 more joint), the most of any milestone so far: 6 from his kickoff ("defaults"), and most of the rest at preview, where he rejected the first outcrop, chose two formations from generated mockups, sent three actual-vs-expected screenshots, and then reshaped the plan around the rock (textures, the performance phase, an authored-rock milestone, no push). Engineer-originated units 42, owner 32. Data: `research/data/*.v1.4-m9.98.jsonl` **M9.982:** 58 milestone units, no new owner-level units (the M9.982 row was coded at M9.98). Both pinned coders, blind; κ origin 1.00, trigger 0.73, kind 0.79, authority 1.00, level 0.62, multi 0.68, supersedes 0.87. 39 disputed codes on 32 units, decisions and defects together, were adjudicated blind (seed 20261244): 19 matched coder 1, 20 coder 2; none left `abstain`. The owner had authority over only 2 of 58 units (run autonomously with no push; the preview approval), the fewest of any game milestone: he chose the authored rock and then judged the result, while the architect took the kickoff defaults and the provisional bundle exception in his absence. First milestone with an asset agent: 8 units originate there, engineer 33, architect 12. Data: `research/data/*.v1.4-m9.982.jsonl` **M9.985 (with M9.982's follow-up):** 50 units: M9.982 decisions 59–72 (the CI fixes and rock rounds 3 and 3.1) and 36 M9.985 decisions; no new owner-level units. Both pinned coders, blind; κ origin 0.97, trigger 0.82, kind 0.80, authority 0.88, level 0.81, multi 0.78, supersedes 0.86. 31 disputed codes on 22 units, decisions and defects together, adjudicated blind (seed 20261245): 20 matched coder 1, 11 coder 2; none left `abstain`. The owner had authority over 5 of 50, among them confirming the bundle exception, ordering the rock fixes and M9.985 onto one branch, and one sign-off of a localhost preview that approved the look, the re-pins, the bundle and the spec defaults together. The architect took the PM's and designer's open questions as defaults while he was away (decisions 9–12); he reviewed them only as a whole at the preview. Data: `research/data/*.v1.4-m9.985.jsonl` |
| Transcripts | Not collected yet; owner to redact |
| M9–M30 | R1 accepted at M9's kickoff; recorded in every decisions.md from M9 |

## Results

*Empty until the coding passes run.*

## Planned figures

1. Origin × kind heat map, all milestones.
2. Owner-origin share by milestone, with owner-rule introduction dates marked.
3. Trigger mix by phase (core game, fidelity passes, architecture milestones).
4. Two or three annotated decision threads, from trigger to outcome, with transcript excerpts.

## Threats to validity

- **Self-study:** the owner is the subject and the author; the researcher agent is part of the pipeline. Mitigations: autoethnography framing, codebook committed before coding, blind second coder, pre-registered expectations.
- **Second coder is an AI (RD6):** agreement between two models may be inflated by shared biases. Use different models where possible; report κ per dimension before adjudication; show disagreements.
- **Survivorship in the record:** only decisions someone wrote down are counted. Transcripts help estimate what's missing.
- **Granularity bias (found 2026-12-27, RD13):** milestone `decisions.md` rows are mostly local choices agents make while building, many per milestone; one owner decision can produce dozens of them, and the owner's decisions are mostly recorded elsewhere. In the 673 rows only 59 (9%) name the owner. Counting rows would understate the owner. Mitigations: the owner-level pool, A6 level, and every share reported per level and per pool, never as one pooled count.
- **Format drift:** M3.7, M4 and M4.9 carry no attribution text; their origin codes rely on context and will be lower-confidence. Report results with and without them.
- **One project, one owner, one agent stack:** descriptive only.

## Related work (verify every entry before citing)

ChatDev (Qian et al., ACL 2024); MetaGPT (Hong et al., ICLR 2024); SWE-bench (Jimenez et al., ICLR 2024); SWE-agent (Yang et al., NeurIPS 2024); Peng et al. 2023; Becker et al. 2025 (METR); Barke, James & Polikarpova, OOPSLA 2023; Nygard 2011 (ADRs); Rapp 2018 (autoethnography in HCI).

## Next steps

1. ~~Run the pilot~~ (done 2026-12-27, [report](../pilot.md)). A6 pilot with M9.7; full pass on v1.3 with M9.8 (both pools), coder 1 on `claude-opus-5.6` and the research coder on `gpt-6.1-sol` (RD14).
2. ~~Extract the owner rules~~ (done as part of the owner-level pool, RD13). Pilot A6 level and the owner-level units (30 units from both pools) before the full pass.
3. Owner: start redacting transcripts for M1–M8, kept outside the repo.
4. ~~Offer R1 at the M9 kickoff~~ (accepted; in use from M9).
