# Full coding pass (codebook v1.4)

[← Research](README.md) · Run 2026-12-27 as M9.8's research work ([RD17](decisions.md), [RD18](decisions.md)). Data: `research/data/*.v1.4-full.jsonl` ([data README](../../research/data/README.md)).

## Units

| Pool | Units | Batches |
| --- | --- | --- |
| Milestone decisions (`decisions.raw.jsonl`, M1–M9.7) | 682 | A01–A14 (A14 shared) |
| Owner-level decisions (`owner-decisions.raw.jsonl`, live units; 2 retired excluded) | 156 | A14–A17 |
| R2 defect rows (`defects.raw.jsonl`, M9–M9.7) | 40 | B01 |

Extracted at `e0f906e`. Pilot units are included and recoded: they were coded on v1.1 and v1.3.

## Coders

Coder 1 (Principal Researcher's coding) on `claude-opus-5.6`; the research coder on `gpt-6.1-sol`. Each batch ran as its own subagent session, blind: each read only the codebook, its packet and the allowed context, and wrote its labels to its own file, reporting only counts, so neither coder's labels entered the other's prompt (RD17). 36 sessions.

## Agreement before adjudication

Cohen's κ, decision units (n = 838):

| Dimension | κ | Observed agreement | Pilot κ (v1.3) | Verdict |
| --- | --- | --- | --- | --- |
| A1 origin | 0.94 | 0.95 | 0.96 | met |
| A2 trigger | 0.86 | 0.89 | 0.86 | met |
| A3 kind | 0.86 | 0.89 | 0.83 | met |
| A4 authority | 0.92 | 0.97 | 0.77 | met |
| A6 level | 0.79 | 0.91 | 0.53 | met (R-k…R-n worked) |
| multi | 0.68 | 0.91 | 0.55 | met |
| **supersedes** | **0.52** | 0.82 | 0.78 | **unreliable**: report, don't rely on it |

Per batch (origin, trigger, kind, authority, level, multi, supersedes):

| Batch | κ |
| --- | --- |
| A01 | 0.97 0.79 0.92 0.74 0.86 0.91 0.55 |
| A02 | 0.84 0.84 0.88 0.79 1.00 0.67 0.21 |
| A03 | 0.97 0.82 0.86 0.51 0.75 0.91 0.51 |
| A04 | 0.94 0.63 0.91 1.00 0.48 0.41 0.79 |
| A05 | 0.70 0.72 0.89 0.49 0.38 0.65 0.25 |
| A06 | 0.93 0.92 0.69 1.00 0.47 0.55 0.21 |
| A07 | 0.77 0.69 0.81 1.00 1.00 0.86 0.34 |
| A08 | 0.92 0.61 0.87 0.81 1.00 -0.03 0.76 |
| A09 | 1.00 1.00 0.87 1.00 0.79 -0.04 0.54 |
| A10 | 0.97 0.90 0.81 1.00 0.75 0.56 0.19 |
| A11 | 1.00 0.97 0.82 1.00 0.59 0.83 0.56 |
| A12 | 0.93 0.91 0.91 0.94 0.80 0.59 0.16 |
| A13 | 0.97 0.77 0.82 0.94 0.72 0.91 0.95 |
| A14 | 0.97 0.87 0.78 0.80 0.70 0.68 0.82 |
| A15 | 0.88 0.88 0.85 0.64 0.62 0.55 0.64 |
| A16 | 1.00 0.00 0.70 0.90 0.73 0.62 0.52 |
| A17 | 0.93 0.94 0.84 1.00 0.88 0.54 0.37 |

Batches of about 50 swing widely when one code dominates (A16 trigger 0.00 and A08–A09 multi near 0 are prevalence effects: observed agreement there is 0.9 or more); the pooled κ is the figure to cite.

Defect units (n = 40): found by 1.00, area 1.00, severity 1.00, escaped 0.87, fixed 1.00 (pilot: 1.0, 0.74, 0.37, 0.05, 1.0). B-a to B-e fixed the two broken dimensions. Severity at 1.00 likely means B-b now maps the ledger's own severity word almost mechanically, so it measures the ledger's grading, not an independent judgment; papers should say so.

**Abstentions:** 9 origin codes (coder 1: 3; coder 2: 6), all for units the research lane raised; A1 has no `researcher` code. Three units (`m9#9`, `m9.5#8`, `m9.6#9`) were abstained by both, so their final origin stays `abstain` until v1.5.

## Adjudication

416 units disagreed on at least one dimension (581 dimension-level disagreements: 577 decision, 4 defect). Adjudicated by a third model, `gemini-4-neon`, in 6 sessions, **blind to coder identity**: each disagreement showed the two codes as X and Y in an order randomised per unit (seed 20261228), with each side's evidence ([RD18](decisions.md)).

| Final code matched | Count | Share |
| --- | --- | --- |
| Coder 1 | 297 | 51% |
| Coder 2 | 284 | 49% |
| Neither | 0 | 0% |

The skew of both pilots (adjudicator matched coder 1 in 22 of 25 and 59 of 69) is gone. By dimension, the final code went more often to coder 1 on trigger (63–27), kind (53–37), authority (21–5) and origin (26–12), and to coder 2 on level (24–48), supersedes (63–92), multi (36–42) and duplicate (8–20). Every decision is in `adjudication-log.v1.4-full.jsonl` with the adjudicator's reason.

## Gaps for codebook v1.5

Named independently by both coders and the adjudicator; not applied during the pass (v1.4 was fixed by RD17):

1. **`supersedes`** (κ 0.52): whether departing from a spec value, changing a number, replacing unrecorded code, fixing a first-pass bug or moving work between work packages counts, when no earlier recorded decision is cited. Every adjudication session named it.
2. **A1 `researcher` origin**: the R1 vocabulary has it; the codebook doesn't.
3. **Joint attributions** (`engineer+architect`, `Art director, owner`): which role is origin, and what authority is.
4. **`duplicate` tie-break** when three or more units record one decision (kickoff K and Q rows plus a `decisions.md` row).
5. **A3 homes** for measurement-only rows, accepted budget misses, developer-facing messages and debug tooling.
6. **A6** for asset-contract terms no check enforces (`rule` or `local`), and whether a `multi` unit's level follows its primary or widest decision.
7. **Part B:** a `duplicate` field was missing from the task schema (coder 1 omitted it, coder 2 coded it; the adjudicated file carries coder 2's single-coded value), parallel QA and code review on light records, and defects masked by an earlier CI failure.

**Seen again at M9.95's closeout** (coders and adjudicator): 3 ("Engineer (open point 1), architect"), 4 (six same-day owner units recording one decision), 5 (bot and research-policy decisions), the Part B area for agent and research tooling (4 of 6 rows abstained), and two new ones: 8. an owner attribution that covers only a later amendment of a row, not its primary decision (A1, A2, A4); 9. `supersedes` for branch-scoped waivers, named exceptions to a guard, and enforcement updates that bring old gates in line with an earlier superseding decision.

**Seen again at M9.96's closeout:** 1 (`supersedes` for rebuilding built behaviour, renumbering later milestones, or an implied reversal such as "was frozen as byte-identical"), 3 (`architect + owner`; coder 2 abstained on origin twice), 4, 6 (a unit mixing a feature, its new milestone and a standing guard) and 8, and two new ones: 10. A6 for a milestone-scoped process or record choice (light vs full record for one milestone: `local` or `plan`); 11. A3 `architecture` vs `scope` for an owner-created refactor milestone.

**Seen again at M9.97's closeout:** 3 (`architect + owner`, `owner + engineer`), 6 (the Part B duplicate field) and the Part B area gap, now for config, registry and cross-cutting live-tuning defects (4 of 9 rows split the coders), and four new ones: 12. A3 for guard tests (`testing`, `process` or `architecture`); 13. A3 for accepting a measured cost (bundle growth) rather than avoiding it; 14. B3/B-a for defects that affect only a future internal tool (the studio) and `escaped` for a review row restating a QA find; 15. A2 `spec` or `build` for classifying concrete items under a general spec rule during implementation.

**Seen again at S0's closeout:** 14 (now for B3 severity: no scale for internal-tool and accessibility defects; one coder abstained on 12 of 16 rows), 6 (duplicate) and 3 (joint authority), and five new ones: 16. A5 `duplicate` tie-break for a same-day pair (which unit carries the id); 17. A2 trigger for a process rule prompted by reflecting on wasted work, not an incident; 18. A5 `supersedes` when a decision reverses an unwritten practice; 19. A4 for a permission only the owner can grant, recorded under an agent's name; 20. R-n's reach: whether the owner approving a whole deliverable confirms the provisional answers inside it. Studio rows are read from `docs/studio-milestones/` from S0 (extractors' `milestoneDirs`).

**Seen again at S1's closeout:** 14 (B3 severity for internal-tool and security defects nobody meets in normal play) and the Part B area gap, now for local authoring-tool servers and file writers (4 rows keep area `abstain`), and three new ones: 21. A3 has no kind for security or accessibility; 22. B-a for defects an engineer finds in the fix pass, after QA and review; 23. R-l's reach: whether a test that guards future values makes a decision a `rule`.

**Seen again at S1.1's closeout:** 14 (B3 severity for defects in a never-shipped tool: does the studio's user count as the player?), and two new ones: 24. B1 for defects caught by an automated check the engineer wrote and ran during the build, `unit-test` or `engineer-self` (it drove 15 of 27 disputed codes); 25. B5 for a defect fixed on the studio side while its game-side cause is deferred. Both coders also noted that B-e defines a Part B `duplicate` flag that the coding task's output schema omits.

