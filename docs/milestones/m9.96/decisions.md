# M9.96: decisions

[← M9.96](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record plus `architecture.md`** ([AGENTS.md](../../../AGENTS.md#which-record-a-milestone-uses)): a pure refactor of the 2D renderer; nothing a player sees changes, and the parity test proves it. Light pipeline with the game QA engineer, because `src/` changes. `architecture.md` holds the module maps | (a) Full record; (b) light record; (c) light plus `architecture.md` | No player-facing surface to specify; a split into about 20 modules needs a written map that QA and review can check against | architect | process | — |
| 2 | **Proof is a pinned draw-command parity test, no screenshots** (the M6 method): written and committed against the untouched code before anything moves; it renders fixed scenes at fixed seeds and times and pins a hash of what the 2D renderer draws. QA shows it fails when one drawn value changes | (a) The parity test; (b) the parity test plus a CI job that diffs 2D screenshots of `main` and the branch | E2E never runs locally and screenshots never go in git; the parity test is deterministic, runs with every unit test and catches any change in what is drawn | architect + owner | process | ROADMAP M9.96 row: "2D screenshots … are pixel-identical" |
| 3 | **M9.96 moves no tuning values;** M9.97 moves every one, including the 2D renderer's | (a) M9.96 moves none; (b) M9.96 moves the ones it touches | A purely structural split keeps the parity proof simple (the same commands, from different files), and M9.97 gets one complete inventory instead of a partial one | architect + owner | plan | ROADMAP M9.96 row: "Tuning numbers found inline along the way move to `src/config/`" |
| 4 | **The 2D bundle may grow by module overhead,** reported per load path; what is drawn may not change | (a) Keep M8/M9's "byte-identical" 2D path; (b) allow module overhead | A split can't be byte-identical: the code moves between modules. The guarantee that matters to a player, what is drawn, is kept by decision 2 | architect | architecture | M8 architecture K8 and M9 architecture K1 ("Pixi stays byte-identical") |
| 5 | **Pushes to `game/m9.96` and its CI runs are allowed during the milestone without asking again;** merging still needs the owner | (a) Ask before every push; (b) standing permission for this branch | Same as M9.95 decision 5: CI is the only place E2E runs | owner | process | — |
| 6 | **The parity test stubs only what makes pixels:** the Pixi `Application` (real stage and screen, `render()` records), the browser's 2D canvas context (a recording stand-in), and `Math.random` (seeded, its draws counted). Pixi's textures, text, graphics and displacement filter are the real ones. What is painted into each texture is pinned through the recorded canvas calls. Numbers are hashed at 32-bit float precision, so the pins hold on Intel and ARM | (a) Mock Pixi's classes; (b) real Pixi, stub the pixel makers; (c) a headless WebGL context | (a) would pin our mocks, not what Pixi is told to draw; (c) adds a native dependency and driver differences. Everything but the canvas context and the GPU builds under jsdom | engineer | process | — |
| 7 | **"Every quality tier" becomes screen sizes, pixel ratio, touch layout and the two reduced flags.** The 2D renderer has no quality tiers (no `setQuality`; only the 3D renderer does) | (a) Pin what does vary in 2D; (b) add tiers to 2D to match the spec | (b) would change what is drawn | engineer | plan | [architecture §2](architecture.md#2-the-parity-test): "at every quality tier the 2D renderer distinguishes" |

## R5 pinned-test failures

| # | Test | What failed | Why | Resolution |
| --- | --- | --- | --- | --- |

None yet.
