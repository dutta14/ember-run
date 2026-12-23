# M4 Depth: architecture

**Goal:** each new animal, refuge and weather beat changes *how* you play a run, without adding rules you have to read a manual for (north star).

**Roadmap success measure:** at least 2 different strategies show up in playtests.

**Scope** (GAME_DESIGN §3.4, §3.5.1, §3.8, roadmap row M4):
- **Followers:** owlet and deer.
- **Refuges:** rock clearing and burnt meadow.
- **Weather:** wind changes with warnings, and smoke that limits how far you can see.

**Process** (owner rule, docs/README.md): fast loops; `tsc` plus touched-file Vitest during the work; full Vitest once before commit; **E2E specs are written but not run**.

## Architect decisions (resolve the open questions in §3.4/§3.5.1)

| # | Decision | Why |
|---|---|---|
| A1 | **The deer has no "waits at gaps" rule.** It is sturdy (scare time ×2.5, scare intensity 0.8) and tramples brush. | The world has almost no real gaps, and the rule would only add something else to read (north star). |
| A2 | **Owlets are placed by a scheduler (`sim/owlets.ts`), behind the fox, near the fire.** From 250 m, every 45–75 s: an unburnt tree 8–30 m ahead of the fire front and ≥ 6 m behind the fox gets an owlet at its foot, *calling* (sound plus a marker). **If the fire reaches its column before you do, a parent owl swoops down and carries it off.** That's neutral: not saved and not "ran off". | It creates the "go back toward danger" decision. No animal is harmed (tone). |
| A3 | **Owlets are carried, not in the line.** Max 2. They don't count toward the line's 6. Each makes the fox about 12% slower to run and about 6% weaker to jump. They can't scatter while carried. They dismount when the line commits to a refuge, and need no capacity there. | Matches §3.4. Carrying makes them simple and readable. |
| A4 | **Animal score weights:** rabbit 1, deer 2, owlet 2.5, × `rabbitPoints(x0)`. "Saved" counts animals. | §3.4. |
| A5 | **Rock clearing.** It replaces about 1 in 3 streams from 600 m, never twice in a row; width 6–9 m. It is a 0.4 m raised granite slab with no fuel, no water and no trees within 6 m of either edge. Committing works the same as on water: the fox lands and is grounded on the span. Capacity 4: the front 4 of the line commit and the rest keep following, with a `refugeFull` event. Exposure uses radius 15 and a ×1.5 multiplier. It banks by the base rules, or immediately once the wildfire front passes `x1`. A "Close call" (+50) is awarded if peak exposure was > 0.18. No soaking, and the ember is not put out. | §3.5.1. |
| A6 | **The burnt meadow must be made by the player.** It qualifies when there is a span ≥ 14 m of non-water, non-rock columns where: ground fuel is fully burnt; nothing is burning; **most columns (≥ 60%) burnt as backburn**; the span lies **right of the wildfire front**; and it is within 40 m of the fox. At most **one active (unbanked) meadow** at a time. The world creates it dynamically, as `RefugeDef` `kind: 'meadow'`. | Otherwise everything behind the fire would qualify. |
| A7 | **Committing to a meadow:** the fox is grounded and standing still (\|vx\| < 0.5) for 0.3 s on the span. | It's the open-question default. It is also a deliberate act on dry land. |
| A8 | **Meadow threat and banking.** Smoulder adds an exposure floor of `0.05·(1 − age/20 s)` (never fails on its own). It **fails if the wildfire ignites any column inside the span** (an unburnt pocket). It banks by the base rules, or after a 45 s valve. Score ×1.2, and it counts as "Saved by your backburn" (protected). | §3.5.1, simplified to one exposure model. |
| A9 | **Refuge ids are unique and looked up by id, not array index.** Terrain kinds keep their ids. Meadow ids continue after them, from a separate counter starting at 100000. Everything that does `refuges[id]` changes to a lookup by id. | Meadows are created at runtime and would break today's index assumption. |
| A10 | **Wind changes.** Two kinds: **gust** (wind ×1.7, ramped over 1.5 s, held 8–12 s) and **lull** (wind ×0.3 for 8–12 s; the fire slows and smoke rises straight up). `sim/weather.ts` schedules them from 350 m, every 50–90 s, using the world RNG (deterministic). A **warning comes 4 s before**. Events: `windWarning{kind}`, `windShift{kind}`, `windSettled`. In the snapshot: `windTrend: { kind, phase: 'warning' \| 'active', t } \| null`. | §3.8 says "signaled by leaves and smoke turning". It's never unfair. |
| A11 | **Smoke visibility is presentation only.** The sim exposes `snapshot.smoke` (0–1): burning intensity upwind within 40 m, wind-weighted and smoothed (τ 1.5 s); the existing `smoky` becomes `smoke > 0.35`. The renderers pull fog in toward the camera (at 1 you see about 35 m ahead). **Readability guarantees:** the HUD, the refuge distance pill, the refuge markers, the fox and followers always stay readable. | North star: atmosphere, not a new rule. |
| A12 | **No new HUD meters.** Changes to existing rows: "Following" shows species glyphs (e.g. 🐇×3 🦌×1); a carried owlet is shown as a small badge; the stream pill becomes kind-aware ("Rocks 140 m"); the wind row shows a warning state. | Keep the HUD calm. |

