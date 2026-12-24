# M4 decisions

Engineers append their decisions here (one section per engineer).

## T3 Wind and smoke (A10–A11)

1. **Own weather RNG stream.** `createWeather(seed)` uses `createRng(seed ^ WEATHER.RNG_SALT)`, not the world RNG the architecture sketch passes in. The world RNG's draw order is therefore unchanged, and existing seeds are identical before (and outside of) weather. A golden test (seeds 1, 7 and 42 to 340 m: steps, rng state, front) locks this in.
2. **The RNG lives in `WeatherState`.** `stepWeather(w, distance, dt, events)` has no rng parameter, so world.ts makes one call and gains no plumbing.
3. **First warning 8–30 s after 350 m** (`WEATHER.FIRST_MIN_S/MAX_S`), then 50–90 s between shifts. This is a spec addition: without it, a run could end between 350 m and the first 50–90 s gap and never see a shift.
4. **Lull uses the same 1.5 s ramp as a gust.** The active phase is ramp in, then hold (8–12 s), then ramp out; `windSettled` fires after the ramp out. `windTrend.t` is seconds into the current phase.
5. **Per-kind rules are tables.** `SHIFT_RULES` (sim) and `ANTICIPATION` / `WIND_SWELL_DIR` (render and audio) are `Record<WindShiftKind, …>`. An M20 weather is a new row; no kind `if`s exist outside lookups.
6. **The effective wind is a `World` getter.** `get wind() = effectiveWind(director.wind, weather)` is used by fire, exposure, smoke, the snapshot, the loop and the renderers. director.ts is untouched.
7. **`windSettled` is not announced.** The PM spec says "not announced (noise)"; copy.md lists `announce.windSettled`. The PM owns behaviour, so the key was not added.
8. **No smoke hint.** copy.md says smoke adds no new strings, so the pm-spec `smoke > 0.6` hint is skipped. The stamina row's existing smoke icon still shows `fox.smoky`.
9. **HUD warning sr text** reuses `announce.windWarn.{kind}` instead of adding a new key.
10. **Smoke replaces the old exposure rule.** `fox.smoky = smoke > 0.35`, with `SMOKE.SCALE = 8` calibrated by probe so it closely matches the old "burning exposure within 14 m > 0.18" rule (the regen ×0.3 effect is unchanged). `exposeFox` gains a `smoke` parameter, and the now-unused `FOX.SMOKE_RADIUS/SMOKE_EXPOSURE` were removed.
11. **Render weather is shared (`render/shared/weather.ts`).** Both renderers call `applyWeather(out, weather, baseWind, simSmoke, dt, reducedFlash)`, which produces `windVis` (sway), `smokeWind` (shear), `grassLean` and eased `smoke` (τ 0.6 s; slew 0.25/s under reduced flash).
    - Anticipation fades over the sim ramp as `max(ratio, 1 + a·w)` for a gust and `min(…)` for a lull, so there's no dip at the warning→active edge.
    - Settling comes from the sim's 1.5 s smoothstep ramp out, not a separate 2 s ease.
    - Fire keeps the effective wind with no anticipation.
12. **Veil in the shared depth-fog chunk** (`uFoxX`, `uSmoke`, varying world x): 0 new draws. Actors take 25% of it (`applyDepthFog(…, 0.35, 0.25)`).
    - Refuge columns, rings, glows and the water ribbon use their own shaders and are not veiled, so they stay readable.
    - The fox and rabbit halos get `max(haloAlpha(n), smokeHaloAlpha(s))` (a one-line edit in actors.ts, shared with T1).
13. **Pixi veil** (`pixi/smokeVeil.ts`, +1 Graphics in the playfield under the actors): full 0.45·s beyond fox + 14 m with a 6 m ramp. The 3D 35 m far ramp is wider than the 2D view, so it read as nothing. Pixi sway uses `windVis`; there is no parallax tint lean.
14. **Audio:** `SceneInput.windSwell` (−1..1, from `windSwell(trend)`). A gust adds up to +10 dB and lifts the band centre by 140 Hz; a lull drops 12 dB. Easing comes from the bed's existing `setTargetAtTime`.
15. **E2E (`e2e/m4-weather.spec.ts`, not run)** forces `world.weather.untilNext` and pins `world.smoke.value` through the debug hook, so it doesn't need a 350 m autopilot run.

## T2 Refuge kinds (A5–A9)