**Seen again at M9.975's closeout:** 25 (B5: one coder abstained on `fixed` for a defect worked around in the studio while its game cause was deferred) and 14 (B-b severity for tool defects). Two new gaps: 26. A3's line between `product` and `design` for player-facing recovery flows (error screens, settings migration), which drove 8 of 21 disputed codes; 27. the same R2 rows listed in both a milestone's README ledger and its `qa-report.md` are extracted twice, and Part B's output has no `duplicate` field to mark them.

**Seen again at M9.98's closeout:** 6 (`duplicate` tie-break, now between a milestone row, a decision-log entry and a retired predecessor unit), 3 (joint attribution, "owner, engineer") and 27 (QA rows extracted from both the README ledger and `qa-report.md`). Four new gaps: 28. A1 has no origin code for the physics consultant, so both coders abstained on its 4 decisions; 29. A3 has no kind for performance work (a cost-cut pass trading visual detail for frame time); 30. R-l's reach for a single-file or single-constant exemption from an existing guard (`rule` or `local`); 31. B1 and B3 for owner rejections at a preview of uncommitted work: which stage found them, and whether a purely visual failure the owner blocks on is `cosmetic`. `multi` was the weakest dimension (κ 0.55), mostly on owner messages that both decided and ordered work.

**Seen again at M9.982's closeout:** 3 (joint attribution, now "asset lane, engineer") and 31 (B1 stage for a look defect found before an owner preview, here by the architect). Three new gaps: 32. B1 has no `found_by` for the asset agent (A1 has `asset-agent`), nor for defects found while integrating two lanes' work; 33. B4 has no `escaped` mapping for defects found at an integration stage or in the architect's pre-preview check, which drove coder 2's 4 abstentions; 34. A3 doesn't separate deleting code from cutting scope, and has no home for a budget exception. `level` was the weakest decision dimension (κ 0.62).

