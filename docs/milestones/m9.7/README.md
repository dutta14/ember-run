# M9.7: Flake sweep

**Status:** in progress · **Branch / merge:** `game/m9.7` · **Record:** light (tests, CI and docs only; adds: none)

## Scope

Find every E2E assertion that reads timing-dependent state in two steps, before a hazard can change it (`isVisible()` then assert; sampling a count mid-burst; reading after a wall-clock wait), and rewrite each as one page snapshot or a poll on a settled state, as in M9's R2 rows 15–16 and M9.5's row 2. Add the rule and the fixed examples to CONTRIBUTING.md, with a guard test that enforces it.

**Exit test:** "Every match is fixed or justified. The full E2E suite runs 5 times in CI with 0 flaky. CONTRIBUTING.md has the rule" → pending

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The exit test needs CI runs during the milestone, but the owner's rule is to push only when told | Owner: pushes to `game/m9.7` and its CI are allowed for this milestone; merging still asks ([decision 2](decisions.md)) |
| 2 | "Runs 5 times in CI": `ci.yml`'s concurrency group cancels overlapping runs on one ref | Owner: a `repeat` input on the manual trigger, one run with `repeat=5` ([decision 3](decisions.md)) |
| 3 | A flake that isn't the two-step pattern (a timeout on software WebGL) during the 5 runs | Owner: fix every flake seen; log any that needs a bigger change ([decision 4](decisions.md)) |
| 4 | The rule lives only in prose; nothing stops new specs repeating the pattern | Owner: add a guard test ([decision 5](decisions.md)) |
| 5 | Polish item P9's roadmap row was committed on its own branch | Owner: it rides on this pull request ([decision 6](decisions.md)) |

- **Polish items that fit here:** none. P9 fits the next milestone that edits `src/ui/Overlays.tsx`; this one doesn't.
- **Research requests:** R1, R2, R3, R5 and R8 apply unchanged, through the light template. R4, R6 and R7 aren't due.
- **Research prerequisites:** ready. Codebook v1.3 (A6 level), the Part B defect dimensions, and both coders on fixed models (RD14).

## Plan

1. Audit every spec and `e2e/helpers.ts` for two-step reads of changing state: a read, then an assertion or action that assumes nothing changed in between (`isVisible()`/`count()`/`getAttribute()` then act; two `page.evaluate` reads combined; a sample taken mid-burst; a wall-clock wait before a read). Each match is fixed (one page snapshot, or `expect.poll`/`until` on a settled state) or justified in the audit table below.
2. The guard test for the pattern's mechanical forms.
3. CONTRIBUTING.md: the rule with the fixed examples; tech.md §5.9 points to it.
4. `ci.yml`: the `repeat` input.
5. QA, code review, fix; then CI with `repeat=5`, fixing every flake seen.
6. Research closeout.

## Evidence

Pending.

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-27 |
| Owner hours | |
| Agent sessions | |
| Models | |
| Review/fix loops | |

## Research closeout

Pending.

## Still weak

- Pending.