1. **Registry by id (`sim/refugeRegistry.ts`).** `World.refuges` is a `RefugeRegistry`: `get(id)`, `all()` (sorted by x0), `atCol`, `active`, `remove`, `sync(terrain)`. Terrain refuges keep ids 0, 1, …; runtime meadows take ids from `REFUGE_KINDS.meadow.ID_BASE` (100000). Every `refuges[id]` read in sim, game and render now goes through `.get(id)`. Renderers and feel take the narrow `RefugeLookup = Pick<RefugeRegistry, 'get'>` and tolerate a missing id, because a retired meadow disappears.
2. **One rules table (`sim/refugeKinds.ts`).** `REFUGE_RULES: Readonly<Record<RefugeKind, RefugeRules>>` holds capacity, commit stance and hold, exposure, extra bank and fail, valve, score multiplier, close call, counts-as-protected and shows-distance. `stepRefuge` and `stepCommit` don't branch on kind. The score multiplier is applied once, in `refugeBankPoints` (refuges.ts), on top of T1's weighted points. It is typed `Readonly<Record<…>>` and not `as const satisfies`, because the latter narrows the function parameters.
3. **Separate RNG for the rock/stream choice.** `kindRng = createRng(seed ^ 0x2c1b3c6d)`. The main stream's width draw always happens, so the main RNG sequence doesn't depend on the kind. Every seed's layout before the first rock (≥ 600 m) is unchanged; checked against HEAD for seeds 1, 7, 22 and 35. Layouts after the first rock shift, since a rock is narrower than a stream.
4. **`Terrain.rock` flag array plus `isRock(col)`.** The renderers colour the slab from it: a 3D top, side and lip, and the Pixi `Ground.Rock` band. The slab is the terrain height + 0.4 m, with no fuel, water or trees. Trees are kept `CLEAR_M` (6 m) away with a separate `distanceTo(c, rock)` check, and rabbit and deer spawns skip the slab. A rock's `waterY` is the slab top at its mid-point, where followers rest.
5. **Capacity is a front-N commit.** `commitLine(…, max)` takes the front `capacityLeft(r)`; the rest keep following. `refugeFull` fires once per refuge. Carried animals still dismount and don't count against capacity (PM edge case). The stream's capacity of 6 equals the line cap, so it effectively never triggers.
6. **Meadow "standing still" = braking (deviation from A7's |vx| < 0.5).** The fox auto-runs: with no input it accelerates right, and braking takes it to −3 m/s, so |vx| < 0.5 for 0.3 s can't be done on purpose on dry land. The stance is `grounded && vx < 0.5` (signed) for 0.3 s: holding brake on the span commits, and running on doesn't. Checked in the sim on seeds 1–10 (backburn 30 m before stream 1, then brake on the meadow): all 10 sheltered, 8 banked and 2 failed (a wild pocket caught them).
7. **Meadow detection (`sim/meadow.ts`).** `findMeadow` is pure, and `stepMeadows` throttles it to every 0.25 s. A meadow is a run of ≥ 14 burnt, non-burning, non-refuge columns, ≥ 60% burnt by backburn (from the grid's kept `kind`), right of the wild front and within 40 m of the fox. The nearest run wins. At most one meadow is active. An idle meadow retires silently (it is removed from the registry) when the wild front passes x1 or the fox is 60 m past it. A banked or failed meadow stays registered, for the scoring and renderers, and frees the slot.
8. **Burn kind** lives in `sim/burnKind.ts` (`burntBy`, `wildBurning`, `wildFrontX`) and reads fire.ts's existing per-cell `kind`, which already persists after a cell burns out. No fire.ts change was needed.
9. **No distance pill for meadows** (copy.md §8 wins over PM AC45): `showsDistance: false`. The meadow is labelled in the world ("Burnt ground") instead. `nearestRefugeAhead` becomes `{ dist, kind } | null`.
10. **Rendering by table.**
    - **Three:** `render/three/refugeKinds/{stream,rock,meadow}.ts` implement `RefugeView` and are dispatched by `REFUGE_VIEWS[kind]`. `RefugeLayer` (refuge.ts) keeps only the shared columns, ring, glow, danger and inset parts.
    - **Meadow outline:** a dashed **ellipse** on the existing ring batch (rot slot = dash count), not a rectangle. That adds no new mesh or draw call.
    - **Pixi:** `REFUGE_DRAW[kind].{under,over}`. The meadow is a simple dashed line there.
11. **Inset labels name the kind** (`{name}` from `refuge.<kind>.name`). Streams and rocks are numbered; meadows aren't.
12. **Hints.**
    - `rocks` (≤ 45 m ahead, before `refugeAhead`), `rockNoWater` (while sheltering on rock, before `waitPass`) and `meadow` (a meadow is ready and nobody is sheltering, before `shelter`).
    - `HintContext` gains `refugeAheadKind`, `shelteringKind` and `meadowReady`. These are derived in `loop.hintContext`, not in world.ts.
13. **Feedback** is a `REFUGE_FEEDBACK: Record<RefugeKind, …>` table (icon, sheltered, banked, failed, full). Toasts and announcements for `refugeFull`, the rock close call and `meadowQualified` read it.
14. **Audio.** The feel cues `refugeEntered {kind}` and `meadowQualified` map through `REFUGE_ENTER_SOUND: Record<RefugeKind, SoundId | null>` (scene.ts) to the new synth recipes `stoneScrape` (rock) and `smoulderHiss` (meadow, and when a meadow qualifies). Streams already splash on the water landing.
15. **The 3D float label** gets `data-key` (e.g. `world.meadow`) so E2E can find the meadow label.
16. **`soaks` rule.** `RefugeRules.soaks` (stream only) gates every water visual (Pixi water lap/splash/sparkles, Three water strip) so rock and meadow refuges never render water and renderers stay free of kind switches. Deer fold when `settled` on any kind.

## T1 Followers (A1–A4)

1. **One rules table (`sim/species.ts`).** `SPECIES: Record<Species, SpeciesRules>` holds max in line, lane, carried, load, weight, trample, spawn and `calls`; the numbers live in `config.ts` `SPECIES`/`DEER`/`OWLET`. Helpers: `canJoin`, `foxLoad`, `weightedPoints`, `countBySpecies`, `mapSpecies`, and `SPECIES_ORDER` (rabbit, deer, owlet). followers.ts, fox.ts and scoring.ts read the table and never branch on kind.
2. **Separate RNG streams for new spawns.** Deer spawns use `createRng(seed ^ 0x2545f491)` and owlets use `createRng(seed ^ 0x51ed270b)`, so every existing seed's terrain, rabbits and refuges are unchanged.
3. **Carried list.** `FollowerState.carried` holds owlets on the fox's back; their sim position is the fox's. When the line commits they dismount as `committed`, don't need capacity (matching T2 #5) and bank with weighted points.
4. **Parent fetch** (`sim/owlets.ts`, not director.ts). The parent swoops when the fire reaches an uncollected owlet or the owlet is more than 150 m behind the fox. The owlet's state becomes `fetched`, which is neutral: no score and no loss. The event is `owletRescuedByParent`.
5. **A third owlet** plays the soft `owletFull` peep and announces `toast.carryFull.sr`. It shows no toast, because owlets are frequent. A third deer gets `toast.deerFull`.
6. **`owletCalling`** is announced only within 40 m (`OWLET.ANNOUNCE_WITHIN`), with the new key `announce.owletCalling`. That key isn't in copy.md; its wording follows `hint.owlet`.
7. **Event shape changes:**
   - `followerJoined`, `followerScattered` and `lineFull` carry `species`.
   - `lineFull` also carries `cap`.
   - `owletCalling` carries `behind`.
8. **Trample** (`sim/trample.ts`) goes through the narrow `FireGrid.trampleLayer(col, layer, mult)` API. It multiplies the shrub fuel once per unburnt column, and a `trampled` flag makes it idempotent. Only following and committed animals of a trampling species trample; idle deer don't.
9. **Seed-35 wildfire check.** Trampling thins the backburn, which leads to a spot fire. On seed 35 the fox is then caught at 66 s, before the refuge banks. This is chaotic divergence, not a trample bug: limiting trampling to following deer didn't change it, and with trampling off the run is clean. `wildfire.test.ts` now records `endedEarly`, and "refuge never resolved" is only flagged for runs that didn't end early. Its timeout went from 120 s to 240 s: the 40-seed run takes about 87 s alone but 129 s when the full suite runs in parallel.
10. **Hints:**
    - `owlet`, `owletLoad`, `owletSwoop`, `deer` (≤ 30 m) and `trample` (3 s after the first deer joins).
    - The context comes from `summarize()` in `loop.speciesHintContext()`.
    - loop.ts checks `e.species === 'deer'` on `followerJoined`, but only to time the trample hint. That is a hint fact, not a rule.
11. **Rendering by table.**
    - **Three.js:** `render/three/species/{rabbit,deer,owlet}.ts` export `ActorBuilder`s, and `ACTOR_BUILDERS: Record<Species, ActorBuilder>` (index.ts) dispatches them.
      - `SpeciesInstances` owns each species' body, outline, halo and limb InstancedMeshes.
      - The geometry kit moved from actors.ts into `species/kit.ts`.
      - The rabbit's look is unchanged.
      - The parent owl is a scaled, darker owlet with wings.
      - `swoopPose` is pure and tested, including the reduced-motion variant.
    - **Pixi:** `SPECIES_PAINTERS: Record<Species, Painter>` in `pixi/speciesDraw.ts`.
    - **Palette:** two new FIXED colours, `deerCoat` and `owlBack`.
12. **Shadows.** ThreeRenderer's shadow caster still picks the rabbit body, because the species are added in `SPECIES_ORDER`. Deer and owlets cast no shadow, to stay within the draw budget.
13. **Known gaps:**
    - The parent's wings don't flap.
    - The reduced-motion fade is a shrink.
    - The owlet call arcs share the fogged ring batch (the spec asks for `fog: false`).
    - There is no DOM edge marker for an off-screen owlet (`hud.owlet.behind`).
    - The trampled-brush visual isn't drawn.
14. **E2E (`e2e/m4-followers.spec.ts`, not run).** It turns an idle animal ahead of the fox into an owlet or deer through the debug hook, then lets the real pickup, carry and bank rules run. `m1-core.spec.ts` now expects "Save 3 animals in one run".

## T3 fix pass (code review)

16. **Inset wind.** `pixi/inset.ts` now feeds `world.wind` (effective) to `fire.update` and the shared `windVis` (threaded from `Renderer.weatherVis`) to terrain sway, matching the main view.
17. **One RNG derivation.** `rng.ts` owns `RNG_STREAMS` (salt table) + `RngStream` + `deriveRng(seed, stream)`. Salts are the legacy values (`terrain: 0`, `runtime`, `terrainRefuge`, `deer`, `owlets`, `weather`) and must never change; `createRng` already does `>>> 0`, so every stream is bit-identical (legacy-equivalence test in `rng.test.ts`; world GOLDEN seeds pass). `RUNTIME_SEED_SALT`, `WEATHER.RNG_SALT`, `OWLET_SALT`, `KIND_RNG_SALT`, `DEER_SALT` removed. `terrain.ts`'s `seed ^ 0x5bd1e995` is a noise seed, not an RNG stream, so it stays.
18. **Weather rows produce a `WeatherEffect { wind; fuelDry?; visibility? }`.** `SHIFT_RULES[kind].peak` is the row; `stepWeather` blends every channel from neutral by the envelope into `state.effect`. World composes `dryness + effect.fuelDry` (0 in M4: exact no-op) and `stepSmoke` takes the effect: `visibility` floors `smoke.veil` (what renderers fog by) but not `smoke.value` (so mist never makes the fox smoky). M20 heat wave / mist / inversion = new rows + a `WIND_SHIFT_KINDS` entry.
19. **types.ts cycle broken.** New import-free leaf `sim/model.ts` holds `Species`, `RabbitState`, `FollowerSummary`, `WIND_SHIFT_KINDS`/`WindShiftKind`, `WindPhase`, `WindTrend`; types.ts imports only from it. species/followers/weather re-export for existing importers (import-only edits in T1 files).

## T1 and T2 fix pass (code review; both sessions were cut off by a network outage, verified by re-review)

20. **Meadow retirement waits for the animals.** An idle meadow retires only when no animal is committed to or sheltering in it (`meadow.ts`, `occupancy() === 0`).
21. **Capacity counts the animals there now.** `capacityLeft` counts the animals currently committed or sheltering, not a lifetime total, so streams take repeat batches as in M3. Stream capacity is `Infinity`.
22. **`refugeEntered`** fires only on an open refuge with animals.
23. **One refuge lookup.** `RefugeRegistry.atCol` is the only refuge-at-column lookup; `Terrain.refugeAtCol` and `isRock` were removed. Terrain generation per kind is table-driven (`sim/refugeTerrain.ts`). `RefugeDef` is a per-kind union, so the meadow row reads `burntAt` without narrowing. Runtime ids come from `RUNTIME_ID_BASE`.
24. **Species flags drive behaviour, not names.** `SPECIES` rows carry `calls`, `carried` and `icon`. The scheduler, the Three.js riders and swoop, the HUD carried badge, feel, loop and feedback read the flags; there are no species literals outside the tables.
25. **Visible trampling and the owlet marker.**
    - Trampled brush shows as a darker, flattened strip in 3D (ground colour plus flattened tufts) and in Pixi.
    - A calling owlet behind the fox off-screen gets a left-edge HUD marker with its distance (`callerBehind`).
    - The fox runs heavier per carried owlet.
26. **Rock outcrop v2 (owner: "where are the rocks?").** Rocks are chunky granite boulders and slabs with a lit lip. The sim surface matches the rendered tops, animals get distinct spots across the span, and the stray dark column was removed (screens `t2-rock-v2-*`).
27. **Deer v2 (owner: "too cartoon-ish").** Rebuilt with real anatomy: a deep chest, a long neck, a tapered head with large ears, a white rump and throat, jointed legs with hocks, and a diagonal-pair trot (screens `t1-deer-v2-*`, `t1-deer-close-*`). The shared halo still makes every actor look flat; that's M4.5 (actor fidelity standard).

## Orchestrator fixes after re-review

28. **Carried animals never use refuge room,** including on a later batch at the same refuge. `capacityLeft` skips `SPECIES[kind].carried`; `occupancy` still counts everything for meadow retirement. Regression test in `refugeKinds.test.ts`.
29. **One front each, computed once.**
    - `world.ts` computes `wildFront = wildFrontX(fire)` once per step and passes it to meadows, owlets and `stepRefuge`; `REFUGE_RULES` `extraBank` and `extraFail` receive it.
    - The any-kind front is one getter, `World.frontX`, used by world and loop.
    - The director keeps its own `lastFrontX` because it owns it.
    - The pre-M4 Pixi framing reads are unchanged.

## Actor fidelity pass (M4 items of actor-fidelity-spec + fidelity-audit)

30. **Owlet rebuilt at 236 tris (LOD0 budget 240).**
    - Fluffy mottled egg body and wings tucked as octahedra.
    - The head is 1.3× scale with a single dome facial disc painted pale-centre to dark-rim, big dark eyes with catchlights, a hooked beak with a separate lower beak (for the call) and short ear tufts.
    - The iris ring was dropped: chicks read by black eyes, and it saved triangles.
    - Screens `fid-owlet-*`.
31. **Carried owlets are riders inside the species set.**
    - They sit upright on two seats above the fox's back line (top > 0.74 u, test-locked), turned 42–55° toward the camera.
    - The fox's squash/bob is undone and the head is steadied against body pitch.
    - Merging the riders removes 3 draws; the owlet head limb and beak add a few back. Net draws are unchanged within budget.
32. **The owlet call is on the sim clock.** The render phase is `(world.time + 0.15) % 1.2`, so the beak opens on each `animalCall` beat (every 2.4 s). The idle caller stretches up, leans, opens its beak and rests its head turned toward the camera. Pixi mirrors this (`DrawPose.call`).
33. **Parent owl swoop.**
    - Real wings (arm and hand segments, 5 primaries in Pixi) flap during the swoop; the rig is 516 tris (body 370).
    - Its own alphaHash material fades it, so reduced motion is a fade-in beside the chick and never a shrink.
34. **`RefugeView.ring` flag.** The stream keeps its rings. Rock and meadow skip the danger, fail, banked and failed rings; their state shows through the cool column (the rock gains one), the huddle and the HUD pill. The meadow's dashed ring α drops from 0.85 to 0.6.
35. **Rock outcrop integration.**
    - The lip is granite 0x5a5750 (glow 0.3) instead of the white 0xb4afa4 stroke.
    - Irregular base ring with a moss and soil skirt (1.55× out); joint-crack darkening on about 1/3 of the side facets.
    - The front satellite slab is removed so animals aren't hidden. Screens `fid-rock-*`.
36. **Deer D3/D4.** Spec coat colours with soft smoothstep blends, a white throat and soft rump patch, a muzzle band, a dark nose, 0.05 u eyes with a catchlight, and ear inner colour with a dark rim. The rig is 874 tris (≤ 900). Tail flagging when scared is deferred (the tail is part of the rigid body).
37. **S1 owlet chirp.** Fixed base pitch, with a shared ±40-cent jitter per call and ±5 cents per peep, so repeated calls sound like the same bird without being identical.
38. **Still weak, deferred to M4.5:**
    - At 1× the owlet is about 12 px and the fire grade pulls it brown.
    - The halo/outline sticker look still flattens every actor.
    - The rock skirt can float or sink slightly on steep slopes.
    - The Pixi owlet and parent painters are test-covered but not screenshot-verified.