**Seen again at M9.985's closeout:** 34 (A3's home for a budget exception) and 31 (B1 stage for the architect's pre-preview look check). Three new gaps: 35. B3 doesn't say whether a visible motion or pose glitch (a 119° leg flip, a thigh poking through the body) is `cosmetic` or `major`, which drove most of the severity disputes (κ 0.52); 36. Part B has no code for a ledger row the milestone keeps as "not a defect" (QA's fixture observation); 37. B-a for a defect caught by an engineer's new test after the owner's preview and after earlier unit tests ran (`escaped` `none` or `unit`), and for CI failures with no recorded rerun. R-n also covers only kickoff answers, not provisional defaults the owner approves in bulk at a preview.

**Seen again at M9.99's closeout:** 34 (A3's home for accepting a performance overage), 35 (B3 for visible motion glitches: severity κ 0.48), 36 (ledger rows kept as an observation, not a defect) and 37 (R-n for defaults the owner approves in bulk at a preview; B-b for a deterministic spec failure that is red only until fixed). Two new gaps: 38. B1 has no `found_by` for a defect the Architect finds mid-milestone outside an image review (row 5, the rock exit that couldn't fit criterion 20's time; both coders abstained, so it stays `abstain`); 39. A1 has no rule, parallel to R-j, for a row whose `Raised by` says `engineer` while its text names the CI run that prompted it.

v1.5 applies these and recodes only the affected dimension (supersedes for every unit; origin for the abstained units), as a later milestone's research work.

**Answered in [codebook v1.5](codebook.md#v15-gap-dispositions)** (M13, 2026-12-31, RD19): one line per gap, with the rule or code added or why a gap is declined. The recode ([plan](v1.5-recode-plan.md)) covers M13 decision 18's scope: `supersedes` for 1,315 units (not 1,285) in 14 batches, and the 19 abstained codes. v1.5 also makes some existing codes wrong outside that scope (Part B `duplicate` and the new `defect` flag for all 209 rows, 8 found_by and escaped codes, owner `duplicate` pointers); the Architect accepted those recodes ([RD20](decisions.md), [rulings](v1.5-recode-plan.md#architect-rulings-rd20)): Part B `duplicate` and `defect` in RD1–RD3, the 8 singles in RB1, and owner pointers re-pointed by script; A2–A4 and A6 stay v1.4-coded. **Recoded 2026-12-31:** `supersedes` κ 0.78 (from 0.52), Part B `duplicate` 0.95 and `defect` 1.00; 185 defects after duplicates ([results](v1.5-recode-plan.md#results-2026-12-31)). New gaps continue at 40 ([gaps for v1.6](v1.5-recode-plan.md#gaps-for-codebook-v16)).

**Seen again at M13's closeout** (the first on v1.5): no gap v1.5 answered (1–39) was named again. v1.6 gaps continue at 48–54 in the [recode plan](v1.5-recode-plan.md#gaps-for-codebook-v16).
