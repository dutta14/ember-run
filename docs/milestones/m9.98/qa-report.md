# M9.98 QA report

**QA:** Game QA, on `game/m9.98` from `72b5b00` (the engineer's last commit). The branch diff `c320d8f...HEAD` was reviewed against the PM spec (78 criteria), the architecture, decisions 1–50 and R5, the physics note and copy.md. QA commit: `abc3429`.

## Result

The rock works as the physics note describes. The line commits only from a grounded fox over the crack mouth. A line that gets in early is safe (×0.25 after `CRAWL_S`). A line that crawls in with the low fire alongside fails, and every failure measured is a late arrival. No canopy burns near a rock on any of 400 seeds. There is no product-code defect in the player's path.

The one Major finding is the band. At `CRAWL_S` 2.0 it passes on the gate's seeds 1–200 (+17.2 pp) but fails on seeds 201–400 (+14.1 pp). The pass is seed-lucky (R2 row 1, not fixed: tuning is the engineer's and physics consultant's call under criterion 55). `CRAWL_S` 1.75 puts both ranges in the band with margin (table below).

Two test-record defects were fixed: a hint test made vacuous by the id rename, and the wrong checkpoint numbers on the rareBranches re-pin. Six coverage gaps were filled.

| Check | Result |
| --- | --- |
| Unit suite | **163 files, 3,504 tests pass**: 3,495 at `72b5b00`, plus 9 added by QA |
| `npm run typecheck`, `typecheck:e2e`, `knip` | Pass |
| GOLDEN (`sim/world.test.ts`) | Unchanged in git since `c320d8f` (the file only gains a pill test) |
| `renderParity`, `audioParity` | No diff since `c320d8f` |
| Fire grid (criterion 16) | `git diff c320d8f...HEAD -- src/sim/fire*.ts src/sim/burnKind.ts` is empty |
| Pin evidence | Commit messages read for `c3b6a26`, `d27a8e0`, `b309b9a`, `eb09cfe`, `5c51abc`, `07b979b`, `720436f`, `5a9fd57`. The two non-geometry re-pins were reproduced (below) |
| Deleted copy | `grep -rniE "rockFull\|rockNoWater\|on the rocks\|rock clearing\|rocks hold" src` (non-test) finds nothing. The only `boulder` hits are the unrelated ground prop and comments |
| `copy.ts` vs copy.md | Every rock key matches copy.md §2 word for word, within its character limit |

### Decision 45's deviation (loop.trace and rareBranches moved without geometry)

**Verified, and acceptable.** Each re-pin was reverted locally (not committed), and the pinned values before it came back:

- **`07b979b` (rareBranches riders):** with only the pill reverted in `world.ts` (counting to `def.x0` again), every pre-`07b979b` hash passes. Sim state is unchanged. The commit and the test comment named "checkpoints 17–23". The hashes that moved are array indices 15–21 (steps 4000–5500), which the file's own numbering calls checkpoints 15–21. Fixed in the comment and the R5 row (R2 row 3).
- **`720436f` (loop.trace):** the old `b3d5069b` with 19,495/5,750 counts comes back only with all three reverted: the pill, the hint id (`rockCrack` → `rocks`) and the hint text. With the pill alone reverted the counts return but the hash is `b74422ca`. With the pill and id reverted it is `83472863`. So the move is caused only by the pill and the copy.md hint rename, as decision 45 says.

## The band (criterion 53), re-run by QA

`node scripts/m998-bank-rates.mjs --seeds <range> --no-gate`. The outputs are in `scripts/out/m998-qa/` (gitignored).

| `CRAWL_S` | Seeds | Stream (banked / reached) | Rock (banked / reached) | r_rock − r_stream | Band | Clear-zone canopy burnt |
| --- | --- | --- | --- | --- | --- | --- |
| **2.0 (branch)** | 1–200 | 54.1 % (829/1,532) | 71.3 % (288/404, ±4.4) | **+17.2 pp (±5.1)** | IN | 0 / 27,573 |
| **2.0 (branch)** | 201–400 | 54.4 % (851/1,564) | 68.5 % (276/403, ±4.5) | **+14.1 pp (±5.2)** | **OUT** | 0 / 27,231 |
| 2.0 | 1–400 together | 54.3 % | 69.9 % | ≈ +15.6 pp | at the floor | 0 |
| 1.75 (QA probe, not committed) | 1–200 | 54.1 % | 78.7 % (318/404) | +24.6 pp (±4.7) | IN | 0 |
| 1.75 (QA probe) | 201–400 | 54.4 % | 76.7 % (309/403) | +22.3 pp (±4.8) | IN | 0 |
| 1.5 (QA probe) | 1–200 | 54.1 % | 83.7 % (338/404) | +29.6 pp (±4.4) | IN | 0 |
| 1.5 (QA probe) | 201–400 | 54.4 % | 82.9 % (334/403) | +28.5 pp (±4.4) | IN | 0 |

- At 2.0, every rock failure falls inside the crawl window: 110 of 110 on seeds 1–200 and 126 of 126 on seeds 201–400.
- The physics note predicted 78–81 % for the rock. 1.75 lands there (77–79 %) on both ranges. Streams don't move with `CRAWL_S`, as expected.
- A probe on seeds 1–100 (207 rocks, 50 failed) found that every failure had wildfire within 15 m of the mouth at the commit. Only 2 also had backburn, and none had backburn alone. At the commit the wildfire front was −22 to +9 m from `x0`, mostly −7 to +6 m. Banked rocks mostly had it 15–30 m behind. The failure came 0.47–1.95 s after the latest arrival, and failed lines had 2–4 animals.
- So the rule behaves physically (a late arrival with the fire alongside fails), and the shortfall is tuning, not a logic bug.
- Retuning `CRAWL_S` would move any pin whose run resolves a rock in a crawl window. That is for the engineer to check under R5.

## Render (local, `scripts/m998-shots.mjs close` and a scratch apron script, `vite preview` on port 4991, images not kept)

| Check | Result |
| --- | --- |
| Followers inside the crack, every tier | High, Medium and Low at 1× and 2×, calm (3 sheltered) and fire alongside (6 sheltered): `diagnostics({shelter:true})` reports `drawnInShelter === sheltered` in all 12 shots. All animals are visibly inside the arch |
| After the bank | `drawnInShelter` drops to 2 of 6 on High and Medium (the shelter fact is gone on Low) as they leave. Criterion 42 only covers "while sheltering", so this is not a defect |
| Framing (engineer's list) | Confirmed, as the engineer listed. The deer's head reaches the top of the arch but stays inside it. The fox, held at the mouth by the debug autopilot's `stay` mode, stands in front and hides part of the line. In real play the fox runs on, so this mostly affects captures. The owlet sits by the jamb. These are owner and art-director calls, not defects |
| Keyhole | Confirmed. The dark vertical joint in the upper blocks reads as a keyhole or slot, cut off from the mouth by a block row. It is an owner call (R2 row 9, observation) |
| Apron fire readability | Captured with the front at `x0 − 2`, past the mouth, and past `x1`, on all tiers. Burning apron ground reads as a red-orange glow on the soil, with almost no visible flame cards. It is low and never a wall, but "knee-high patchy flames" (story 3, criterion 40) barely reads at gameplay distance. Owner call (R2 row 10, observation). Diagnostics peak intensity on the span and apron is ≤ 0.20 across seeds 1–40, against the main bed's ~2.1 |
| Console | Clean in all 21 QA pages |

## HUD, copy and announcements

| Check | Result |
| --- | --- |
| Pill to the mouth (51) | `world.test` (snapshot counts to `shelter.x0`). ★`m4-refuges` E2E now checks the visible pill text and its `.sr` text against `round(shelter.x0 − fox.x)` at the pause |
| Renamed hints (51, copy.md) | The old test asserted `.not.toBe('rocks')` after the id had become `rockCrack`, so it passed whatever the code did (R2 row 2). It is fixed, and ★a new test shows that a returning player who saw `rocks`/`rockNoWater` gets `rockCrack` and `rockShelter` once each, then never again |
| Toasts (50, 29, 31) | ★`feedback.test`: `toast.failedRock` shows, and `toast.failedRock.sr` is what is announced. A rock `refugeFull` produces no toast and no announcement. The rock close call shows a `toast.closeCallRock` variant and announces its `.sr` |
| How to play | `title.howTo.6` = "A crack in the rocks and your own burnt ground shelter them too." (64 chars, copy.md) |
| Live regions | No new live region; the toasts use the existing announcer queue (`feedback.ts`) |

## CI

| Run | What | Result |
| --- | --- | --- |
| [52686489105](https://github.com/dutta14/ember-run/actions/runs/52686489105) | Full suite at `d5f52f5` (the engineer's) | Green |
| [52690550589](https://github.com/dutta14/ember-run/actions/runs/52690550589) | `grep="m4-refuges\|m998"` at `abc3429` | Cancelled by the full run dispatched right after it (same concurrency group). The full run covers it |
| [52690581697](https://github.com/dutta14/ember-run/actions/runs/52690581697) | Full suite at `abc3429` (QA commit) | **success**: build, e2e shards 1–8, e2e-studio and asset-plan all green (asset-preview skipped) |

No E2E flake was seen. The engineer's `m998-rock-shelter` checks state only, never pixels or time, and pauses through an `onStep` hook, so a slow CI frame can't skip the moment.

## PM criteria → tests

`rk` = `src/sim/refugeKinds.test.ts`, `tr` = `src/sim/terrain.test.ts`, `env` = `src/agents/env.test.ts`, `rs` = `src/render/shared/rockShelter.test.ts`, `ro` = `src/render/three/refugeKinds/rockOutcrop.test.ts`, `e67` = `e2e/m998-rock-shelter.spec.ts`, `e66` = `e2e/m4-refuges.spec.ts`. ★ marks a test QA added.

| # | Covered by |
| --- | --- |
| 1–4 | README Evidence (Measure / Owner). QA re-ran the band and the pins (above) |
| 5–7 | `tr` "draws a 20–30 m outcrop with a 4 m crack mouth…", "reads the rock mass nowhere in the sim…" |
| 8 | ★`rk` "has none of the boulder strip’s rule keys left". `valuePins.moved` (pins dropped); grep (above) |
| 9 | `tr` "keeps the trail at its base height…", "lets the fox run the whole outcrop and apron at ground level…" |
| 10 | `tr` "replaces about one refuge in three with a rock from 600 m, never before and never twice in a row", "picks the same refuge kinds for the same seed" |
| 11 | `terrainParity.test` (re-pinned with diff, `c3b6a26`) |
| 12, 13 | `tr` "lays thin ground fuel on the span (0.22–0.34) and a thin apron (0.25–0.40)…" |
| 14 | `tr` "clears trees and canopy within 18 m…". ★`env` "never burns canopy within CLEAR_M of a rock and keeps the apron and span fire low, across seeds" |
| 15 | `scripts/m998-bank-rates.mjs` (0 of 27,573 burnt on seeds 1–200; QA: 0 of 27,231 on 201–400). ★`env` same test (seeds 1–8 in the unit suite, with an apron peak < 0.3 against a bed peak > 1) |
| 16 | `git diff` empty (above) |
| 17 | `rk` "commits to a rock only from a grounded fox over the crack mouth, not elsewhere on the span or mid-jump", "commits nothing while the fox stands beside the span". Edge case (jump over the mouth): the same test's airborne case |
| 18, 19 | `rk` "commits at a rock's mouth at full running speed, with no stop or hold, and says so once" |
| 20 | `rk` "commits the whole line to a rock, however long, and never reports it full". `e66` (> 4 sheltered) |
| 21 | `rk` "dismounts carried owlets at a rock's mouth, as at a stream" |
| 22 | `followers.test` "shelters committed animals only inside a rock's crack mouth, however far the fox runs on…". `e67` (a) |
| 23 | `rk` "samples radiant heat at the crack mouth over 15 m…" |
| 24 | `rk` "takes the open heat at the mouth for CRAWL_S after the latest animal sheltered, then a quarter of it" |
| 25 | `rk` "reopens the full heat for the whole group…when a straggler arrives 3 s after the first". ★`rk` "reopens the crawl window for a late deer or owlet as for a rabbit, but not for an animal sheltered at another refuge" |
| 26, 28 | `rk` "fails when the low fire reaches the mouth during a crawl window…". ★`env` "loses a line that crawls in with the fire alongside the mouth and banks one that got in ahead of it (seed 1)" (holds at `CRAWL_S` 1.5–2.0) |
| 27 | `rk` "never fails when every arrival came CRAWL_S before any column within 15 m of the mouth caught", "never fails once the line is in…" |
| 29 | `rk` "pays the 50-point close call only when…", "gives no close call to a line that got in before the fire reached the mouth". `refugeZone.test` close-call order. ★`feedback.test` rock close call |
| 30 | `rk` "banks as soon as the wildfire front passes the outcrop's far end…", "does not bank early when only a backburn…", "banks through the 90 s valve…". `e67` (b) |
| 31 | `rk` "scores a rock like a stream…". `refugeTally.test` |
| 32, 33 | `env` "carries a rock's crack mouth relative to the fox…", "stops the line in the mouth…", "plays the stretch before the first rock exactly as before M9.98" |
| 34 | `game/autopilot.test` (targets the mouth) |
| 35 | Review: `m998-bank-rates.mjs` uses `ember.autopilot()` |
| 36–39, 41–45 | `ro` (6 tests: triangles per tier, extent, run band clear, camera sees every sheltered animal, closed under the lip). `rs` (8 tests: bare apron columns, mouth height, ledges, slots inside the mouth, rows, stable slots). `rockCrawl.test` (drawn inside only after the crawl). `diagnostics.test`. QA's local captures (above). Owner sign-off pending |
| 40 | `fire.ts` clamp (review). QA captures: the apron fire is low but reads as glow (observation, R2 row 10). Owner |
| 46 | Art director's close-ups: README. QA's captures above (all tiers, 1× and 2×) |
| 47 | `rockFit.test` (3 tests) |
| 48, 49 | Review: the shimmer and bob are gated by the existing reduced-motion and reduced-flash paths; no new flash source. Not driven in E2E |
| 50 | ★`copy.test` "has no rock full, no-water or “on the rocks” text…". ★`feedback.test` (failedRock and its `.sr`, no rock full). Grep (above) |
| 51 | `world.test` (pill to `shelter.x0`). ★`hints.test` (renamed hints once). ★`e66` (visible and `.sr` pill numbers equal `round(shelter.x0 − fox.x)`) |
| 52 | `refugeTally.test` |
| 53–55 | `scripts/m998-bank-rates.mjs`. **R2 row 1: seed-lucky; 201–400 OUT** |
| 56, 57 | `audioParity` unchanged. `feel.test` (scrape at the mouth centre) |
| 58–63 | README Evidence (Measure). Not re-measured by QA |
| 64, 65 | `terrainParity` and `lateGame.parity` re-pin commits (diffs read) |
| 66 | `e66` (updated by the engineer; ★pill-number and `.sr` checks) |
| 67 | `e67` |
| 68 | Full CI run above |
| 69–71 | `scripts/m998-shots.mjs` and the side-by-side page. Owner sign-off pending |
| 72–74 | README Evidence; criterion 73's grep (README WP-6) |
| 75, 77, 78 | `decisions.md` and README (review). R5 row for rareBranches corrected (R2 row 3) |
| 76 | The ledger below and in the README |

## Stale tests updated, and why

- `src/game/hints.test.ts` "teaches rocks ahead within 45 m…": the `.not.toBe('rocks')` checks were left on the old id when copy.md renamed it to `rockCrack`, so they could no longer fail. They now check `rockCrack`.
- `src/game/rareBranches.parity.test.ts`: comment only. The checkpoint numbers were wrong. No hash changed.

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.98 | Game QA | QA | Major | Balance (band) | — | At `CRAWL_S` 2.0 the band passes on the gate's seeds 1–200 (+17.2 pp) but fails on seeds 201–400 (+14.1 pp); together it is ≈ +15.6 pp, at the floor. The rock rate (69–71 %) is below the physics note's 78–81 %. `CRAWL_S` 1.75 gives +24.6 / +22.3 pp. Criterion 55 makes tuning the engineer's call, with the physics consultant | `0cd640e` |
| 2 | M9.98 | Game QA | QA | Minor | Unit coverage | — | `hints.test` asserted `.not.toBe('rocks')` after the id became `rockCrack`, so the rock-ahead test could not fail. There was no test that the renamed hints show once to a returning player | `abc3429` |
| 3 | M9.98 | Game QA | QA | Minor | Records (R5) | — | The rareBranches re-pin (`07b979b`) named "checkpoints 17–23". The moved hashes are checkpoints 15–21 (steps 4000–5500) | `abc3429` |
| 4 | M9.98 | Game QA | QA | Minor | Unit coverage | — | Criteria 14–15 were checked only by the band script. There was no Vitest across seeds that canopy near a rock never burns and the apron fire stays low | `abc3429` |
| 5 | M9.98 | Game QA | QA | Minor | Unit coverage | — | Criterion 28's "seeded scenario" was synthetic only. There was no world-level run in which a late line fails and an early one banks | `abc3429` |
| 6 | M9.98 | Game QA | QA | Minor | Unit coverage | — | The crawl-window reopening was tested only for rabbits. No test covered a late deer or owlet, or ignored an arrival at another refuge | `abc3429` |
| 7 | M9.98 | Game QA | QA | Minor | Unit coverage | — | No test covered `toast.failedRock.sr` being announced, the absence of a rock full toast, or the rock close-call toast; nor that the deleted copy keys (50) and boulder rule keys (8) are gone | `abc3429`, `fe20c26` |
| 8 | M9.98 | Game QA | QA | Minor | E2E coverage | — | Criterion 51 [E2E] checked only the pill's name. The number (to `shelter.x0`) and the `.sr` text were not checked | `abc3429` |
| 9 | M9.98 | Game QA | QA | Observation | Render | — | A dark vertical joint above the mouth reads as a keyhole, cut off from the crack (the engineer listed it too) | `74ad2e1` |
| 10 | M9.98 | Game QA | QA | Observation | Render | — | The burning apron reads as a red-orange glow with almost no flame cards at gameplay distance. It is low, but "knee-high patchy flames" (criterion 40) barely reads | `74ad2e1` |
| 11 | M9.98 | Code review | review | High | Render (terrain) | — | `RefugeGround.footAt` and the outcrop and crawl read `terrain.heightAt`, which clamps past `generatedTo`; an outcrop built ahead of the edge stood at the wrong height and was never rebuilt (decision 51) | `29171f3` |
| 12 | M9.98 | Code review | review | Low | Performance | — | Per-frame allocations in `rockAnchor` / `rockView.anchor` and `tierOfCaps` (decision 52) | `06e5282` |

## Not verified by QA

- Frame targets, draw calls, triangles and bundle sizes (criteria 58–63): the engineer's README numbers; not re-measured.
- Reduced motion and reduced flash (48–49): code review only, not driven.
- The owner's side-by-side and phone checks (62, 69–71) and the art director's verdict (46).
- Any pin movement a `CRAWL_S` retune would cause.
