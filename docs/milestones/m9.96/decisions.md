# M9.96: decisions

[← M9.96](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record plus `architecture.md`** ([AGENTS.md](../../../AGENTS.md#which-record-a-milestone-uses)): a pure refactor of the 2D renderer; nothing a player sees changes, and the parity test proves it. Light pipeline with the game QA engineer, because `src/` changes. `architecture.md` holds the module maps | (a) Full record; (b) light record; (c) light plus `architecture.md` | No player-facing surface to specify; a split into about 20 modules needs a written map that QA and review can check against | architect | process | — |
| 2 | **Proof is a pinned draw-command parity test, no screenshots** (the M6 method): written and committed against the untouched code before anything moves; it renders fixed scenes at fixed seeds and times and pins a hash of what the 2D renderer draws. QA shows it fails when one drawn value changes | (a) The parity test; (b) the parity test plus a CI job that diffs 2D screenshots of `main` and the branch | E2E never runs locally and screenshots never go in git; the parity test is deterministic, runs with every unit test and catches any change in what is drawn | architect + owner | process | ROADMAP M9.96 row: "2D screenshots … are pixel-identical" |
| 3 | **M9.96 moves no tuning values;** M9.97 moves every one, including the 2D renderer's | (a) M9.96 moves none; (b) M9.96 moves the ones it touches | A purely structural split keeps the parity proof simple (the same commands, from different files), and M9.97 gets one complete inventory instead of a partial one | architect + owner | plan | ROADMAP M9.96 row: "Tuning numbers found inline along the way move to `src/config/`" |
| 4 | **The 2D bundle may grow by module overhead,** reported per load path; what is drawn may not change | (a) Keep M8/M9's "byte-identical" 2D path; (b) allow module overhead | A split can't be byte-identical: the code moves between modules. The guarantee that matters to a player, what is drawn, is kept by decision 2 | architect | architecture | M8 architecture K8 and M9 architecture K1 ("Pixi stays byte-identical") |
| 5 | **Pushes to `game/m9.96` and its CI runs are allowed during the milestone without asking again;** merging still needs the owner | (a) Ask before every push; (b) standing permission for this branch | Same as M9.95 decision 5: CI is the only place E2E runs | owner | process | — |

## R5 pinned-test failures

| # | Test | What failed | Why | Resolution |
| --- | --- | --- | --- | --- |

None yet.
