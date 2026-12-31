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

Studio states `shakeDry`, `shakeRun`, `walkOff` (and `climbOut`) in `studio-api/states.ts`; tunables in the registry with `.meta.ts`. Perf via `scripts/m999-perf.mjs` (Apple M1 8 GB, headless Chromium 161, ANGLE Metal, 1280×720 DPR 2, rider on; best p95 of 2 rounds, alternating before/after pairs):

| Scene / tier | Before p95 (ms) | After p95 (ms) | Draws before → after | Tris before → after | Leavers |
| --- | --- | --- | --- | --- | --- |
| Rock, High | 29.5 / 29.4 | 30.2 / 30.0 | 98 → 99 | 103,494 → 103,528 | 8 |
| Rock, Medium | 22.4 / 22.6 | 23.7 / 23.3 | 86 → 87 | 75,202 → 75,238 | 8 |
| Rock, Low | 16.8 / 16.5 | 16.3 / 16.5 | 69 → 66 | 47.2k → 44.5k | 6 |
| Line, High | 27.2 | 27.8 | 65 → 65 | 132,456 → 132,330 | 0 |
| Line, Medium | 20.1 | 20.4 | 59 → 59 | 83,684 → 83,684 | 0 |
| Line, Low | 14.3 | 14.3 | 40 → 40 | 38,070 → 38,070 | 0 |

The rock scene is over the draw targets (84 / 71 / 47) on every tier at the baseline too; leavers add one draw ([decision 33](decisions.md)). Not done: a third pair, the phone, a per-frame allocation test.

Bundle (kB raw / gzip): `index` 303.28 / 97.52 → 303.27 / 97.51; `ThreeRenderer` 1001.74 / 302.62 → 1018.65 / 309.25 (+16.9 / +6.6).

### Pending re-pin

`renderParity.test.ts` `PENDING_REPIN = {'tiers'}` ([decision 26](decisions.md)): phase hash `0b75b4e19b7d306d` → `d2b8b944e2be356e`, fox digest `914756785c7cb800` → `0ead29e3fc71e768`. The world digest holds. Re-pin after the owner's preview.

### WP-6 prep

`scripts/m999-shots.mjs` captures each kind before and after (stream seed 1, rock seed 6, meadow seed 3) at 0.4, 1.2, 2.4, 4 and 6 s after the escape; the studio close-ups come from `scripts/m9985-shots.mjs`. Both land in the gitignored `scripts/out/m999/` with an `index.html`.
