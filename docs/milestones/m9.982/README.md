# M9.982: The rock, authored

**Status:** 🚧 in progress · **Branch / merge:** `game/m9.982` (stacked on `game/m9.98`), asset lane `asset/a3-refuge-rock` · local commits only; one PR with M9.98 once the authored rocks land ([decision 2](decisions.md)) · **Record:** full plus an asset report ([decision 1](decisions.md))

## Scope

The rock refuge's procedural mesh is replaced by authored, textured rock built by a headless Blender script: a **boulder pile** and a **cave in a grassy knoll**, matching the owner's mockups, each an authored kit assembled per rock so the opening always lands on the sim's mouth ([architecture](architecture.md)). Everything M9.98 built around the rock stays: the sim, the mouth, the follower slots and crawl, the apron and its fire, the veils, the worn patch and the plants. Pulled forward from M16 A3 (owner, 2026-12-30; [D20](../../design/decisions.md)).

**Out:** KTX2 texture compression and the painterly style guide (M16 A0); the burnt meadow, stream and props (M16 A3); studio tuning of the rock (S5).

**Exit test** (ROADMAP): both formations pass the asset gate (contract, fidelity at every tier in calm and fire light, readability in play and in the refuge inset, licence recorded), judged side by side against the mockups by the owner. Followers read as inside the dark. Each tier holds the approved per-rock budget and the provisional M9.8 targets on desktop High (D21); the phone is checked at Low. GOLDEN, terrain and late-game parity unchanged; render parity re-pinned only for the rock's draw commands. The procedural rock code is gone.

## Kickoff checks

| Check | Result |
| --- | --- |
| Polish roadmap | No open item is about the rock ([decision 8](decisions.md)) |
| Research requests | None name M9.982 |
| Should it stay? | Yes: the owner chose this milestone on 2026-12-30 over more procedural passes |
| Owner questions | Taken as defaults under the owner's "complete the entire milestone" ([decision 2](decisions.md)); each is in decisions.md for review |
| Tools | Blender 5.3.1 installed (owner permission, 2026-12-30), headless works |

## Plan

See [architecture.md](architecture.md) §6: WP-0 contract 2 and the kit assembler (game), WP-1 pipeline proof and WP-2 both kits (asset), WP-3 integration and the owner preview, WP-4 swap and delete, WP-5 records.

## Evidence

_Filled by the engineer and the asset agent._

### WP-0: contract 2 and the kit assembler (game, 2026-12-30)

