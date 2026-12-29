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

| Item | Result |
| --- | --- |
| Branch | `studio/s1.1` from `8f0151f` (main). Commits `b80dbd4` (parent owl animal, Swoop, Picked up, registry move, placements, framing, studio UI), `21f9bdd` (shown-means-drawn check), plus this record |
| States | `animals()` lists a fifth animal, `parentOwl` (Parent owl), with one state, **Swoop**; Owlet gains **Picked up**. Both are the game's `fetched` swoop played by the game's own rider code (`drawSwoop`, `swoopPose`, the `parentOwl` follower parts) through the stage; nothing is forked. Both play once (loop available), length = `OWLET.SWOOP_S` clipped to the visible span (S1's never-empty rule): 1.18 s on the stage |
| Registry | Values listed per animal: fox 197, rabbit 77, deer 111, owlet 124, parent owl 72 (398 distinct). Every former Owlet › Parent owl value now sits under Parent owl in wings, body, head and colour; the swoop's shared path and timing (`owletIdle.swoopPose`, `owlMotion`, the pickup moment) are listed under both owls (decision 4). Parent-owl labels drop the animal name ("Coat", "Pickup moment", "Fade-out time at the end of the swoop"); the label check's set now includes the new animal |
| Shown-means-drawn check | `src/studio-api/shownDrawn.test.ts`, design in decision 8. Passes: 6 tests (one per animal, plus one that the allowlist names only listed keys), allowlist empty. **Runtime 31.7 s** for the file (fox 5.9 s, rabbit 5.0, deer 6.6, owlet 10.9, parent owl 1.4); each probe stops at the first differing frame |
| Check fails on a mis-placement | Listed the deer's coat colours (`deerColors`) under the rabbit too (registry rule `'deerColors'` → `'rabbit deer'`): the rabbit test failed, naming `deerColors.back`, `belly`, `white`, `inner` and `sideCreamMix` as shown but never drawn (1 failed, 5 passed). Reverted; passes again |
| Shipped misplacements | The check's first run found S1 values listed under animals none of whose states draw them. Each was moved to the animal that draws it (decision 6) or left out with a named cause (decision 7); R2 rows 1–8 and 14 |
| Swoop framing | Found in the browser check: the camera was sized to the tracked body's height, too close, and in Picked up it sat inside the parent. Now sized once per reframe to the parent's spread-wing extent (`swoopSpanK`, decision 9). A stage test asserts the camera stays more than 3× the parent's drawn height away; it failed on the old sizing ("expected 2.46 to be greater than 3.91") and passes now |
| Studio UI | Picker entry "Parent owl" with a spread-wing silhouette in the existing icon style; copy keys `studio.animal.parentOwl`, `studio.state.swoop`, `studio.state.pickedUp` (and `studio.part.parentOwl` removed). A remembered view whose state the animal lacks falls back to its first state. New tests: Parent owl lists only "Swoop, Plays once" (checked); Owlet lists "Picked up"; remembered views keep `owlet`/`pickedUp` and map `parentOwl`/`run` to `swoop`. Five tests repointed from values now left out (decision 10) |
| Unit tests | `npm run test:run`: **162 files, 3,527 tests** pass (S1 closed at 161 files, 3,513: +1 file, +14 tests) |
| Gates | `typecheck`, `typecheck:studio`, `knip` clean |
| Game bundles | `npm run build`: `dist/` identical to main (20 files, same hashed names and byte sizes, 2,013,699 B total); no studio strings |
| Studio bundle | `npm run studio:build`: index JS 1,196,292 B (S1: 1,188,359 B), gltf 49,883 B, CSS 48,414 B |
| Browser check | Studio served from this checkout on :5192, Playwright at 1440×900. Parent owl: states list shows only Swoop (checked), timeline "Swoop · plays once", 1.18 s; screenshot at 0.50 s shows the whole parent owl gliding, wings spread, centred. Moving "Swoop path start, up" from 7.00 m to 3.50 m changed the frame. Owlet → Picked up checked among 8 states; screenshot at 0.93 s shows the owlet carried in the parent's talons (only the raised wingtips cropped). 0 console errors. Server stopped |
| QA (Game QA) | `bfc212c`. **Added tests (+6):** Parent owl reached last in the picker with End (checked and the tab stop, decorative icon, "1 unsaved change" after an edit); Picked up carries the owlet (on the ground before `PICK_S`, then lifted under the parent); a saved parent-owl size is read by the game's `FOLLOWER_MOTION` with no conflicts on preview; undo and redo of a parent-owl edit after switching to Fox (labels, toast, Show goes back to Parent owl › Swoop); undo order across Owlet and Parent owl with the shared label; the parent owl's Colour section holds only colours. **Suite:** 162 files, **3,533 tests** pass; `typecheck`, `typecheck:studio` and `knip` clean. **Game `dist/`:** HEAD and main built at the same path depth are byte-identical (20 files, 2,013,699 B; hashes depend on the build path). **Studio bundle:** index JS 1,196.29 kB. **Check fails on breaks:** a colour (`OWL_WING.tip` listed under Rabbit) and a timing value (`BEAT_S` under Fox) each failed the named animal's test; both reverted. Weakness: row 20. **Exclusions:** each of the 119 values S1.1 leaves out was changed for every animal and every state; none changed a drawn frame. Halo, baked and sensed reasons checked against the code. **Replay:** row 21. **Browser** (:5193, Playwright 1440×900, Metal): Parent owl lists only "Swoop, Plays once", timeline 1.18 s; at 0.65 s the whole owl is centred in Calm, Fire-lit/Medium, Night/Low and Rain; "Wing feather tips" set to #FF2020 turned the tips red at 0.24 s, and Mod+Z restored it ("All saved"); Owlet › Picked up at 0.83 s shows the owlet in the talons; Compare draws Saved and Now panes; 0 console errors; server stopped. Size change looked like no change (row 22) |
| Not verified | The owner's exit test; CI E2E (not run locally); whether real GPUs recompile shader programs each rebuild (the `studio` program cache key); the deferred game defects in R2 (rows 15–18) and the open QA rows (20, 22–24); real-GPU look of the swoop beyond Apple Metal |

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | `foxAnim.update.droop` (the ridden owlet's droop) was listed under Fox; only the owlet's states draw it. Moved to Owlet | `b80dbd4` |
| 2 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | `actorArt.LOOK.liftBy.owlet` was under Owlet only; the parent owl is lifted by it too. Listed under both owls | `b80dbd4` |
| 3 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | Fox load values (`MOTION.fox.crouchMax`, `trotLoadK`, `land.loadK`, `update.hz`, `pitchMax/MinValues`, `setZ4`) were under Fox only; they change a frame only when the owlet rides. Listed under the animals that draw them (decision 6) | `b80dbd4` |
| 4 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | `MOTION.strideMax` and `MOTION.air.airH`/`earBack`/`landDip` were under Fox; the deer and rabbit draw them, the fox's own gait doesn't. Moved | `b80dbd4` |
| 5 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | Palette and look values listed under every animal where only some draw them: `palette.FIXED.foxCream` (deer), `rabbitTail` (fox, owlet), `backdrop.on`, `bodyLight.1`, `contour.pxSmall`, the second cool/warm rim, `lift`, `soak.cool*`/`warmK`, `hopRampV`. Each narrowed to the animals whose states draw it | `b80dbd4` |
| 6 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | Values no studio state draws were listed: the debug halo (`HALO`, `OUTLINE` bar `minPart`), contrast-sensor inputs (`senseW`, coat inputs, `palette.FIXED.rabbit`, `backdrop.off/outS`), authored-follower poses (`poseQuadruped`), fox standing still (17 keys), the dash (`update.sx`, `sy3`, 7 streak keys), braking/turning/slope/wade moments and `smoke.warmI`, start values the first frame replaces, the owlet's call and its on-foot motion, second-follower lanes and `owletRide.seats.back`. Left out with a named cause each (decision 7) | `b80dbd4` |
| 7 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | `owletLook.BEAK_HINGE[2]` and `MOTION.air.fox.pitch` were listed but no 3D code reads them. Left out (`UNREAD`) | `b80dbd4` |
| 8 | S1.1 | Engineer | Build (check) | Minor | Registry map | S1 | Swoop values for the reduced-motion path were listed; the stage plays full motion. Left out (decision 5) | `b80dbd4` |
| 9 | S1.1 | Engineer | Build (check) | Minor | Stage test | S1 | S1's stage test assumed a follower's wake draws water rings (S1 decision 32); follower `pushWake` passes dt 0, so only the fox's wake rings. The test now spies on the ring emitter directly | `b80dbd4` |
| 10 | S1.1 | Engineer | Build (browser) | Major | Stage camera | None | The swoop was framed to the tracked body's height: too close in Swoop, and inside the parent in Picked up. Framed to the parent's spread-wing extent, sized once per reframe (decision 9) | `b80dbd4` |
| 11 | S1.1 | Engineer | Build | Minor | Stage | None | Stage comment on the program cache key misdescribed which shader values are live; corrected (actor shader values are baked at load, row 15) | `b80dbd4` |
| 12 | S1.1 | Engineer | Build | Minor | Studio store | None | A remembered view naming a state the animal lacks (e.g. a stale `parentOwl`/`run`) restored an invalid state; it now falls back to the animal's first state, as `pickAnimal` did | `b80dbd4` |
| 13 | S1.1 | Engineer | Build | Minor | Studio tests | None | Five studio tests used values now left out (`poseQuadruped.SWING`, an old shared value, an int key, `brakeMinValues`'s unit); repointed to listed values (decision 10) | `b80dbd4` |
| 14 | S1.1 | Engineer | Build (check) | Minor | Labels | S1 | Parent-owl labels repeated the animal name now that it has its own picker entry; dropped ("Coat", "Pickup moment", "Fade-out time at the end of the swoop") | `b80dbd4` |
| 15 | S1.1 | Engineer | Build (check) | Minor | Game look | S1 | `LOOK.ember`, `soak.sheenPow`/`sheenI` and `contour.maxL` are inlined into the actor shader text when `look/materials.ts` loads, so a live change never reaches a frame. Left out (`BAKED`); making them live needs game code | Deferred |
| 16 | S1.1 | Engineer | Build (check) | Minor | Game swoop | Game | The swoop's climb-out beat (`swoopFlap.ret5`, `ret6`, `cosX`) is due 1.21 s in, but `OWLET.SWOOP_S` ends the swoop at 1.2 s: the beat never plays. Left out (`CLIMB`); game fix deferred | Deferred |
| 17 | S1.1 | Engineer | Build (check) | Minor | Game owlet | Game | `owletLook.BEAK_HINGE[2]` is never read: the hinge z is hard-coded to 0 | Deferred |
| 18 | S1.1 | Engineer | Build (check) | Minor | Stage replay | S1 | Replaying a state isn't deterministic: `ActorsView.reset()`/`FoxActor.reset()` keep gait, still time, last speed, wade, squash, air and smoothed mood. The check rebuilds per state to work round it | Deferred |
| 19 | S1.1 | Game QA | QA | Minor | Registry map | None | Parent owl's "Body length" (`followerMotion.parentOwl.look.length`, which sets the shadow size and leg-rim scale) was listed under Colour. Moved to Other › Whole animal; a test now checks that the parent owl's Colour section holds only colours | `bfc212c` |
| 20 | S1.1 | Game QA | QA | Minor | Shown-means-drawn check | None | Parent owl's Swoop also draws the carried owlet, so an owlet-only value listed under Parent owl passes the check (shown: `owletColors.backBar` mis-listed under Parent owl, all 6 tests green). Shipped cases: `LOOK.liftBy.owlet` ("Coat lightening"), `liftMax`, `contour.pxSmall.0/1` and `OUTLINE.minPart` are listed under Parent owl but change only the owlet's meshes. The parent-owl look row has no `lift` getter ("no rim lift", `species/motion.ts`), so row 2's "the parent owl is lifted by it too" is wrong. Fix: for Parent owl, compare only the parent's own meshes, then drop those keys from it | Open |
| 21 | S1.1 | Game QA | QA | Major | Stage replay | S1 | User impact of row 18, measured. Every replay of fox and owlet Run, Jump and Wade differs (bone positions up to 5.6 cm in fox Run, 54 cm in fox Jump, 59 cm for the ridden owlet), and repeated scrub-backs drift further (fox Run 4.9 → 8.4 → 13.3 → 18.2 cm). Rabbit, deer and owlet Cheer differ only on the first play after a build (body 33–37 cm off, deer 1.1 m, one mesh missing 0.23–0.6 s). So scrubbing back or looping shows a different frame at the same time, and Compare shows differences with nothing changed (after a no-op rebuild of the live pane: rabbit Cheer 37 cm, fox Run 4.9 cm, owlet Run 11 cm). Swoop, Picked up, Huddle, Fear, Climb out and rabbit/deer Run, Jump and Wade are deterministic. The check's per-state rebuild hides this from the check but doesn't make the check wrong | Deferred |
| 22 | S1.1 | Game QA | QA | Minor | Stage camera | S1 | Every value change rebuilds the live stage and reframes it to the animal's new size, so a Size change looks like no change: Parent owl Size from 2.20 to 3.20 drew the same-sized owl, in the single view and in both Compare panes; only the horizon moved. Colour and path changes show as expected | Open |
| 23 | S1.1 | Game QA | QA | Minor | Studio store | None | Parent owl → Owlet lands on Run, not Picked up (Owlet Picked up → Parent owl correctly lands on Swoop, the only choice). Suggestion: map Swoop to Picked up when switching to Owlet | Open |
| 24 | S1.1 | Game QA | QA | Minor | Docs | None | The Registry Evidence row gives "Coat" as a parent-owl label, but its value (`LOOK.parentCoat`) is now left out (`SENSED`), so the studio never shows that label | Open |

## Effort (R3)

_Filled at closeout._

## Research closeout

_Filled at closeout._
