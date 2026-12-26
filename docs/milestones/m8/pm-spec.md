# Ember Run — M8 Product Spec: Asset pipeline + asset contract

Source of truth for *how*: [`architecture.md`](architecture.md) (layout §3, schema §4, registry and loader §5, contract §6, fixtures §7, CI §8, work packages §9). Decisions: [`decisions.md`](decisions.md) (1–9, final). Architecture guide: [tech.md §5.10–5.11](../../design/tech.md#510-current-state-and-planned-architecture-work). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M8](../../ROADMAP.md). **A pipeline plus a written contract, proved with fixtures.** The production game draws exactly what it drew before: no existing actor or scenery moves onto the registry (that is M9). No design spec or copy pass: M8 adds no UI and no player-facing strings. Its "users" are the asset agent, the game engineer and the owner reviewing asset PRs.

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). Pinned guards: `src/sim/world.test.ts` GOLDEN, `src/game/loop.trace.test.ts` (`9975fc25`), `src/render/three/renderParity.test.ts`, `src/sim/terrainParity.test.ts`, `src/biomes/pine.parity.test.ts` (P4). New: `src/content/{schema,registry,manifest}.test.ts`, `src/content/layering.guard.test.ts`, `src/render/three/content/{loader,gltf,adaptMaterial,bindQuadruped}.test.ts`, `scripts/assets/validate.test.ts`, `docs`-vs-`contract.ts` check in `src/content/contract.test.ts` |
| **[E2E]** | Playwright in GitHub CI only, never locally. One new spec, `e2e/m8-assets.spec.ts`, driven through `?debug=1&asset=<id>` and `__ember.diagnostics().content`. Type-checked locally; CI-verified with `gh workflow run ci.yml --ref game/m8 -f grep="m8"` after WP-F, full suite after WP-G, only when the owner allows a push |
| **[CI]** | The `build` and `asset-preview` jobs in `.github/workflows/ci.yml`, observed on a dispatched or PR run |
| **[Type]** / **[Knip]** | `npm run typecheck`, `npm run typecheck:e2e` / `npm run knip` pass |
| **[Build]** | `npm run build`; chunk list, `dist/` file list and `gzip -9` sizes per load path vs the WP-0 baseline (M7 method) |
| **[Script]** | `wc -l`, `npx madge --circular --extensions ts,tsx src`, `grep`, `git show --stat` |
| **[Review]** | Diff or doc check in code review / QA report |

**Pinned means pinned.** GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and P4 are not edited in M8 (`git log -p <kickoff>.. -- <file>` shows no change to a pinned value). M8 touches no file under `src/sim`.

---

## 1. Goal

Content becomes something the asset agent **adds** as a JSON entry plus `.glb` files, checked by a written contract and a CI validator, and drawn by the real renderer with no code change, while players notice nothing.

## 2. User stories

1. As a **player**, I want no change at all: the same fox, forest, light, sounds, frame rate, and a download within 1.5 kB of today.
2. As the **asset agent**, I want to drop `content/<type>/<id>.json` and `assets/<type>/<id>/{high,medium,low}.glb` into a PR and have CI tell me, one line per problem with the file and the number that's wrong, whether they meet the contract, so I never edit `src/` or ask an engineer.
3. As the **asset agent**, I want one document, `docs/design/asset-contract.md` v1, that tells me units, axes, origin, skeleton names and rest pose, sockets, budgets per tier, materials and licence rules, so I can build an asset right the first time.
4. As a **game engineer in M9**, I want a registry that hands me a `ContentHandle` for an ID and tier whether the entry is authored or procedural, with caching, tier fallback and failure handling already done, so moving the fox, rabbit and trees is wiring, not plumbing.
5. As the **owner reviewing an asset PR**, I want a turntable and calm/fire in-game shots at every tier as a workflow artifact, so I judge fidelity without anything being committed or posted with a write token.
6. As a **code reviewer**, I want proof that a manifest can't change a seeded run (closed schema, sim import guard, unchanged pins), so swapping a model is provably presentation-only.

## 3. Acceptance criteria

### 3.A Schema and manifests (WP-A)