Commits `055b59b` (contract 2), `726cfe8` (assembler and dressing extraction), `ef41ea4` (wiring), plus the records commit. Decisions [12–31](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 166 files, 3,575 tests, all pass (new: `rockKit.test.ts` 16, `rockKits.test.ts` 13, plus contract, schema and validator cases) |
| `build`, `studio:build` | Pass |
| `assets:check` | `62 entries, 18 files, contract v2, OK`; the kit fixtures `test-rock-kit` and `test-rock-kit-knoll` pass, `validate.test.ts` rejects, by name, a missing part, an undeclared mesh node, a missing socket, sockets 4.4 m apart or off trail level, a third image, a second material, a texture under the tier cap, an origin off the foot, and triangles over budget |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty |
| E2E | None run locally (owner rule); none added at WP-0 |
| Bundle (`ThreeRenderer` gzip) | 294.36 kB → 297.72 kB with the kit path beside the procedural rock; `index` unchanged (303.28 kB); measured against pm-spec 46 after WP-4 |
| Hubs | `game/loop.ts` 239 lines, `ThreeRenderer.ts` 197 |

Until the asset lane delivers, the kit path runs on the fixtures only (`?debug=1&swap=refuge-rock-pile:test-rock-kit`); the game draws M9.98's procedural rock, so no player sees a change.

### WP-3: integration and the owner preview (game, 2026-12-30)

Merges `27cfbe6` (asset round 1) and `b1ca49a` (round 2). Commits `f2fa9b0`, `0417457`, `493e8d9`, `c63020a`, `16561a7`, `6ead86b`, `2315fc7`, `5d29640`, `71ba2f5`, `ed0546c`, plus the records commit. Decisions [32–49](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 167 files, 3,611 tests, all pass (`rockKitShipped.test.ts` 18 on the real `.glb` files: sockets through each core, mirrored tangents, pm 10 slot rays, pm 18 veils, the staircase, the shoulder sink, the ±35° see-through, the assembled budget, the scenery look) |
| `build`, `studio:build` | Pass |
| `assets:check` | `64 entries, 24 files, contract v2, OK`; ignores `assets/src/**` |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty |
| E2E | None run locally (owner rule) |
| Assembled triangles, max over plannable rocks (High / Medium / Low) | Pile 3,597 / 2,236 / 1,076; knoll 2,969 / 1,777 / 888: inside 4,000 / 2,400 / 1,200 with no repeat cap (decision 33) |
| Frame time, `timeRender` p50 against M9.98's procedural rock (same machine, scenes a / b) | High +0.2 / −0.3 ms, Medium +0.1 / +0.3, Low −0.2 / +0.2: noise; `scripts/out/m998/perf/authored.json` against `after.json` |
| Draws per rock | Pile 3 piece kinds, knoll 4, plus worn patch, veil and plants: +4–5 draws per scene |
| Texture memory per formation (base colour + normal, mips) | ≈ 11.2 MB High, 2.8 MB Medium, 0.7 MB Low |
| Bundle (`ThreeRenderer` gzip) | 297.72 kB (WP-0) → 301.18 kB; `index` unchanged (303.28 kB); pm-spec 46 is judged after WP-4 |
| Meadow match (pm 32, calm desktop, knoll's foot) | ΔE76 5.9 High, 7.8 Medium, 8.9 Low (≤ 10) |

Evidence images (all regenerated after the round-2 merge and the look fix, decision 49):
- close-ups, calm / fire / apron × High / Medium / Low × 1× / 2×, desktop 1280×720: `scripts/out/m998/close/authored/`; phone 844×390 at Low: `scripts/out/m998/close/authored-phone/`; the knoll on `core_low` at actor scale 1 (request g): `scripts/out/m998/close/authored-x1/calm-R1-high-2x.png`;
- in game beside the mockup: `scripts/out/m998-side-by-side/compare/`; the side-by-side page (`index.html`, served on :4983) has an "authored" column beside M9.98's "after";
- this checkout's dev server (:5199) draws the kits: `?seed=7` (pile, first rock) and `?seed=6` (knoll, first rock).

Asset requests (g)–(j): (g) the shoulders sink 19–23 % on `core_low` (decision 43, tested, close-up above); (h) the lead veil and floor veil hide the knoll's lit strip (decisions 44, 48); (i) texel density accepted (decision 47); (j) flip and scale: mirrored wings light as their unmirrored twins (decision 34, tested); silhouette against the backdrop and distance: the calm High 1× shots; ±35° see-through: tested at every tier (decision 48); meadow colour: above.

### WP-4: swap and delete (game, 2026-12-30)

The owner approved the preview (decision 52). Commits `4fb78f0` (swap, stand-in, deletions, tests and guards), `6bdfd2c` (render parity re-pin, alone), plus the records commit. Decisions [53–57](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 166 files, 3,579 tests, all pass (new: `rockStandIn.test.ts` 3; deleted: `rockOutcrop.test.ts`, `rockFit.test.ts`) |
| `build`, `studio:build` | Pass |
| `assets:check` | `62 entries, 21 files, contract v2, OK` (`refuge-rock` and `test-rock` gone) |
| GOLDEN, sim pins, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty; value pins re-pointed with unchanged hashes (decision 55) |
| `renderParity` | Re-pinned in `6bdfd2c` only: `build`, `over`, `play`, `reduced`, `restart`, `tiers`, `title` moved; `destroy`, the scene-graph snapshot and the leak report unchanged (decision 56) |
| E2E | None run locally (owner rule); `e2e/m9982-rock-kit.spec.ts` added and `m9-registry.spec.ts` updated: runs at first push |
| Bundle (pm-spec 46, `gzip -9`) | `ThreeRenderer` 289,519 B at `39ada3e` → 290,030 B (**+511 B**, owner exception, decision 57); Vite gzip 301.18 kB (WP-3) → 294.71 kB. `index` 96,115 → 96,116 B. No `.glb` in any JS chunk |

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.98 (carried) | Game QA | QA | Observation | Render (art) | — | M9.98 R2 row 23: the pile's sheltered followers read brighter than the knoll's (no front veil); the authored gap and interior should darken them to match | `0417457`, `6ead86b` (fitted veils; followers inside the dark in both formations at every tier, `drawnInShelter` = `sheltered` in every capture) |
| 2 | M9.982 | Asset agent | Integration | Major | Render (art) | — | Mirrored wings lit inside out: the normal map's handedness flips under negative scale | `0417457` |
| 3 | M9.982 | Game engineer | Integration | Major | Render | — | Both cores' sockets share names and three.js renames the second (`_1`): looked up by global name, the second core's sockets were lost | `0417457` |
| 4 | M9.982 | Asset agent | Integration | Minor | Render (art) | — | Knoll on `core_low`: vertical turf end walls showed at the core's seams | `16561a7` |
| 5 | M9.982 | Asset agent | Integration | Minor | Render (art) | — | A lit strip of tunnel wall inside the right edge of the knoll's mouth | `6ead86b` |
| 6 | M9.982 | Game engineer | Integration | Major | Render | — | At Low, rays at −35° (pile) and 0° (knoll's hollow) passed under the rock to lit ground | `6ead86b` |
| 7 | M9.982 | Architect | Owner preview prep | Major | Render (look) | — | The kit read smooth, pale grey and untextured; white shards at seams; turf off the meadow: the kit wore the actor look (rim, lift, 35 % fog), not the scenery's | `2315fc7` |

## Still weak

- The staircase: 16 joints rise more than 10 % (worst 0.13 m off a core; 0.53 m trail after trail on the pile); trail outer ends could fall lower. An asset ask for round 3, pinned by `STAIR_OVER`.
- At the game's actor scales (1.9 desktop, 2.2 phone) every plannable rock picks `core_tall`; `core_low` and its shoulder sink are only seen at scale 1–1.25.
- The knoll's Low tier is coarse: jagged turf edges and a visible hollow shell from close angles (the veils hide it from the gameplay camera).
- Texel density is below the spec's close-up target (decision 47); judged acceptable at the gameplay camera.
- Upper turf is closer to the meadow after decision 51 (ΔE 15.8 → 10.7 High, 10.8 Medium, 14.1 Low) but still a shade darker, most at Low.
- The rock's missing-frame sensing (M9 criterion 39f) went with the `refuge-rock` claim; `content.rocks` reports each rock's look instead (decision 54).
- The stand-in is plain grey boxes: correct shelter and dark interior, but a rock placed before its kit loaded stays grey boxes until it leaves (decision 10).
- `ThreeRenderer` is 511 B over pm-spec 46's bound (decision 57, owner exception).
