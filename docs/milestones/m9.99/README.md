# M9.99: Saved animals leave over the burnt ground

**Status:** 🚧 closing out (owner sign-off, re-pin and fix pass done; research closeout and final CI pending) · **Branch:** `game/m9.99` · **Record:** full ([decision 1](decisions.md))

## Scope

Once a refuge banks, the followers climb out onto the burnt side and walk off across the burnt ground, then fade, at every refuge kind. D6's swim downstream is removed. Rabbits and deer leaving a stream shake dry on the bank, each in its own way. The fox shakes dry after a stream, standing or running, visual only. P21 (riders bob with the fox's stride) is folded in. See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Exit test** (ROADMAP): once a refuge banks, every follower is on the ground, never on or in the water, and walks off across burnt ground; the owner can see the backburn was their way out. Rabbits and deer leaving a stream shake dry on the bank, and the owner can tell a rabbit's shake from a deer's. The fox shakes dry after a stream, standing or running, and a run with the shake has the same input-to-movement timing as one without it. Each tier holds the frame target from the M9.8 overlay.

## Kickoff checks

| Check | Result |
| --- | --- |
| Polish roadmap | P21 folded in ([decision 6](decisions.md)) |
| Research requests | None name M9.99 |
| Should it stay? | Yes (D17, owner 2026-12-27) |
| Owner questions | Defaults; the owner previews on localhost ([decision 2](decisions.md)) |

## Plan

[architecture.md](architecture.md) §4.

## Evidence

Baseline `69df406`. `src/sim` and `src/agents` have no diff; GOLDEN and the sim, terrain and value pins hold.

### WP-1: leavers (`f682b1f`; e2e `fa160ee`, `f1906e0`)

`actors/leavers.ts` (the per-kind `EXITS` table, the route, phases, fade, soak) and `actors/leaverMotion.ts` (spawn from where the animal was last drawn, the tier cap, draw after the live followers) replace D6's swim in `followerStates.ts`. Stream: climb out onto the burnt bank, fan out −z. Rock: out of the mouth, along the face, round the nearer end ([decision 14](decisions.md)). Meadow: stand up and walk off −z. `diagnostics({ leavers: true })` reports each leaver's phase, ground, `inWater` and `onBurnt`. Tests: `leavers.test.ts`, `leavers.seeds.test.ts` (seeds 1, 6 and 3 reach stream, rock and meadow headless), `view.m999.test.ts`; `feedback.test.ts` and `e2e/m3-feel.spec.ts` no longer pin the swim; new `e2e/m999-exit.spec.ts`; `e2e/m9985-skeletons.spec.ts` seats its owlet clear of refuges ([decision 35](decisions.md)).

### WP-2: follower shake-dry (`f1f7bc0`)

`species/followerShake.ts`: rabbit 9 Hz, deer 3.2 Hz with a lagged head ([decision 17](decisions.md)), hind pivot with planted feet ([decision 20](decisions.md)), wet fur per copy drying through the shake and walk, a still pause under reduced motion ([decision 18](decisions.md)). The owlet dries over its walk ([decision 21](decisions.md)). Tests: `followerShake.test.ts`, `leavers.test.ts`.

### WP-3: fox shake (`935fd65`)

`actors/foxShake.ts`: the standing shake and the running shiver, an overlay on the bones after the gait and before an authored swap ([decisions 22–25](decisions.md)). Visual only: `foxShake.proof.test.ts` drives the same input trace with and without the shake and compares the sim world frame by frame (equal), plus a stand twin for the braking case ([decision 24](decisions.md)).

### WP-4: P21 rider spring (`ddbbf13`)

`actors/riderSpring.ts`: a vertical spring on the seat behind `socket_back` ([decision 28](decisions.md)); settle tested on a standing jump, feet measured normal to the back ([decisions 29, 30](decisions.md)). `riders.pin` doesn't move ([decision 31](decisions.md)). Test: `riders.spring.test.ts`.

### WP-5: studio and performance (`7cbe219`)

