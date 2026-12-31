# M9.985: One skeleton for every animal

**Status:** 🚧 in progress · **Branch:** `game/m9.985` (also carries M9.982's rock round 3, [decision 2](decisions.md)) · **Record:** full ([decision 1](decisions.md))

## Scope

Rabbits, deer and the owlet move onto the standard skeletons with real gaits: the rabbit gains legs and bounds, the deer walks and trots on planted hooves, and the owlet poses through the bird skeleton. Every follower state is posed through bones, procedural bodies live in one place, and P12–P19 are fixed. See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Out:** authored animal models and smooth skinning (M16 A2); the parent owl's skeleton (M16 A2); the performance phase's final measurement (M24.2–M24.4, D21).

**Exit test** (ROADMAP): the owner, comparing side by side, says the rabbit hops and the deer walks like animals, feet planted, not sliding; the owlet's and the parent owl's faces read as an owl's from every angle in the studio. P16–P19 meet their done-when. A riding owlet's feet stay on the fox's back through every fox pose over 60 frames. The rabbit shows four legs. No leg-body gap in any pose. Feet stay planted within a set distance over 60 frames. `test-quadruped` is posed by the same code as the procedural rabbit. The owlet plays every state through the bird skeleton with its head held steady. A guard keeps procedural bodies private. GOLDEN and every other parity hash unchanged. Each tier holds its frame target at maximum followers (Low may keep the batch). All tests pass; bundles reported.

## Kickoff checks

| Check | Result |
| --- | --- |
| Polish roadmap | P12–P19 owned here ([decision 8](decisions.md)) |
| Research requests | None name M9.985 |
| Should it stay? | Yes: the owner asked for it (2026-12-28, 2026-12-29) |
| Owner questions | Taken as defaults; the owner previews on localhost when done ([decision 2](decisions.md)) |

## Plan

[architecture.md](architecture.md) §5: WP-0 the rock's round 3; WP-1 to WP-6 the build; WP-7 the owner's preview, then the re-pin; WP-8 closeout.

## Evidence

### Pins (before WP-1)

Commit `56b3a96`: `renderParity.test.ts` gains two digests per phase, pinned against untouched code ([decision 13](decisions.md)). **Fox** hashes the fox root's subtree (transforms, geometry, materials, uniforms); **world** hashes the scene minus the actors group, plus the call and GL trace. Ids are numbered by traversal, so a follower built from more objects can't shift them. The whole-scene phase hashes can't tell the fox from a follower, so these two are what "the fox's parity" and "nothing else moved" are checked against while the follower phases wait for the re-pin.

Baseline: `loop.ts` 239 lines, `ThreeRenderer.ts` 197. Bundles (kB, gzip): `index` 303.28 (97.52), `ThreeRenderer` 980.84 (295.11), `gltf` 53.17 (16.03), `diagnostics` 7.89 (3.70), `budgetProbe` 3.82 (1.80), `perimeter` 3.03 (1.58).

### WP-1: procedural bodies in one place

Each body moved with `git mv` (no code change) to `src/render/three/content/generators/procedural/<species>/body.ts`: `fox`, `rabbit`, `deer`, `owlet` and `parent-owl`. The owls' shared plumage and head (`owletColors`, the down painter, `head`, `lowerBeak`) went to `procedural/owl/head.ts`. Shared motion and skeleton modules (`species/kit`, `gait`, `foxSkeleton`, `deerFrame`, `motion`, `owlMotion`) stay in `species/`. The value pins keep their kickoff keys and re-point only their imports.

**Guard** (`generators.guard.test.ts`, criteria 1–2): every file under `procedural/` is a builder. Outside `generators/`, nothing may import one. Inside `generators/`, only the content entries (`fox.ts`, `followers.ts`) may. A species folder may not import another species' folder, except the shared `owl/` kit. The fixture plants three bad imports (a non-entry generator, an actor module, deer → rabbit) and one allowed import (owlet → `owl/`), and checks the folder list.

**Scratch-copy delete** (criterion 3; a copy outside the checkout, `npx tsc --noEmit`):

| Folder deleted | Production files with errors | Test files with errors (they pin that body) |
| --- | --- | --- |
| `procedural/deer/` | `generators/followers.ts` only | `species.test.ts`, `valuePins.moved.test.ts` |
| `procedural/rabbit/` | `generators/followers.ts` only | `species.test.ts`, `valuePins.moved.test.ts`, `s1Contract.test.ts` |
| `procedural/fox/` | `generators/fox.ts` only | `species.test.ts`, `valuePins.moved.test.ts`, `contract.test.ts` |
| `procedural/owlet/` | `generators/followers.ts` only | `species.test.ts` |
| `procedural/parent-owl/` | `generators/followers.ts` only | `species.test.ts` |

**Parity** (criterion 4): every whole-scene phase hash, the fox digests and the world digests are unchanged in the WP-1 commit. The full suite passes.
