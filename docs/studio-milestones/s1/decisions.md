# S1: decisions

[← S1](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record plus `architecture.md`;** the user-facing spec is S0's (PM spec, design spec, copy, approved mockups), cited, not rewritten. Light pipeline with the game QA engineer, because `src/` changes | (a) Full record; (b) light plus `architecture.md` | S0 was the design row; a second PM, design and copy pass would restate it. The API and stage are new interfaces, so they get a written architecture | architect | process | — |
| 2 | **The studio is a Solid app,** like the game's UI, with no new dependency | (a) React, as the roadmap's layout says; (b) Solid | The game's UI is Solid and the roadmap says the studio reuses the game's dependencies; React was a slip in the layout sketch | architect | architecture | STUDIO_ROADMAP layout: `main.tsx  React, like the game's UI` |
| 3 | **S1 merges on green CI without a localhost preview gate;** a preview is left running for the owner | (a) Owner previews before merge, as the row says; (b) merge on green | Owner, 2026-12-28: *"complete working through the entirety of S1, make best judgments, and once it's ready, push and merge it too"* | owner | process | STUDIO_ROADMAP S1 row: "the owner sees it running on localhost before it merges" |
| 4 | **A single-actor stage inside `src/studio-api/`,** built from the game's real actor, species, material and lighting code and driven by a minimal frame the API assembles; the game's `ThreeRenderer`, `buildScene`, `CameraDirector` and `fillFrame` are not used | (a) Run the whole renderer with a fake `World`; (b) a stage from the actor code | (a) drags in terrain, fire grids, forest and refuges for one animal and couples the studio to the composition root; (b) uses exactly the code that poses and draws the animal, the seam `s1Contract.test.ts` already uses | architect | architecture | — |
| 5 | **The API publishes the row's state names** (run, jump, wade, huddle, fear, climb out, cheer) and maps each to the game's inputs per animal; a state an animal doesn't play in the game is listed unavailable, never faked | (a) Expose the game's sim states; (b) the row's names, mapped | Artists think in what the animal does, not sim states; the map lives behind the API so a sim refactor changes one file | architect | architecture | — |
| 6 | **Light presets:** calm, fire-lit and rain set the game's own lighting and grade inputs (fire nearness, weather); night is a studio-api preset from the same lighting code at its darkest sky, labelled approximate until the game has a night | (a) Skip night; (b) approximate night; (c) add night to the game | The row asks for night; adding night to the game is out of scope; an honest approximate preset is useful for silhouettes | architect | design | — |
| 7 | **S1 writes the plain labels and units for the Characters values** in the `.meta.ts` files by copy.md §3's rules; a test fails on a machine-made label in that set | (a) In S1; (b) a labelling row before S1 | Labels are metadata in files S1 already touches; a separate row would delay M9.99 for no gain | architect | process | — |
| 8 | **Studio tests:** unit and component tests under Vitest (jsdom, Solid testing library), plus one Playwright smoke spec CI runs against `npm run studio` | (a) Unit only; (b) unit plus one CI smoke | The four checks are unit tests; one smoke spec proves the app boots and renders in a real browser, since E2E never runs locally | architect | testing | — |

## R5: pinned-test failures

| # | Test | Why it failed | Fix or re-pin |
| --- | --- | --- | --- |
