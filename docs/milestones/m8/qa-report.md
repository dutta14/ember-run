# M8 QA report: Asset pipeline + asset contract

QA run on `game/m8` (commits `be2a247..72c516f` after `fd0e11b`), plus the QA tests and fixes listed below, committed as `test(m8): QA …`. Specs: [pm-spec.md](pm-spec.md), [architecture.md](architecture.md), [decisions.md](decisions.md).

## Summary

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run typecheck:e2e` | ✅ pass (the E2E spec is type-checked only; it never runs locally) |
| `npm run knip` | ✅ pass |
| `npm run assets:check` | ✅ `assets:check: 3 entries, 6 files, contract v1, OK`, exit 0 |
| `npm run build` | ✅ pass. `dist/` has no `.glb` and `grep -rlE "test-crate\|test-quadruped\|fixtures" dist/` is empty (it wasn't before QA, see bug 3) |
| `npx vitest run --maxWorkers=3` | ✅ 101 files, **2,336 tests**, all pass (97 s). Before QA: 100 files, 2,326 tests |
| `npx madge --circular --extensions ts,tsx src` | ✅ the same 3 baseline cycles, none in `src/content` or `render/three/content` |
| Parity pins | ✅ `git diff fd0e11b` is empty for `world.test.ts` (GOLDEN), `loop.trace.test.ts` (`9975fc25`), `renderParity.test.ts`, `terrainParity.test.ts` and `pine.parity.test.ts`, and all of them pass |
| E2E (`e2e/m8-assets.spec.ts`) | ⏳ CI. `game/m8` hasn't been pushed, so no CI run exists. Type-checked only |
| CI jobs (criteria 35, 36) | ⏳ CI. They need a push or dispatch |

## Bugs and findings

| # | Severity | Finding | Where / repro | Status |
| --- | --- | --- | --- | --- |
| 1 | **Major** (criteria 26, 27) | `assets:check` **crashed** on a malformed file instead of printing a problem line. `gltf-validator`'s `validateBytes` rejects with `undefined` on empty or garbage bytes. It also passes glTF JSON saved as `.glb`, which `WebIO.readBinary` then throws on. So an empty or zero-byte tier file (the commonest broken export) killed the run with no file name | `scripts/assets/checks.ts` `checkGlb`; an empty `low.glb` in the repo | ✅ Fixed: header and magic are checked before `validateBytes`. Files under 12 bytes print `not valid glTF: 1 errors, first: GLB_UNEXPECTED_END_OF_HEADER Unexpected end of header. at byte 0`, and a wrong magic prints `… GLB_INVALID_MAGIC Invalid GLB magic value (0x…). at byte 0`. The codes and texts are gltf-validator's own (`ISSUES.md`), in the existing §4 `not valid glTF:` template. 4 new cases plus one repo-level case |
| 2 | Minor (criterion 2, "one line per problem") | An invalid content entry **cascaded**: its problem line, plus one `not referenced by any content entry` per tier `.glb`, so 4 lines for 1 problem. This was hidden because the manifest `it.each` asserted only `problems[0]` | `scripts/assets/validate.ts` orphan check | ✅ Fixed: the tier paths of any parsed entry JSON count as referenced, even when the entry is invalid. The `it.each` now asserts `toEqual([want])` |
| 3 | **Major** (criterion 17, literal) | After `npm run build`, `grep -rl "test-crate\|test-quadruped\|fixtures" dist/` **matched** the ThreeRenderer chunk. That came from the `entryPath` regex and the `'assets/fixtures'` literal in `parseManifest`. No fixture file or bytes shipped | `src/content/manifest.ts` | ✅ Fixed: the asset root is derived from the entry path (`['assets', ...path.split('/').slice(1, -2)]`), so the word never appears in production code. Manifest tests unchanged and green |
| 4 | Test gap (criterion 17, CI) | Nothing in CI ran criterion 17's build check | `.github/workflows/ci.yml` | ✅ Fixed: a "No fixtures in dist" step after `npm run build` in the `build` job. **Shown failing:** with the `noFixtures` plugin turned off (`apply: 'serve'`), the build emits 6 fixture `.glb` files and the step's `find` fails. Reverted |
| 5 | Test gap (criteria 13, 14) | No test drove the real boot: preload gating `create`, a critical failure rejecting it, and `loadRenderer` falling back to 2D | — | ✅ Fixed: `criticalBoot.test.ts` (3 tests). Removing `r.stage.ready` from boot's `Promise.all` fails all 3 (reverted) |
| 6 | Test gap (criteria 11, 13) | The tier-swap test resolved in one tick, so "no empty frame **while loading**" and "a failed later tier keeps the last good one" weren't proven at the placement level | `debugPlace.test.ts` | ✅ Fixed: 2 tests. One holds a gated Low build open for 6 frames, checking High roots drawn and visible every frame. The other checks that a failed Low keeps High and records exactly one error. Shown failing (reverted): the slot clearing `current` on request fails 5 tests, dropping the stale-generation check fails 2 loader tests, and dropping the destroyed check fails the destroy test |
| 7 | E2E flake (criterion 33 f, g) | (f) released the ArrowLeft brake only on success, so a failed (f) left it held under (g) and (d). A fox killed during the hold was reported as a colour timeout after 180 s. In (g), `radio.check()` and `click()` wait for the element to be stable across animation frames; one paused High frame takes seconds on software WebGL (34 s locally) | `e2e/m8-assets.spec.ts` | ✅ Hardened (see E2E flake assessment) |
| 8 | Observation (criterion 33) | The spec says "Low quality unless the tier is under test". The suites start at High because (f) must run at High ([decision 32](decisions.md)): on Low a static crate warms only ΔG 12 | — | No action: decided |
| 9 | Observation | `src/render/three/backdropRows.test.ts` timed out once in a full-suite run during M8 | See the backdropRows section | No action: load-only, M7 code, not touched |
| 10 | **Major** (code review 1; criteria 10, 47) | Authored instances **leaked a bone texture** per instance on every install or tier swap: `SkeletonUtils.clone` gives the contour `SkinnedMesh` its own skeleton copy, and `install` freed only the one `instantiate()` reported | `gltf.ts`, `debugPlace.ts` | ✅ Fixed ([decision 34](decisions.md)): one skeleton per instance, `ContentInstance.dispose()`. `gltf.test.ts` "binds every skinned mesh of an instance (lit and contour) to its one skeleton, and dispose() frees it" (fails with the rebind removed: 2 skeletons); `debugPlace.test.ts` tier-swap test asserts 2 `Skeleton.dispose` calls |
| 11 | **Major** (code review 2; criteria 11, 33g) | **`missingFrames` could never be non-zero**: it counted only while the shown handle was `null`, which never recurs after the first install. QA's "keeps drawing the old tier on every one of them" test checked the scene every frame itself and held; its final `missingFrames: 0` and E2E (g) proved nothing | `debugPlace.ts` | ✅ Fixed ([decision 35](decisions.md)): counted in `sense` from the scene graph just drawn. The unit helper now calls `sense` every frame. New test "counts every play frame whose drawn scene reaches no placed mesh as missing". **Shown failing:** a swap that removes the old instances a frame before adding the new ones fails both tier-swap tests with 1 missing frame (reverted) |
| 12 | Minor (code review 3; criterion 27) | `assets:check` **skipped the inverse-bind check** when a skin had no `inverseBindMatrices` (glTF: identity) | `checks.ts` | ✅ Fixed ([decision 36](decisions.md)): checked as identity. `validate.test.ts` "checks a skin with no inverse bind matrices as identity, so joints away from the origin fail" (fails with the old skip) |
| 13 | Minor (code review 4; criterion 47) | `DebugPlace.update` allocated the `applyMood` mood literal every frame | `debugPlace.ts` | ✅ Fixed ([decision 39](decisions.md)): one reused field |
| 14 | **Major** (code review 5; criteria 25, 35) | `assets:check` (and `assets:fixtures`) **did nothing and exited 0** when run through a symlinked path: the main-module check compared strings | `validate.ts`, `make-fixtures.ts` | ✅ Fixed ([decision 37](decisions.md)): `repo.ts` `isMain` compares real paths; `validateRepo` fails with no content entry. `repo.test.ts` (symlinked path), `validate.test.ts` "fails when it finds no content entry at all…"; shown locally: `node <symlink>/scripts/assets/validate.ts` prints the OK summary |
| 15 | **Major** (code review 6; criterion 36) | The `asset-preview` filter derived ids from paths with a regex, so a `.glb` named freely (`assets/trees/oak_high.glb`, `oak/lod0.glb`, folder ≠ id) produced no id and the job **ended green with no preview** | `.github/workflows/ci.yml` | ✅ Fixed ([decision 38](decisions.md)): `scripts/assets/changed-ids.ts` maps through `source.tiers` and fails on a changed file with no entry. `changed-ids.test.ts` (4 tests); the step run locally on the branch's whole diff prints `fox,test-crate,test-quadruped` |

Production code changed by QA: `scripts/assets/{checks,validate}.ts` (bugs 1, 2) and `src/content/manifest.ts` (bug 3; production `src/**` +2 lines, on top of the owner-accepted overrun in decision 28).

Findings 10–15 came from code review and were fixed by the game engineer's iteration pass (`fix(m8): code review fixes`).

## Shown failing (task item 1; none committed)

| Guard | Temporary change | Result |
| --- | --- | --- |
| Layering guard (criterion 42), sim side | `import { loadManifest } from '../content/manifest';` appended to `src/sim/world.ts` | ❌ `sim/world.ts → content/manifest: the sim never reads content`; reverted |
| Layering guard, content side | `import { Bone } from 'three';` in `src/content/registry.ts` | ❌ `content/registry.ts → three: src/content/ is a leaf`; reverted |
| `assets:check` exit code (criterion 25) | Temporary `content/props/qa-tmp.json` (crate copy) plus an empty `assets/props/qa-orphan.glb` | 2 problem lines plus `2 problems in 2 files`, exit 1; files removed |
| Fixture determinism (criterion 31) | `npm run assets:fixtures` re-run in a separate process | `git status` clean |
| CI fixture step (criterion 17) | `noFixtures` plugin `apply: 'serve'` | 6 `.glb` in `dist/`, step fails; reverted |
| Boot preload | `r.stage.ready` removed from boot's `Promise.all` | 3 `criticalBoot` tests fail; reverted |
| Slot / loader generations | see bug 6 | fails as listed; reverted |

## Criteria → evidence

| # | Status | Evidence |
| --- | --- | --- |
| 1 | ✅ | `schema.test.ts` "accepts the architecture §4 authored example" and "accepts a procedural entry…"; type check |
| 2 | ✅ | `schema.test.ts` "rejects the gameplay key "%s" at the top level" (`speed`, `hitbox`, `fuel`), "rejects an unknown key inside licence" and "…inside source.tiers" |
| 3 | ✅ | `schema.test.ts` "requires a skeleton for skinned motion", "requires a non-empty clips list…", "requires all three tiers…", "requires a known generator…" |
| 4 | ✅ | `schema.test.ts` "requires id to equal the file name", "requires type to equal the folder under its root" |
| 5 | ✅ | `schema.test.ts` "rejects authored audio with the reserved-audio message", "accepts a procedural audio entry…"; `validate.test.ts` "rejects authored audio" |
| 6 | ✅ | `manifest.test.ts` "ships exactly one production entry: the procedural, critical fox"; review of `content/` |
| 7 | ✅ | `manifest.test.ts` "drops an invalid entry with its problem lines…", "keeps the first of two entries with the same id"; review of the DEV branch; Build check (criterion 17) |
| 8 | ✅ | `registry.test.ts` "returns an entry by id and undefined…", "lists ids of one type, sorted" |
| 9 | ✅ | `loader.test.ts` "builds the procedural fox through the same call: independent instances…"; `gltf.test.ts` "…gives every instance its own root, sockets and skeleton"; E2E (a, e) |
| 10 | ✅ | `loader.test.ts` "builds each (id, tier) once and gives both callers the same handle; tiers are separate handles" |
| 11 | ✅ | `loader.test.ts` "swaps tiers only once the new handle has loaded…"; `debugPlace.test.ts` "a tier change swaps every instance on one frame…" and **QA** "a tier drop whose model takes several frames to load keeps drawing the old tier on every one of them" (`missingFrames` now counted from the drawn scene, finding 11; "counts every play frame whose drawn scene reaches no placed mesh as missing"); E2E (g) `missingFrames` 0 |
| 12 | ✅ | `loader.test.ts` "disposes a tier result that arrives after a newer request…", "never installs a result that arrives after a restart", "disposes a result that arrives after destroy…" (shown failing, bug 6) |
| 13 | ✅ | `loader.test.ts` "retries a failing non-critical entry once…", "keeps the last good handle when a later tier fails", "preloads every critical entry… rejects the start (no retry)"; **QA** `debugPlace.test.ts` "a failed tier drop keeps the last good tier drawn…"; **QA** `criticalBoot.test.ts` (critical failure → create rejects, no retry, no canvas → `loadRenderer` 2D with `fallback2d`) |
| 14 | ✅ | **QA** `criticalBoot.test.ts` "does not resolve create until the critical fox has preloaded"; E2E beforeAll places only after boot |
| 15 | ✅ | Build: `gltf-*.js` is its own chunk; `index.html` has no `gltf` modulepreload; `index-*.js` has no GLTFLoader. Review of `gltf.ts` dynamic import |
| 16 | ✅ | Review of `manifest.ts` globs (`?url&no-inline`); build: no base64 glTF in `dist/` |
| 17 | ✅ | Build + script: 0 `.glb`, empty grep (after bug 3); CI step (bug 4, shown failing) |
| 18 | ✅ | `gltf.test.ts` "conforms a +Z-facing model to game axes: head ahead of tail_0 along +X, fore_upper_r on the near side (+Z)" |
| 19 | ✅ | `adaptMaterial.test.ts` (3 tests); `gltf.test.ts` "draws every mesh with the adapted Lambert look…" |
| 20 | ✅ | `bindQuadruped.test.ts` (5 tests: same angle bone by bone, local Z, tail_k bounds, short rig, half-cycle phase) |
| 21 | ✅ | `urlOptions.test.ts` "reads ?asset= only together with ?debug=1…" |
| 22 | ✅ | `debugPlace.test.ts` "places two instances 3 m and 4.5 m ahead of the fox…", "hides its instances on the title screen…"; E2E (a–h) |
| 22a | ✅ | `urlOptions.test.ts` "reads ?count= only with ?debug=1&asset=", "clamps ?count=%s to %i with one warning"; `debugPlace.test.ts` "?count= places n instances…"; E2E `?count=15` |
| 23 | ✅ | `renderParity.test.ts` untouched and green; `diagnostics.test.ts` "adds the content block only when the source has one (?asset=)" |
| 24 | ✅ | `debugHook.guard.test.ts` scans `asset-shots.mjs` and the `content` block types |
| 25 | ✅ | `npm run assets:check` OK, exit 0; exit 1 shown (see Shown failing); exact pins in `package.json` (review); `validate.test.ts` "passes a valid entry… prints the OK summary" |
| 26 | ✅ | Review: `numErrors > 0`. **QA** cases: empty, garbage and glTF-JSON-as-GLB now print a report line instead of rejecting (bug 1) |
| 27 | ✅ | `validate.test.ts` "not valid glTF" and "contract failures" describes: truncated, **QA** wrong version, bad accessor, external buffer/image `uri`, 10× height, origin centre/off-centre, −Z, mirrored, missing socket, renamed bone, wrong parent, rotated rest, bad IBMs, triangles/bones/texture/file over budget, non-POT, each with its exact message |
| 28 | ✅ | `validate.test.ts` "passes a bird rig and names a missing bird bone", "passes named parts and rejects a lower part under the wrong pivot" |
| 29 | ✅ | Review of `contract.ts`; `contract.test.ts` "lists every budget number…" |
| 30 | ✅ | Type check; `debugHook.guard.test.ts`; `diagnostics.test.ts` |
| 31 | ✅ | `make-fixtures.test.ts` "builds byte-identical files on every run", "…re-running leaves git clean", "every fixture passes the contract check"; cross-process re-run clean |
| 32 | ✅ / ⏳ | `git show --stat 62fd82d`: only `content/fixtures/props/test-crate.json` and its 3 `.glb`. Its E2E: ⏳ CI |
| 33 | ⏳ CI | `e2e/m8-assets.spec.ts` (a)–(h) × 3 ids; type-checked. Starts at High (finding 8). (g)'s `missingFrames` was vacuous until finding 11; it now counts frames the drawn scene missed |
| 34 | ⏳ CI | E2E "?asset=nope plays normally…"; unit: `loader.test.ts` "rejects an unknown id…", `debugPlace.test.ts` "an unknown id places nothing…" |
| 35 | ⏳ CI | Review: `ci.yml` runs `assets:check` after `knip`, before `test:run` |
| 36 | ⏳ CI | Review: `asset-preview` job, `git diff -z` → `changed-ids.ts` filter through `source.tiers` (finding 15; `changed-ids.test.ts`), artifact only |
| 37 | ✅ | Review: `asset-shots.mjs` writes outside the repo; `debugHook.guard.test.ts` |
| 38 | ✅ | `contract.test.ts` (doc ↔ `contract.ts`); review of the links |
| 39 | ✅ | Review: tech.md §5.9–§5.11.1 |
| 40 | ✅ | Review: [README](README.md), decisions.md |
| 41 | ✅ | Pins unchanged since `fd0e11b`, all green |
| 42 | ✅ | `layering.guard.test.ts` "finds no layering violation", "flags each forbidden import kind"; shown failing both ways (not committed) |
| 43 | ✅ accepted | README: 3D path +10,704 B ❌ → accepted ([decision 23](decisions.md)); 2D +225 B; the only new chunk is `gltf` |
| 44 | ✅ accepted | README: +3.36% ❌ → accepted ([decision 28](decisions.md)); largest new module `debugPlace.ts` 184 lines |
| 45 | ✅ | madge: 3, unchanged |
| 46 | ✅ | `npm run knip` pass |
| 47 | ✅ | Review of `debugPlace.ts`, `bindQuadruped.ts`, the loader install path (no per-frame allocation after finding 13; no content code without `?asset=`) |
| 48 | ✅ | README stress table (`m495-perf`, count 15 vs 0) |

## Tests added by QA (10 tests)

| File | Test | Covers |
| --- | --- | --- |
| `src/render/three/content/criticalBoot.test.ts` (new) | does not resolve create until the critical fox has preloaded | 14 |
| | rejects create when the critical fox fails, without a retry and without leaving a canvas | 13 |
| | loadRenderer falls back to 2D with the fallback notice when the critical fox fails | 13 |
| `src/render/three/content/debugPlace.test.ts` | a tier drop whose model takes several frames to load keeps drawing the old tier on every one of them | 11 |
| | a failed tier drop keeps the last good tier drawn and records one error | 13 |
| `scripts/assets/validate.test.ts` | rejects a truncated GLB with gltf-validator (`it.each`: empty, garbage, JSON-as-GLB) | 26, 27, bug 1 |
| | rejects a GLB with the wrong container version | 27 |
| | reports an empty tier file as a problem line in the repo check, never a crash | 25, bug 1 |

## Stale or weak tests updated

- `validate.test.ts` manifest `it.each`: `problems[0]` → `toEqual([want])`. It wasn't stale but too weak: the cascade (bug 2) passed it.
- `e2e/m8-assets.spec.ts` (f), (g): hardened, nothing removed from what they assert (below).
- **First CI run (PR #10, shard 8):** (f) failed on its survival check, `world.over` `toBe(false)`. `World.over` is `RunStats | null` (`sim/world.ts:68`), so a live run is `null`: the test was wrong, not the game; the colour change itself had passed. Now `toBeNull()`.

## E2E flake assessment (`e2e/m8-assets.spec.ts`)

Changes:

- **(f):** the wait returns early if `world.over`, then asserts the fox survived, so a dead run fails at once with a clear message instead of a 180 s colour timeout. `releaseFire` runs in `finally`.
- **(g):** the real Escape → Settings → Low → Back → Resume path is kept. Each control is driven with `locator.press` (Space on the native radio, Enter on buttons), which skips Playwright's frame-stability waits. Each step still waits on state: `toBeChecked` on Low, the pause dialog gone, then `expect.poll` on `placed.tier`. The timeout drops from 300 s to 240 s.

Per-test cost estimates for software WebGL on CI. These are estimates, not measured, since E2E doesn't run locally.

| Test | Est. cost | Risk | Notes |
| --- | --- | --- | --- |
| beforeAll (boot at High, place) | 20–60 s | Low–medium | Waits on `placed.id` (90 s cap) |
| (a, b, c, e) | < 1 s | Low | Reads diagnostics once |
| (f) calm vs fire | 30–90 s | **Medium** | Waits on state only. Margin: the crate's measured ΔG 21 against the 0x10 threshold (5 counts headroom); quadruped ΔB 36, fox ΔB 32. A grade change that shaves warmth would fail the crate first, and that is a real regression signal |
| (g) Quality → Low | 10–40 s (was ~35–90 s) | Low (was high) | No `check()`/`click()` stability waits left |
| (d) bones move | 2–5 s | Low | 10 Low frames |
| (h) clean | < 1 s | Low | |
| `?count=15` | 20–40 s | Low | Low quality |
| `?asset=nope` | 10–20 s | Low | |

Whole spec: roughly 4–6 min of worker time, the three serial suites parallel across workers.

## backdropRows timeout (task item 3)

`src/render/three/backdropRows.test.ts` on its own: 50 tests, 11.3 s. The slowest test is "row 0 at density 1 keeps the same slots and heights inside the overlap of every small pan step" at **1.76 s**, and the pan tests take 0.35–1.76 s. That's against Vitest's 5 s default. The file is pure, deterministic CPU work, last changed in M7 (`34eefa4`), and M8 doesn't touch it. The QA full-suite runs passed it twice (183 s and 97 s wall). **Conclusion: the timeout is a load-only one.** With 3 workers and a busy machine the 1.76 s test can pass 5 s, but nothing in the code is slow, so it is left unchanged. If it recurs on CI, give the pan-step tests a per-test timeout (for example 15 s); don't shrink their coverage.

## Commands and results

| Command | Result |
| --- | --- |
| `npx vitest run --maxWorkers=3` | 103 files, 2,345 tests, all pass (after the code review fixes) |
| `npm run typecheck` / `typecheck:e2e` / `knip` | pass / pass / pass |
| `npm run assets:check` | `3 entries, 6 files, contract v1, OK`, exit 0 |
| `npm run build` + `find dist -name '*.glb'` + grep | pass; 0 files; no match |
| `npx madge --circular --extensions ts,tsx src` | 3 cycles (baseline) |
| `git diff fd0e11b -- <pin files>` | empty |

## Coverage gaps

- **E2E** (criteria 32–34) and **CI jobs** (35, 36): ⏳ until the branch is pushed. The "No fixtures in dist" step and the `assets:check` step run then.
- `gltf-validator`'s `validateBytes` behaviour on malformed input is a third-party quirk. The QA guard covers the header and magic. A file with a valid header but garbage chunks still goes through `validateBytes`, which reports it (truncated case).
- Criterion 47 (no per-frame allocation) is review-only; there is no allocation counter in unit tests.