1. `src/content/schema.ts` defines the contract v1 entry exactly as architecture §4: `contract`, `id`, `type`, `sizeClass`, `heightM`, `motion`, `skeleton?`, `sockets?`, `clips?`, `proceduralMotion?`, `critical`, `source`, `licence`. `validateEntry(json, path)` returns a list of problems (never throws) in the §4 message format. **[Unit]** (`schema.test.ts`) + **[Type]**
2. **Closed schema.** Any key not in the schema, at any depth except `source.params`, is a problem; tested with `speed`, `hitbox`, `fuel` at top level and an unknown key inside `licence`. **[Unit]**
3. **Conditional keys:** `motion: 'skinned'` requires `skeleton`; `motion: 'clips'` requires a non-empty `clips`; `source.kind: 'authored'` requires all three tiers; `procedural` requires `generator` (a name in the generator table) and an object `params`; `licence.origin: 'generated'` requires `tool`, `plan` and `inputs[]` (each with `url`, `licence`, `author`); `licence.spdx` must be on the allow-list in `contract.ts`. Each missing or wrong value is its own problem line. **[Unit]**
4. `id` equals the file name without `.json`, and `type` equals the folder under its root (`content/` or `content/fixtures/`). **[Unit]**
5. `type: 'audio'` with `source.kind: 'authored'` is rejected with the reserved-audio message (decision 5). A procedural audio entry validates. **[Unit]**
6. `content/{species,trees,props,refuges,scenery,audio}/` exist. The only production entry is `content/species/fox.json`: procedural, generator `fox`, `critical: true`, `motion: 'skinned'`, `skeleton: 'quadruped'`, `licence.origin: 'authored'`. **[Review]** + **[Unit]** (`manifest.test.ts`: production id list equals `['fox']`)
7. `src/content/manifest.ts` globs `content/**/*.json` (excluding `fixtures/`) always, and `content/fixtures/**/*.json` only inside an `import.meta.env.DEV` branch; every entry is validated at load, and an invalid entry is dropped with one error in `content.errors` (criterion 30), never a throw at boot. **[Unit]** + **[Review]**

### 3.B Registry and loader (WP-A, WP-C)

8. `ContentRegistry.get(id)` returns the entry or `undefined`; `ids(type)` lists IDs by type, sorted. **[Unit]** (`registry.test.ts`)
9. `ContentLoader.handle(id, tier)` returns a `Promise<ContentHandle>` with the §5 shape for both kinds; the debug placement requests `fox` and `test-quadruped` through the same call. `instantiate()` returns an independent root, its own `sockets` map and (skinned) its own `Skeleton`; `dispose()` on a handle frees only what it owns; disposing an instance never frees shared geometry, materials or textures. **[Unit]** (`loader.test.ts`) + **[E2E]**
10. **Cache:** two requests for the same (ID, tier) resolve to the same handle and fetch/generate once; different tiers are separate handles. **[Unit]**
11. **Tier swap:** when the tier drops mid-run, the current handle keeps drawing until the lower tier's handle resolves, then swaps in the same frame it's installed; no frame draws the slot empty. **[Unit]** + **[E2E]** (criterion 33g)
12. **Generations:** every request carries a generation number. A result that arrives after a newer request for the same slot, after a restart, or after renderer destroy is disposed and never installed; tested with two tier results resolving in reverse order and with destroy while loading. **[Unit]**
13. **Failures:** a non-critical entry that fails its first load retries once; if that fails, its slot draws nothing and exactly one error is recorded in `content.errors`. A later failure (e.g. a tier swap) keeps the last good handle. A **critical** entry that fails before the run starts rejects 3D start, and `createRenderer.ts`'s existing path starts 2D with `notice: 'fallback2d'`. **[Unit]**
14. **Preload:** every `critical: true` entry for the starting tier resolves before the first run frame (inside the existing 3D boot, under its timeout). **[Unit]** + **[E2E]** (`content.preloaded` contains `fox` at the first drawn frame)
15. **Lazy `GLTFLoader`:** `gltf.ts` imports `GLTFLoader` (and `SkeletonUtils`) dynamically on the first authored request. The production build emits it as its own chunk, it is not statically imported or modulepreloaded from `index` or `ThreeRenderer`, and with only procedural production entries no code path requests it. **[Build]** + **[E2E]** (`content.gltfLoaded` is `false` after `?asset=fox`, `true` after `?asset=test-crate`)
16. **Asset URLs:** two globs with `query: '?url&no-inline'`: production `/assets/{species,trees,props,refuges,scenery}/**/*.glb`, fixtures `/assets/fixtures/**/*.glb` inside the DEV branch. No `.glb` is inlined as base64. **[Review]** + **[Build]**
17. **Fixtures never ship:** after `npm run build`, `dist/` contains no `.glb`, and `grep -rl "test-crate\|test-quadruped\|fixtures" dist/` is empty. **[Build]** + **[Script]**

