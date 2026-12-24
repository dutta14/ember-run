# Ember Run docs

**Running a milestone?** Start with [AGENTS.md](../AGENTS.md): it says which agents a milestone needs (the game lane, the asset agent, or both) and how they hand off.

- **[GAME_DESIGN.md](GAME_DESIGN.md)** is the living source of truth, kept short: the idea, north star, pillars and core loop, plus an index of the topic files.
  - **[`design/`](design/)** holds the detail: [systems](design/systems.md), [animals](design/animals.md), [refuges](design/refuges.md), [world, biomes and wildlife](design/world.md), [presentation](design/presentation.md), [modes: normal, Zen and the ending](design/modes.md), [tech](design/tech.md), and [decisions and the decision log](design/decisions.md).
  - **[ROADMAP.md](ROADMAP.md)** is the phase-grouped milestone roadmap. It ends at M30 — Ship the playable game.
  - **[ASSET_ROADMAP.md](ASSET_ROADMAP.md)** is the asset agent's parallel roadmap (models, textures, sounds), starting with the fox in M16 — Authored core content.
  - **[MARKETING.md](MARKETING.md)** is the separate portfolio launch plan after the game ships.
- **`milestones/`** is the permanent record of how each milestone was planned and checked. **It's a deliverable just like the code.** Every milestone records its requirements, product decisions, design decisions and architecture notes, each with its reasoning. These docs are frozen once their milestone ships. When later work changes something, record it in GAME_DESIGN and a later milestone, not by editing the old specs.

## How each milestone is documented

Each milestone gets a folder, `milestones/<id>/`, containing:

| File | Author role | What it is |
| --- | --- | --- |
| `architecture.md` | Architect | Module boundaries, data flow, contracts, budgets |
| `pm-spec.md` | PM | Goal, user stories, acceptance criteria, edge cases, scope |
| `design-spec.md` | Designer | Visual and interaction spec, accessibility |
| `copy.md` | Copywriter | Every on-screen string, keyed for `src/copy.ts` |
| `decisions.md` | Orchestrator | Every product, design and architecture decision made during the milestone: what was decided, the options considered, why, and who raised it (a spec, a review, a playtest, the owner) |
| `qa-report.md` | QA | Which test covers each acceptance criterion, bugs found and fixed |
| `asset-report.md` | Asset agent | `Game + Asset` milestones only. Per asset: content ID, asset-roadmap row, build route (scripted Blender, AI-generated plus cleanup, or licensed), licence, size per quality tier against its budget, the art director's verdict, and whether the procedural version has been deleted |
| `README.md` | Orchestrator | Summary: status, commit, deviations from the specs, what's still weak |
| `screens/` | | Key screenshots from the visual checks. **Local only:** gitignored and never committed, so they never reach GitHub. Docs may name screenshot files as evidence, but must not embed or link them |

Small milestones can skip files. Their README says which ones and why.

## Definition of done (docs)

A milestone isn't done until:
1. Its folder has the specs it used, **as they were built**. If the engineer changed something from the spec, that change is recorded in `decisions.md` with the reason.
2. `decisions.md` lists every decision made during the milestone, including those made in review, QA and playtests.
3. `README.md` records the status, the commit, the exit-test result and what's still weak.
4. The architecture log below has a row for the milestone. The design docs are updated where the decisions changed the plan: the relevant [`design/`](design/) topic file, [ROADMAP.md](ROADMAP.md), and the decision log in [design/decisions.md](design/decisions.md). Keep [GAME_DESIGN.md](GAME_DESIGN.md) itself short.
5. All of the above is committed in the same change as the code, or the change immediately after it.

## Iteration speed and when E2E runs (owner rule, 2026-12-20)

> *"I don't want you to run E2E test suite this often, only when I push to main or ask for it."* / *"We cannot be this slow between iterations."*

- **E2E is authored locally but not run on the owner's machine** (owner rule, 2026-12-22). The [GitHub Actions CI workflow](../.github/workflows/ci.yml) runs the full suite on pushes to `main`, pull requests to `main`, and manual dispatch. For authored specs, run `npx tsc -p e2e` locally, not Playwright.
- **During a milestone, check only:** `npx tsc --noEmit`, plus Vitest scoped to the files touched (`npx vitest run <paths>`); the full `npx vitest run` runs once before the milestone commit. Screenshot scripts (`scripts/m*-shots.mjs`) are allowed for visual review, but keep them to the shots needed.
- **Every milestone writes E2E specs, without exception (owner rule, 2026-12-22).** A milestone with no E2E spec isn't done. The milestone QA report records which browser scenarios are covered and whether CI has verified them.
- **Time-boxes:** an engineer pass is about 30–45 min and a fix pass about 15 min. Anything not done goes under "Still weak" instead of another iteration. Owner feedback mid-milestone goes in as small, targeted fixes, not reasons to re-run everything.

