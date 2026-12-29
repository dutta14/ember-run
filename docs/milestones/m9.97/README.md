# M9.97: One home for tuning values

**Status:** in progress · **Branch / merge:** `game/m9.97` · not merged · **Record:** light (a pure refactor: nothing a player sees or hears changes, proven by pinned tests, [decision 1](decisions.md); adds: [architecture.md](architecture.md))

## Scope

Every tunable value (anything adjusted by eye, ear or feel) moves into `src/config/`, grouped by what it affects (`rules/`, `look/`, `sound/`, `ui/`), with a label and a range declared in a companion meta file beside it. A registry built from those declarations lists every tunable under a stable key, ready for the studio's S1. A ratchet guard keeps new tunables from landing in code. **Out:** any change to a value, merging duplicate values, the studio and its save path (S1, after this merges).

**Exit test:** Config-value parity pins prove every moved value equals the old one (the M7 method). The pinned 3D and 2D draw-command parity tests pass unchanged, and a new audio parity test, written first, shows every cue's sound graph unchanged; GOLDEN unchanged ([decision 2](decisions.md), in place of screenshots). Every declared tunable has a type, range and label, and the registry lists every one. The ratchet guard passes and fails on a deliberately added table. All unit and E2E tests pass; player bundles change only by module overhead (reported) → **not met yet**

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The row's exit test asks for pixel-identical 3D and 2D screenshots, but E2E never runs locally and screenshots never go in git; it also cites "the audio parity test", which doesn't exist | Owner: the pinned 3D and 2D parity tests, a new audio parity test written first, value pins and GOLDEN; no screenshots. [Decision 2](decisions.md) |
| 2 | "Range and label declared beside its value": in the same file, labels ship to every player | Owner: a companion `.meta.ts` file beside each config module, never imported by game code. [Decision 3](decisions.md) |
| 3 | Who sets hundreds of ranges | Owner: the engineer, by a written rule, marked provisional; the owner refines them in S1. [Decision 4](decisions.md) |
| 4 | The row names three groups; `config/ui.ts` and `config/view.ts` fit none | Owner: a fourth group, `config/ui/`; `view.ts` goes to `look/`. [Decision 5](decisions.md) |
| 5 | Pushes | Owner: standing push and CI permission for `game/m9.97`; merging still needs the owner. [Decision 6](decisions.md) |
| 6 | The studio roadmap puts the registry in `src/studio-api/`, which is S1's | The registry lives in `config/registry.ts`; S1 re-exports it. [Decision 7](decisions.md) |
| 7 | S1's needs, read from the studio roadmap: stable keys like `rabbit.hop.height` that survive refactors, a save that rewrites one value in place, live sliders | Declared key prefixes, editable leaves as number literals, no frozen config. [Decision 8](decisions.md) |

- **Polish items that fit here:** none.
- **Research requests:** none open for this milestone.
- **Research prerequisites:** none.
- **Order (owner, 2026-12-28):** M9.97 ships first; S1 starts after it merges, and the owner sees S1 running on localhost before it merges.

## Plan