### 3.C Axes and materials (WP-C, decisions 7 and 9)

18. `gltf.ts` rotates an authored root **+90° about Y** once; it never rescales or re-origins. With the fixture quadruped, the conformed `head` world position is ahead of `tail_0` along +X, and `fore_upper_r` sits at +Z (the near side). **[Unit]** (`gltf.test.ts`)
19. `adaptMaterial.ts` turns each authored material into the game's Lambert look: base colour = texture × factor × vertex colour, optional normal map, depth fog, actor contour, rim and mood uniforms. The adapted material carries the same `onBeforeCompile` patch keys as a procedural actor material; metallic, roughness and emissive are ignored. Adapted materials are cached per source material (two instances share one). **[Unit]** (`adaptMaterial.test.ts`) + **[E2E]** (criterion 33f)

### 3.D Quadruped binding and debug placement (WP-D)

20. `bindQuadruped.ts` maps today's fox gait onto contract bone names: `fore_upper_r/l` ↔ `FOX_BONE.leg + 0/1`, `hind_upper_r/l` ↔ `leg + 2/3`, the lowers likewise ↔ `FOX_BONE.shin + 0..3`, `ear_r/l` ↔ `earN/earF`, `body`, `hind`, `head`, and `tail_k` ↔ `FOX_BONE.tail + k` for k < min(rig tail count, `FOX_TAIL_N`); extra rig tail bones stay at rest. Rotations are written about each bone's local Z. **[Unit]** (`bindQuadruped.test.ts`: one gait sample gives equal local Z angles on the fox rig and the bound fixture, bone by bone)
21. `?asset=<id>` is parsed by `urlOptions.ts` **only with `?debug=1`** (as `catchup`); without it the param is ignored. **[Unit]** (`urlOptions.test.ts`)
22. With `?debug=1&asset=<id>`, `debugPlace.ts` (called from `actorStage.ts`, not `actors.ts`) draws **two** instances of the entry each frame, on the ground at `fox.x + 3` m and `fox.x + 4.5` m, in the fox's lane, lit by the real scene. Skinned quadrupeds run today's fox gait, the second half a cycle out of phase. The placement reads the world and never writes it. **[Review]** + **[E2E]**
22a. `?count=<n>` (integer 1–24, default 2, **only with `?debug=1&asset=`**) places `n` instances 1.5 m apart starting at `fox.x + 3` m, alternating lanes, each a different gait phase; out-of-range values clamp and log one warning. It exists for the skinned stress measurement (criterion 48). **[Unit]** (`urlOptions.test.ts`) + **[E2E]** (`count=15` places 15, each with its own skeleton)
23. Without `?asset=`, nothing is placed, no content handle other than the preloaded `fox` exists, and render parity hashes are unchanged. **[Unit]** (`renderParity.test.ts` untouched and green)
24. `debugHook.guard.test.ts` scans `scripts/asset-shots.mjs` too (5 migrated scripts) and the `content` block types stay three-free. **[Unit]**

### 3.E Validator (WP-B)