## Code architecture (owner: "the architecture of the code is equally important")

M4 turns one species, one refuge type and a fixed wind into three of each. Data and rules have to be structured so that M19 (pond), M20 (weather), M25 (hedgehog, hare) and M26 (badger) are **additions, not edits**.

**Principles:**
1. **Behaviour as data plus strategy tables, not scattered `if (kind === …)`.**
   - A kind switch is allowed in exactly one place per concern: the rules table for that concern.
   - Adding a species or refuge kind should mean adding one table row (and its pure functions), with no edits elsewhere.
2. **`world.ts` stays an orchestrator.**
   - It composes modules in step order and owns no new rules.
   - Budget: about +60 lines. New logic lives in focused modules.
3. **`src/sim` stays pure and deterministic.**
   - No `Math.random` or `Date`, and no imports from `render`/`ui`/`game`.
   - Every random choice comes from the world RNG, in a fixed order.
4. **Types carry the model.**
   - Discriminated unions for kinds, events and the wind phase; `Record<Kind, Rules>` tables checked by `satisfies`; no `any`, no non-null `!`.
   - Snapshot additions are typed and read-only.
5. **Renderers mirror the sim's seams.**
   - One builder or view per species and per refuge kind, behind a small interface.
   - Each renderer looks things up by kind; it never branches on kind inline.
6. **One-way dependencies:** `config` ← `sim` ← `game` → `render`/`ui`. Copy comes from `copy.ts` only.
7. **Tests follow the seams.**
   - Each rules table and each pure module has its own test file.
   - `world.test.ts` covers integration only.

**New sim modules:**

| Module | Owns | Shape |
|---|---|---|
| `sim/species.ts` | Per-species rules | `SPECIES: Record<Species, SpeciesRules>` (`scoreWeight`, `scareTime`, `scareIntensity`, `carried`, `maxInLine`, `loadFactor`, `trample`) with config values from `config.ts` `SPECIES`. Pure helpers: `canJoin(f, species)`, `foxLoad(f)`, `weightedPoints(animals, x0)`. |
| `sim/followers.ts` | The follower lifecycle (existing) | Becomes species-agnostic: reads `SPECIES[a.kind]`; adds the `carried` list for carried species. |
| `sim/owlets.ts` | The owlet scheduler and the parent swoop (A2) | `createOwletState`, `stepOwlets(state, ctx)`. **Not** in `director.ts`, which stays about fire pressure. |
| `sim/trample.ts` | Deer trampling (A1) | `trample(terrain, fire, col)`; idempotent per column. |
| `sim/refugeKinds.ts` | Per-kind refuge rules | `REFUGE_RULES: Record<RefugeKind, RefugeRules>` with `capacity`, `canCommit(fox, def, ctx)`, `exposure(r, fire, wind)`, `extraBank(r, fire)`, `valveS`, `scoreMult`, `soaks`, `countsAsProtected`. `stepRefuge` in `refuges.ts` becomes kind-agnostic and calls the table. |
| `sim/refugeRegistry.ts` | All refuges by id (A9) | `get(id)`, `add(def)`, `active()`, `sync(terrain)`. Replaces `world.refuges[id]` indexing. |
| `sim/meadow.ts` | Burnt-meadow detection (A6) | `findMeadow(fire, terrain, foxX, frontX, registry): RefugeDef \| null`, pure. Throttled to every 0.25 s by the caller. |
| `sim/weather.ts` | The wind-shift state machine (A10) | `createWeather`, `stepWeather(state, rng, distance, dt, events)`, `effectiveWind(base, state)`. The director keeps base pressure; world composes `wind = effectiveWind(director.wind, weather)`. M20 adds heat wave, mist and inversion as new rows here. |
| `sim/smoke.ts` | Visibility smoke (A11) | `sampleSmoke(fire, foxX, wind)` plus smoothing; feeds `snapshot.smoke` and `fox.smoky`. |

