# Paper 2: Where defects get caught

**Working title:** *Where defects get caught in a human-directed AI agent pipeline*
**Target venues:** MSR; FSE industry track. **Gate:** M15 (enough milestones under the R2 ledger; was M12, re-pointed by the owner 2026-12-30 when M10–M12 moved after M24.1, [D21](../../design/decisions.md)). **Status (2026-12-27, M9.7 closeout):** R2 ledger live from M9 (40 defects across M9–M9.7, extracted by `extract-defects.mjs`). Part B pilot on M9–M9.6's 25 rows: found by and fixed κ 1.0, area 0.74, severity 0.37, escaped 0.05, the last two traced to missing rules (B-a, B-b in codebook v1.4; [report](../pilot.md#a6-owner-unit-and-part-b-pilot-v13)). M1–M8 extraction next.

## Question

In a pipeline of engineer, unit tests, QA, code review, CI and owner playtests, which stage catches which kinds of defects, and what gets past every automated and agent stage to reach the owner?

## Contribution (intended)

1. A defect ledger for a real agent-built game: every recorded defect with who found it, where, how severe, and what it escaped.
2. A stage-by-stage picture of detection, including what only the human caught.
3. Practical guidance: which stages earn their cost in an agent pipeline.

## Method

- **Data:** QA reports (14; 11 have a bugs section, in prose), the fix sections of decision logs (code-review and art-review rounds), owner-found items ("owner bug", "owner-found"), milestone READMEs' "still weak" notes, and commit messages.
- **Extraction:** manual, because the sources are prose. The Principal Researcher extracts defect units with a source pointer for each; the research coder checks a sample for missed defects.
- **Coding:** [codebook v1](../codebook.md#part-b-defects) Part B (found by, area, severity, escaped, fixed).
- **Analysis:** found-by × area; escape paths (what passed which stage); owner-found defects by area and severity.
- **Pre-registered expectations:** E4–E5.

## Data status

| Source | Status |
| --- | --- |
| QA reports | 14 located; bug sections in M1, M2, M3, M3.5, M4.94, M4.95, M4.96, M5, M6, M7, M8 |
| Review fix rounds | Located in M4, M4.5, M4.9 decision logs |
| Owner-found defects | Present ("owner bug", "owner-found") in several decision logs and the fidelity audit |
| From M9 | R2 ledger accepted and live: **25 defects** (M9 16, M9.5 3, M9.6 6). Finder: CI 8, code review 8, QA 6, unit test 2, E2E 1. All 8 CI finds came after the PR push (M9 7, M9.5 1), past every local stage. 3 were flaky E2E tests: one a real M9 bug (M9 row 15), two older than M9 (M9 row 16, M9.5 row 2). The Part B pilot should decide how a defect older than the milestone that finds it is counted |
| **Full pass (M9.8)** | **Coded:** all 40 R2 rows (M9–M9.7) on codebook v1.4, both pinned coders, blind ([full-pass report](../full-pass.md)). κ: found by 1.00, area 1.00, severity 1.00, escaped 0.87, fixed 1.00; 4 disagreements adjudicated (RD18). Severity's 1.00 likely reflects B-b mapping the ledger's own word; `duplicate` is single-coded. Data: `research/data/defects.*.v1.4-full.jsonl`. From M9.8 the ledger carries a Description column (M9.8 decision 7) |
| Milestone closeouts | **M9.8:** 3 rows. **M9.95:** 6 rows (5 from M9.95's QA and review, 1 found in M9.95 but older), both coders in full agreement on every coded dimension; 4 rows keep area `abstain` because no B2 area fits agent and research tooling (a v1.5 gap). `duplicate` set to `no` by the Principal Researcher, as TASK's Part B schema omits it. Data: `research/data/defects.*.v1.4-m9.95.jsonl`. **M9.96:** 1 row (QA found a hole in the parity test's proof, not in the code; area `tests`), both coders in full agreement. Data: `research/data/defects.*.v1.4-m9.96.jsonl`. **M9.97:** 9 rows (6 from QA, of which 4 were gaps in the proof or tests and 1 Major, live tuning blocked by load-time copies; 3 from code review, one restating QA's Major); κ area 0.44 and escaped 0.60, the rest 1.00; 7 disputed codes adjudicated blind. No B2 area fits config, registry or cross-cutting live-tuning defects (a v1.5 gap). Data: `research/data/defects.*.v1.4-m9.97.jsonl` **S0 (studio row):** 16 rows from one combined accessibility and code review of static mockups (4 Major, 12 Minor); 9 fixed, 7 left by an owner decision (fixes in throwaway code), so `fixed` splits same-milestone and not-fixed; κ 1.00 on every dimension except severity 0.13 (coder 2 abstained on 12: B-b has no severity scale for an internal, never-shipped tool), all 13 severity disputes resolved to coder 1. Data: `research/data/defects.*.v1.4-s0.jsonl` **S1 (studio row):** 21 rows: 16 from QA (2 Major), 3 from code review (1 High: a cross-site write to the save endpoint, which QA had partly closed), 1 from CI (the game's E2E shards broken by the studio's dev server sharing Vite's dependency cache) and 1 from the engineer; κ found_by and fixed 1.00, escaped 0.88, severity 0.73, area 0.70; 4 rows keep area `abstain` (no B2 area for local authoring-tool servers and file writers, a v1.5 gap). Data: `research/data/defects.*.v1.4-s1.jsonl` **S1.1:** 27 rows. The new shown-means-drawn check caught 15 (`unit-test`), 9 of them misplacements S1 had shipped; QA 6; the engineer 4; code review 2. Both review finds were gaps in that check, one a dead slider it passed. 3 rows not fixed (deferred game defects). κ fixed 1.00, area 1.00, escaped 0.94, severity 0.57, found_by 0.34. The found_by split is engineer-written checks run during build: `unit-test` or `engineer-self` (v1.5 gap 24). Data: `research/data/defects.*.v1.4-s1.1.jsonl` **M9.975:** 15 rows: 11 from M9.975 and 4 changed S1.1 rows (rows 15–18, now linked to P16–P19). QA's 5 coverage gaps appear in both the README ledger and `qa-report.md`, so they are counted twice (v1.5 gap 27). Code review found the one product-code defect, a Low focus bug, so no product defect reached QA. 4 rows are not fixed (S1.1's deferred game defects). κ found_by 1.00, area 1.00, escaped 1.00, fixed 0.84, severity 0.64. Data: `research/data/defects.*.v1.4-m9.975.jsonl` **M9.98:** 35 rows. QA's rows appear in both the README ledger and `qa-report.md` again, so found_by counts QA 26 with duplicates (v1.5 gap 27). Code review 4 (one High: geometry built past the generated terrain edge), owner 5: all five are preview rejections of the look (R2 rows 13–17), the first defects in the ledger found by the owner looking at a side-by-side rather than playing. 33 fixed in the milestone, 2 not fixed (deferred to M9.982). κ found_by 1.00, area 1.00, severity 0.85, escaped 1.00, fixed 1.00. Data: `research/data/defects.*.v1.4-m9.98.jsonl` **M9.982:** 14 rows. QA 8, engineer-self 5 (integration defects the engineer or the asset agent found wiring the kits in), art review 1 (the architect's look check before the owner preview, row 7). 13 fixed in the milestone; 1 carried from M9.98 (row 23) and closed here. κ found_by 0.65 (PABAK 0.71), area 1.00, severity 1.00, escaped 0.57, fixed 0.00 at 13/14 agreement (PABAK 0.90, a prevalence artefact). Coder 2 abstained on found_by 3 times and escaped 4 times, all integration-stage rows (v1.5 gaps 32–33). Data: `research/data/defects.*.v1.4-m9.982.jsonl` **M9.985 (with M9.982's follow-up):** 10 rows: M9.982's 3 CI rows (the first push's dist guard, a kit E2E wait and preview timeouts: the first defects in the ledger found by CI) and 7 M9.985 rows: QA 3, engineer-self 2 (motion glitches caught by a turn-rate test written after the owner's preview), art review 1 (the architect's image review before the preview), code review 1. 9 fixed in the milestone; 1 is QA's fixture observation, kept as not a defect. κ found_by 1.00, area 1.00, severity 0.52, escaped 0.73, fixed 1.00; severity split on motion glitches (`cosmetic` or `major`, v1.5 gap 35). Data: `research/data/defects.*.v1.4-m9.985.jsonl` **M9.99:** 16 rows: CI 6 (e2e specs after pushes), QA 4, code review 3, engineer-self 2, Architect 1 (`found_by` left `abstain`, v1.5 gap 38). 13 fixed in the milestone; 3 accepted. The one major, the walk-off paths converging (criterion 19), was found by a test the fix pass wrote for a criterion QA's traceability had listed as uncovered. κ found_by 1.00, area 1.00, severity 0.48, escaped 0.84, fixed 0.80. Data: `research/data/defects.*.v1.4-m9.99.jsonl` |
| **v1.5 recode (M13, 2026-12-31)** | `duplicate` double-coded for the first time and the new `defect` flag coded for all 209 rows, both pinned coders, blind: κ 0.95 and 1.00. **21 duplicates and 3 not-defects leave 185 defects** (183 under coder 2's reading of 2 recurring CI failures). All 24 removed rows were QA (20) or code-review (4) finds, mostly M9.98's and M9.975's ledgers kept in both README and qa-report: QA's share of finds falls from 49.8% to 45.4%, CI's rises from 10.0% to 11.4%, owner 5 (2.7%) unchanged; escaped `unit` 103 → 84. The 8 area abstains are `tools`; found_by gains `architect` 1, `asset-agent` 3, `unit-test` +3. Data: `research/data/defects.*.v1.5-recode.jsonl` ([results](../v1.5-recode-plan.md#results-2026-12-31)); the v1.4 tallies above count duplicates twice |
| **M13 closeout (2027-01-01), first on v1.5** | 7 R2 rows (batch B14), both pinned coders, blind, with `duplicate` and `defect` coded natively: κ 1.00 on every dimension. 7 defects, 0 duplicates, 0 not-defects, so the v1.5 total is **192 defects** (185 + 7). QA found 5 and code review 2; area `tools` 5 (the difficulty sweep and its report), `ui` 2; severity major 1, minor 4, cosmetic 2; escaped `unit` 5, `engineer` 2; all fixed in the milestone. Nothing escaped to the owner. Data: `research/data/defects.*.v1.5-m13.jsonl` **M13.5 closeout (v1.5):** 9 rows: CI 4 (three deterministic E2E or seed failures exposed by tuning, `blocker` under B-o; one the rock-shelter regression), QA 4 (one latent pre-heat bug accepted unfixed, three doc errors), unit test 1 (a re-pin exposing a pile floating over a ground dip, older than M13.5: escaped `merged`). 7 fixed in the milestone, 2 not. κ found_by 0.82, escaped −0.10 (4 of 9 agree: CI ran on the branch before QA and review, which B-a's example doesn't cover; v1.6 gap 55), every other dimension 1.00. Data: `research/data/defects.*.v1.5-m13.5.jsonl` |

## Results

*Empty until extraction and coding run.*

## Planned figures

1. Found-by × area matrix.
2. Escape flow (engineer → unit → QA → review → CI → owner).
3. Owner-found defects by milestone.

## Threats to validity

- **Recording bias:** defects fixed silently by an engineer never reach the record, so self-caught defects are undercounted. Commits give a partial check.
- **Definition drift:** spec changes vs. defects; the codebook's rule is followed strictly.
- **Same agent stack throughout:** results may not transfer to other models or tools.

## Related work (verify)

Politowski, Petrillo & Guéhéneuc 2021 (video game testing survey); defect-detection and code-review effectiveness studies (to be found and verified).

## Next steps

1. Extract defect units for M1–M8 into `research/data/defects.raw.jsonl`, with source pointers.
2. Code them with Part B; the research coder second-codes.
3. ~~Offer R2 at the M9 kickoff~~ (accepted). Pilot Part B on the M9–M9.6 ledger rows first: they're already structured.
