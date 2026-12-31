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

_Filled by the engineer._
