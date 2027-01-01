# M9.99: Saved animals leave over the burnt ground

**Status:** 🚧 in progress · **Branch:** `game/m9.99` · **Record:** full ([decision 1](decisions.md))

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

### Pending re-pin

`renderParity.test.ts` `PENDING_REPIN = {'tiers', 'over', 'restart'}`:
- `tiers` ([decision 26](decisions.md)): phase hash `0b75b4e19b7d306d` → `d2b8b944e2be356e`, fox digest `914756785c7cb800` → `0ead29e3fc71e768`.
- `over` and `restart` ([decision 48](decisions.md)): `bab1188d4ab686f2` → `549d1f738e882e86` and `0c64faaeddd105a5` → `96481278d40b748e`. Only the droplets' and puffs' fx calls moved them.

The world digest holds, and `riders.pin` doesn't move. Re-pin after the owner's preview.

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

### CI

- First pass: run 53059598882 on `0e9e229`, green.
- Finish pass: run 53070745215 on `d0f144a` failed two e2e specs: the inset test pinned the old 2.5 s hide, and the skeleton spec's owlet reached the next refuge ([decision 52](decisions.md)).
- Run **53072487543** on `f6d947f` is green: unit, build and all e2e shards.

### Still weak

- **Criterion 17 at the stream, deer:** a plain deer makes about 3.74 world units of −z before its fade against 2.0 m × S = 3.8 at S 1.9. Only the rock is tested strictly (decision 36).
- **Stance slip** is tested at the stream's exit only. The rock's arc and the meadow's stand-up rely on the same foot plant.
- **The rock:** leavers wait in front of the mouth during the file hold, where criterion 19's spacing is weakest. Rabbits bound fast at the rock's raised pace (up to 4.6 m/s).
- **The owlet** walks at the group's pace, not the design's 0.8 m/s ([decision 46](decisions.md)). The riding owlet's legs don't extend 10% at take-off ([decision 41](decisions.md)).
- **Pre-existing:** the followers' per-id memory isn't pruned within a run. The rock is over its draw targets at `69df406` ([decision 50](decisions.md)).
- **Not yet done:**
  - performance on the owner's phone;
  - the re-pins (above), which wait for the owner's preview.