Studio states `shakeDry`, `shakeRun`, `walkOff` (and `climbOut`) in `studio-api/states.ts`; tunables in the registry with `.meta.ts`. Perf via `scripts/m999-perf.mjs` (Apple M1 8 GB, headless Chromium 161, ANGLE Metal, 1280×720 DPR 2, rider on). Best p95 over three alternating before/after pairs; the third pair was run on `13e66d5`, with the finish pass's droplets on:

| Scene / tier | Before p95 (ms) | After p95 (ms) | Draws before → after | Tris before → after | Leavers |
| --- | --- | --- | --- | --- | --- |
| Rock, High | 29.4 | 30.0 | 98 → 99 | 103,494 → 103,542 | 8 |
| Rock, Medium | 22.2 | 23.2 | 86 → 87 | 75,202 → 75,250 | 8 |
| Rock, Low | 16.5 | 16.3 | 69 → 66 | 47,252 → 44,254 | 6 |
| Line, High | 27.2 | 26.8 | 65 → 65 | 132,384 → 132,384 | 0 |
| Line, Medium | 20.1 | 20.4 | 59 → 59 | 82,264 → 82,220 | 0 |
| Line, Low | 14.2 | 14.3 | 40 → 40 | 38,070 → 38,134 | 0 |

The rock scene was already over the draw targets (84 / 71 / 47) on every tier at `69df406`: a pre-existing condition for M24.4 ([decision 50](decisions.md), amending 33). Leavers add one draw. Low's 69 → 66 is its cap of 6: at the baseline all 8 escapers drew, 2 draws each at Low. With 6 banked on both builds, Low reads 65 → 66. Not measured on the owner's phone.

Bundle (kB raw / gzip) against `69df406`: `index` 303.28 / 97.52 → 303.29 / 97.52; `ThreeRenderer` 1001.74 / 302.62 → 1026.12 / 312.45, so **+24.4 / +9.8**. That's +6.6 from the first pass and +3.2 from the finish pass ([decision 51](decisions.md)).

### WP-6 prep

`scripts/m999-shots.mjs` captures each kind before and after (stream seed 1, rock seed 6, meadow seed 3) at 0.4, 1.2, 2.4, 4 and 6 s after the escape; the studio close-ups come from `scripts/m9985-shots.mjs`. Both land in the gitignored `scripts/out/m999/` with an `index.html`.

### Finish pass (`9145459`, `b6f469d`, `ebdc321`, `d116cfa`, `da15c32`, `13e66d5`, `d0f144a`, `f6d947f`)