## Fidelity gate (owner rule, 2026-12-20)

> *"The whole design of this app needs to be high fidelity. That is the sole USP of this app, since the game itself is simple."*

Every milestone with visible output passes an **art-direction review before it ships**:
- **Compare the screens:** an art director (designer agent) compares close-ups of every new or changed asset at 1× and 2×, in calm and fire-lit scenes, against the reference photos and against the best existing asset.
- **The verdict:** **pass**, or **fail with specific fixes**. Failures are fixed in the milestone. "Still weak" lists may not contain anything the owner would call placeholder-looking.
- **Wide calm scene (owner, 2026-12-23):** close-ups aren't enough. The art director also reviews a wide calm view of the run (full sky, ridges, far and near forest, no fire) at High, Medium and Low, at 1× and the shipped desktop pixel ratio. Stair-stepped edges, haze that doesn't match the sky, or rows of identical shapes fail it.
- **Engineers view their own close-ups first.** A model is not done until its zoomed screenshot reads as the real animal or object at the same fidelity as its neighbours.

## Code architecture is a deliverable (owner rule, 2026-12-20)

> *"Remember that the architecture of the code is equally important."*

Code structure is held to the same bar as the game and the docs:
- **Every milestone's `architecture.md`** has a "Code architecture" section: modules, seams, data shapes, dependency direction, and the refactor-first steps.
- **Engineers** report how their structure follows it, with line counts of the hub files before and after.
- **Code review** checks it as a gate, alongside bugs:
  - **Extensibility:** kind- or species-specific logic lives in rules tables, not scattered branches.
  - **Hub files stay thin:** `world.ts` orchestrates and owns no rules.
  - **Purity:** `src/sim` stays pure and deterministic.
  - **Types carry the model:** no type escapes.
- **Structural debt found in review is fixed in the milestone,** not deferred, unless the owner agrees otherwise.

## Definition of done (tests), from M3.5

Asked by the owner on 2026-12-19: "Do our specs have E2E tests expected per milestone?" Until then they didn't, and the per-milestone Playwright scripts only took screenshots.

1. **Unit and integration (Vitest).** Every new pure module and every sim rule has tests. Each bug fix comes with a regression test.
2. **E2E (Playwright Test, in `e2e/`, run with `npm run e2e`).**
   - **Spec side:** every PM spec has an **E2E plan** section, and tags each acceptance criterion that needs a real browser with **[E2E]**. Every milestone has at least one [E2E] criterion. A visual-only or physics-only milestone still has browser-observable outcomes to assert: the scene renders without console errors, the new assets are present in the scene, and the debug hook reports the new state.
   - **Test side:** each [E2E] criterion has at least one asserting test, in `e2e/<milestone>-<topic>.spec.ts` (for example `m49-embers.spec.ts`). Specs from earlier milestones that the change breaks are updated in the same milestone.
   - **QA report:** `qa-report.md` lists the E2E spec files and maps each [E2E] criterion to its test.
   - **How the tests run:** each test uses a fixed `?seed=` and the `window.__ember` debug hook, so it's deterministic.
   - **What tests check:** real outcomes, such as game state, DOM text, aria-live messages, screen positions of objects and console errors. Screenshots are only attachments, never the pass/fail check.
3. **Regression.** The whole `e2e/` suite from previous milestones must stay green *when it's run* (see "when E2E runs" above). Milestone scripts in `scripts/` are for screenshots and measurements only; anything worth keeping becomes an `e2e/` test.
4. **Visual sanity.** Key scenes may attach screenshots to the test report for human review at desktop, portrait and ultra-wide sizes. Screenshots are artifacts, never pass/fail assertions; there are no screenshot baselines to maintain.
   - **Screenshots are never committed** (owner rule, 2026-12-22). Do not use `toHaveScreenshot()` in E2E specs. Public CI logs report test results but do not upload screenshots, traces, or the playable build.
5. **No Storybook.** Menus and HUD are covered by the component tests (@solidjs/testing-library) and the E2E tests. It can be revisited if the UI grows a component library.