25. `npm run assets:check` runs `scripts/assets/validate.ts` on the CI Node version with no runtime dependency added; dev dependencies `@gltf-transform/core` and `gltf-validator` are pinned to exact versions. It checks every entry under `content/` (fixtures included) and every `.glb` under `assets/`, prints one line per problem in the §4 format, then a summary line, and exits 1 on any problem, 0 otherwise. **[Script]** + **[Unit]**
26. Spec validity uses `gltf-validator`'s `validateBytes` report (`issues.numErrors > 0` fails), never a rejected promise. **[Unit]**
27. **Negative cases**, built in memory in `validate.test.ts` (never committed), each asserting its **exact** §4 message: truncated GLB; bad accessor; external buffer `uri`; external image `uri`; `heightM` 10× off; origin at the centre; origin off-centre in x; facing −Z (head behind `tail_0` along +Z); mirrored (`_l` bones at −X); missing `socket_mouth`; renamed bone (`foreUpperL`); wrong parent; a names-correct rig with `fore_upper_l` rotated 90° at rest; over budget on triangles, bones, texture size and file size, one case each; non-power-of-two texture; unknown key `"speed"`; missing licence; disallowed licence; generated licence without `tool`; authored audio; type/folder mismatch; id/file-name mismatch; unsupported `contract`; missing tier file; orphan `.glb`. The two committed fixtures pass. **[Unit]**
28. Bird and `parts` checks exist (names, parent table, rest rules; `parts` naming and pivots) with one passing and one failing in-memory case each, though no fixture uses them (decisions 2, 3). **[Unit]**
29. Budgets are the WP-0 measured procedural numbers × 1.5 per size class and tier, defined once in `contract.ts`, marked provisional, and listed in the contract doc (decision 4). **[Review]** + **[Unit]** (criterion 38)

### 3.F Debug hook facts (WP-D)

30. `ThreeDiagnostics` gains `content` (§4 field list), plain data, no `unknown`/`any`, no three types; the 2D diagnostics stay `{ kind: '2d' }`. **[Type]** + **[Unit]** (hook guard)

### 3.G Fixtures and the content-only proof (WP-E, WP-F)

31. `scripts/assets/make-fixtures.ts` (`npm run assets:fixtures`) writes `test-quadruped` (`skinned`, quadruped skeleton, all three sockets, `proceduralMotion: true`) and `test-crate` (`static`, one PBR material with a base-colour texture), three tiers each with strictly decreasing triangle counts. Running it twice gives byte-identical files (`git status` clean after a re-run). **[Script]**
32. **The exit proof:** the WP-F commit that adds `test-crate` lists only `content/fixtures/props/test-crate.json` and `assets/fixtures/props/test-crate/{high,medium,low}.glb` in `git show --stat`, and the E2E for `test-crate` passes on that code. `e2e/m8-assets.spec.ts` lands in a separate, later commit. **[Script]** + **[E2E]**

### 3.H E2E (`e2e/m8-assets.spec.ts`, WP-F)

33. One `test.describe.serial` per id (`test-crate`, `test-quadruped`, `fox`), Low quality unless the tier is under test, seed fixed, no screenshots. It asserts through `__ember.diagnostics().content`:
    - (a) `placed.id` is the id and both instances report `visible: true`;
    - (b) `placed.tier` equals the active tier and `placed.triangles` equals the handle's stats for that tier;
    - (c) every socket the entry lists is in `placed.sockets` with `true`;
    - (d) (`test-quadruped`, `fox`) after 10 drawn frames each instance's `sampleBoneZ` has changed, and the two instances differ;
    - (e) `placed.kind` is `authored` for fixtures and `procedural` for `fox`, while every other assertion is identical for all three;
    - (f) `placed.rgb` (calm, start of run) differs from `placed.rgb` after `fastForwardUntil` the fire front is within 15 m of the fox, by ≥ 0x10 on at least one channel;
    - (g) at High, changing Quality to Low through the settings UI mid-run: `placed.tier` becomes `low` and `placed.missingFrames` stays 0;
    - (h) `content.errors` is empty and the page logs no console error or WebGL error.
    **[E2E]**
34. `?debug=1&asset=nope` starts and plays normally; `content.placed` is `null` and `content.errors` holds the unknown-id message once. **[E2E]**

### 3.I CI (WP-B, WP-E; decision 1)

