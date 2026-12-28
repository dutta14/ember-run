# M9.8: decisions

[← M9.8](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record** ([AGENTS.md](../../../AGENTS.md#which-record-a-milestone-uses)): a debug-only tool that players never download ([M9.6 decision 8](../m9.6/decisions.md)). Light pipeline with the game QA engineer, because `src/` changes | (a) Full record; (b) light record | Nothing a player sees; no PM, design or copy surface | architect | process | |
| 2 | **The overlay works in any build with `?debug=1`, as a lazily loaded debug chunk players never fetch,** like the diagnostics and the render timer. The bundle and asset-plan checks prove players' load paths don't grow beyond decision 4's hook | (a) Dev and test builds only (the roadmap row); (b) any build, lazy debug chunk | M10 and M12 must measure the build players run; the dev server is unminified and slower. The lazy-chunk pattern is already the rule for every debug tool | architect + owner | architecture | ROADMAP M9.8 row: "dev and test builds only" |
| 3 | **Targets:** frame ms against 16.7 ms (60 fps). Draw calls, triangles, particles and lights against provisional per-tier targets of today's measured values × 1.5, labelled "provisional, M12 replaces" | (a) Frame target plus provisional count targets; (b) frame target only, counts without targets until M12 | tech.md forbids invented hard limits before M12; measured × 1.5 is a measurement-derived ceiling, as M8 set asset budgets, and it is shown, never enforced | architect + owner | design | |
| 4 | **A few-byte sim-timing hook in the game loop is allowed on the player's load path,** the same shape as M5's render-timer check; the timer itself lives in the debug chunk. The bundle check records the exact bytes | (a) No new code on the player path (the roadmap row); (b) a minimal hook | Sim time can't be measured from outside the loop | architect + owner | architecture | ROADMAP M9.8 row: "adds no new measurement code to the shipped game" |
| 5 | **The research full pass runs whole in this milestone:** 682 milestone and 156 owner units, both pinned coders, blind, batches of about 50, alongside the engineering | (a) All now; (b) split with M9.95; (c) owner pool and M9–M9.7 now, the rest later | The pass is the roadmap row's research work and every later paper table depends on it | owner | process | |
| 6 | **The research pass codes on codebook v1.4,** not v1.3 as the roadmap row says | (a) v1.3; (b) v1.4 | v1.4 is v1.3 plus the M9.7 pilot's rules (RD16); the row predates it | researcher | process | ROADMAP M9.8 row: "codebook v1.3" |
| 7 | **Research request accepted: the light template's defect ledger gains a Description column,** used from this milestone | (a) Accept; (b) defer | The defects pilot's coders had only the severity and area cells to code from, a cause of the low severity and escaped κ (RD16) | researcher | process | |

## R5 pinned-test failures

| WP | Test | Triggering change | Regression or expected | Fix |
| --- | --- | --- | --- | --- |

None yet.