## Architecture log

| Date | Milestone | Status | Key architecture decisions | Docs |
| --- | --- | --- | --- | --- |
| 2026-12-18 | Concept | Done | Side-on camera, endless runs with goals, Solid for the UI | [concept v0.1](milestones/m1/concept-v0.1.md) |
| 2026-12-19 | **M1** First playable | Done (`1c1de7e`) | The sim is pure and deterministic, with a seeded random-number generator. It runs at a fixed 60 Hz with smoothing between updates. Three-layer fire grid stored in typed arrays. `sim / render / ui / game` boundaries. All tuning in `config.ts`, all text in `copy.ts`. A refuge banks only once the ground to its left has fully burnt (PM review). Backburns are a separate low-intensity kind of fire | [architecture](milestones/m1/architecture.md) · [PM](milestones/m1/pm-spec.md) · [design](milestones/m1/design-spec.md) · [copy](milestones/m1/copy.md) · [QA](milestones/m1/qa-report.md) |
| 2026-12-19 | **M1.5** See the story | Done (`3da7955`) | Camera framing and inset logic pulled out into pure, renderer-agnostic `render/shared/framing.ts`. A debug-only autopilot hook drives the visual checks | [summary](milestones/m1.5/README.md) |
| 2026-12-19 | Decision D1 | Decided (`8d2f2f6`) | 2.5D with Three.js as the main renderer, with PixiJS 2D as the fallback | [GAME_DESIGN §4.2](design/presentation.md) |
| 2026-12-19 | **M2** 2.5D renderer | Built (playtest pending) | A `GameRenderer` interface that both renderers implement. The 2D and 3D renderers are each loaded only when used, with automatic fallback to 2D. Quality levels picked automatically from measured frame time. A fixed pool of lights. The sim never steps while a renderer is loading. Any 3D failure falls back to 2D for the session | [summary](milestones/m2/README.md) · [architecture](milestones/m2/architecture.md) · [PM](milestones/m2/pm-spec.md) · [design](milestones/m2/design-spec.md) · [copy](milestones/m2/copy.md) · [decisions](milestones/m2/decisions.md) · [QA](milestones/m2/qa-report.md) |
| 2026-12-19 | **M3** Feel | ✅ Shipped (QA: 5 bugs, review: 1, all fixed; 488 tests). Human listening and playtest pending | Pure cue derivation (`game/feel.ts`) fanned out to optional renderer `cue()`, one lazily created Web Audio engine (procedural, no files) and haptics. Pause fades the game buses; the context suspends only when hidden or after 30 s. `?feel=0` A/B arm. Pooled 3D juice in 3 draw calls. Backburn readability (§4.1b), rabbits escaping downstream (D6) and gap-jump arcs (D7) | [summary](milestones/m3/README.md) · [architecture](milestones/m3/architecture.md) · [PM](milestones/m3/pm-spec.md) · [design](milestones/m3/design-spec.md) · [copy](milestones/m3/copy.md) · [decisions](milestones/m3/decisions.md) · [QA](milestones/m3/qa-report.md) |
| 2026-12-19 | **M3.5** Visual fidelity | ✅ Shipped (545 unit + 42 E2E tests; review: 2 bugs, QA: 2 bugs, all fixed). Owner playtest pending | Procedural tree kit (3 species, wind sway, burn stages), mist-layered ridges with aerial perspective and height fog, a noise flame shader with a visual-only creeping front, dual outlines for contrast, shader prewarm. Generative music bus. First Playwright E2E suite (test definition of done). Deferred work moved to M3.7 | [summary](milestones/m3.5/README.md) · [architecture](milestones/m3.5/architecture.md) · [PM](milestones/m3.5/pm-spec.md) · [design](milestones/m3.5/design-spec.md) · [copy](milestones/m3.5/copy.md) · [decisions](milestones/m3.5/decisions.md) · [QA](milestones/m3.5/qa-report.md) |
| 2026-12-20 | **M3.6** Minimal title screen | ✅ Shipped (600 unit tests; review: 1 bug, fixed; `m36-title` E2E written, green on cloud CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175))). Owner review pending | A centred title: ember logo, gradient wordmark, "Press Enter to play" as quiet text, How to play · Settings · Goals n/3 links. Collision-aware `Flyout` becomes a bottom sheet under 480 px. Owner outline bug fixed: no halo in calm, smoothed-normal hulls | [summary](milestones/m3.6/README.md) · [architecture](milestones/m3.6/architecture.md) · [PM](milestones/m3.6/pm-spec.md) · [design](milestones/m3.6/design-spec.md) · [copy](milestones/m3.6/copy.md) · [decisions](milestones/m3.6/decisions.md) |
| 2026-12-21 | **M3.7** Visual fidelity II | ✅ Shipped (623 unit tests; review: 1 bug, fixed; `m37-visual` E2E authored and type-checked, green on cloud CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175))). Owner review pending | Procedural 32³ colour grade blending calm↔fire, vignette, half-res god rays (High), a camera-following 1024² shadow map (High) and instanced blob shadows (Medium). Deterministic rocks, logs and stumps; ground litter and needles; two-tone rolling smoke; less tiered mid spruces; spot fires that grow in; a softer backburn edge. High capped at 1.25× DPR on 2× screens | [summary](milestones/m3.7/README.md) · [architecture](milestones/m3.7/architecture.md) · [decisions](milestones/m3.7/decisions.md) · [QA](milestones/m3.7/qa-report.md) |
| 2026-12-21 | **M4** Depth | ✅ Shipped (771 unit tests; review: 5 bugs + architecture gate, all fixed after re-review; E2E specs written, not run). Owner playtest pending | Deer (sturdy, tramples brush), owlets (carried, called from near the fire, parent-owl rescue), rock-clearing and burnt-meadow refuges, gust/lull wind with warnings, smoke visibility. Table-driven rules (`SPECIES`, `REFUGE_RULES`, `SHIFT_RULES`), refuge registry, one `deriveRng`. Owner fidelity feedback led to the deer, owlet and rock rebuilds and M4.5 | [summary](milestones/m4/README.md) · [architecture](milestones/m4/architecture.md) · [PM](milestones/m4/pm-spec.md) · [design](milestones/m4/design-spec.md) · [copy](milestones/m4/copy.md) · [decisions](milestones/m4/decisions.md) · [actor fidelity](milestones/m4/actor-fidelity-spec.md) |
| 2026-12-21 | **M4.5** Fidelity pass | ✅ Shipped (856 unit tests; 3 art-direction gates, final: ship with noted P1s; code review: 5 bugs + 7 architecture items, all fixed; `m45-fidelity` E2E authored and type-checked, green on cloud CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175))). Owner review pending | Render-only. The `look/` system replaces the sticker halo (halo isolated in `actorsHalo.ts` behind `?halo=1` until a quiet-machine probe). Look specs live on the species builders (`lift`, `senseW`); no species literals in hubs. `actors.ts` split into water/fx/halo; `terrain.ts` split into `terrain/{ground,water,understorey,shared}`. Shared `colorMath.ts` plus `LUMA_GLSL`. `FLAME_CARD_MODE` shared by TS and GLSL. Bundle +26.7 KB gzip (1.7 KB over budget); p95 unverified under host load | [summary](milestones/m4.5/README.md) · [architecture](milestones/m4.5/architecture.md) · [decisions](milestones/m4.5/decisions.md) · [art review](milestones/m4.5/art-review.md) · [art review 2](milestones/m4.5/art-review-2.md) · [QA](milestones/m4.5/qa-report.md) |
| 2026-12-21 | **M4.9** Ember feel and real-world physics | ✅ Shipped (920 unit tests; motion gate: ship with noted P1s; code review: 3 bugs + 5 architecture items, all fixed; M4.9 E2E authored and type-checked, green on cloud CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175))). Owner playtest pending | Pure `sim/fireBehaviour.ts` + the `FIRE_BEHAVIOUR` rules table (wind, slope, backing, backburn, a hard ROS ceiling via `capArrival`). Water as a `MEDIA` table and `SPECIES[k].water`. `FOX.IN_FIRE_BASE` per fire kind. Render `species/gait.ts` (shared airborne state, stride, poses). GOLDEN re-pinned in its own commit. Seed check outside CI; scripts type-checked via `tsconfig.scripts.json` | [summary](milestones/m4.9/README.md) · [audit](milestones/m4.9/physics-audit.md) · [architecture](milestones/m4.9/architecture.md) · [decisions](milestones/m4.9/decisions.md) · [motion review](milestones/m4.9/motion-review.md) · [QA](milestones/m4.9/qa-report.md) |
| 2026-12-23 | **M4.92** Public source + cloud CI | ✅ Shipped (928 unit tests; 126 E2E on 8 GitHub-hosted shards, all passed first try with `failOnFlakyTests`; run 51240380175) | E2E only on GitHub-hosted runners. `?debug=1&catchup=1` lets the sim keep real time on software WebGL; `__ember.onStep` sets up and records step-exact; start-dependent taps install on the title. Five real bugs fixed: announcer drop, 2D shimmer crash, title flyout font reflow, fire-stop check once per frame, phone sheet overflow. Animation-step cap moved into the loop | [summary](milestones/m4.92/README.md) |
| 2026-12-23 | **M4.93** Fast E2E | ✅ Shipped (937 unit tests; 122 E2E; CI 31 → ~9 min wall, 141 → 25 min of test time; two consecutive green runs, 0 retries) | Debug-only `__ember.advance` fast-forwards the sim through the real frame body without drawing, with a frame-clock skew so feedback timers see the time pass. E2E defaults to Low at half resolution; 2D for UI checks; High only for High-only features. Sim-only rules moved to Vitest | [summary](milestones/m4.93/README.md) |
| 2026-12-23 | **M4.94** Calm-scene fidelity | ✅ Shipped (1045 unit tests; review: 3 bugs, QA: 2 bugs, all fixed; `m494-calm-scene` E2E authored and type-checked, awaiting CI). Owner before/after review pending | Render only. Shared `fwidth` coverage (`erCoverage`) replaces `discard` cut-outs on ridges and impostors; ridges blend with depth writes, spires draw in their own pass without depth writes. `skyAnchor.ts` pins the sky gradient and sun to the projected farthest drawn ridge; the haze comes from the calm sky; side light, smooth ridge normals, rim light (High/Medium). `backdropRows.ts`: stateless per-slot clumps, clearings and tall conifers within instance caps. Bundle +3.4 kB gzip (accepted), +1 draw call | [summary](milestones/m4.94/README.md) · [architecture](milestones/m4.94/architecture.md) · [PM](milestones/m4.94/pm-spec.md) · [design](milestones/m4.94/design-spec.md) · [decisions](milestones/m4.94/decisions.md) · [QA](milestones/m4.94/qa-report.md) |
| 2026-12-23 | **M4.95** Trees up close | ✅ Shipped (1075 unit tests; review: 1 bug, QA: 2 Minor bugs, all fixed; `m495-trees` E2E authored and type-checked, awaiting CI). Owner before/after review pending | Render only. Trees gain an `aCard` attribute (needle spray, leaf cluster, crown tier); geometry split into `flora/`. Conifers: drooping needle sprays plus camera-facing crown tiers, needled tip tuft, LOD2 spire of tiers. Aspens: twigs, loose leaf-card clusters, backlight, per-leaf flutter and drop-out. Analytic patterns in `treeCards.ts`; alpha-to-coverage on MSAA tiers, hard test otherwise. p95 within +10% on every tier; draws unchanged; bundle +10.7 kB gzip (accepted until M12) | [summary](milestones/m4.95/README.md) · [architecture](milestones/m4.95/architecture.md) · [PM](milestones/m4.95/pm-spec.md) · [design](milestones/m4.95/design-spec.md) · [decisions](milestones/m4.95/decisions.md) · [QA](milestones/m4.95/qa-report.md) |
| 2026-12-23 | **M4.96** Everything else on screen | ✅ Shipped (1132 unit tests; review: 3 bugs, QA: 1 bug, all fixed; `m496-ui` E2E authored and type-checked, awaiting CI). Owner before/after review pending | Fresh audit of everything but trees (21 findings: 1 P0, 10 P1, 10 P2), then every P0 and P1 closed: charcoal ash, tight heat shimmer, eroded flame bases, small ember halo, sooty rocks, darker far floor and back-slope water, foam by light, apron and trunk-line fixes, readable owlets and owl swoop; Settings dims the title, opaque panels, scroll cue, "Backburns held", title lane and contrast, one Soaked toast. p95 within +7%; draws unchanged; bundle +3.8 kB gzip (accepted until M12) | [summary](milestones/m4.96/README.md) · [architecture](milestones/m4.96/architecture.md) · [PM](milestones/m4.96/pm-spec.md) · [design](milestones/m4.96/design-spec.md) · [copy](milestones/m4.96/copy.md) · [decisions](milestones/m4.96/decisions.md) · [QA](milestones/m4.96/qa-report.md) |