35. The `build` job runs `npm run assets:check` after `knip` and before `test:run`. A PR containing a contract failure fails `build` with the problem line visible in the log. **[CI]** (dispatch on a scratch branch, not pushed to `game/m8`; result in qa-report.md)
36. A new `asset-preview` job runs only when the PR or push changes a path under `assets/` or `content/`; otherwise it is skipped. It starts the dev server, runs `scripts/asset-shots.mjs` on each changed entry (8 turntable angles plus calm and fire-lit in-game shots, at each tier), and uploads the PNGs as one workflow artifact named `asset-preview`. It keeps `permissions: contents: read`, uses no `pull_request_target`, posts no comment, and commits nothing. **[CI]** + **[Review]**
37. `scripts/asset-shots.mjs` also runs locally like the other `*-shots.mjs`, writes outside the repo, and reads the game only through `__ember`. **[Review]** + **[Unit]** (criterion 24)

### 3.J Contract doc v1 (WP-G)

38. `docs/design/asset-contract.md` exists with the §4 outline, says "Contract v1", and is linked from tech.md §5.10/§5.11, ASSET_ROADMAP gate 1 and AGENTS.md's asset agent section. `contract.test.ts` fails if any bone name, socket name, size class, budget number or allowed licence in `contract.ts` is missing from the doc. **[Unit]** + **[Review]**

### 3.K Docs (WP-H)

39. tech.md §5.10 describes the shipped registry and what M9 still owes; §5.11 gains "An asset" (add an entry and files, run `npm run assets:check`, read the contract); §5.9 lists the `content` diagnostics block; §5.11.1 maps `src/content/` and `render/three/content/`. `docs/README.md` workflow table names the asset agent role and links AGENTS.md (K7). AGENTS.md (asset agent "Never commit previews" rule, QA "No screenshots" rule) and ASSET_ROADMAP ("Review happens on the pull request…", gate 1 "PBR materials") state decision 1 and decision 9. ROADMAP M8 gets ✅; the M9 row says a swap is a manifest edit for `static` and `skinned` entries, and `parts` waits for M16 A2. **[Review]**
40. `docs/milestones/m8/README.md` (M7 summary format) records WP-0 baselines, measured budgets, line counts and a short "Adding an asset after M8" walkthrough; decisions.md lists new dependencies and every removal; docs/README log gets an M8 row. **[Review]**

### 3.L Non-regression, size and hygiene

41. GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and P4 pass with their kickoff pins after every WP. **[Unit]** + **[Review]**
42. `src/content/layering.guard.test.ts` fails if any `src/sim/**` file imports `src/content` or `content/`, or if any `src/content/**` (non-test) file imports `render/`, `sim/`, `game/`, `ui/`, `three` or `pixi`. Shown failing once by a temporary forbidden import (noted in qa-report.md, not committed). **[Unit]**
43. **Bundle per load path** (`gzip -9`, vs WP-0): 3D path (`index` + `ThreeRenderer` + their static imports) grows ≤ 1.5 kB; the 2D path (`index` + Pixi chunk) is unchanged; the only new chunk is the `GLTFLoader` one. An overrun goes to the owner. **[Build]**
44. **Lines:** production `src/**` (excluding `*.test.*`, `*.fixture.*`) grows ≤ 2% over 35,633; no new module over 250 lines; `loop.ts`, `ThreeRenderer.ts` and `actors.ts` end ≤ their WP-0 counts; scripts and tests reported separately. A miss is reported with its reason. **[Script]**
45. `madge` reports ≤ 3 cycles, none new and none touching `src/content` or `render/three/content`. **[Script]**
46. `knip` passes after every WP; `knip.json` entries include `scripts/assets/*.ts` (today's `scripts/*.{mjs,ts}` doesn't reach the subfolder); every runtime module in §3 of the architecture is reached from production code, not only from tests. **[Knip]** + **[Review]**
48. **Skinned stress measurement (decision 10).** With `?debug=1&asset=test-quadruped&count=15` against `count=0` (the same URL without placement), the local `m495-perf` dev script measures p50/p95 frame time and the debug hook's draw-call count at High and Low, calm and fire, only when the 1-minute load is < 15, in 3 alternating pairs. Results go in the milestone README with the per-animal cost (draw calls and ms). It reports; it doesn't gate (M12 owns budgets). If 15 skinned animals cost more than 10% p95 on Low, the README says so and proposes the Low-tier mitigation (fewer bones) for M16. **[Script]**
47. Frame time: no new per-frame allocation in `debugPlace`, `bindQuadruped` or the loader's install path; without `?asset=` no content code runs per frame. **[Review]**