1. **Proof first:** the audio parity test and the value pins, committed against the untouched code ([architecture §5](architecture.md#5-what-moves-in-order), step 0). QA shows each fails when one value changes.
2. The meta format and the registry, on today's config.
3. Regroup `config/` into `rules/`, `look/`, `sound/`, `ui/`, with meta for every leaf.
4. Move the 3D renderer's tunables, then the 2D renderer's, then audio's (inline values included), then any found elsewhere.
5. The ratchet guard, with its pinned count near zero.
6. After each step: parity tests, value pins, GOLDEN, the full unit suite, typecheck and knip pass, in their own commits. Bundles measured before and after.

**Code architecture:** see [architecture.md](architecture.md): the layout (§2), tunable vs implementation constant (§3), the declaration format and registry (§4), the order (§5), the checks (§6) and what S1 adds on top (§7).

## Evidence

| Check | Result |
| --- | --- |
| Render parity (3D M6, 2D M9.96) | `src/render/three/renderParity.test.ts` and `src/render/pixi/renderParity.test.ts` pass unchanged at every commit; only their config import paths changed (step 2). Never re-pinned. A sensitivity check in the completion pass: single-value changes to rabbit ear angles, the scatter hop, a deer colour, 2D `DEER_UPPER` and two 2D follower values each fail it; the owlet idle look-yaw and the riders' head yaw don't, so those two paths rest on the lift round-trip alone (decision 19) |
| Audio parity | `src/audio/audioParity.test.ts`, committed with `fakeAudio.ts`'s trace against the untouched code (`8f6f038`): 47 pinned hashes (unlock graph and buffers, all 41 cues in 5 parameter variants, voice pressure, a footstep speed sweep, the lifecycle, 200 s of music, a seeded 4,800-step run). Unchanged after every move, including all of audio's inline values (937 → 86 inline literals). Two re-pins, neither a value change: the seeded run for x64 vs arm64 float rounding ([R5](decisions.md#r5-pinned-test-failures) 1), then every other section hardened to float32 at the owner's request (`4ea9de3`, decision 17, R5 2); each new hash computed on the untouched code and equal on the moved code |
| The parity tests can fail | Audio parity: 18 single-value changes to the untouched audio code before the first pin; the first draft missed 3, sections were added, then all 18 failed (decision 15). After the float32 re-pin, 24/24 mutations on the untouched code still fail (per section: unlock 10, cue map 3, voice pressure 6, gait 2, lifecycle 9, music 7, seeded run 13). Config value pins: 8/8 failed. Pins for moved tables, each proven before its move: 3D 4/4, 2D 5/5, audio 4/4, sim/game/UI sweep 4/4, the completion pass's 20 tables 6/6 |
| Value pins | `src/config/valuePins.test.ts`: 450 rows, every config export two levels deep at its kickoff path (step 0). `src/config/valuePins.moved.test.ts`: 244 rows for module-level tables that lived outside config (224 in the first pass, 20 in the completion pass, `cc150e9`), each pinned in an export-only commit before its move (decisions 9, 18). Moves re-pointed column 2 only; no hash edited. Inline lifts (no table to pin) are proven by a byte-for-byte round-trip of every lifted file (decision 19) |
| GOLDEN (`world.test.ts`) | Unchanged (import paths only) |
| Unit suite | 136 files, 2,644 tests (kickoff) → 141 files, 3,340 (first pass) → 142 files, 3,365 tests, all passing; typecheck, `typecheck:e2e`, knip and build clean |
| Registry | 40 config modules, 3,528 entries (3,503 editable, 25 read-only; 310 colours), up from 1,996 in the first pass: `rules` 232 (215 editable), `look` 2,149 (2,142), `sound` 1,078 (1,077), `ui` 69 (69). The S1 keys carry human labels: `rabbitPose3d.ears.restNearDeg` "Rabbit ear angle at rest, near ear (°)" (and `restFarDeg`, `runLayBackDeg`, `splayNear`, `splayFar`), `followerMotion3d.rabbit.hop` "Rabbit hop height (m)", `rabbitEars2d.nearTilt` / `farTilt`. Checked by `src/config/registry.test.ts` (meta complete, ranges hold values, unique keys and prefixes, editable leaves are number literals via the TypeScript parser, every module registered, `locate` round-trips) and the meta/registry edges in `src/biomes/layering.guard.test.ts` |
| Ratchet (`src/config/ratchet.guard.test.ts`) | Tunable-looking top-level constants outside `config/` and `biomes/`: 457 at kickoff → 234 (first pass: 214 allowlisted + 20 counted) → 206 allowlisted + **0 counted** (`PINNED = 0`, decisions 18, 22). Adding `export const NEW_GLOW = { radius: 0.4 }` to `render/three/fire.ts` fails it (shown, then reverted); an in-test fixture keeps that proof permanent |
| Inline ratchet (`src/config/inline.guard.test.ts`) | Inline number literals outside `config/` and `biomes/` (rule in decision 21): kickoff 6,776 → first pass 6,314 → **4,883**; counted (excluding the exemptions) 5,347 → 4,949 → **3,624**, of which 3,503 in 119 pinned files and 121 in 71 small files (≤ 3 each). Exempt: 11 procedural-geometry files (1,205) and the forager's tuning (54), decision 23. Audio 995 → 86; the eleven non-geometry actor files lifted in the completion pass 436 → 34. Shown failing on an inline `1.15 *` in `followerStates.ts` (6 > pin 5) and on a new file with 4 literals, then reverted |
| Player bundles (`gzip -9`, sum of the JS each load path downloads) | `bb4d245` → first pass → completion pass: 3D 364,748 → 367,117 → 376,375 B (+11,627 B, 3.2%); 2D 209,545 → 209,994 → 217,308 B (+7,763 B, 3.7%). The cost is table property names that an inline literal or a local `const` let the minifier drop (decision 27); meta and the registry are not in either path |
| E2E | Completion pass: unit suite and all 8 E2E shards pass in CI run [52429588629](https://github.com/dutta14/ember-run/actions/runs/52429588629) at `b349e20`. First pass: unit suite and all 8 E2E shards pass in CI run [52417179042](https://github.com/dutta14/ember-run/actions/runs/52417179042) at `6ca61f9`. The first run ([52415530550](https://github.com/dutta14/ember-run/actions/runs/52415530550), `661e0ae`) was red on the audio parity seeded run (R5 1, x64 float rounding) and on one retry-passed flake, `m8-assets` (f): the fox died while the test braked it near the fire in real time (a wall-clock input loop under software WebGL; no moved value is read by it). It passed in the second run |
| QA fail-proof (against the moved values) | 59 single-value changes, each saved the way S1 will (one number literal rewritten in place), one at a time in a scratch worktree: 21 named (rabbit ear angle and hop, fox flank colour, 2D ear tilt, footstep and bell recipes, ambience LFO and wind filter, follower poses 3D and 2D, `SPECIES_RULES` rows, `UI.TOAST_MS`, hint distances, camera pitch, framing zoom, aspen forks, `FEEL`, haptics, deer hock, owlet seat yaw, `ENGINE_MIX`, `MUSIC_VOICES`, `SYNTH`) plus one seeded-random leaf from each of the 39 tables with no direct value pin. 54 failed a pinned test. Of the 5 that passed, 1 is a threshold finer than any parity frame (`followerPoses3d.follow.sq` 0.15 → 0.165) and 4 were real holes (R2 #3), 2 of them the decision-19 pair. Two pin tests were added from `8f6f038`; 31 of 32 single-value changes to those tables now fail them (the survivor, the spot-fire range 40 → 41, sits between sampled distances; 40 → 44 fails) |
| QA-added pins | `src/render/three/actors/riders.pin.test.ts` (owlet look-around, call and swoop curves, carried-owlet pose, call-arc rings) and `src/audio/stingers.pin.test.ts` (every feel cue's stingers over a payload spread), each recorded at `8f6f038` and passing unchanged at HEAD; no existing pin moved. The owlet pins hash values rounded to 1e-6: exact, they failed on CI's x64 (run [52436668697](https://github.com/dutta14/ember-run/actions/runs/52436668697)), since `hash3` multiplies a sine by 43,758; re-recorded at `8f6f038`, and the three gap changes still fail them. `registry.test.ts` now checks every editable leaf's source literal is the value the game reads (an override after the literal fails it, shown) and parses each config file once (R2 #1) |
| QA value identity | 20 values read at `067bde5` in their old place and at HEAD where the game reads them, all identical: rabbit ears 0.14 / -0.14 / 8° / 14° / 38° (degrees now ×`DEG` at the read), aspen azimuths `0.3 + 0.95π` and `0.3 + π`, rider head yaw -0.7, fox flank `0xec8a48`, `WIND_PER_M` `0.5 / 500` (read-only), the 3° nod/flex (computed, read-only), haptics `DASH` [8, 30, 12], ambience pans -0.75, camera pitch -8, owlet seats (-42°, -55°, positions), deer hock 25°, rock hint `within` 45. Six whole runtime tables (`SPECIES`, `SOUNDS`, `FOLLOWER_MOTION`, `FOX_LOOK`, `REFUGE_RULES`, `RIDE_SEATS`, -0 kept distinct) serialise byte-identical at `067bde5` and HEAD. No `-0` literal existed in moved code |
| QA registry contract (S1) | Re-checked independently for all 3,528 entries: every key is unique, `locate` resolves to exactly one declaration, every editable leaf is a unique number literal whose value equals the runtime value (so an in-place save rewrites what the game reads), labels non-empty, ranges hold values. Of 3,528 keys, 2,139 are read by their literal table path in game code; a random 25 of the rest are read through aliases. 2 are never read by the game (R2 #5). No label or registry string is in `dist/` (`Rabbit ear angle`, `Update scene wind`) |
| QA live tuning | No config table is frozen. About 110 module-level constants copy config values at load and would not follow a live slider (R2 #4); some predate M9.97 (`HOLD_S`, `TOAST_EXIT_MS`, `MUSIC_PAUSED`, `LAND_MAX`) |
| QA guards | Table ratchet: `export const NEW_GLOW = { radius: 0.4 }` in `smoke.ts` fails it. Inline ratchet: one extra literal in `followerStates.ts` fails 3 tests (3,504 vs 3,503). Layering: sim importing `look/`, game code importing a `.meta` file or `registry` each fail; a `.ts`-extension or double-quoted import got past it (R2 #2, fixed and fixture-tested). No sim file reaches look/sound/ui/meta/registry through any import chain |
| QA biome overrides | Pine's presentation still drives the game: `ambience.windDb` -40 → -36 fails audio parity and `pine.parity`; calm `FOG.k` and `SKY.top` each fail 3D render parity and `pine.parity`. Pine's values live only in `biomes/pine/presentation.ts` (no copy in `config/look/`) |
| QA bundles | Rebuilt `bb4d245` and HEAD (Node zlib level 9; entry + `perch`/`fire` + renderer chunk): 3D 364,743 → 376,377 B (+11,634), 2D 209,413 → 217,166 B (+7,753), matching the reported deltas (+11,627, +7,763); the 2D absolute sits ~140 B under the reported figure in both builds, a method offset. Source-map attribution of the +48.5 KB minified: entry chunk (both paths) +28.2 KB, half of it audio (`audio/soundBank.ts` +12.4 KB, `config/sound/recipes.ts` +8.1 KB, `sound/music` +1.8 KB, `audio/scene` +1.6 KB, `sound/scene` +1.5 KB, `rules/fox` +1.3 KB, `rules/animals` +1.1 KB); 3D chunk +14.3 KB (`look/actors/*`, `look/three/trees`, actor and follower readers); 2D chunk +5.3 KB (`look/pixi/actors` +2.0 KB, `look/pixi/scene` +0.8 KB, `pixi/actors/followers` +0.8 KB). The cost is long `TABLE.path.leaf` reads and table property names, as decision 27 says |
| QA suite | 144 files, 3,372 tests, all passing; typecheck, `typecheck:e2e`, knip and build clean. CI run [52429588629](https://github.com/dutta14/ember-run/actions/runs/52429588629) (`b349e20`): build and all 8 E2E shards passed. With QA's tests: run [52438019939](https://github.com/dutta14/ember-run/actions/runs/52438019939) at `4739159`, unit suite and all 8 E2E shards pass |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.97 | Game QA | QA | Minor | Registry test | None | The registry test re-parsed a config file for each of 3,528 entries, so under full-suite load its literal check ran past the 5 s timeout (1 failure in 3 local runs) | `5caa14f` |
| 2 | M9.97 | Game QA | QA | Minor | Layering guard | None | The layering guard read only single-quoted, extensionless imports, so game code importing `rabbit.meta.ts` or `registry.ts` with the `.ts` extension, or sim importing look with double quotes, passed it | `c84171c` |
| 3 | M9.97 | Game QA | QA | Minor | Parity proof | None | Four moved values could change without failing any pinned test (owlet look-around period, riders' rest head yaw, the second call-arc ring's delay, the stagger of a multi-rabbit escape's plops); the code was correct, the proof had holes | `1abea01`, `a81eb78` |
| 4 | M9.97 | Game QA | QA | Major | Live tuning (S1) | None | About 110 module-level constants copy config values at load (`FOLLOWER_MOTION` with the rabbit hop, `RIDE_SEATS`, `SPECIES`, `SOUNDS`, `REFUGE_HINTS`, `REFUGE_RULES`, backdrop `ROWS`, deer and fox bone tables, ~70 `Color`/`lin()` objects, GLSL strings with values baked in), so an S1 slider on those keys would change the registry but not the game | — (for S1) |
| 5 | M9.97 | Game QA | QA | Minor | Registry | None | Two registry keys are never read by the game (`palette.FIXED.ashFloor`, unused since before M9.97, and `flame3d.BLOOM_THRESHOLD`, read only by tests; the bloom uses `QUALITY.*.bloomThreshold`), so S1 would show sliders that do nothing | — |
| 6 | M9.97 | Game QA | QA | Minor | Docs | None | The Registry row said Still weak lists the S1 keys and decision 19 said it lists the two uncovered paths; it listed neither | `c355b7d` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-28 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak

- **Live tuning is not yet live everywhere** (R2 #4): about 110 module-level constants copy config at load, including the rabbit hop in `FOLLOWER_MOTION`; S1 must read these at use (or rebuild them on save) before their sliders work.
- **3,624 inline literals still count outside config** (the inline ratchet pins them per file, decision 21). The remaining 3D and 2D inline tunables move as each area is next touched: M9.98 (rock refuge), M9.99 (followers), M16.1 (fire and ground); the exempt procedural geometry goes with the authored models at M16.
