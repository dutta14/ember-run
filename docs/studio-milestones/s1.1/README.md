# S1.1: The parent owl in the studio

**Status:** 🚧 in progress · **Branch / merge:** `studio/s1.1` · PR pending · **Record:** light (a follow-up to S1 inside its design; no new layout; [decision 1](decisions.md)) · [Studio roadmap](../../STUDIO_ROADMAP.md)

## Scope

Owner, 2026-12-29, in the studio: *"where is the parent owl? I dont' see it in the studio."* S1 listed the parent owl's values under Owlet (S0 decision 13 (3)) but no studio state ever draws it, so its sliders changed nothing visible. **In:** (1) the **parent owl as a fifth animal** in the picker, with a **Swoop** state: it glides in, picks up the owlet and climbs away, drawn by the game's own swoop code (`actors/riders.ts`, `species/owlMotion.ts`, sim state `fetched`); its values move from Owlet's "Parent owl" part to the new animal; (2) a **Picked up** state under Owlet showing the same swoop; (3) a **shown-means-drawn check**: a test fails if any value the studio lists under an animal changes nothing that animal's states draw. **Out:** the parent owl's skeleton (M16 A2), any change to the game's swoop.

**Exit test:** The owner picks Parent owl, plays Swoop, moves a parent-owl slider and sees it change; Owlet plays Picked up. The new check passes, and fails when a value is listed under an animal none of whose states draw it (shown with a deliberate mis-placement). Game bundles unchanged; all unit tests and CI E2E pass.

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | S0 decision 13 (3): the parent owl is a part inside Owlet, not its own animal | Owner: a fifth animal with its own Swoop state, and a Picked up state under Owlet. [Decision 2](decisions.md) |
| 2 | S1's registry check proves a listed value is one the game reads, not that the studio shows it | A shown-means-drawn check. [Decision 3](decisions.md) |
| 3 | Values both animals' swoop reads (timing shared by parent and owlet) | Listed under each animal whose state they change, as S1 does for shared values |

- **Should it stay?** Not applicable.
- **Polish items that fit here:** none.
- **Research requests / prerequisites:** none.
- **Pushes:** not yet; the owner is holding pushes while he edits docs.

## Plan

1. `src/studio-api/`: Parent owl in `animals()`; Swoop (parent) and Picked up (owlet) mapped to the game's `fetched` swoop; the stage draws the parent through the game's rider/swoop code; registry map moves the parent's values to the new animal.
2. `studio/`: picker, copy (`studio.*` keys, copy.md voice), icon.
3. The check, with its fail demonstration.
4. QA, code review, fix pass, research closeout.

## Evidence

_Filled at closeout._

## R2 defect ledger

_Filled at closeout._

## Effort (R3)

_Filled at closeout._

## Research closeout

_Filled at closeout._