## 4. Content spec

**None player-facing.** `src/copy.ts` is untouched (`git diff <kickoff> -- src/copy.ts` empty). No UI, sound or visual change in a production run.

**URL params:** `asset=<id>` (needs `debug=1`). **Scripts:** `npm run assets:check`, `npm run assets:fixtures`. **CI:** job `asset-preview`, artifact `asset-preview`.

**Validator lines.** Format `<repo-relative path>: <problem>`. Numbers use `en-US` grouping (`31,204`), metres two decimals, degrees one decimal, tiers capitalised (`High`). Architecture §7's `test-crate/high.glb: …` example is this format with a shortened path.

| Case | Exact template |
| --- | --- |
| Unknown key | `<json>: unknown key "speed" (manifests are closed; gameplay values belong in rules tables)` |
| Missing key | `<json>: missing required key "licence"` |
| Disallowed licence | `<json>: licence "CC-BY-NC-4.0" does not allow public redistribution (allowed: <list>)` |
| Generated without tool | `<json>: generated assets need licence.tool` (likewise `plan`, `inputs`) |
| Authored audio | `<json>: authored audio needs a milestone decision (contract v1 accepts procedural audio only)` |
| Type/folder | `<json>: type "props" does not match folder "species"` |
| Id/file | `<json>: id "crate" does not match file name "test-crate"` |
| Contract version | `<json>: contract 2 is not supported (this build accepts 1)` |
| Missing tier file | `<json>: Low tier file <glb> not found` |
| Orphan | `<glb>: not referenced by any content entry` |
| Invalid glTF | `<glb>: not valid glTF: <n> errors, first: <code> <message> at <pointer>` |
| External URI | `<glb>: buffer 0 has an external uri; every buffer and image must be embedded` (or `image 0`) |
| Scale | `<glb>: 4.50 m tall, entry says heightM 0.45 (allowed 0.38–0.52 m)` |
| Origin height | `<glb>: origin not at the feet: bounding-box bottom at y = 0.22 m (allowed 0 ± 0.02 m)` |
| Origin centre | `<glb>: origin not centred: bounding-box centre at x = 0.31 m, z = 0.00 m (allowed ± 0.05 m)` |
| Facing | `<glb>: faces −Z: head is behind tail_0 along +Z (models face +Z)` |
| Mirrored | `<glb>: bone "fore_upper_l" is at x = -0.06 m; _l bones are on the animal's left (+X)` |
| Missing socket | `<glb>: missing socket "socket_mouth"` |
| Missing bone | `<glb>: quadruped skeleton is missing bone "fore_upper_l"` |
| Wrong parent | `<glb>: bone "head" has parent "hind", expected "body"` |
| Rest rotation | `<glb>: bone "fore_upper_l" rest rotation is 90.0° from identity; contract v1 does not retarget` |
| Budget | `<glb>: 31,204 triangles, budget for "prop-small" at High is 3,000` (same shape for `bones`, `texture 1024×2048`, `bytes`) |
| Texture size | `<glb>: texture 0 is 1000×1000; sizes must be powers of two` |
| Unknown id (runtime) | `Unknown content id "nope"` |
| Summary | `assets:check: <n> problems in <m> files` / `assets:check: <e> entries, <f> files, contract v1, OK` |

**Debug hook `content` block** (`ThreeDiagnostics.content`): `preloaded: string[]`, `gltfLoaded: boolean`, `errors: string[]`, `placed: null | { id: string; kind: 'authored' | 'procedural'; tier: QualityTier; triangles: number; bones: number; sockets: Record<string, boolean>; rgb: [number, number, number]; missingFrames: number; instances: { x: number; visible: boolean; sampleBoneZ: number | null }[] }`. `sampleBoneZ` is `fore_upper_r`'s local Z rotation; `rgb` is the mean drawn colour in the first instance's screen box, read the way the contrast sensor reads. `missingFrames` counts play frames, after the first install, whose finished frame's scene graph reached no visible placed mesh ([decision 35](decisions.md)).

