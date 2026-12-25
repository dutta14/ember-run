# M6 Split the hubs: architecture

[Roadmap row](../../ROADMAP.md) | [Decisions](decisions.md) | [tech.md](../../design/tech.md)

**Goal.** `game/loop.ts` (1,270 lines) and `render/three/ThreeRenderer.ts` (1,162) become **composition roots**: each one lists the systems it wires together, in order, and holds no behaviour of its own. Every responsibility moves to a module named after its reason to change. Refactor only: no behaviour, visual, bundle-split or GOLDEN change.

**Yardstick ([decision 1](decisions.md)):** each hub ≤ 200 lines, each carved-out module ≤ 400, and `src/game` + `src/render` (17,965 lines) grows ≤ 3%. Splitting by reason to change comes first; where 200 would force an unnatural split, this doc gives the honest number.

**Lane:** Game only. There's no asset work, so there's no Asset requests table.

**The one design rule.** The orders are the behaviour. Each hub keeps two orders, and the split must not change either one:

1. **`loop.ts`:** the order within a step (sample → step → `stepTap` → `fireWatch` → dispatch) and the order in which each event is delivered (renderer → feedback → progress/HUD).
2. **`ThreeRenderer.ts`:** the order in which drawables are constructed (`Object3D.id` breaks ties when transparent objects sort at equal depth) and the order they're added to the scene.

Both orders get one explicit owner and a test (§4, WP-0).

## 1. Kickoff check: roadmap and specs vs decisions and playtests

No playtest since M4.96 touches architecture. Five items need the owner (K1–K5); K6 is noted only.

| # | Conflict or gap | Recommendation |
| --- | --- | --- |
| K1 | The roadmap row says "the fixed-step clock and event dispatch **stay in the controller**". Decision 1 (≤ 200 lines, "holds no behaviour") can't be met if their ~150 lines stay in `loop.ts` | Read "controller" as the **controller layer**. `GameController` still constructs and orders both (it passes `FrameClock` the per-step hook list and builds the `EventRouter`), but their code lives in `game/frameClock.ts` and `game/router.ts`. WP-J rewords the row. **Owner to confirm (Q1)** |
| K2 | AGENTS.md lists `actors.ts` (847 lines) as a hub. The roadmap row names only two files | **Defer to M9.** §2.3 gives the reason. **Owner to confirm (Q2)** |
| K3 | The 3% growth cap and a 200-line target pull against each other: every new module costs about 15–20 lines of imports, fields and constructor. The exit test also needs new leak tests | Projected growth is +2.3% in production code and **+3.4% with tests** (§3.3). **Owner to choose (Q3)** |
| K4 | M5 left an item open: the 7 migrated specs haven't had their first CI run. M6 uses the full E2E suite as its parity proof | **WP-0 prerequisite:** get the full suite green in CI on `game/m6` before the first refactor commit |
| K5 | The exit test asks for "no leaked GPU resources, listeners or audio nodes", but nothing measures this today | New contract tests in WP-I (§4.2). This needs no new hook surface: `info().geometries/textures` and `audio()` counters already exist |
| K6 | tech.md §5.11.1 says `loop.ts` owns "lifecycle, RAF/fixed-step clock, input, event dispatch, UI projection and effects" | Expected drift, not a conflict. WP-J updates it |

## 2. Responsibility inventory

### 2.1 `src/game/loop.ts` (1,270 lines)

