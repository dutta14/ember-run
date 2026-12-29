# S1: Character tuning

**Status:** 🚧 in progress · **Branch / merge:** `studio/s1` · PR pending · **Record:** light plus `architecture.md` (S0 already wrote the full user-facing spec; S1 builds to it; [decision 1](decisions.md)) · [Studio roadmap](../../STUDIO_ROADMAP.md)

## Scope

The Character Studio app itself, 3D only, built to S0's approved spec ([design spec](../s0/design-spec.md), [copy](../s0/copy.md), [PM spec](../s0/pm-spec.md) acceptance criteria tagged [S1], the approved mockups): `studio/` (its own entry, Vite config, port 5180, `npm run studio`), `src/studio-api/` (the one door: build an actor, set state and time, apply light, tier and camera presets, list tunables, save), the four checks, and S0's carry-overs (the grouping map, plain labels for the Characters values, dialog focus, moving S0's styles and copy, deleting the mockups). **Out:** S2–S5 workspaces (shown as their empty states per S0), 2D, M9.99's shake dry (the state list grows when it exists), committing from the studio.

**Exit test:** The owner can tune a rabbit's ear angle and hop, save, and see the same change in the game with no code edit (proved by the save round-trip check and a scripted run of the studio against the game's config). Every actor plays every state under every light preset at every tier (a test walks the matrix). No studio code in the game's `dist/`; both player bundles unchanged. The four checks run in CI, and each fails on a deliberate violation. Matches the approved S0 mockups (layout, tokens, copy) at 1440×900.

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The studio roadmap's layout says `studio/src/main.tsx` uses "React, like the game's UI"; the game's UI is Solid (`solid-js`, `vite-plugin-solid`) and there is no React dependency; the roadmap also says the studio reuses the game's dependencies | Solid. No new dependency. [Decision 2](decisions.md) |
| 2 | The S1 row says the owner sees it on localhost before it merges; on 2026-12-28 the owner said *"complete working through the entirety of S1, make best judgments, and once it's ready, push and merge it too"* | Merge on green CI without a preview gate; a running preview is left for the owner. [Decision 3](decisions.md) |
| 3 | The real renderer (`ThreeRenderer`, `buildScene`, `CameraDirector`, `fillFrame`) needs a whole `World` (terrain, fire grid, forest, refuges); the studio shows one animal | `src/studio-api/` builds a small stage from the game's real actor code (species builders, `FoxActor`, `FollowerStates`/`FollowerMotion`, materials, palettes) driven by a minimal frame it assembles, the way `s1Contract.test.ts` and `riders.pin.test.ts` already drive them. [Decision 4](decisions.md), [architecture §3](architecture.md) |
| 4 | The row's states (run, jump, wade, huddle, fear, climb out, cheer) are not an enum in the game: the fox is continuous from `FoxPose`, followers dispatch on sim states (`following`, `sheltered`, `banked`, `escaping`, `scattered`, …) | The API publishes the row's state names and maps each to the game's inputs per animal; a state an animal never plays is listed as unavailable, not faked. [Decision 5](decisions.md) |
| 5 | Light presets: the game expresses calm vs fire-lit as fire nearness `f.n`, rain as weather fields, and has **no night** | Calm, fire-lit and rain drive the game's own lighting and grade inputs; night is a studio-api preset built from the same lighting code at its darkest sky, marked approximate until the game has a night. [Decision 6](decisions.md) |
| 6 | S0 decision 11 (2): S1 writes plain labels for ~465 Characters values; if too much, a labelling row goes first | S1 does it, in the `.meta.ts` files, by copy.md §3's rules, with a test against machine-made labels in that set. [Decision 7](decisions.md) |
| 7 | The row says "sliders for the pose and animation numbers"; S0 decision 10 also puts colours and effects in the Characters workspace | Look-group values for the four animals, as S0 decided: Pose, Movement, Colour, Effects, Other. Rules, sound and UI values are not shown |
| 8 | E2E runs only in CI, against the game | The studio gets unit and component tests (Solid testing library, jsdom) and one Playwright smoke spec run in CI against `npm run studio`. [Decision 8](decisions.md) |

- **Should it stay?** S1 invests in nothing existing except M9.97's registry, which it is built on. Not applicable.
- **Polish items that fit here:** none.
- **Research requests:** none open for this row.
- **Research prerequisites:** none.
- **Pushes:** standing push and CI permission for `studio/s1`; merge on green CI (decision 3).

## Plan

1. `src/studio-api/`: registry re-export with the animal, section and part map; the stage (actor, state, time, light, tier, camera); `save.node.ts` with dry run and conflict check.
2. `studio/`: Solid app built to S0's spec, S0's tokens, styles and copy moved in; Vite config with the `/save` endpoint; scripts `studio`, `studio:build`, `typecheck:studio`.
3. The four checks, and CI steps for them.
4. Labels for the Characters values.
5. Delete `studio/mockups/` and the `studio:mockups` script.
6. Then QA, code review, the fix pass and the research closeout.

## Evidence

_Filled at closeout._

## R2 defect ledger

_Filled at closeout._

## Effort (R3)

_Filled at closeout._

## Research closeout

_Filled at closeout._