- **Criteria 16 and 17 at the rock** run from the outcrop's end ([decisions 36, 38](decisions.md), amending the pm spec). The face leg stays on the apron. Past the end, the leaver rounds an arc; from the arc's end it heads within ±35° of −z and makes ≥ 2.0 m × S of −z before its fade. `leavers.seeds.test.ts` `rockRule` checks every frame on seed 6 at S 1.9 and 2.2.
- **Group exit** ([decision 37](decisions.md)). The sim escapes a refuge's animals on one step; the sparse stream came from the render's staggering. Leavers now gather and walk off as a loose group, held until the last shake ends (at most 1.5 s).
- **Criteria 11 and 12: stance slip per foot** (`view.m999.slip.test.ts`, on M9.985 criterion 18's measure, in xz). The first reading was 0.05–0.12 m × S. It's now ≤ 0.010 m × S for rabbit and deer through the shake, the pause, the hold and the walk-off ([decision 39](decisions.md); the deer's halt, [decision 45](decisions.md)).
- **Criterion 71** (`view.m999.alloc.test.ts`). Over 600-frame cycles with leavers, no three object is created, and the heap kept after a collection is about 25 kB (≤ 64 kB) and falls with warm-up. The per-frame `Map` iterators are gone ([decision 40](decisions.md)).
- **P21 complete:** the pitch lag, the fore-aft spring and the wing stubs, off at Low and under reduced motion. The feet test holds at S 1, 1.9 and 2.2 ([decision 41](decisions.md)).
- **Design items** ([decisions 42–47, 49](decisions.md)):
  - shake droplets (none in the pause);
  - ash puffs at footfalls (off at Low and under reduced motion);
  - glances back, about half and at most 2 per refuge, with a deer halting for its look;
  - the rabbit's crouch;
  - the owlet's waddle and stubs;
  - the inset lingering up to 8 s while a refuge's animals leave;
  - a Reduced motion toggle in the studio's toolbar.
  - Tests: `leaverFx.test.ts`, `view.m999.test.ts` (glance, droplets), `leavers.test.ts` (deer halt) and `framing.test.ts` (linger).

### WP-6: owner sign-off and re-pin

- **Sign-off:** the owner approved the preview on 2026-12-31 (*"yeah let's get the PR out and merge when ready"*), after the game on :5199 (stream, rock, meadow), the studio on :5191 and the images on :4985. [Decision 53](decisions.md) records it. It covers the exits, the shakes and P21; the re-pin; the bundle (+9.8 kB gzip, [decision 51](decisions.md)); the defaults of [decisions 9–12](decisions.md) and the engineer's; the rock scene's pre-existing draw overage ([decision 50](decisions.md), → M24.4); the gaps listed under Still weak; and the merge once QA, code review, fixes, research closeout and CI are done.
- **Re-pin (criterion 73):** commit `582d027` changes only `renderParity.test.ts`. It clears `PENDING_REPIN` and its `held()` filter, and re-pins to the tree's current values. Its message gives the reason, the sign-off and every hash before → after.
  - Render-parity phases: `over` bab1188d4ab686f2 → 549d1f738e882e86, `restart` 0c64faaeddd105a5 → 96481278d40b748e, `tiers` 0b75b4e19b7d306d → fe527024d98329fd. `build`, `destroy`, `play`, `reduced` and `title` don't move.
  - Fox subtree: `tiers` 914756785c7cb800 → 0ead29e3fc71e768; every other phase holds.
  - The causes: WP-3's fox shake (`tiers`, [decision 26](decisions.md)), and the finish pass's shake droplets and footfall ash puffs (`over`, `restart`, [decision 48](decisions.md)).
  - The world digests, the leak, `riders.pin` ([decision 31](decisions.md)), GOLDEN and the value pins don't move.

### R2 fix pass (code review and QA defects)

- **Code review** (code-review agent, at `582d027`): no significant issues. Three minors:
  - per-frame closures in `followers.ts` and `followerShake.ts`: `FollowerMotion` builds its pools object once, and the deer's shake bone is a module function (`b8ea3ec`);
  - leavers at 120 Hz are drawn without interpolation: accepted, as the existing escape states are ([decision 54](decisions.md));
  - after the fox dries, its next water entry cuts the wet-fur darkening for about 0.1 s: accepted ([decision 54](decisions.md)). Resetting the dry at soak 0 would jump the asymptotic soak, so the fix isn't trivially safe.
- **QA** (game QA, at `582d027`; commit `95262a3`): +13 tests, 3,788 in all. The tests are in `view.m999.qa.test.ts`, `leavers.test.ts`, `framing.test.ts` and `diagnostics.test.ts`. They cover spawn and sim removal (criteria 2, 3), fire under a walking leaver (14), the tier cap and a switch (23, 28), a 0.25 s `dt` spike and a restart (29, 30), the inset linger, ash puffs through the view, and the diagnostics opt-in (66). Findings ([decision 54](decisions.md)):
  1. **Minor:** when a species pool was full, `leaverMotion` evicted the *youngest* leaver, which popped out in one frame (criteria 23, 24). Fixed in `b8ea3ec`: the oldest fade first, and a fading leaver draws past the cap ([decision 55](decisions.md)).
  2. **Cosmetic:** turning reduced motion on mid fox shake snapped the overlay to 0, about 22° in one frame. Fixed in `b8ea3ec`: it eases out over `SHAKE_3D.BLEND_S`, as the followers' shake does ([decision 19](decisions.md)).
  3. **Spec note:** the drawn count runs briefly over the cap while a leaver fades. Accepted under [decision 13](decisions.md).
- **Criterion 19, spacing (Major; `c5cc1a0`, [decision 56](decisions.md)):** the fix pass's whole-walk test for QA's spacing gap found that leavers' walk-off paths converge. Closest pair, as a fraction of the larger body (criterion: ≥ 0.5):

  | Scene | Before | After |
  | --- | --- | --- |
  | Fixture stream | 0.27 | 0.556 |
  | Seed 1 stream, S 1.9 / 2.2 | 0.273 / 0.275 | 0.556 / 0.556 |
  | Seed 6 rock, S 1.9 / 2.2 | 0.014 / 0.019 | 0.520 / 0.520 |
  | Seed 3 meadow, S 1.9 / 2.2 | 3.57 / 3.07 | 3.97 / 3.44 |

  Groups now start front first, the rock files out one file per end, the fan is ranked across the group, and `keepApart` holds a leaver back while it comes within `GAP` 0.52 × the larger body. `ROW_M` goes 0.45 → 0.5. A lone leaver's path is unchanged. No render or rider pin moved, so there is no re-pin.
- After the fix pass, `test:run` has 182 files and 3,793 tests, all passing.

### CI

- First pass: run 53059598882 on `0e9e229`, green, after four red runs on e2e (8) (R2 rows 1–4).
- Finish pass: run 53070745215 on `d0f144a` failed two e2e specs: the inset test pinned the old 2.5 s hide, and the skeleton spec's owlet reached the next refuge ([decision 52](decisions.md); R2 rows 8, 9).
- Run 53072487543 on `f6d947f` is green: unit, build and all e2e shards.
- CI green: run 53089162414 on `7d4c7fc` (build, e2e 1–8, e2e-studio, asset-plan).

## Criteria ledger

The pm-spec's 77 criteria. ★ means a test added in this milestone; ★QA means QA's (`95262a3`) or the fix pass's. `lv` = `actors/leavers.test.ts`, `lvs` = `leavers.seeds.test.ts`, `v99` = `view.m999.test.ts`, `qa` = `view.m999.qa.test.ts`, `slip` = `view.m999.slip.test.ts`, `alloc` = `view.m999.alloc.test.ts`, `fs` = `species/followerShake.test.ts`, `fox` = `foxShake.test.ts`, `proof` = `foxShake.proof.test.ts`, `rs` = `riders.spring.test.ts`, `e99` = `e2e/m999-exit.spec.ts`.

| # | Status | Where |
| --- | --- | --- |
| 1 | Done | `EXITS` keyed by `RefugeKind` (type-checked); ★`lv` "has an exit row for every refuge kind" |
| 2, 3 | Done | ★`v99` "starts a leaver where its banked animal was drawn, with no jump", "keeps drawing a leaver after the sim removes it"; ★QA `qa` spawn and the sim removal frame (≤ 0.05 m × S, no bone over 30°) |
| 4, 20, 21 | Done | ★`lv` phase order and timing bounds, monotonic fade while walking; the rock's walk-off bound is 6.3 s ([decision 36](decisions.md)) |
| 5, 6 | Done | ★`lv` the burnt `x0` bank, the far bank, the climb bound; ★`lvs` seed 1 out of the water after the climb |
| 7 | Done | ★`lv` out of the mouth, along the face, nearest-the-end file; ★`lvs` `rockRule` per frame on seed 6 |
| 8 | Done | ★`lv` "rises from a meadow huddle and walks off across the burnt strip"; ★`lvs` seed 3 |
| 9 | Done | ★`lv` "dries a stream owlet over its walk off" (no shake, [decision 21](decisions.md)) |
| 10, 15 | Done | `scripts/m999-shots.mjs` pairs; the owner's preview ([decision 53](decisions.md)) |
| 11 | Done | ★`lvs` seeds 1, 6 and 3 at S 1.9 and 2.2, headless |
| 12 | Done at the stream | ★`slip` rabbit and deer, shake and pause, ≤ 0.010 m × S ([decisions 39](decisions.md), [45](decisions.md)); the rock and meadow aren't measured (Still weak) |
| 13, 14 | Done | ★`lv` non-burning columns and the flagged dry fallback; ★QA `qa` fire under a walking leaver |
| 16 | Done | ★`lvs` (the rock strictly from the outcrop's end, [decisions 36](decisions.md), [38](decisions.md)) |
| 17 | Partly | ★`lvs` at the rock. At the stream a plain deer makes about 3.74 of −z against 3.8 at S 1.9; approved as a gap ([decision 53](decisions.md)) |
| 18 | Done | The M9.985 gaits; ★`slip` (no skating) |
| 19 | Done (fix pass) | ★QA `qa` start spacing and whole-walk spacing; ★`lvs` the gap per seed ([decision 56](decisions.md)) |
| 22 | Done | ★`lvs` away from the trail; `e2e/m3-feel.spec.ts` rewritten; ★`e99` |
| 23, 24 | Done (fix pass) | ★`v99` the tier cap, live followers keep the pool; ★QA `qa` the cap and a full species pool ([decision 55](decisions.md)) |
| 25 | Done | ★QA `qa` seed 12, 120 s, two banks |
| 26 | Done | ★`v99` "disposes cleanly with leavers alive" |
| 27 | Done | ★`v99` reset and replay |
| 28 | Done | ★QA `qa` High → Low → High mid-exit |
| 29, 30 | Done | ★`v99` pause; ★QA `qa` the `dt` spike and a restart without a reset |
| 31, 35 | Done | ★`fs` feet planted and root over stance; ★`v99` no bone over 30° a frame |
| 32–34 | Done | ★`fs` rabbit 9 Hz, deer 3.2 Hz with lag, told apart from the bone tracks ([decisions 10](decisions.md), [17](decisions.md)) |
| 36, 40, 52, 62 | Done | The owner's preview ([decision 53](decisions.md)) |
| 37–39 | Done | ★`v99` only the wet leaver darkens; ★`lv` soak to the bank, drying, rock and meadow dry |
| 41–43 | Done | ★`v99` the still pause, toggles both ways; ★`slip` through the pause |
| 44–47 | Done | ★`fox` trigger, standing shake, shiver, fade within 0.1 s, cancel and re-arm |
| 48, 49 | Done | ★`fox` imports nothing from `src/sim` but types; ★`proof` frame by frame against a stand twin ([decision 24](decisions.md)) |
| 50 | Done (fix pass) | ★`fox` overlay 0 under reduced motion; eases out when it turns on mid-shake (`b8ea3ec`) |
| 51, 59 | Done | ★`rs` feet on the back at S 1, 1.9 and 2.2 through every fox pose ([decision 30](decisions.md)) |
| 53–56 | Done | The D6 swim and rock escaping branches deleted (knip); `m3-feel` and `feedback.test` rewritten; `view.m9985`, `states` and `stage` tests updated |
| 57, 58, 60 | Done | ★`rs` sway, landing dip and settle, rigid under reduced motion and at Low, replay after reset ([decisions 29](decisions.md), [41](decisions.md)) |
| 61 | Done | POLISH_ROADMAP P21 ✅ |
| 63, 64 | Done | Studio states `shakeDry`, `shakeRun`, `walkOff`, `climbOut` ([decisions 12](decisions.md), [16](decisions.md)); `stage.test`, `states.test` |
| 65 | Done | Registry tunables with `.meta.ts`; values no stage state moves are excluded with reasons ([decisions 25](decisions.md), [41](decisions.md), [56](decisions.md)) |
| 66 | Done | ★`diagnostics.test` the opt-in `leavers` block |
| 67 | Done | ★`e99` (CI green on 53072487543) |
| 68–70 | Done, by decision | WP-5: the line scene inside the targets on every tier; the rock scene was over before M9.99 ([decision 50](decisions.md), → M24.4) |
| 71 | Done | ★`alloc` (about 25 kB kept, ≤ 64 kB, [decision 40](decisions.md)); bundle in WP-5 ([decision 51](decisions.md)) |
| 72 | Done | GOLDEN, `loop.trace`, sim, terrain and value pins hold; `src/sim` and `src/agents` have no diff |
| 73 | Done | Re-pin `582d027` after the owner's sign-off (WP-6) |
| 74 | Done | The owner's preview ([decision 53](decisions.md)) |
| 75 | Done on desktop | WP-5; the phone isn't measured (Still weak) |
| 76 | Done | `test:run`, `typecheck`, `typecheck:e2e`, `knip` and `build` pass; no lint script exists. `loop.ts` 239 → 239 lines, `ThreeRenderer.ts` 197 → 198. CI green: run 53089162414 on `7d4c7fc` (build, e2e 1–8, e2e-studio, asset-plan) |
| 77 | Done | D17 and `refuges.md` name M9.99; `tech.md` reviewed (the `leavers` diagnostics block, `actors/` rows); R1–R5 here and in [decisions.md](decisions.md). The ROADMAP row is ticked at close |

## Decisions taken (criterion 77)

- **Render-only exit:** leavers are pooled by the renderer with their own clock, and the sim is untouched ([decision 3](decisions.md)).
- **Cap per tier:** `EXIT_3D.CAP` 8 / 8 / 6, drawn from the followers' own pools; the oldest fade first ([decisions 13](decisions.md), [33](decisions.md), [50](decisions.md), [55](decisions.md)).
- **Q1–Q5 took their defaults** ([decision 9](decisions.md)): a wet owlet doesn't shake; wetness is per animal; the fox's studio shake is two states; "Too hot. They fled downstream." stays; the escape sound is unchanged and logged as P22 (→ M24.1).
- **The rock's rules run from the outcrop's end** ([decisions 36](decisions.md), [38](decisions.md)); the exit leaves as a loose group ([decisions 37](decisions.md), [56](decisions.md)).
- **P21** is complete, off at Low and under reduced motion ([decision 41](decisions.md)).
- **Records:** every decision is in [decisions.md](decisions.md) (R1); no pinned test failed outside the approved re-pin (R5).

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.99 | CI | CI | Minor | E2E | — | Run 53044869835 on `f682b1f`, e2e (8): `m999-exit`'s rock and meadow runs saw no leaver. A leaver starts only from an animal drawn sheltered or banked, and the spec fast-forwarded (which draws nothing) straight to the escape | `fa160ee` (the spec draws the shelter first) |
| 2 | M9.99 | CI | CI | Minor | E2E | — | Run 53047816851 on `fa160ee`, e2e (8): `m999-exit`'s meadow missed the first leavers' 0.4 s climb out. CI's slow frames played about 3 s of the walk before the first sample | `f1906e0` (decision 27) |
| 3 | M9.99 | CI | CI | Minor | E2E | — | Run 53050076428 on `f1906e0`, e2e (8): `m9985-skeletons` put the riding owlet up with the fox in seed 1's stream; the sim sheltered it at once, and the copy read was the shelterer 0.7 m behind. The seat was fine | `701d1dc` (decision 35) |
| 4 | M9.99 | CI | CI | Minor | E2E | — | Run 53057811366 on `701d1dc`, e2e (8): `m999-exit`'s meadow again; two drawn frames ran the escape early, so the first leaver row was read after its climb out | `0e9e229` (decision 27: paused steps, no real-time frame) |
| 5 | M9.99 | Architect | Finish pass | Minor | Spec (rock exit) | — | The design spec's rock exit (along the face to the nearer end) can't fit 11–12 m of face plus the away leg in criterion 20's 4 s, so the rock failed criteria 16 and 17 (decision 14 had let it) | `9145459` (decision 36: the rules run from the outcrop's end), `b6f469d` (decision 38) |
| 6 | M9.99 | Game engineer | Engineer self-check | Minor | Render (motion) | — | Criteria 11, 12: the new stance-slip test found leavers' planted feet sliding 0.05–0.12 m × S: the walk started 77° off its heading, the stateless gait dragged stance feet on starts and stops, and the body walked crabwise on the meander. The deer's halt later dragged them 0.017 m × S | `b6f469d` (decisions 38, 39), `da15c32` (decision 45) |
| 7 | M9.99 | Game engineer | Engineer self-check | Minor | Render (performance) | — | Criterion 71: the per-frame passes walked the leaver `Map` with fresh iterators three times a frame | `ebdc321` (decision 40) |
| 8 | M9.99 | CI | CI | Minor | E2E | — | Run 53070745215 on `d0f144a`, e2e (1): `m15-camera`'s inset test pinned the 2.5 s hide, stale once the inset lingers while animals leave (decision 47) | `f6d947f` (decision 52) |
| 9 | M9.99 | CI | CI | Minor | E2E | — | Run 53070745215 on `d0f144a`, e2e (8): `m9985-skeletons`' owlet went up 10 m before the next refuge; CI's slow frames reached it, the sim dropped the owlet in, and the copy read was a leaver 6–10 m behind | `f6d947f` (decision 52) |
| 10 | M9.99 | Code review | Code review | Minor | Render (performance) | — | Per-frame closures: `FollowerMotion` rebuilt its pools object each frame (`followers.ts`), and the deer's shake bone was a closure (`followerShake.ts`) | `b8ea3ec` (decision 54) |
| 11 | M9.99 | Code review | Code review | Minor | Render (motion) | — | Leavers at 120 Hz are drawn without interpolation | Not fixed: accepted, as the existing escape states are (decision 54) |
| 12 | M9.99 | Code review | Code review | Minor | Render (look) | — | After the fox dries, its next water entry cuts the wet-fur darkening for about 0.1 s | Not fixed: accepted; the fix would jump the asymptotic soak (decision 54) |
| 13 | M9.99 | Game QA | QA | Minor | Render (motion) | — | Criteria 23, 24: with a species pool full, `leaverMotion` evicted the youngest leaver, which popped out in one frame | `b8ea3ec` (decision 55: the oldest fade first, drawn past the cap) |
| 14 | M9.99 | Game QA | QA | Cosmetic | Render (motion) | — | Turning reduced motion on mid fox shake snapped the overlay to 0, about 22° in one frame (decision 19 eases the followers' shake) | `b8ea3ec` (decision 54) |
| 15 | M9.99 | Game QA | QA | Observation | Render | — | Spec note: the drawn count runs briefly over the cap while a leaver fades | Not a defect: accepted (decision 13) |
| 16 | M9.99 | Game QA | Fix pass | Major | Render (motion) | — | Criterion 19: leavers' walk-off paths converge. Closest pair 0.27 × the larger body at the stream and 0.014 at the rock, against ≥ 0.5: starts staggered by lane, not front to back, rows exactly half a deer apart, lane fans converging, two rock animals sharing one face spot | `c5cc1a0` (decision 56; no pin moved) |

## Exit test

| Part | Result |
| --- | --- |
| Once a refuge banks, every follower is on the ground, never on or in the water, and walks off across burnt ground | **Met.** `leavers.seeds.test` on seeds 1, 6 and 3 (stream, rock, meadow) at S 1.9 and 2.2; `e2e/m999-exit.spec.ts` in CI; D6's swim is deleted |
| The owner can see the backburn was their way out | **Met.** The owner's preview, 2026-12-31 (decision 53) |
| Rabbits and deer shake dry on the bank, and the owner can tell a rabbit's shake from a deer's | **Met.** `followerShake.test` tells them apart from the bone tracks alone (criterion 34); the owner's preview |
| The fox shakes dry after a stream, standing or running, with the same input-to-movement timing | **Met.** `foxShake.proof.test` replays one input trace with and without the shake: sim, timing, root and camera identical |
| Each tier holds the frame target from the M9.8 overlay | **Met on desktop** for the line scene (WP-5). The rock scene was over its draw targets before M9.99 (decision 50, → M24.4; approved with decision 53). The phone isn't measured |
| Pins | **Met with the approved re-pin:** GOLDEN, the sim, terrain and value pins, the world digests and `riders.pin` are unchanged; `over`, `restart` and `tiers` re-pinned in `582d027` after the owner's sign-off |
| All tests pass; bundles reported | **Met locally:** 182 files, 3,793 tests. `ThreeRenderer` +9.8 kB gzip (decision 51). CI green: run 53089162414 on `7d4c7fc` (build, e2e 1–8, e2e-studio, asset-plan) |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-31 12:57; specs 13:03–13:05; WP-1 to WP-5 13:56–14:57; records and CI fixes to 16:04; finish pass 16:36–17:55; owner sign-off 19:23; re-pin 19:27; QA 19:37; fix pass 19:51–20:12. 28 commits (`4373a54` to `c5cc1a0`) |
| Owner hours | Not measured: the go-ahead to build (decision 2) and the preview and sign-off (decision 53) |
| Agent sessions | Orchestrator (Architect, research lane); PM; designer; game engineer (build, finish pass and fix pass); game QA; code review |
| Models | The orchestrator ran in Auto mode; the engineers and QA ran as general-purpose agents, and the code review as the code-review agent, all Auto (harness-selected). Their models weren't recorded. Coders for the research closeout: see below |
| Review/fix loops | Six red CI runs on e2e, all stale or fragile specs (rows 1–4, 8, 9); the architect's rock ruling (row 5); the engineer's slip and allocation tests (rows 6, 7); code review 3 Minor (1 fixed, 2 accepted); QA 1 Minor and 1 Cosmetic fixed, 1 note accepted; the fix pass's criterion 19 test 1 Major, fixed with no re-pin |

## Still weak

- **Criterion 17 at the stream, deer:** a plain deer makes about 3.74 world units of −z before its fade, against 2.0 m × S = 3.8 at S 1.9. Only the rock is tested strictly ([decision 36](decisions.md)).
- **Stance slip** is tested at the stream's exit only. The rock's arc and the meadow's stand-up rely on the same foot plant.
- **The rock:** leavers wait in front of the mouth during the file hold. Criterion 19's spacing now holds there (0.520), with the least margin of any scene. Rabbits bound fast at the rock's raised pace (up to 4.6 m/s).
- **The owlet** walks at the group's pace, not the design's 0.8 m/s ([decision 46](decisions.md)). The riding owlet's legs don't extend 10% at take-off ([decision 41](decisions.md)).
- **Accepted minors:** leavers at 120 Hz aren't interpolated; the fox's wet fur cuts for about 0.1 s on re-entering water after drying ([decision 54](decisions.md)).
- **Performance on the owner's phone** isn't measured.
- **Pre-existing:** the rock scene is over its draw targets at `69df406` (98 / 86 / 69 against 84 / 71 / 47), for M24.4 ([decision 50](decisions.md)). The followers' per-id memory isn't pruned within a run.

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 56 `decisions.md` units (decisions 1–56); no new or changed owner-level units. 16 R2 rows |
| Coded | Batches A29 (56 units) and B13 (16 rows), both pinned coders, blind. Decisions κ origin 0.90, trigger 0.72, kind 0.81, authority 0.78, level 0.76, multi 0.72, supersedes 0.96. Defects κ found_by 1.00, area 1.00, severity 0.48, escaped 0.84, fixed 0.80. 43 disputed codes on 35 units were adjudicated blind (RD18, seed 20261246): 28 matched coder 1 and 15 coder 2. One code is left `abstain`: row 5's `found_by`, where both coders abstained because B1 has no code for a defect the Architect finds mid-milestone (v1.5 gap 38) |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M9.99 closeout rows; `full-pass.md` gaps 38–39 |
