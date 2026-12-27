# M9 QA report: Content onto the pipeline

QA run on `game/m9` (commits `b631926..430f1f5`), plus the QA tests and fix listed below, committed as `m9(QA): …`. Specs: [pm-spec.md](pm-spec.md), [architecture.md](architecture.md), [decisions.md](decisions.md), [README.md](README.md).

## Summary

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run typecheck:e2e` | ✅ pass. E2E specs are type-checked only and never run locally |
| `npm run knip` | ✅ pass |
| `npm run assets:check` | ✅ `assets:check: 60 entries, 12 files, contract v1, OK`, exit 0 |
| `npm run build` | ✅ pass. `find dist -name '*.glb'` is empty. `grep -rlE "test-crate\|test-quadruped\|test-tree\|test-rock\|content/fixtures\|swap=" dist/` is empty |
| `npm run assets:fixtures` re-run | ✅ `git status` is clean, so the fixtures are byte-identical (criterion 32) |
| `npx vitest run --maxWorkers=3` | ✅ 111 files, **2,463 tests**, all pass. Before QA: 111 files, 2,406 tests |
| `npx madge --circular --extensions ts,tsx src` | ✅ the same 3 baseline cycles as M7 and M8. None is in `render/three/content`, `actors/` or `audio/` |
| Parity pins | ✅ All pass. No digest or pin value in `renderParity.test.ts`, `pine.parity.test.ts` or `terrainParity.test.ts` changed since `b631926`. `renderParity.test.ts` changed only in its trace harness (decision 23). `git diff b631926 -- src/sim` is empty |
| Untouched areas | ✅ `git diff b631926 -- src/sim src/render/pixi src/copy.ts` is empty |
| E2E (`e2e/m9-registry.spec.ts`) | ⏳ CI. `game/m9` hasn't been pushed. Type-checked only |
| Engineer fix pass (`818c0f1..3b73b17`) | ✅ Findings 1, 3 and 4 and both code-review findings fixed. Every check above re-run: 112 files, **2,472 tests**, all pass, none skipped; pins unchanged (R5 "M9 fix" row) |

## Bugs and findings

| # | Severity | Finding | Where / repro | Status |
| --- | --- | --- | --- | --- |
| 1 | **Major** (criteria 5, 39f) | **`content.drawn[*].missingFrames` is hard-coded to `0`.** `contentFacts` writes `missingFrames: 0` for every id. Neither `ActorsView.drawnOf` nor `ContentTiers.drawnOf` supplies a count. So E2E 39f's "`missingFrames` stays 0 for every visual" **can't fail**: it is vacuous, the same class as M8 finding 11. Atomicity is proven at unit level: `ContentSlot`, `ContentTiers` and `SkinnedFollowers` swap in one synchronous `rebuild`. The CI-visible check is still empty | `src/render/three/content/debugPlace.ts` `contentFacts` (`drawn[id] = { form, kind, missingFrames: 0, ...d, … }`) | ✅ Fixed (`e281524`, `c92f453`, `3b73b17`; decision 52): `ContentTiers.sense()` runs on every finished play frame and counts, per id, a frame that drew no copy the renderer reached after the id had drawn once, while its consumer wanted copies. `instances` is that reached count. Unit tests in `loader.test.ts` "missing frames" (a tier swap records 0, a forced empty frame records 1); E2E 39f also asserts pine, fir, shrub, tuft and trunk draw after the switch |
| 2 | Minor (§4, criterion 42) | An audio entry that names no recipe printed `Audio entry "sfx-nope" names no sound recipe (audio ids are sfx-<SoundId>)`. The §4 template is `<json>: sound "sfx-nope" names no recipe` | `src/audio/sounds.ts` `resolveSounds` | ✅ Fixed (`6088e8a`): it now prints `content/audio/<id>.json: sound "<id>" names no recipe`. The schema makes an entry's id its file name, so the path can be derived. `sounds.test.ts` was updated to the §4 text, an intentional change |
| 3 | Minor (criterion 42) | The resolver's load problems for the **shipped** manifest (`SHIPPED.errors` in `sounds.ts`) are never surfaced: not logged, not in diagnostics. A future bad audio entry would make its sound silent (`play` returns `false`) with no error shown. Mitigated: `manifest.test.ts` asserts the audio id set equals `SoundId` both ways, and `schema.ts` rejects a bad entry at `assets:check` | `src/audio/sounds.ts` | ✅ Fixed (`e43ab0d`; decision 53): `soundErrors()` is noted into the 3D content loader at boot, so a bad entry is in `content.errors` (which every M9 E2E asserts empty). Never thrown. `prelude.test.ts` |
| 4 | Minor (§4 consistency) | An unknown swap **fixture** (`swap=fox:nope`) records `Unknown content id "nope"`, which doesn't say which swap pair caused it. An unknown swap **id** records `Swap "nope:q": unknown content id "nope"`. §4 has no template for the fixture case, so this isn't a spec breach | `src/render/three/content/loader.ts` `swap()` (the `acquire` rejection is noted by `acquire`, not by `swap`) | ✅ Fixed (`818c0f1`; decision 54): the Architect set the template `Unknown swap fixture "<fixture>" for "<id>"` (now in pm-spec §4); `swap()` checks the fixture before acquiring. Unit and E2E tests updated to it |

No production bug in the loader, slot, tiers, boot or swap paths was found by the new error-path tests. Every new case passed on the first correct run. One test of mine was wrong: it expected no Medium build after an explicit Medium request. I fixed the test, not the code.

## Shown failing (none committed)

| Guard | Temporary change | Result |
| --- | --- | --- |
| Generator guard, direct import (criterion 10) | `import { rabbit as _r } from '../species/rabbit';` at the top of `src/render/three/actors/view.ts` | ❌ `render/three/actors/view.ts → render/three/species/rabbit.ts`. Reverted |
| Generator guard, through a barrel | `export { deer } from './deer';` appended to `src/render/three/species/motion.ts`, which makes it a builder barrel | ❌ `render/three/actors/{view,backdrops,followers,foxTrail,riders}.ts → render/three/species/motion.ts` (every importer of the barrel). Reverted |
| Generator guard, `SOUNDS` | `import { SOUNDS as _S } from './soundBank';` at the top of `src/audio/AudioEngine.ts` | ❌ `audio/AudioEngine.ts → audio/soundBank.ts (SOUNDS)`. Reverted |
| `drop` removed (criterion 4) | `grep -rn "\.drop(" src` (non-test) | Empty |

All three guard rules failed together in one run of `generators.guard.test.ts` (1 failed, 3 passed). After `git checkout` of the three files, the guard is green.

## Criteria → evidence

✅ verified here · ⏳ verified by CI E2E only · ⚠️ partial (see the note) · ❌ not met (to the owner) · 👤 owner

| # | Status | Evidence |
| --- | --- | --- |
| 1 | ✅ Measure | README "Baseline (WP-0)" table: `src/**` lines, hub lines, 3D and 2D `gzip -9`, per-entry stats |
| 2 | ✅ Measure, 👤 | `git diff --name-only --diff-filter=A b631926 HEAD \| grep -iE '\.(png\|jpe?g\|webp)$'` is empty. The before-shots are the owner's |
| 3 | ✅ Unit, Type | `loader.test.ts` `describe.each(model, kit)` "tier swaps of a %s consumer". `debugPlace.test.ts` "a batch (non-model) id…" and "a kit id (a tree)…" (QA). Views pick by `form` (`actors/view.ts` `h.form === 'model'`, `ContentTiers.claim(id, forms)`). `tsc` passes |
| 4 | ✅ Unit | `loader.test.ts` "keeps a handle shared by two consumers drawable until both release it". "two consumers of one authored entry: the first stepping down never frees the tier the second still draws" (QA). `.drop(` is gone |
| 5 | ✅ Unit, ⚠️ E2E | `loader.test.ts` "swaps tiers in one step once the new handle has loaded…" and "an authored entry rebuilds from the new tier once it loads…" (model and kit). `debugPlace.test.ts` "a tier change swaps every instance on one frame…". `poseQuadruped.test.ts` "a tier swap drops the old copies at once…". E2E 39f's `missingFrames` is vacuous (finding 1) |
| 6 | ✅ Unit | `loader.test.ts` "ends on the last tier asked for when stepped down twice…" and "stepped down twice mid-load, an authored entry ends on the last tier…" (model and kit) |
| 7 | ✅ Unit | `loader.test.ts` "keeps the last good handle when a later tier fails", "a failed load keeps the authored entry drawing its old tier" (model and kit), and "a failed tier load of a critical authored entry is not retried, not rebuilt on a later ask, and records exactly one error" (QA, model and kit). `debugPlace.test.ts` "a failed tier drop keeps the last good tier drawn and records one error" |
| 8 | ✅ Unit | `loader.test.ts` "never installs a result that arrives after a restart" and "disposes a result that arrives after destroy…". "torn down mid-load (views first, then the loader)…" and "torn down mid-load (loader first, then the views)…" (QA, model and kit) check that each handle is freed exactly once, nothing is rebuilt, and there is no error. `boot.test.ts` covers aborts |
| 9 | ✅ Review, Type | `src/render/three/content/generators/{fox,followers,trees,props,rock,scenery,index}.ts`, keyed by `GeneratorName`. The guard holds the no-builder-in-views rule |
| 10 | ✅ Unit | `generators.guard.test.ts` "finds no forbidden import" and "flags a direct builder import, one through a barrel, and a SOUNDS import…". Shown failing on the real tree (above) |
| 11 | ✅ Unit | `generators.guard.test.ts` "has a generator for every production manifest and a production manifest for every generator". `knip` passes |
| 12 | ✅ Unit, ⏳ E2E | `debugPlace.test.ts` "a batch id…", "a kit id (a tree) places lit LOD0 copies…" and "a kit tier change swaps every copy…" (decision 60). E2E "?asset=rabbit…" and "?asset=pine places two LOD0 copies…" |
| 13 | ✅ Unit, E2E (local, CI pending) | `debugPlace.test.ts` "runs the fox gait at a trot while the fox stands, advancing every instance each frame (criterion 13, decision 58)" and the `?count=` phase check; `m8-assets.spec.ts` (d) and "?count=15 places 15 instances, each on its own gait phase". `FoxGaitDriver` deletion is decision 28; the real-pose copy it introduced is superseded by decision 58 |
| 14 | ✅ Unit, Measure | `manifest.test.ts` "ships the procedural, critical visual entries…" and "ships one procedural, non-critical sfx-<SoundId> audio entry per sound bank recipe…". `assets:check` OK |
| 15 | ✅ Unit | `manifest.test.ts` "ships the procedural, critical visual entries: skinned species (quadruped fox, rabbit, deer; bird owls), static trees…" |
| 16 | ✅ Review | The production id list equals criterion 14 exactly (`manifest.test.ts`), so no entry exists for stream or meadow refuges, cards, sky and so on. `backdropRows.test.ts` "rowSpecies" draws far rows by tree id |
| 17 | ✅ Unit | `biomes/registry.test.ts` "names its trees, props and scenery pieces by production content id… (M9 criterion 17)". Pine parity is unchanged |
| 18 | ✅ Unit | `boot.test.ts` "compiles only after every critical entry is ready…", plus the abort during preload, the throwing attach and the abort during compile |
| 19 | ✅ Unit, ⏳ E2E | `criticalBoot.test.ts` "waits for every critical preload…". E2E "(19) every critical visual is preloaded by the first drawn frame" |
| 20 | ✅ Unit, Measure | `manifest.test.ts` "keeps audio off the visual path, fixtures included". The loader preloads only the visual registry. Build: `sfx-*` ids are in `index-*.js` only, never in `ThreeRenderer-*.js` |
| 21 | ✅ Measure | `src/render/three/actors.ts` (850 lines at `b631926`) is gone. Largest `actors/*`: `view.ts` 248, `fox.ts` 248, `followerStates.ts` 220 |
| 22 | ✅ Unit | `species.test.ts` "FOLLOWER_MOTION equals the pre-M9 ActorBuilder snapshot (b631926)": "keeps the %s motion values" for rabbit, deer, owlet and parent-owl, and "keeps each follower look row and its config references" (QA). These are literal values read from `b631926`'s builders. `ACTOR_ART` is unchanged since `b631926` |
| 23 | ✅ Unit | `renderParity.test.ts` "keeps every phase hash (calls into parts, GL calls, scene state) unchanged" over its recorded seeded frames, with no re-pin |
| 24 | ✅ Unit | `poseQuadruped.test.ts` `describe.each(rigs)` "on %s": rest, gait, airborne, fold and head look, per bone |
| 25 | ⚠️ Unit, Review | `poseQuadruped.test.ts` "grows one copy per pushed animal up to the cap…" (pooling to the cap). **No test measures per-frame allocation after warm-up**: review only (gap) |
| 26 | ⚠️ Review, ⏳ E2E | Selection is `h.form === 'model'` at `actors/view.ts:86`. No unit test builds `ActorsView` with a model rabbit (gap). E2E "(33, c)" asserts the rabbit draws `form: model, kind: authored` |
| 27 | ✅ Measure | `ThreeRenderer.ts` 198 → 198, `loop.ts` 239 → 239 |
| 28 | ✅ Unit | `forest.test.ts`, `props.test.ts`, `treeKit.test.ts`, `renderParity.test.ts` and pine parity: all pass with no re-pin |
| 29 | ✅ Unit | `treeConform.test.ts` "bakes it to unit height on y = 0, trunk then foliage, with aPart from the material names and no cards" and "fails a tree whose material is not trunk or foliage, naming the file" |
| 30 | ✅ Unit | `propPack.test.ts` "bakes a static model into the log slot…" and "fills all three boulder variants from one authored boulder, and a stump on the same path" |
| 31 | ✅ Unit | `rockFit.test.ts` "stretches the model over the boulders span and height…", "gives two refuges of different size two different scales" and "fits again from scratch…" |
| 32 | ✅ Measure | `assets:fixtures` re-run leaves `git status` clean. `dist/` has no `.glb` and no fixture id |
| 33 | ⏳ E2E, ✅ Unit | E2E "(33, c) the fox and the rabbits draw the authored fixture…" and "(33, c) each fixture draws in its gameplay view…". `loader.test.ts` "debug swaps" and "static swaps" |
| 34 | ✅ Unit, ⏳ E2E | `actors/fox.test.ts` "rides the snout on the handle's mouth socket…" and "a tier swap rebuilds it from the new handle…" |
| 35 | ✅ Unit, ⏳ E2E | "(35, d) every skinned rabbit stays within 0.05 m of its batch twin over 60 drawn frames, and its legs move": `x` is the drawn `body` bone's world x, `twinX` the batch matrix applied to its rest point (decision 51), so the check can fail. `poseQuadruped.test.ts` proves an offset copy root and a shifted body bone are both detected |
| 36 | ⚠️ Measure, ⏳ E2E | No headless unit replay exists (gap). Structural evidence: `git diff b631926 -- src/sim` is empty and swaps live in `render/three` only. E2E "the same seed and autopilot give the same outcome with and without the swap" |
| 37 | ✅ Unit, Review | `validate.test.ts` "rejects an authored bird and authored scenery (contract v1.1 exceptions)" with the exact §4 texts. `schema.ts`. The contract, README and ROADMAP M9 row state both exceptions |
| 38 | ✅ Unit | `loader.test.ts` "puts an authored skinned quadruped in place of the deer, and refuses it for the parent owl" (QA). "draws a static tree as pine, and a static model as log, boulder, stump or refuge-rock" |
| 39 | ✅ Unit, ⏳ E2E | (a, b, g) plain run. (c, d, g) quadruped swaps. (c, g) static swaps. (e) outcome. (f) High → Low: `missingFrames` is a real per-id count (decision 52, `loader.test.ts` "missing frames"), and pine, fir, shrub, tuft and trunk must still draw after the switch. QA added "authored swaps across a quality change", which uses every swap at once: each authored entry reaches `tier: low` and stays `authored`, with no error |
| 40 | ⏳ CI | The only change to an existing spec is `m495-trees.spec.ts`'s `SPECIES` import path (no behaviour change) |
| 41 | ✅ Unit | `manifest.test.ts` "ships one procedural, non-critical sfx-<SoundId> audio entry per sound bank recipe…" (both ways) |
| 42 | ✅ Unit | `sounds.test.ts` "reports one error for an entry that names no recipe, keeps the rest, and never throws" (now on the §4 text, finding 2) and "has no recipe for a SoundId without an entry…" |
| 43 | ✅ Unit, ⏳ E2E | `sounds.test.ts` "resolves every SoundId to its sound bank recipe…": `sound(id) === SOUNDS[id]`, so the recipe object is identical. "plays %s live and offline from the recipe the resolver returns, with the same build arguments", 41 cases (QA). jsdom can't render real samples, so "sample for sample" follows from the same recipe object and the same arguments. E2E "each SoundId renders an audible, unclipped one-shot from its audio entry" (QA) renders all 41 through the real `OfflineAudioContext`. Existing audio tests are unchanged since `b631926` |
| 44 | ✅ Review | Since `b631926`, the only `src/audio` diffs are `AudioEngine.ts` (two `SOUNDS[id]` reads become `sound(id)`) and `soundBank.ts` (`SoundDef` exported). Ambience and music modules are untouched |
| 45 | ✅ Measure, Unit | Built chunks: `sfx-jump` appears only in `index-*.js` and `refuge-rock` only in `ThreeRenderer-*.js`. `manifest.test.ts` "keeps audio off the visual path…". `assets:check` validates all 60 entries together |
| 46 | ✅ Unit, Measure | GOLDEN, `loop.trace` (`9975fc25`), render, terrain and pine parity pass. No pin value changed. `src/sim` diff is empty |
| 47 | ✅ Unit | `renderParity.test.ts` traces moved methods under their old labels (decision 23). Digests are unchanged |
| 48 | ❌ Measure, to the owner | +4.30% (`38,462` vs `36,878`; goal ≤ 2%). Decision 49. QA's fix adds 1 line (a comment) |
| 49 | ✅ Measure | No module added since `b631926` is over 250 lines. Pre-existing modules over 250 shrank or grew by ≤ 19 lines (`forest.ts` 285 → 304, `rendererHost.ts` 349 → 350) |
| 50 | ❌ Measure, to the owner | 3D path +8,372 B (goal ≤ 3,000). Decisions 32 and 49 |
| 51 | ⚠️ Measure, 👤 | `src/render/pixi` diff is empty. The 2D path is +1,424 B from the audio manifests: K9, decision 48, awaiting the owner |
| 52 | ✅ Review | README status line and yardstick table name each overrun with its number. Decisions 32, 43, 48 and 49 |
| 53 | 👤 | Owner after-shots and playtest |
| 54 | ⏳ E2E, 👤 | The existing reduced-motion, reduced-flash and 2D specs are unchanged |
| 55 | ✅ Unit, Review | `contract.test.ts` "says which contract version it is" and "names every bone, socket, size class, tree material, generator…". `asset-contract.md` v1.1 changelog |
| 56 | ✅ Review | `tech.md` §5.10 states that "The registry rule covers **the 3D renderer and audio only**" (decision 1). §5.11 names `actors/*` and the generators |
| 57 | ✅ Review | The ROADMAP M9 row notes the Pixi scope and the owl exception. ASSET_ROADMAP A2 logs the deletion of the batch path and its tests. The ✅ is added at close |
| 58 | ✅ Review | README: WP-0 and final yardsticks, hub and `actors/*` lines, per-entry stats, and "Swapping a model after M9" |
| 59 | ✅ Review | `decisions.md` rows 1–50 use the R1 columns and vocabularies. Removals are rows (for example 28 and 46) |
| 60 | ✅ | The R2 ledger below |
| 61 | ✅ Review | README "Models used (R3)" and the dates, hours, sessions and loops |
| 62 | ✅ Review | `decisions.md` "R5 pinned-test failures" has one row per WP, including WP-2's harness failure |

**Coverage (62 criteria):**
- **50** are verified here by unit tests, measurements or review. Criteria 12, 19, 33, 34 and 43 also have an E2E half that only CI runs.
- **3** can be verified by CI E2E only: 35, 39 and 40.
- **5** are partial: 5 (unit-verified; its E2E half, 39f, is real since the fix pass but runs on CI only), 25, 26, 36 (no unit test; review, structure or E2E cover them) and 51 (K9 is with the owner).
- **2** are not met (❌): the yardstick overruns 48 and 50, with the owner.
- **2** need the owner: 53 and 54 (the E2E half of 54 runs on CI).

## R2 defect ledger

One row per defect found in M9. `Stage found` is where it was caught. `Escaped-to` is the furthest stage it reached undetected.

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9 | unit (`renderParity.test.ts`) | WP-2 (tier swaps), engineer dev loop | Minor (harness, not pixels) | tests | none (caught before commit) | `54c8ae3` (`ActorsView.pushBackdrops` stays the traced method; R5 row) |
| 2 | M9 | qa | QA | Major | render (debug diagnostics) / tests | e2e: 39f's `missingFrames` assertion is vacuous | `e281524`, `c92f453`, `3b73b17` |
| 3 | M9 | qa | QA | Minor | audio | qa (no player impact; dev-facing message) | `6088e8a` |
| 4 | M9 | qa | QA | Minor | audio | qa (latent: no shipped entry fails today) | `e43ab0d` |
| 5 | M9 | qa | QA | Minor | render (content loader) | qa (dev-facing message) | `818c0f1` (finding 4; a defect once the Architect set the §4 template) |
| 6 | M9 | code-review | code review | Major | render (debug diagnostics) / tests | e2e: 35d's twin check compared a copy root with the matrix just decomposed into it, so it could not fail | `d643d57` |
| 7 | M9 | code-review | code review | Major | render (debug diagnostics) / tests | e2e: 39f `missingFrames` hard-coded 0 (duplicates row 2; counted once in totals) | `e281524`, `c92f453`, `3b73b17` |
| 8 | M9 | unit (`renderParity.test.ts`) | engineer fix pass | Minor (harness, not pixels) | tests | none (fixed before the docs commit; never pushed) | `c92f453` (the `e281524` inline of `ActorsView.pushBackdrops` is undone; R5 row) |
| 9 | M9 | ci | CI (PR #13 asset plan) | Major | audio (content ids) / tests | ci: 41 `sfx-<camelCase>` ids broke CI's `[a-z0-9_-]` id rule; the schema now enforces it | `529a012` |
| 10 | M9 | ci | CI (PR #13 E2E) | Major | tests | ci: `untilDrawn` closed over `id` in a serialised page function (`ReferenceError`), failing six m9-registry E2E tests; E2E runs on CI only | `3a444d6` |
| 11 | M9 | ci | CI (PR #13 E2E) | Major | render (debug placement) | ci: decision 28's real-pose copy left placed quadrupeds still while the fox stood and on one shared phase (M8 33d and `?count=15` regressed); the unit test had been rewritten to expect one shared bend | `82868a9` (decision 58) |
| 12 | M9 | ci | CI (PR #13 asset plan) | Minor | tests (CI asset plan) | ci: changed procedural and audio entries were listed for previews; a second copy of `SAFE_ID` | `5ac350d` (decision 59) |
| 13 | M9 | e2e | CI fix pass (local E2E run) | Minor | tests | ci: 35d watched idle rabbits (stride 0), so its leg check could not pass; masked in CI by row 10 failing the serial step before it | `9722dbd` |
| 14 | M9 | ci | CI (PR #13 asset-preview) | Major | render (debug placement) | ci: an authored tree conforms to a `kit` and `DebugPlace` placed models only, so `test-tree`'s preview failed at every tier (M8's tree preview regressed) | `d6b544f` (decision 60) |
| 15 | M9 | ci | CI (PR #13 E2E, flaky) | Minor | render (debug diagnostics) | ci: `SkinnedFollowers.retarget` emptied its copy pool but kept this frame's count, so a diagnostics read between an authored rabbit's Low swap landing and the next frame threw (`reading 'inst'`); the 39f authored-swap E2E failed once and passed on retry. Not player-facing: `shown` is read only by diagnostics and `sense()`, both after `begin` | `574108e` (unit: "reads as drawing nothing between a tier swap…") |
| 16 | M9 | ci | CI (PR #13 E2E, flaky) | Minor | tests | ci: pre-existing (M6). The M6 lifecycle 2D audio check sampled `nodes` right after `advance` burst 5 s of one-shots, so in-flight voices (machine-speed dependent) spread it past 60 (`164 147 133 153 173 193`). It now samples once paused voices drain to 0 (a leaked voice fails the poll) and checks the ≤ 24 cap on the burst | `FIXCOMMIT` |

Not counted as defects: the yardstick overruns (decisions 32, 43, 48, 49, 55), which are measured outcomes taken to the owner. Row 7 is the code review's report of row 2 and is not counted twice. No commit message between `b631926` and `3b73b17` records any other defect fix.

## Tests added by QA (57 unit tests, 5 E2E tests)

| File | Test | Covers |
| --- | --- | --- |
| `src/render/three/content/loader.test.ts` | "a failed tier load of a critical authored entry is not retried, not rebuilt on a later ask, and records exactly one error" (model, kit) | 7, §5 |
| same | "torn down mid-load (views first, then the loader)…" (model, kit) | 8 |
| same | "torn down mid-load (loader first, then the views), every handle is freed exactly once…" (model, kit) | 8 |
| same | "two consumers of one authored entry: the first stepping down never frees the tier the second still draws" (model, kit) | 4, §5 |
| same | "puts an authored skinned quadruped in place of the deer, and refuses it for the parent owl" | 38, 37 |
| same | "records one error naming the swap pair for a fixture id the manifest lacks, and keeps the fox procedural" (renamed in the fix pass) | §4 |
| `src/render/three/content/debugPlace.test.ts` | "a kit id (a tree) places nothing and reports once that it is not placeable" (now "places lit LOD0 copies", decision 60) | 12, §4 |
| `src/render/three/species/species.test.ts` | "keeps the %s motion values" (rabbit, deer, owlet, parent-owl) and "keeps each follower look row and its config references" | 22 |
| `src/audio/sounds.test.ts` | "plays %s live and offline from the recipe the resolver returns, with the same build arguments" (×41 SoundIds) | 42, 43 |
| `e2e/m9-registry.spec.ts` | "?asset=pine…" and "?asset=rabbit… places nothing, keeps playing and reports once that a kit/batch is not placeable" (pine now places copies, decision 60) | 12 |
| same | "an unknown swap id or fixture records one error each and every entry keeps drawing procedurally" | §4 |
| same | "Quality → Low mid-run: each authored entry moves to its Low tier, still authored and drawing, with no error" | 5, 39f (authored path) |
| same | "each SoundId renders an audible, unclipped one-shot from its audio entry" | 43 (real offline path) |

## Stale or weak tests updated

- `sounds.test.ts` "reports one error for an entry that names no recipe…" now asserts the §4 template (finding 2). This is an intentional behaviour change.
- No passing test was weakened. The 39f `missingFrames` assertion was left as written and became real in the engineer fix pass (finding 1).
- CI fix pass: `debugPlace.test.ts` now expects each placed instance on its own gait phase, advancing while the fox stands (decision 58), restoring M8's contract; its `?count=` test expects 15 distinct bends where the M9 version expected one. 35d fast-forwards to a following rabbit before watching legs (row 13); its assertions are unchanged. Both are intentional.
- Fix pass: the unknown-fixture unit and E2E tests now expect `Unknown swap fixture "nope" for "fox"` (finding 4), and the 35d unit test reads the drawn body bone, so its expected x is the fitted body point, not the copy root (decision 51). Both are intentional changes.

## E2E flake assessment (QA additions)

| Test | Est. cost | Risk | Notes |
| --- | --- | --- | --- |
| `?asset=pine` / `?asset=rabbit` | ~10 s each | Low | Same shape as M8's `?asset=nope` test: frame-counted, error polled with `until` |
| Unknown swap id or fixture | ~15 s | Low | Waits on `untilDrawn(fox)`. Errors are recorded at preload, before the first frame |
| Authored swaps across Quality → Low | 60–180 s | **Medium** | High on software WebGL is slow. It uses the same keyboard path and 60 s timeouts as the existing 39f test. Rebuilds load Low files asynchronously, so `expect.poll` waits up to 90 s for every tier to drop. Five authored swaps at once is the heaviest M9 page |
| Every SoundId offline | ~20–40 s | Low to medium | 41 one-second `OfflineAudioContext` renders at 48 kHz. Bounds are deliberately loose (`-100 < peakDb < 0`): a missing recipe gives −∞. If CI shows a legitimately quiet recipe under −100 dBFS, it is a real finding, not flake |

## Commands and results

| Command | Result |
| --- | --- |
| `npm run typecheck` | ✅ |
| `npm run typecheck:e2e` | ✅ |
| `npm run knip` | ✅ |
| `npm run assets:check` | ✅ 60 entries, 12 files |
| `npm run build` | ✅. No `.glb` or fixture id in `dist/` |
| `npx vitest run --maxWorkers=3` | ✅ 111 files, 2,463 tests (QA); 112 files, 2,472 tests after the engineer fix pass |
| `npx madge --circular …` | ✅ 3 baseline cycles |
| `git diff b631926 -- src/sim src/render/pixi src/copy.ts` | ✅ empty |

## Coverage gaps (only CI or the owner can close)

- **CI E2E:** criteria 12 (E2E half), 19, 33–36, 39 (a–g), 40, 43 (real render) and 54. None of `e2e/m9-registry.spec.ts` has run, so the first push is the first run.
- **Unit gaps** (review, structure or E2E cover them today):
  - Criterion 25: no allocation-after-warm-up measurement for `SkinnedFollowers`.
  - Criterion 26: no `ActorsView` unit test with a skinned model rabbit.
  - Criterion 36: no headless swap replay. `src/sim` is untouched and swaps are render-only.
- **Owner:** criteria 2 and 53 (before and after shots, playtest), K9 (decision 48), and the overruns for criteria 48 and 50 (decisions 32 and 49).
