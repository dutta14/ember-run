# M9 Content onto the pipeline: architecture

[Roadmap row](../../ROADMAP.md) | [M8 architecture](../m8/architecture.md) | [Asset contract](../../design/asset-contract.md) | [tech.md §5.10](../../design/tech.md#510-current-state-and-planned-architecture-work)

**Status: kickoff answered (2026-12-26).** The owner accepted K1, K3–K6 and K8 and R1, R2, R3, R5 and R8 as recommended, changed K2 (followers rigged like the fox) and closed the reviews behind K7. §2 onwards is the code architecture.

**Goal.** M8 built the registry and proved it with a fixture; production registers one entry (the procedural fox) and nothing reads through it. M9 moves every existing animal, tree species, prop, refuge set piece, piece of biome scenery and sound onto it as **procedural** entries, so the renderer asks for a content ID and never builds a specific animal or object itself. Nothing on screen or in a seeded run changes. Afterwards, replacing a `static` or `skinned` entry with an authored asset is a manifest edit.

**Yardstick (accepted, K8):**
- Production `src/**` grows by **≤ 2%** net. Moving builders behind generator names should be close to zero; the cost is the manifest files and the handle kinds.
- No new module over **250 lines**. `actors.ts` (850 lines, frozen until M9) is split into modules that each fit the cap. `ThreeRenderer.ts` (198) and `loop.ts` stay about 200. Before and after line counts go in the README.
- **3D load path** grows by ≤ **3 kB gzip**. About 60 small manifests are eagerly globbed into the bundle. **2D load path unchanged.**
- GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and pine parity keep their pinned values. M9 touches no sim code.

**Lane:** Game. No authored assets ship in M9, so there is no Asset requests table. **Research requests** are in §1.2.

## 1. Kickoff check: roadmap and specs vs decisions and playtests

Inputs compared: the M9 row, M8 architecture and decisions, the asset contract v1, tech.md §5.10, kernel.md (M9.5), ASSET_ROADMAP.md, the fidelity audit, the decision log and the polish roadmap. **Polish:** no item names M9 under "Fits best with" (P1–P7 map to M12, M16, M16.1, M17, M20.x, M28), so nothing is folded in.

| # | Conflict or gap | Recommendation |
| --- | --- | --- |
| K1 | **The 2D renderer.** The row says "renderers read actors and scenery only through the registry". M8 (architecture K8, decision 8) says content entries are 3D only and Pixi is unchanged. Pixi paints its own species (`pixi/speciesDraw.ts`) and parallax | **Three.js only.** Pixi, the low-end fallback, keeps its painters and stays byte-identical. tech.md states that the registry rule covers the 3D renderer |
| K2 | **Followers: instanced today, skinned by contract.** Rabbits, deer and owlets are instanced rigid limbs (`ActorBuilder` → `SpeciesInstances`, up to 48 rabbits in a few draw calls). M8 decision 10 says gameplay animals are `skinned` by default, and the `parts` adapter waits for M22–M24. The exit criterion says a `skinned` swap must be a manifest edit, so the follower renderer has to accept a per-animal skinned model in place of the instanced batch | **Owner (2026-12-26): followers should be rigged like the fox.** The roadmap already schedules that: [ASSET_ROADMAP A2](../../ASSET_ROADMAP.md#milestones) (M16) replaces the rabbit, deer, owlet and parent owl one at a time with **skinned** models on the standard skeletons, driven by the game's gaits. So M9 builds the road A2 drives on and doesn't change the look early (exit: no visible change). Entries declare `motion: skinned`. The follower view's **primary path is per-animal skinned**, the **same path the fox uses** (quadruped skeleton, the M8 binding, the shared gait), proved with the M8 fixture quadruped in a unit and an E2E test. Today's **instanced rigid-limb batch** stays only as what the *procedural* rabbit, deer and owlet generators return. Once A2 has replaced all three, the batch path and its tests are deleted (logged as a follow-up for M16). The owls need the **bird** binding, which A2 builds with the first rigged owl (M8 decision K3), so their swap is a manifest edit from then on; the README says so |
| K3 | **What a "procedural generator" is allowed to be.** The row says "no renderer file builds a specific animal". Read literally, it forbids the species builders that *are* the procedural entries | Species and object builders stay, renamed and moved under `render/three/content/generators/`, and are reached **only by content ID** through the generator table. "No renderer file builds a specific animal" means no view, stage or hub imports a builder directly; an import guard test enforces it, like M8's layering guard |
| K4 | **Scenery: what is an entry, and the two registries.** M7's biome registry owns each biome's vegetation set and ambience. M8's content registry has a `scenery` type. Much "scenery" is a generated system, not an object: sky quads, ground grid, stream water, ridges, far-forest impostors, fire, smoke and embers | **Content registry = drawable things; biome registry = which things and how they look.** Entries: every animal, tree species (pine, fir, aspen), prop (boulder, log), refuge set piece (stream, rock outcrop, meadow, perch) and discrete scenery piece (understorey shrub and tuft, foreground trunk, tree card). The biome presentation refers to those IDs instead of builder names. **Not entries** (they stay renderer systems driven by biome parameters): sky, ground, water, ridges and impostors, fire, flame, smoke, embers, shadows. Far rows and impostors consume tree IDs where they draw a tree; otherwise they stay systems |
| K5 | **Trees, props and refuges are instanced or composed; M8's handle is one model.** M8's `ModelHandle` is a single root with shared resources. Trees are cached per LOD and instanced, with burn colouring and wind; props are one instanced mesh per kind; refuges are composed from the refuge definition | Add **one** handle kind beside `model`: an **instance kit** (geometry and material per tier) that the existing instanced views consume. Burn state and wind stay **view** behaviour, applied to whatever geometry the kit holds, so an authored `static` tree gets them too. Generators receive the **tier**, so procedural trees keep their LOD |
| K6 | **Sounds.** M8 decision 5: audio is procedural only. The bank has 41 synthesized effects (`soundBank.ts`), plus continuous ambience beds and music | **Procedural audio entries only.** One entry per effect ID (41), resolved by `AudioEngine` through the registry. Ambience beds and music stay **systems**: they are continuous synthesis driven by game state, not playable sounds. No decoding, streaming or authored audio |
| K7 | **The visual baseline for "no visible change".** The M4.96 fixes (M96-1 to -14) are recorded as pending the owner's before/after review, and the M4.9 playtest note is open in the decision log. "No visible change" is measured against the current build, not against an accepted look | **Owner (2026-12-26): both closed.** The M4.96 before/after review and the M4.9 playtest are done; the decision log records it. The accepted baseline is **`main` at `b631926`**: render parity, fidelity checks, and before/after shots with `scripts/*-shots.mjs` (kept locally, never committed) |
| K8 | **Yardstick.** M8's yardstick (≤ 2% growth, ≤ 250-line modules) has no M9 version and no exception rule | The yardstick above. An overrun is measured and taken to the owner, as with M8's 3D bundle (decision 27), never assumed |

Notes (no owner decision needed):
- **Deleting procedural versions** is not exercised in M9, because no authored asset ships. The order stays as AGENTS.md and ASSET_ROADMAP state it: gate passed, merged, confirmed in play, then the procedural version and its tests are deleted in a reviewed follow-up.
- **M9.5 boundary:** M9 is the content registry. Generic hazard, carry and system seams and the second proof game are M9.5 (kernel.md).
- **Budgets** stay provisional (contract §10) until M12. M9 records the procedural numbers per entry and invents no limits.
- **The fox:** M8's `DebugPlace` drove previews with a preview gait driver. M9 swaps it for the fox's real pose (tech.md §5.10).

### 1.2 Research requests

| ID | Request | Recommendation | Why |
| --- | --- | --- | --- |
| R1 | Decision provenance schema | **Accept** | Docs only: `decisions.md` uses `# \| Decision \| Options considered \| Why \| Raised by \| Kind \| Supersedes` from M9 on |
| R2 | Defect ledger | **Accept** | Docs only: a table in `qa-report.md` |
| R3 | Effort and cost record | **Accept** | Docs only: dates, sessions, models and review loops in the README, which already records models |
| R5 | Pinned-test failure log | **Accept** | M9 is a refactor milestone, the case R5 was written for. Every GOLDEN, trace or parity failure during M9 is logged in `decisions.md` |
| R8 | Kickoff conflict record | **Accept** | This table is that record |
