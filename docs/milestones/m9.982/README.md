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

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.98 (carried) | Game QA | QA | Observation | Render (art) | — | M9.98 R2 row 23: the pile's sheltered followers read brighter than the knoll's (no front veil); the authored gap and interior should darken them to match | |