**Contract doc v1 outline:** 1 Version and changelog · 2 Files (`.glb`, embedded buffers/images, paths per tier, one entry per file) · 3 Space (metres, +Y up, faces +Z, origin at the feet with tolerances, `heightM`) · 4 Motion modes (`skinned`, `parts`, `static`, `clips`, procedural-motion flag) · 5 Quadruped skeleton (names, parent table, sides, identity rest, local-Z bends, tail count) · 6 Bird skeleton (validated, binding from M16 A2) · 7 Parts · 8 Sockets · 9 Clips · 10 Budgets per size class and tier (provisional, M12) · 11 Materials and textures (PBR in, base colour and normal used, no baked light, no extensions, power-of-two) · 12 Art direction (D8) · 13 Gameplay values never in assets · 14 Licence and the manifest `licence` block · 15 The manifest schema with a full example · 16 Running `assets:check` and reading previews.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| `?asset=` without `?debug=1` | Ignored |
| Unknown id, or a fixture id on a production build | Run plays; `placed` null; one unknown-id error |
| Entry invalid at load (dev only; CI blocks it on main) | Dropped, one error, boot continues |
| Authored file 404s or is corrupt mid-run | Retry once, then nothing in that slot, one error; the run is unaffected |
| Critical `fox` entry fails at boot | 3D start fails into the existing 2D fallback |
| Tier drops mid-run | Old handle draws until the new one installs (criterion 11) |
| Two tier results arrive out of order; restart or destroy while loading | Stale result disposed (criterion 12) |
| Rig with fewer or more tail bones than the fox | Bound per criterion 20 |
| 2D renderer (explicit or fallback) | No content code runs; `?asset=` has no effect |
| Reduced motion / reduced flash | Unchanged; the placement follows the same gait the fox uses |
| PR touching only `src/` | `asset-preview` skipped |
| Fork PR | Same read-only `asset-preview`; no secrets, no write token |
| Orphan or misnamed `.glb` | `assets:check` fails, so nothing unreferenced is emitted |

## 6. Out of scope

| Item | Why |
| --- | --- |
| Moving fox, rabbit, deer, owlets, trees, props, refuges, scenery or sounds onto the registry | M9; `actors.ts` stays frozen until then |
| `parts` runtime adapter | Gameplay animals are skinned by default (decision 10); `parts` is for crowds and background wildlife, so its adapter is built with its first consumer (M22–M24) |
| Bird binding | M16 A2 (the owlet), its first consumer (decision 3) |
| Authored audio (decode, streaming) | Reserved until a milestone decides (decision 5) |
| Retargeting rigs with other rest frames | A later contract version if an asset needs it |
| glTF extensions, KTX2, Draco, meshopt | Not needed by fixtures; each is a contract change with its own cost review |
| PBR renderer, metallic/roughness/emissive | Decision 9; would be its own art and performance milestone |
| Final budgets | M12; v1 budgets are provisional (decision 4) |
| 2D renderer content | Pixi draws its own sprites (K8) |
| Real authored assets | Asset lane, from M16 A1 |

## 7. Open questions

None blocking. **Accepted by the owner 2026-12-25 (decision 11):** the four clarifications below, as recommended.

1. **The debug placement follows the fox** (two instances at +3 m and +4.5 m, the second half a gait cycle out) rather than a fixed point, so calm-vs-fire and gait-independence checks work in one run and the in-game preview always has the asset in frame. **Recommended: accept.**
2. **`content/species/fox.json` is `critical` and preloaded in production**, so the preload path is exercised by every run, at the cost of one unused fox rig until M9. **Recommended: accept,** with boot time and the 3D-start timeout margin measured in WP-C; if boot grows by more than 50 ms on the WP-0 machine, set `critical: false` until M9 and prove preload in unit tests only.
3. **`asset-preview` path filtering uses a `git diff --name-only` step inside `ci.yml`**, not a third-party filter action, so no new action runs on fork PRs. **Recommended: accept.**
4. **`validate.ts` runs with Node's built-in TypeScript stripping** (Node 22 per `.nvmrc`), adding no `tsx`/`ts-node` dependency; if the CI Node 22 minor lacks it, the engineer pins a minor that has it in `.nvmrc` and records it in decisions.md. **Recommended: accept.**