**Render seams:**
- `render/three/species/` has one builder per species (`rabbit.ts`, the existing code moved; `deer.ts`; `owlet.ts`) behind `ActorBuilder`. `actors.ts` dispatches through a `Record<Species, ActorBuilder>`.
- `render/three/refugeKinds/` has `stream.ts` (the existing code moved), `rock.ts` and `meadow.ts` behind `RefugeView`. `refuge.ts` dispatches through a table.
- Pixi does the same at a simpler fidelity: a lookup table, no inline branching.
- Atmosphere reads `snapshot.smoke`/`windTrend` through one `applyWeather(view)` in the Three atmosphere and Pixi parallax.

**Refactor first, in small steps:**
1. T1 moves the rabbit into `species/` and adds `SPECIES` with only `rabbit`; tests stay green.
2. T2 introduces the registry and `REFUGE_RULES` with only `stream`; tests stay green.
3. Then they add the new kinds.

Each engineer reports the before/after line counts of `world.ts`, `followers.ts`, `refuges.ts`, `actors.ts` and `refuge.ts`.

**Review gate:** code review checks these principles explicitly, alongside bugs: kind switches outside the tables, rules in `world.ts`, sim purity, and type escapes.

## Tracks (3 engineers in parallel, disjoint ownership)

**T1 Followers** (`sim/species.ts`, `sim/followers.ts`, `sim/owlets.ts`, `sim/trample.ts`, `sim/fox.ts` load factor, `scoring.ts` weights; `render/three/species/*` + `actors.ts`; `render/pixi/actorsView.ts`; audio cues for an owlet chirp and the parent swoop)
- Add `kind: 'rabbit' | 'deer' | 'owlet'` to the follower record; keep the `Rabbit` interface name to avoid churn.
- Deer spawn from 400 m, about 1 per 350 m (terrain list `deerSpawns`); max 2 deer in the line.
- **Trampling:** each column a following or committed deer passes gets its shrub fuel ×0.35, once per column. Do it through a `FireGrid`/`Terrain` API so unburnt state stays consistent.
- `moveFox` gains a load factor.

**T2 Refuge kinds** (`sim/terrain.ts` rock generation, `sim/refugeKinds.ts`, `sim/refugeRegistry.ts`, `sim/refuges.ts`, `sim/meadow.ts`, `REFUGE_KINDS` config; `render/three/refugeKinds/*` + `refuge.ts` + the rock slab in `terrain.ts`; `render/pixi/terrainView.ts`; refuge-kind HUD pill and hints)
- `RefugeDef.kind`; capacity; per-kind commit rule; meadow lifecycle.
- The fire grid must record the burn kind per column (`burntBy: wild | backburn`) if it doesn't already.

**T3 Wind and smoke** (`sim/weather.ts`, `sim/smoke.ts`, `snapshot.smoke`/`windTrend`, HUD wind row; `render/three` atmosphere/fog plus grass and tree sway anticipation and the smoke lean; Pixi haze; wind audio swell)

**Shared files (append-only, re-read before every edit, small edits):**
- `sim/world.ts`, `sim/types.ts`, `config.ts`, `copy.ts`, `ui/Hud.tsx`, `game/loop.ts`, `game/feedback.ts`/`haptics`/`hints`, `game/autopilot.ts`.
- `director.ts` is **not** shared: nobody adds rules to it in M4.

**Strings** come from the copywriter's `copy.md`. **Visuals** come from the designer's `design-spec.md`. **Behaviour** comes from the PM's `pm-spec.md`. Where they conflict, this doc's decisions win.

## Acceptance (high level; the PM spec has the full list)
1. **Owlets:** an owlet can be picked up, carried (the fox is visibly slower) and banked at 2.5×. An owlet the fire reaches first is carried off by its parent: neutral, no scatter count.
2. **Deer:** a deer follows, survives heat that scatters rabbits, leaves a trampled strip with less brush (fire crawls slower there), and banks at 2×.
3. **Rock clearing:** it spawns per A5 and is deterministic per seed. It holds 4, can't fail from bank-tree flames, fails on long nearby radiant heat, and banks when the front passes.
4. **Burnt meadow:** a backburn ≥ 14 m ahead of the wildfire qualifies once, with a label. Standing still on it commits the line. It fails if the wildfire hits an unburnt pocket, and banks at ×1.2 counted as backburn-saved.
5. **Wind:** a warning 4 s ahead (HUD + world + sound). A gust visibly speeds the fire and a lull slows it. Deterministic per seed.
6. **Smoke:** fog closes in near crown fire and upwind burning. The readability guarantees from A11 hold in shots.
7. **Unchanged:** M1–M3.7 behaviour for streams and rabbits (the existing tests pass unchanged unless intent changed). Determinism across seeds. Pixi fallback works.
8. **Perf:** no regression on High at 1× (p95 ≤ 20 ms). Draw calls +≤ 4.
9. **Tests:** unit tests for every rule above (pure sim) plus E2E specs written for owlet pickup, rock refuge, meadow creation and wind warning. **Not run.**
