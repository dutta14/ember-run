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

Engineer pass, branch `studio/s1` (base `3d012bb`). Local runs on macOS; CI not yet run.

| Item | Result |
| --- | --- |
| API surface (`src/studio-api/index.ts`, the only browser door) | Registry map: `ANIMALS`, `SECTIONS`, `PARTS`, `animals()`, `tunables(animal)`, `allTunables()`, `placementOf`, `valueOf`, `savedValueOf`, `changedKeys`. States: `STATE_IDS`, `states(animal)`, `isAvailable`. Lights: `LIGHT_IDS`, `lights()`, `TIERS` (high, medium, low). Stage: `createStage(canvas, options)`, `disposeStage`, `Stage`, `defaultOrbit`. Values: `setValue(key, v)` (writes the live config, rebuilds what reads at construction), `pendingChanges()`, `saved(values)`. Save protocol types from `saveTypes.ts`. Node only: `save.node.ts` (`previewSave`, `save`), imported by `studio/vite.config.ts` alone (decision 9) |
| Stage matrix (`src/studio-api/stage.test.ts`, fake WebGL renderer, no real GL) | Every animal × every available state × 4 lights × 3 tiers builds and renders without error: 24 animal-states (fox 3, rabbit 7, deer 7, owlet 7; fox huddle, fear, climb out, cheer listed unavailable, decision 14) × 4 × 3 = **288 combinations**, pass. Plus time replay, loop/stop, refusal of an unavailable state, and live vs saved rebuild |
| Check 1: CI typechecks and builds the studio | `ci.yml` build job gains `npm run typecheck:studio`, `npm run studio:build` and "No studio code in dist" (grep of `dist/`). **Fail demo:** appending `export const broken: number = 'x';` to `studio/src/format.ts` → `typecheck:studio` exits 2 (`TS2322`); reverted → exit 0 |
| Check 2: import guards, both directions (`studio/studio.guard.test.ts`, plus the layering guard's new edge: game code never imports `src/studio-api/`) | **Fail demo:** adding `studio/src/leak.ts` (imports `src/config/rules/fox`) and `src/ui/leak2.ts` (imports `studio/src/App`) → "has no forbidden import in either direction" fails, naming both; removed → 4/4 pass. Fixtures in the test pin each direction and the `save.node` exception |
| Check 3: sliders come from the registry (`src/studio-api/registry.test.ts`) | **Fail demos:** (1) a stale rule: renaming the placement `followerMotion.owlet` → `followerMotion.owlett` in `registry.ts` → "every rule still matches a key" fails with `['followerMotion.owlett']`; reverted → 7/7. (2) It caught a real hard-coded key (`rabbitPose.ears` in a `store.ts` comment) during the build; reworded. A fixture pins the hard-coded-key scan |
| Check 4: save round-trips (`src/studio-api/save.test.ts`, on a temp copy of the repo's config) | **Fail demo:** changing the writer's `renameSync(tmp, abs)` to write `${abs}.copy.ts` (a save the game doesn't read) → 3 of 7 fail (in-place rewrite, round trip, conflict); reverted → 7/7. Covers in-place literal rewrite with every other byte unchanged, read-back, preview and dry run writing nothing, conflict writing nothing, refusal of read-only/unknown/non-Characters keys, number and colour formatting |
| Labels (decision 7, 16) | **517** Characters values relabelled across 8 `.meta.ts` files (labels, units, notes; metadata only, value pins and parity tests unchanged). `src/studio-api/labels.test.ts` (4 tests). **Fail demo:** restoring `fox.meta.ts`'s original labels → 114 offenders ("Body #1" has a # number, "Fox tail seg" has the code word "seg" …); restored → pass |
| Unit tests | `main`: 146 files, 3,381 tests. Branch: **159 files, 3,470 tests**, all pass (+13 files, +89 tests). New: `src/studio-api/{states,lights,registry,save,stage,labels}.test.ts`, `studio/studio.guard.test.ts`, `studio/src/{store,format,App}.test.ts(x)`, `studio/src/components/{Row,Dialogs,TuningPanel}.test.tsx` |
| E2E | `e2e/studio.spec.ts`, a second Playwright project with `npm run studio` as its web server (decision 23): title, canvas draws (> 8 colours sampled), Save… disabled, a keyboard nudge marks the row Unsaved, preview shows "Save 1 change" and the diff line, Escape closes, no console errors. `npm run typecheck:e2e` passes. **Not run locally** (the config runs in CI only); the same steps ran green in a local probe script |
| Game bundles | `dist/` built from `main` (temporary worktree, removed) and from this branch: **identical**: 20 files, same hashed names, 2,013,699 bytes; JS gzip -9 total 589,777 on both (ThreeRenderer 941,325 / 274,080; index 305,857 / 96,741). No studio strings in `dist/` |
| Studio bundle | `studio/dist/` (gitignored): `index.html`, `index-*.js` 1,188,359 B, gltf chunk 49,883 B, CSS 48,414 B |
| Typecheck, knip, builds | `npm run typecheck`, `typecheck:studio`, `typecheck:e2e`, `knip` (clean, nothing ignored), `build`, `studio:build`: all pass |
| Local browser check (Playwright script, 1440×900, port 5191) | All 4 animals render (530/390/287/581 colours sampled); fire-lit and night darker than calm; tiers switch; compare shows two panes; slider moves a value; save preview opens with the diff; Escape returns focus to Save…; ⌘Z returns to All saved; 0 console errors. Screenshots compared with the S0 mockups by eye. Bugs found and fixed: save middleware path, store created outside a Solid root, "Save failed" stuck after undo (decision 19), compare panes cropped, keyboard nudge float noise (decision 18) |
| Real save round trip (dev server) | A stale `from` → conflict, nothing written. `foxLook.FOX_TAIL_SEG` 0.042 → 0.05 previewed and saved: exactly one line changed (`src/config/look/actors/fox.ts:6`); the page did not reload. A second stale save → conflict, `written: false`. File restored with `git checkout`; tree clean |
| Not verified | CI run; E2E in a browser via Playwright's config; port 5180 locally (held by an unrelated app; local runs used 5191); the owner's exit test (a rabbit tune seen in the game) beyond the dev-server round trip above; night is approximate (decision 6); grade pass not applied in the stage (decision 13); integer-like counts shown with two decimals because their meta kind is `number` |

## R2 defect ledger

_Filled at closeout._

## Effort (R3)

_Filled at closeout._

## Research closeout

_Filled at closeout._
