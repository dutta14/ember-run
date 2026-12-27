# M9.7: decisions

[← M9.7](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record** ([AGENTS.md](../../../AGENTS.md#which-record-a-milestone-uses)): tests, CI and docs only; nothing a player sees. Light pipeline with the game QA engineer, because `e2e/` changes | (a) Full record; (b) light record | The first milestone on the light record (M9.6's exit test); no PM, design or copy surface exists | architect | process | |
| 2 | **Pushes to `game/m9.7` and its CI runs are allowed during the milestone without asking again;** merging still needs the owner | (a) Ask before every push (owner rule, 2026-12-22); (b) standing permission for this branch's CI | The exit test can only be checked in CI, and fixes may need several runs | owner | process | |
| 3 | **A `repeat` input on the manual CI trigger** passes `--repeat-each=N` to Playwright; the exit test is one dispatched run with `repeat=5` | (a) A `repeat` input, one ~40-minute run; (b) five dispatches in a row, no CI change | `ci.yml`'s concurrency group cancels a running workflow when another starts on the same ref, so five runs can't overlap; (a) is one run and stays useful for later flake checks | owner | architecture | |
| 4 | **"0 flaky" covers every flake seen during the sweep's CI runs**, not only the two-step-read pattern. One that needs more than a test-sized fix is logged with a reason and tracked, never retried to green | (a) Fix every flake; (b) fix only the pattern, log the rest | The exit test is a green suite, whatever the cause | owner | scope | |
| 5 | **A guard test** scans `e2e/*.ts` and fails on the flake pattern's mechanical forms, so CONTRIBUTING.md's rule stays enforced | (a) A rule in CONTRIBUTING.md only; (b) the rule plus a guard | A written rule drifts; M9 and M9.5's flakes were all older specs nobody re-read | owner | architecture | |
| 6 | **Polish item P9 rides on this pull request** (its roadmap row only; the move itself stays a polish item) | (a) Its own pull request; (b) this one | A one-row docs change; no file overlap with the sweep | owner | process | |

## R5 pinned-test failures

| WP | Test | Triggering change | Regression or expected | Fix |
| --- | --- | --- | --- | --- |

None yet.