| Lines | # | Responsibility | Reason to change | Destination |
| --- | --- | --- | --- | --- |
| 26–52 | 27 | `UrlOptions`, `parseUrlOptions` | A new URL flag | `game/urlOptions.ts` |
| 54–62, 305–308 | 13 | `randomSeed`, `newWorld` | How a run's world is created | `game/run.ts` |
| 64–70 | 7 | `RendererFactory` interface | The renderer loading contract | `game/rendererHost.ts` (`main.tsx` imports it from there) |
| 72–76 | 5 | Loading, lost and restored timings | View-state UX | `rendererHost.ts` / `viewLoss.ts` |
| 78, 83–88 | 8 | `VOLUME_KEYS`, `createAudioContext` | Audio lifecycle | `game/gameAudio.ts` |
| 80–81 | 2 | `STORY_CUES` | Which cues survive `?feel=0` | `game/router.ts` |
| 94–178 | 85 | Field declarations (about 60 fields) | — | Split among the owners below; the hub keeps about 15 |
| 180–233 | 54 | Constructor: load storage, progress and settings; create audio and haptics; media queries; wire feedback and hints; the 24-line initial store projection; install the debug hook | Wiring | Wiring **stays** (about 35 lines). Projection: `settings.ts` `settingsProjection()` and `hud.ts` `progressProjection()` |
| 235–301 | 67 | `installDebugHook` (`window.__ember`) | The test seam | `game/debugInstall.ts` (M5 decision 5) |
| 310–349 | 40 | `start()`: window, document and media-query listeners | Browser integration | `game/browserBindings.ts` |
| 351–367 | 17 | `destroy()`, `attachStage()` | Composition | **Stays**, as calls to each owner's `destroy()` |
| 369–380, 414 | 13 | Slow-device fallback callback, tier callback | Renderer policy | `rendererHost.ts` |
| 381–413 | 33 | Context lost and restored: `viewLost` state, both timers, announcements | Context-loss UX | `game/viewLoss.ts` (owned by the host) |
| 417–487 | 71 | `initRenderer`: sequence numbers, loading notes, choice, load, install, queued Play, errors | Renderer loading | `rendererHost.ts` |
| 489–524 | 36 | `swapRenderer`, once-per-install notices, `retryRenderer`, `applyFlags` | Renderer lifecycle and settings flags | `rendererHost.ts`; `applyFlags` → `settings.ts` session |
| 528–550, 609–621 | 36 | `onKeyDown` routing (M key, pause, game keys), `markTouch`, `checkRotate` | Keyboard and touch policy | `browserBindings.ts` |
| 552–587 | 36 | `unlockAudio`, `toggleSound`, `applySound`, `volumes` | Audio lifecycle | `gameAudio.ts` |
| 589–607 | 19 | `heldKeys`, `touchBrake`, `touchPress`, `stagePointer` (part of `GameActions`) | UI contract | **Stays**, as one-line delegates to `input` |
| 625–729 | 105 | `play`, `pause`/`autoPause`/`doPause`, `resume`, `restart`, `runAgain`, `quitToTitle` | Run lifecycle (tech.md §5.2) | **Stays as orchestration** (about 70 lines): each step becomes one call to an owner's `resetRun` or `pause` |
| 735–751 | 17 | Save the settings note; reduced motion and reduced flash | Settings | `settings.ts` `SettingsSession` |
| 753–783, 816–826 | 52 | `setQuality` (cancels the slow fallback), `setView`, `continueIn2d` | Renderer policy | `rendererHost.ts` |
| 785–814 | 30 | `setSound`, `setVolume`, `volumeTick`, `setVibration` | Audio and haptics | `gameAudio.ts`; vibration → `router.ts` (which owns haptics) |
| 830–846 | 17 | The rAF callback, error trap and `now()` | Scheduling | `game/frameClock.ts` |
| 848–882 | 35 | `tick`: accumulator, catch-up caps, fixed-step loop, per-step observers, spiral clamp | Scheduling | `frameClock.ts`, with per-step hooks supplied by the hub |
| 883–891 | 9 | `tick`: feel, run-over check, run-over screen delay, HUD, feedback | Frame order | **Stays** (the frame hook list) |
| 893–911 | 19 | `tick`: picking the render mode and alpha, the render timer, render-failure catch | Drawing | `rendererHost.draw()` |
| 913–920 | 8 | `tick`: debug FPS and overlay text | Debug | `debugInstall.ts` |
| 932–965 | 34 | `advance` (debug fast-forward, clock skew) | Scheduling | `frameClock.ts` |
| 967–994 | 28 | `recoverFromRenderFailure` (3D → 2D) | Renderer fallback | `rendererHost.ts` |
| 996–1019 | 24 | `updateFeel`: feel frame, fire-watch flush, cue fan-out, audio update | Cue routing and audio | `router.ts` (cues) + `gameAudio.update()` |
| 1021–1035, 1052–1083 | 47 | `playFollowerSteps`, `fillScene` (audio scene input) | Sound design | `gameAudio.ts` |
| 1037–1050 | 14 | `fanOut` (cue → feedback, renderer, haptics, stingers) | Cue routing | `router.ts` |
| 1085–1115 | 31 | `dispatch` (event → renderer, feedback, progress, HUD, run facts) | Event routing | `router.ts` |
| 1117–1139 | 23 | `onRunOver` | Run lifecycle | **Stays** (about 10 lines); store projection → `hud.ts` |
| 1141–1189 | 49 | `readHud`, `updateHud` (20 Hz throttle), `pushSnapshot` | HUD projection | `game/hud.ts` |
| 1191–1247 | 57 | `hintContext`, `speciesHintContext` | Hint facts | `hints.ts` (a pure `hintContextOf(world, facts, …)`) |
| 1249–1264 | 16 | `debugText` | Debug overlay | `debugInstall.ts` |
| 1266–1269 | 4 | `currentWorld` (test seam) | — | **Stays** |

### 2.2 `src/render/three/ThreeRenderer.ts` (1,162 lines)

| Lines | # | Responsibility | Reason to change | Destination |
| --- | --- | --- | --- | --- |
| 1–45 | 45 | Imports | — | About 15 remain |
| 47–61 | 15 | Constants: title positions, `LEAVE_S` / `MAX_LIGHTS` / `SUN_DIR` / `HEMI_CAL` / `SUN_CAL` / `SMOKE_FOG`, `l3` | — | Title and leave constants → `director.ts`; light constants → `lighting.ts`; `l3` → `colorMath.ts` |
| 68–163 | 96 | About 80 fields | — | Split among the owners; the hub keeps about 15 (the parts, `world`, `clock`, `time`, `lastMode`) |
| 164–173, 287–289 | 13 | Context lost and restored listeners | GPU lifecycle | `display.ts` |
| 181–186, 368–399 | 37 | Tier manager, `applyTier` (DPR, Retina cap, post, alpha-to-coverage, shadows), `syncSize` | Quality tiers and viewport | `display.ts` |
| 187–228 | 42 | Builds the `Frame` object and the actor input | Frame contract | `frame.ts` `createFrame()` |
| 229–286 | 58 | Builds the lights and every view in order, `scene.add` order, receive-shadow flags, shadow-caster traversal, overlay, post, sun shadow | **Draw order** | `render/three/sceneGraph.ts` `buildScene()` (§4.3) |
| 288–347 | 60 | `create`: WebGL setup, attach the canvas, abortable `compileAsync`, lazy diagnostics chunk, failure teardown | Boot and fallback | `render/three/boot.ts` |
| 349–366 | 18 | `setFlags`, `setTouchLayout`, `setQuality` | The `GameRenderer` API | **Stays** (delegates) |
| 401–436 | 36 | `resetRun` | Run lifecycle | **Stays** (about 12 lines of `part.reset()` in the same order) |
| 438–557 | 120 | `onEvent`, `feelLevels`, `cue`: rings, bursts, arcs, camera holds, labels, near-miss | How the 3D view reacts to a fact | `render/three/reactions.ts` |
| 578–585 | 8 | `render`: tier sampling and fallback request | Quality tiers | `display.sample()` |
| 587–650 | 64 | `render`: title pose, fox pose, leave arc, follow with spot and focus holds, trauma, speed-line latch | Camera direction | `render/three/director.ts` |
| 652–676 | 25 | `render`: nearness smoothing, per-frame `Frame` fill, weather | Frame contract | `frame.ts` `fillFrame()` |
| 678–704, 766–791 | 51 | `render`: inset pick, content window, inset draw and composite | Picture-in-picture | `inset.ts` `InsetPass` |
| 706–737 | 32 | `render`: updates for scenery, fire and smoke, juice, actors and refuges | Per-part | `scenery.update` / `fx.update` / `actorStage.update` |
| 739–762, 868–932 | 102 | Vignette, edge glow and near-miss overlay; heat shimmer; `lightAndGrade` (shadow fit, tree blobs, grade slew, god rays) | Light and grade effects | `render/three/lightPass.ts` |
| 792–802, 839–859, 1062–1089 | 60 | Contrast sensor, actor probe, `foxBox`, `rabbitBoxes`, `senseBoxes` | Actor readability | `render/three/actorStage.ts` |
| 803–829, 1114–1125 | 39 | Inset overlay, refuge markers, firebreak and meadow labels | On-screen labels | `overlay.ts` `WorldLabels` |
| 831–836, 860–866 | 13 | Draw stats, `foxPx`, `project()` | Viewport | `display.ts` |
| 934–1017 | 84 | `writeColors`, `applyAtmosphere` (fog, sky colours, hemisphere, sun, exposure, water, ridge light), `anchorSky` | **Biome palette and lighting** | `render/three/lighting.ts`; `anchorSky` → `scenery.ts` |
| 1019–1048 | 30 | `updateForestUniforms` | Trees | `forest.ts` `Forest.updateUniforms()` |
| 1050–1060 | 11 | `syncFlameFx` | Fire | `render/three/fx.ts` |
| 1091–1112 | 22 | `diagSource`, `debugInfo`, `diagnostics`, `syncGpu`, `snapCamera`, `projectToScreen` | Diagnostics contract | **Stays** (`ThreeDiagSource` is unchanged; it's built from the parts) |
| 1127–1160 | 34 | `destroy` | Resource lifecycle | **Stays** (about 14 lines: `part.dispose()` in the same order, then `display.dispose()`) |

### 2.3 `actors.ts` (847 lines): deferred to M9

`ActorsView` is a single responsibility (drawing actors), and species looks already come from data (`species/` `ACTOR_BUILDERS`, `look/`). The size comes from `updateRabbits` (lines 467–732, 265 lines) and the owlet-only paths (`drawRider`, `drawSwoop`, `callPose`). M9 rebuilds this layer around content IDs, so splitting it now would mean doing the work twice. **M6 rule:** `actors.ts` doesn't grow. `actorStage.ts` takes over everything the hub did *around* actors.

## 3. Target module map

Layers follow tech.md §5.1. No module imports `loop.ts` or `ThreeRenderer.ts`. Dependencies between parts are **type-only** and run one way (arrows). Each module exports only what another file imports, so knip passes.

### 3.1 `src/game/`

| File | Owns | Public surface | Depends on | Lines |
| --- | --- | --- | --- | --- |
| `loop.ts` | Composition: constructs the owners, implements `GameActions` (one-line delegates), orders the run lifecycle, the per-frame hook list, `start` and `destroy` | `GameController` | everything below | **≈ 210** |
| `urlOptions.ts` | URL flags | `UrlOptions`, `parseUrlOptions` | — | 32 |
| `run.ts` | The current `World`, seed, autopilot and per-run facts (jumped, dashed, first trampler, parent fetched, run-over timing) | `RunState` | sim, progress | 55 |
| `frameClock.ts` | rAF, accumulator, catch-up caps, step loop, clock skew, `now()`, `advance()` | `FrameClock` | config, `RunState` (type) | 140 |
| `rendererHost.ts` | Choosing and loading (sequence numbers), Play queued while loading, loading notes, swap at run boundary, slow and forced-2D fallback, notices, `draw()` with mode, alpha and the render-timer slot, render-failure recovery, quality and view settings | `RendererFactory`, `RendererHost` | render/types (types), settings, storage, `viewLoss` | 235 |
| `viewLoss.ts` | Context lost and restored state, its 2 timers and announcements | `ViewLoss` | ui/store, copy | 60 |
| `gameAudio.ts` | `AudioEngine` lifecycle (unlock, enable, volumes, hidden, pause, start/quit/run-over, dispose), footsteps, follower steps, scene input, stingers | `GameAudio` | audio/*, feel (`surfaceAt`) | 180 |
| `router.ts` | Feel frame, `FireWatch`, cue fan-out (`STORY_CUES`), `GameEvent` dispatch (renderer → feedback → progress → HUD → run facts), haptics, cue counts | `EventRouter` | feel, feedback, haptics, progress; types of host, audio, HUD, run | 110 |
| `hud.ts` | Fast HUD fields, the 20 Hz snapshot, hint polling, score pops and stamina pulse, run-over and progress store projection | `HudProjector`, `progressProjection` | hints, ui/store, `RunState` (type) | 95 |
| `browserBindings.ts` | Window, document and media-query listeners and their teardown, key routing, rotate and touch | `BrowserBindings` | input, ui/store | 95 |
| `debugInstall.ts` | `window.__ember` (still installed synchronously), lazy `RenderTimer` (its own chunk, as today), FPS and overlay text | `installDebugHook`, `DebugOverlay` | debugHook (types), autopilot | 110 |
| `hints.ts` (existing 235) | + `hintContextOf()`, a pure function | + 1 export | — | 300 |
| `settings.ts` (existing) | + `SettingsSession` (save with note, flags, projection) | + 1 export | ui/store | +40 |

Order inside `loop.ts`, kept exactly as today: `FrameClock` calls `onStep(w)`, which runs `stepTap → fireWatch.spots → fireWatch.step → run facts → router.dispatch`. Then `onFrame(t, steps, frameDt)` runs `router.updateFeel → runOver check → screen delay → hud.update → feedback.update → host.draw → debug.overlay`.

### 3.2 `src/render/three/`

| File | Owns | Public surface | Lines |
| --- | --- | --- | --- |
| `ThreeRenderer.ts` | `GameRenderer` surface; per-frame order (§4.3); `resetRun`/`destroy` order; `diagSource` | `ThreeRenderer` | **≈ 190** |
| `sceneGraph.ts` | Builds every drawable in today's order; `scene.add` order; receive-shadow flags; caster pick; overlay, post and sun shadow | `buildScene`, `SceneViews` | 95 |
| `boot.ts` | WebGL setup, canvas attach, abortable compile, debug chunk, teardown on failure | `bootThree` | 70 |
| `display.ts` | Size, DPR, tier manager and `applyTier` fan-out, context-loss listeners, `project()`, draw stats, `gl` dispose and `forceContextLoss` | `Display` | 105 |
| `frame.ts` (existing 88) | + `createFrame`, `fillFrame`, nearness smoothing | + 2 | 148 |
| `director.ts` | Title, fox and leave pose; follow; spot and focus holds; trauma; speed-line latch | `CameraDirector` | 120 |
| `scenery.ts` | **Biome scenery:** sky, sky anchor, ridges, forest + trees, backdrop, terrain, props; update order; ridge seed; `anchorSky`; dispose | `Scenery` | 120 |
| `lighting.ts` | **Biome lighting:** hemisphere, sun, point-light pool, fog, sky colours, exposure, water light, ridge light, `writeColors` | `SceneLighting`, `SUN_DIR` | 105 |
| `lightPass.ts` | Shadow fit and tree blobs, grade slew, god rays, vignette, edge and near-miss overlay, shimmer | `LightPass` | 110 |
| `fx.ts` | Fire, smoke and juice: reset, update, flame switches, speed lines, dispose | `FireFx` | 55 |
| `actorStage.ts` | `ActorsView` + `RefugeLayer`, title cast, actor input, contrast sensor, probe, screen boxes | `ActorStage` | 125 |
| `reactions.ts` | `onEvent` and `cue` → calls on parts; firebreak and meadow label state | `Reactions` | 120 |
| `inset.ts` (existing 117) | + `InsetPass`: pick, content window, draw, composite | + 1 | 182 |
| `overlay.ts` (existing 254) | + `WorldLabels`: markers, firebreak, meadow, inset frame | + 1 | 309 |
| `forest.ts` (existing 249) | + `updateUniforms()` | — | 279 |

Type-only arrows: `reactions → director, fx, actorStage, overlay`; `lighting → scenery`; `lightPass → scenery, fx, post`; `scenery, fx, actorStage → frame`. `diagnostics.ts` and `debugInfo.ts` are **unchanged**: they still receive the same `ThreeDiagSource`. Every new file is imported only from `ThreeRenderer.ts`, so it stays in the lazy Three chunk.

### 3.3 Projected totals vs decision 1

| Measure | Kickoff | Projected | Goal | Verdict |
| --- | --- | --- | --- | --- |
| `loop.ts` | 1,270 | **≈ 210** | ≤ 200 | Miss by about 10 (below) |
| `ThreeRenderer.ts` | 1,162 | **≈ 190** | ≤ 200 | Meets |
| Largest module | — | `hints.ts` 300, `overlay.ts` 309 | ≤ 400 | Meets |
| Loop side (production) | 1,270 | 1,411 (+141) | — | |
| Three side (production) | 1,162 | 1,428 (+266) | — | |
| Production growth | 17,965 | +407 (**+2.3%**) | ≤ 3% | Meets |
| + new tests (trace about 90, leak about 120) | | +620 (**+3.4%**) | ≤ 3% | Miss by about 0.4 points (K3, Q3) |

**Why `loop.ts` stays at about 210.** The UI contract is 27 `GameActions` methods, about 30 lines of one-line delegates. The lifecycle transitions are about 70 lines, and each step is just a call into an owner. Moving the transitions into a `lifecycle.ts` would make a second hub that needs every owner `loop.ts` already holds: the hub would move, not shrink. A composed `actions` object could cut about 25 lines, but it would change `main.tsx` and every controller test call site (`game.play()` → `game.actions.play()`). Not worth it.

## 4. Lifecycle and resource ownership

### 4.1 Owners and teardown

| Resource | Created by | Released by | On restart | On 3D → 2D (swap, render failure, load timeout) |
| --- | --- | --- | --- | --- |
| rAF handle | `FrameClock.start` | `FrameClock.stop` (destroy, frame error) | kept | kept |
| Window, document, media-query listeners (8) | `BrowserBindings.bind` (teardown list) | `BrowserBindings.unbind` in `destroy` | kept, never re-added | kept |
| Loading timers (show, slow) | `RendererHost.init` | `finally` in `init` | — | cleared |
| Lost and restored timers | `ViewLoss` | `ViewLoss.dispose` / `continueIn2d` | kept | cleared on accepting 2D |
| `RenderTimer` window | `debugInstall` (fills `host.timer`) | `host.finishTimer()` on restart, swap, failure, destroy | finished | finished |
| `AudioContext` (exactly 1) and mixer graph | `GameAudio.unlock` (first gesture) | `GameAudio.dispose` | **kept**; `startRun` reuses the bed and voices | kept |
| Voice pool, beds | `AudioEngine` (bounded) | `quit`, `dispose` | `startRun` resets | — |
| Haptics pattern | `EventRouter` | `stopHaptics` on pause, hidden, quit, destroy | stopped | — |
| `WebGLRenderer`, canvas, context | `boot.ts` | `Display.dispose`: `gl.dispose`, `forceContextLoss`, `canvas.remove` | kept | released before 2D starts (one canvas, ever) |
| Canvas context-loss listeners | `Display` | `Display.dispose` | kept | removed |
| Geometries, materials, textures | each part (via `buildScene`) | each part's `dispose`, in today's `destroy` order | `reset()` reuses pools: counts stable | all disposed |
| Render targets (post, inset), shadow map | `Post`, `InsetView`, sun light | `post.dispose`, `inset.dispose`, `sun.dispose` | kept | disposed |
| Contrast sensor PBOs and syncs | `ActorStage` | `ActorStage.dispose` | kept | disposed |
| Overlay DOM | `Overlay` | `overlay.dispose` | kept | removed |
| Abort listener (boot) | `bootThree` | `finally` | — | removed |

**Rule:** an owner that creates a resource has a `dispose()`/`destroy()`, and the hub calls it in a fixed order. Parts receive views from `buildScene` and take ownership of them: they dispose them.

### 4.2 How the exit test is proven

| Check | Layer | Proves |
| --- | --- | --- |
| **Trace parity** (`loop.trace.test.ts`, written in WP-0 **before** any move): a fake renderer, fake audio and fake store record calls over a seeded 30 s autopilot run, plus pause, resume, restart and quit. The hash is pinned | Vitest | Event delivery order, cue fan-out, store write order and renderer call sequence are unchanged |
| Listeners: spy on `add`/`removeEventListener` on `window`, `document` and media queries. `start`, then 20 × `restart`, then `quitToTitle`: active count constant. After `destroy`: 0 | Vitest | No listener build-up |
| Timers: fake timers. Context-loss, load and swap paths, then `destroy` → `vi.getTimerCount() === 0` | Vitest | No stray timeouts |
| Audio: fake `AudioContext`. 20 × `restart` → `counters.contexts === 1`, `nodes` equal to after run 1, `voices ≤` pool. `destroy` closes the context | Vitest | No audio node build-up |
| Renderer: fake factory. 10 × 3D↔2D swaps, including a swap while a load is in flight → every created renderer except the current one is destroyed exactly once | Vitest (extends `loop.renderer.test.ts`) | Swap and fallback dispose |
| GPU: `e2e/m6-lifecycle.spec.ts`, Low tier, fixed seed. `fastForward` 20 s, read `info().geometries/textures`; 5 × `restart` + the same fast-forward → **equal** counts | Playwright CI | No GPU resource build-up on restart |
| View swaps on the title, 3D → 2D → 3D × 3: exactly one `canvas` in `#stage`; `info().geometries` after returning to 3D equals the first load | Playwright CI | Swap tears down fully |
| Audio in the browser: `audio().contexts ≤ 1` and `nodes` stable across 5 restarts (`renderer=2d`) | Playwright CI | The real Web Audio path |

### 4.3 The per-frame order `ThreeRenderer.render` keeps

```
display.sample(frameMs) → director.update(world, mode, …) → fillFrame(frame, …)
→ inset.pick(frame) → lighting.apply(n, main) → forest.updateUniforms → fx.syncFlags
→ scenery.update(frame) → fx.update(frame) → actorStage.update(frame)
→ lightPass.update(frame) → post.render → inset.draw → actorStage.sense → labels.update → display.stats
```

That's the same order as lines 578–836. `buildScene` reproduces today's construction order exactly: rig, sky, ridges, sky anchor, tree blobs, inset view, hemisphere and sun (field initializers); then lights, forest, backdrop, terrain, trees, fire, smoke, props, actors, refuge, juice, overlay, post, sun shadow. It also reproduces the `scene.add` order and the shadow-caster traversal (it picks the *first* lit mesh, so it depends on order).

## 5. "Neither file is where you'd add a biome or a species"

| Adding… | Files after M6 (M7–M9 turn the data parts into registry entries) | Touches `loop.ts` / `ThreeRenderer.ts`? |
| --- | --- | --- |
| **A biome** (M17) | Gameplay data: `config.ts` and then the M7 biome registry. 3D scenery: `scenery.ts` (layer set), `flora/` + `forest.ts` (vegetation), `terrain/` (ground), `ridges.ts` / `backdropRows.ts` (far layers). Palette and light: `lighting.ts` reads the presentation half instead of `ART` (`config.ts`). Sound: `gameAudio.ts` scene + `audio/` ambience. 2D: `render/pixi/` | **No.** Today `applyAtmosphere` and the scenery update block live in `ThreeRenderer.ts`, which is exactly what M7 would have edited |
| **A species** (M22) | `sim/species.ts` (`SPECIES` row + `Species`), `render/three/species/<id>.ts` + `ACTOR_BUILDERS`, `look/params.ts`, `render/pixi/` actor, `audio/scene` step profile. The router and HUD already read species flags (`SPECIES[k].trample`) | **No.** Caveat: a species with a *new motion mode* (carried, swooping) still means editing `actors.ts`, which is deferred to M9 (§2.3) |

WP-J adds this table to tech.md §5.11 as the extension-point guide.

## 6. Work packages

Every WP is refactor-only and green on its own: `npm run typecheck`, `npm run test:run` (existing tests unchanged), `npm run knip`, `npm run build` (same chunk names, sizes recorded), `git diff --stat -- src/sim` empty (GOLDEN untouched), and the trace-parity test passing. Run E2E in CI with `gh workflow run ci.yml --ref game/m6 -f grep=…` after each WP and the full suite after WP-D, WP-H and WP-I. One commit per WP, never pushed without the owner.

| WP | Scope | Files | Risk | Extra proof of no behaviour change |
| --- | --- | --- | --- | --- |
| **0** | Baseline: line counts, `vite build` gzip sizes, `m495-perf` (before), the full E2E suite green in CI (K4), the **trace-parity test** | `loop.trace.test.ts` | Low | The trace test passes on untouched code |
| **A** | Loop: renderer host (load, sequence numbers, Play queue, swap, slow and forced-2D fallback, notices, `draw`, recovery, quality and view, `continueIn2d`) + `viewLoss` | `rendererHost.ts`, `viewLoss.ts`, `loop.ts`, `main.tsx` (import) | **High** (async sequencing) | The 50 tests in `loop.renderer.test.ts` unchanged; CI `m2-renderer` |
| **B** | Loop: `gameAudio` + `router` (feel, cues, events, haptics) | `gameAudio.ts`, `router.ts`, `loop.ts` | Medium (fan-out order) | Trace hash; `feedback`/`feel`/`haptics` tests; CI `m3-feel` |
| **C** | Loop: `debugInstall`, `browserBindings`, `urlOptions` (move the `parseUrlOptions` tests as they are) | 3 new, `loop.ts`, `main.tsx`, `loop.test.ts` → `urlOptions.test.ts` | Low | `debugHook.guard.test.ts`; hook still installed synchronously |
| **D** | Loop: `frameClock`, `run`, `hud`, `hintContextOf`, `SettingsSession`; final `loop.ts` | 3 new + `hints.ts`, `settings.ts`, `loop.ts` | **High** (step and frame order, `advance`) | Trace hash; `advance` tests; full CI suite |
| **E** | Three: `boot`, `display`, `sceneGraph`, `createFrame`/`fillFrame` | 3 new + `frame.ts`, `ThreeRenderer.ts` | **High** (construction and add order, context loss, abort) | `loadRenderer.test.ts`; `diagnostics.test.ts`; CI `m2-renderer`, `m45-fidelity` |
| **F** | Three: `scenery` + `lighting`; `forest.updateUniforms` | 2 new + `forest.ts`, `colorMath.ts`, `ThreeRenderer.ts` | Medium (uniform write order) | CI `m494-calm-scene`, `m495-trees`; art director by eye: calm and fire scenes × 3 tiers |
| **G** | Three: `director`, `fx`, `actorStage`, `reactions` | 4 new + `ThreeRenderer.ts` | Medium | CI `m15-camera`, `m3-feel`, `m4-followers`; `probeActors` unchanged |
| **H** | Three: `lightPass`, `InsetPass`, `WorldLabels`; final `ThreeRenderer.ts` | 1 new + `inset.ts`, `overlay.ts` | Medium | CI `m37-visual`, `m4-refuges`; `m495-perf` after vs before within ±5% p50/p95 |
| **I** | Leak contract tests (§4.2) | `loop.lifecycle.test.ts`, `e2e/m6-lifecycle.spec.ts` | Low | `npm run typecheck:e2e`; CI |
| **J** | Docs: tech.md §5.1 table, §5.2, §5.5, §5.8 (ownership table from §4.1), §5.9 (leak tests), §5.11 (extension guide from §5), §5.11.1 module map; AGENTS.md hub rule ("hubs are composition roots, about 200 lines"); roadmap row wording (K1); README with line counts | docs only | Low | — |

## 7. Risks

| Risk | Mitigation |
| --- | --- |
| **Draw order:** regrouping construction changes `Object3D.id` order and therefore how transparent objects sort at equal depth (water vs blobs, fire vs smoke vs juice, which are all batched at the origin) | `buildScene` keeps today's exact order (§4.3). Review rule: any change to `sceneGraph.ts` order is a visual change. Art director by-eye check after WP-E and WP-H |
| **Init order:** the loop constructor (audio before projection, hook last); `smoke.preheat`/`front` and `trees.onCrownFlare` wiring; `applyTier` before the first `syncSize` | Kept verbatim in `loop.ts` and `buildScene`; the trace test covers the loop |
| **Hot path:** extra per-frame allocation or indirection | No closures, object literals or arrays per frame; parts share the `Frame` and preallocated vectors. About 20 extra method calls per frame (well under 1 µs). Leave the existing `rig.follow({…})` literal as it is (refactor-only). `m495-perf` parity in WP-H |
| **WebGL context loss:** listeners move to `Display`; `lost` gates `render` and `syncGpu` | `Display.lost` is the only flag; restore runs `applyTier` and then the callback, in today's order. Existing context-loss unit and E2E tests |
| **Lazy chunks:** a loop-side module importing `render/three/*`, or a Three part importing a `game/*` *value*, would merge chunks | Type-only imports across that line. WP-E to WP-H check `vite build`: `ThreeRenderer`, `diagnostics`, `renderTiming` and Pixi chunks keep their names, and none disappears or appears |
| **Bundle:** class and module overhead | Budget **+≤ 1 kB gzip** summed over `index` + `ThreeRenderer` (proposed; M5 used 2 kB). Measured per WP |
| **Circular imports** | No module imports a hub. Part-to-part imports are type-only and run one way (§3). One-off `npx madge --circular --extensions ts,tsx src` in WP-D and WP-H (no new dependency) |
| **knip:** helpers that were exported to share between parts | Declare dependency interfaces locally; export only the one class or function per module |
| **Over-splitting:** 200 lines forces artificial seams | Accept ≈ 210 for `loop.ts` (§3.3). No module under about 30 lines except `urlOptions.ts` |

## 8. Open questions for the owner

> **Resolved 2026-12-25** (orchestrator, under the owner's delegation): all five as recommended. See [decisions.md](decisions.md), decision 6.

| # | Question | Recommendation |
| --- | --- | --- |
| Q1 | K1: may the fixed-step clock and event dispatch code move into `frameClock.ts` and `router.ts`, still constructed and ordered by `GameController`? | **Yes.** Reword the roadmap row to "owned by the controller" |
| Q2 | K2: is `actors.ts` in scope? | **Defer to M9** (content-ID rewrite); M6 only holds it at 847 lines |
| Q3 | K3: do the new leak and trace tests count toward the 3% cap? | **Report both.** Production must be ≤ 3% (projected 2.3%); total, including the exit-test tests, ≤ 4% (projected 3.4%) |
| Q4 | Accept `loop.ts` at about 210 lines rather than reshaping `GameActions` into a composed object? | **Accept.** The extra lines are the UI contract surface, not behaviour |
| Q5 | Should the debug hook install become a lazy chunk (about −1 kB gzip for players)? | **Not in M6.** It would make the hook asynchronous, which is a behaviour change for the specs and unit tests. Revisit in the M12 bundle work |
