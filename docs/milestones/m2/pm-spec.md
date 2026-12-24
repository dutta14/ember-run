# Ember Run — M2 Product Spec: 2.5D renderer (Three.js)

Sources: [`GAME_DESIGN.md`](../../GAME_DESIGN.md) §4.1–4.3, §6 and [`architecture.md`](./architecture.md) (module boundaries are its call, not this spec's). The M1.5 2D renderer ([README](../m1.5/README.md)) is the **parity floor**: every story beat it shows, the 3D view must show at least as clearly. Numbers come from the design doc, architecture or `config.ts` unless marked **[PM default]**. ACs that assume an open question are marked **(→OQn)**.

**What changes in M2:** only how the game is drawn. Sim rules, scoring, HUD, controls, announcements and screens are unchanged. The only new UI is a **Graphics quality** setting, a **2D fallback notice**, a **loading state** for the 3D chunk, and a **context-lost** status.

---

## 1. Goal

A first-time player sees the fire, the fox, the rabbits and the refuge moments as a lit, deep, filmic scene. Side by side with 2D, they prefer it and can tell what happened at the refuge without the HUD. It holds 60 fps on a mid-range phone, and any device that can't run it silently gets the 2D view instead.

**Exit test (§6), made concrete in §3.13:**
- ≥ 4 of 5 new players prefer the 3D view.
- ≥ 4 of 5 correctly describe both a banked and a failed refuge from HUD-hidden 3D footage.
- The performance budgets in §3.9 pass on the scripted benchmark.

## 2. User stories

1. As a **first-time player**, I want to see the forest burn behind me (tall flames, glowing crowns, a towering smoke column, firelight on the trees and fox), so the danger is felt before any meter says so.
2. As a **player leading rabbits**, I want to watch them hop down the bank into the stream and huddle, and later see the fire die against my burnt gap, so my backburn feels like it mattered.
3. As a **player far ahead of a refuge**, I want a live picture-in-picture of it, so I don't miss the payoff.
4. As a **player on a phone or older laptop**, I want the game to pick a smooth quality level automatically and fall back to 2D if 3D can't keep up, so it's never a slideshow.
5. As a **player who cares about look or battery**, I want to choose Auto, High, Medium or Low, and have the game remember it.
6. As a **player whose browser lacks WebGL2**, I want the game to just work in 2D with a short, calm note explaining why it looks simpler.
7. As a **player sensitive to motion or flashing**, I want reduced motion and reduced flash to work in 3D exactly as strongly as in 2D, at every quality tier.
8. As a **keyboard or screen-reader user**, I want nothing to regress: the same focus order, the same announcements, and a quality setting I can operate by keyboard.
9. As a **QA engineer**, I want `?renderer=2d|3d`, `?seed=` and `?debug=1` (with tier and draw calls shown) to reproduce any scene in either renderer.

## 3. Acceptance criteria

Tags:
- **[U]** Vitest unit test on pure logic (selection, tiers, dolly math, light clustering, shared pose helpers).
- **[C]** Solid component test.
- **[V]** Scripted visual check: Playwright plus `?debug=1` and the `window.__ember.autopilot` scenario, run in both `?renderer=3d` and `?renderer=2d` (extending `scripts/m15-shots.mjs`). Screenshots are reviewed by a human against the stated criterion.
- **[M]** Manual or DevTools check.
- **[P]** Playtest (§3.12).

The reference viewports are **1280×720 desktop** (DPR 1 and 2) and **844×390 phone landscape** (DPR 3, coarse pointer).

### 3.1 Renderer selection and fallback

1. **[U] Selection.** This is a pure function of the URL option, WebGL2 support and the session's fallback flag. The result is `'3d'` or `'2d'`.

   | `?renderer=` | WebGL2 available | Session fallback flag | Result | Notice |
   |---|---|---|---|---|
   | absent or invalid | yes | no | 3d | — |
   | absent or invalid | yes | yes | 2d | none again this session |
   | absent or invalid | no | — | 2d | `notice.fallback2d` |
   | `2d` | — | — | 2d | none (explicit choice) |
   | `3d` | yes | — | 3d (the fallback flag is ignored) | — |
   | `3d` | no | — | 2d | `notice.fallback2d` |

   Values are case-insensitive. Any other value, such as `?renderer=webgpu`, counts as absent.
2. **[U] WebGL2 probe.** The probe uses a throwaway canvas. It counts as "unavailable" when `getContext('webgl2')` returns null or throws, or when the context reports `isContextLost()` immediately. The probe canvas is never attached to the DOM, and its context is released with `WEBGL_lose_context` when available.
3. **[U/M] Init failure.** If the 3D chunk fails to load, its constructor throws, or the first frame throws, the game destroys any partial 3D state and creates the 2D renderer. It shows `notice.fallback2d`. The 3D failure goes to the console exactly once. The existing `error.webgl` screen appears only if **2D also fails**, which is today's behavior.
4. **[U/M] Load timeout.** If the 3D chunk plus init hasn't resolved within **10 s** of being requested, the game falls back to 2D as in rule 3. **[PM default]** If the 3D load completes later, its result is discarded and disposed.
5. **[U] Runtime downgrade to 2D** is only requested by the tier manager (§3.7 rule 5). It is **applied only at a run boundary**: when the player starts a run (Play, Run again or Restart) or returns to the title. It is never applied mid-run or while paused mid-run. The single exception is context loss (§3.10 rule 4). On swap:
   - the 3D renderer is fully destroyed (§3.10 rule 1);
   - 2D is created and `resetRun` is called;
   - `notice.downgraded` shows once as a toast at run start and is announced;
   - the session fallback flag is set.
6. **[U] Fallback persistence.** The fallback flag lives in memory for the session only. A reload tries 3D again. **(→OQ1)**
7. **[U] Manual quality pins the renderer.** Automatic downgrade to 2D happens only while quality is **Auto**, and never when `?renderer=3d` is set. A player who picked High on a slow device keeps it.
8. **[M] Lazy loading.**
   - Three.js and `render/three/**` are in their own chunk. Pixi and `render/pixi/**` are in theirs.
   - On a `?renderer=2d` load, DevTools Network shows **no** Three chunk request. On a 3D load, it shows no Pixi chunk request unless a fallback happens.
   - The `postprocessing` library, if used, ships in the 3D chunk or its own lazily loaded chunk.
9. **[C/M] Loading state.** The title screen is interactive before the renderer is ready, as today.
   - If Play is pressed before the renderer is ready, Play gets `aria-busy="true"` and the label `loading.renderer`. The run starts automatically as soon as the renderer is ready, or after the fallback.
   - Play keeps focus. Pressing it again while busy does nothing. Esc does nothing.
10. **[U] No sim impact.** The same seed and input sequence for 3,600 steps produces deep-equal sim snapshots whether the 3D renderer, the 2D renderer or none is attached. Renderers never write to `world`.

### 3.2 Story-beat parity with 2D (the floor)

For each beat, the **[V]** screenshot pair (3D and 2D, same seed, same autopilot step) must show the beat in 3D at least as clearly as in 2D. "Clearly" means a reviewer who doesn't know the game can name it from the 3D image alone.

| # | Beat | 3D must show |
|---|---|---|
| 1 | Calm running | Fox with a visible gait (4 legs moving) and a flowing tail of 6 spring segments. Following rabbits are in a line behind it, each with long ears and a hop squash-and-stretch. |
| 2 | Carrying an ember | A glowing ember in the fox's mouth that casts a small warm glow on its head. It disappears the frame the ember goes out. |
| 3 | Recruit | An idle rabbit (idle pose and ear twitch) joins the line within the 0.32 s breadcrumb spacing, with no teleport. |
| 4 | Shelter | Each committed rabbit leaves the line, hops **down the bank**, splashes (a ring or droplets on the water) and **huddles in the water**. Huddled rabbits bob and twitch their ears, and shiver once danger exceeds 0.5. |
| 5 | Refuge idle | A cool light column visible from ≥ 60 m away, plus the shape-coded world marker (M1 §3.6 rule 11). |
| 6 | Refuge danger | A ring on the water that warms with shared `refugeDanger`, plus a change in **brightness or shape**, not just hue. |
| 7 | Banked | A bloom, sparkles, cheer hops and a "Safe {n}" badge. The marker changes to check plus count. |
| 8 | Failed | The refuge greys out and the rabbits scatter and run off to the right or up the bank. There is no death imagery. The marker changes to the away arrow. |
| 9 | Fire wall | Additive flames that are taller than the tree crowns once canopy cells burn, a bright yellow-white core, orange body and red tips. |
| 10 | Burning crowns | The crown glows from inside, flames climb it, and it turns to charcoal with glowing cracks that cool over `FIRE_FX.CRACK_COOL_S` (14 s, about 10 s per the design doc **(→OQ6)**). |
| 11 | Ash | Ground that has burnt is visibly darker than live ground, in grayscale too. |
| 12 | Smoke column | A wind-bent column above the front, lit warm from below, visible from ≥ 80 m ahead of the front. |
| 13 | Heat shimmer | A distortion band from `SHIMMER_BEHIND` behind to `SHIMMER_AHEAD` ahead of the front (High tier only, off under reduced motion). |
| 14 | Spot fire | An ember arc from the crown to the landing point, then a landing flash (a steady glow under reduced flash) and a camera pull-back if it lands within `SPOT_DIST`. |
| 15 | Ember drifts | Glowing drift embers falling slowly, then smoldering on the ground for 9 s. |
| 16 | Next-refuge edge hint | The screen-edge glow for the next stream ahead is still present. It may be DOM-based. |
| 17 | Run over | The fox leaps away and fades, with no collapse (M1 §3.5 rule 7). |
| 18 | Soak | The fox shows a wet or splash cue for the duration of `soakT`. |

### 3.3 Visual acceptance (what a first-time viewer must be able to tell)

1. **[V] Readable fox.** In calm running at 1280×720, the fox's on-screen height is **≥ 46 px** (parity). At 844×390 it is **≥ 30 px**, up from 2D's ~25 px (a carried weakness). Measure from the debug bounding box of the actor's projected bounds.
2. **[V] Readable rabbits.** At 1280×720 calm, a rabbit is ≥ 26 px tall with **both ears separately visible**. In the inset, a huddled rabbit is ≥ 18 px tall, up from 2D's ~14 px.
3. **[V] Firelight.**
   - With the front within 20 m, the fire-facing side of nearby trunks, the ground and the fox is visibly warmer and brighter than the same objects in calm running. Reviewers compare a crop pair.
   - In calm running more than 60 m ahead, no fire light reaches the fox.
4. **[V] Depth.**
   - At least 3 distinct backdrop depth bands (forest rows and ridges) are visible and fade into fog.
   - During a 5 s run they move at visibly different speeds (perspective parallax).
   - Foreground props pass in front of the fox occasionally. They never cover the fox for more than **0.3 s** at a time and never cover a refuge marker. **[PM default]**
5. **[V] Fire is big from the start.** In the first 3 s of a run, with only grass burning, a smoke column and a glow band are visible at the left of the frame. This fixes the carried weakness "fire is small at run start". **[PM default]**
6. **[V] Atmosphere follows nearness.** As fire nearness goes 0 → 1:
   - fog density rises and fog takes on the smoke color;
   - the sky and sun follow the §4.3 color journey (teal → amber → red);
   - the vignette strengthens.
   
   These are driven by the same shared `atmosphere(nearness)` as 2D, so the two renderers' nearness tint matches in direction and timing.
7. **[V] Water.** Streams read as water: a flat surface that differs from the ground in both brightness and texture, and that reflects fire glow when the front is within 30 m.
8. **[V] Safe vs danger without color.** A grayscale render of the danger, banked and failed beats still lets a reviewer tell the three apart by shape and brightness (§3.10 of the design doc).
9. **[V] No visual bugs.** None of these appear at any [V] checkpoint:
   - z-fighting on the terrain or water;
   - visible terrain chunk seams or pop-in inside the frame;
   - trees floating above or sunk below the ground by more than 0.2 m;
   - actors clipping into the ground by more than 0.1 m;
   - an unlit black frame;
   - a missing sky.

### 3.4 Camera

1. **[U] Dolly equivalence.** For any framing `zoom`, the 3D camera distance is chosen so that the world width visible **at the gameplay plane z = 0** equals the 2D visible width `viewW / (BASE_PX_PER_M × uiScale × zoom)`, within ±2%. The fox's screen-x anchor matches the 2D anchor within ±2% of viewport width.
2. **[U] Shared framing.** 3D uses `render/shared/framing.ts` (`targetFraming`, `smoothDamp`, and the inset helpers) unmodified in behavior. The pull-back triggers are the same as 2D:
   - fire front within `FIRE_FRAME_DIST` (45 m), fully framed by 33 m, with `FIRE_MARGIN` kept;
   - a spot fire within `SPOT_DIST`, held `SPOT_HOLD_S`;
   - shelter, held `SHELTER_HOLD_S`;
   - zoom never below `ZOOM_MIN`.
3. **[U] Fixed lens.** FOV is 30° ±2 and pitch is −8° ±1. FOV never animates. Zoom is a dolly only. **[PM default]**
4. **[M] Smoothness.**
   - No camera popping: zoom and anchor are critically damped with `SMOOTH_S` (0.7 s), or `SMOOTH_S_REDUCED` (1.1 s) under reduced motion.
   - The camera never cuts away from the fox (D2).
   - The render is interpolated with `alpha`, with no jitter at 60, 120 or 144 Hz.
5. **[M] Fire edge.** The M1 §3.2 rule 10 promise still holds: the fire front is always on screen as flames or smoke, or indicated by the HUD fire-gap edge indicator.
6. **[M] Shake.** Camera shake (trauma) is **0 under reduced motion** in every tier.
7. **[V] Sky headroom.** When pulled back to wide framing, the smoke column has sky above it. The ground line moves from `BASELINE_CALM` toward `BASELINE_WIDE`, matching 2D.

### 3.5 Refuge picture-in-picture (inset)

1. **[U]** Inset visibility, refuge choice and rect come from the shared `pickInsetRefuge`, `insetCandidates` and `insetRect`, with the same `INSET` constants as 2D:
   - bottom left;
   - width 30% of the viewport, clamped to 168–400 px, 16:9;
   - shifted right by `TOUCH_CLEAR` when touch controls show;
   - hidden when the viewport is under 300 px tall;
   - lingers 2.5 s after resolving, with a 0.25 s fade (an instant hide under reduced motion).
2. **[V]** The inset is a live second camera on the refuge, framing `VIEW_BEHIND` 17 m and `VIEW_AHEAD` 5 m. In sequence it shows the huddle, then the fire reaching the burnt gap, then the banked or failed payoff (§3.2 beats 4, 6–8).
3. **[M] Inset rendering rules.**
   - The inset has no post-processing.
   - Its particles are scaled by `FIRE_FX.INSET_SCALE`.
   - Its draw calls count toward the 150 budget.
   - Its border and label are not affected by bloom.
4. **[C/M]** The inset label uses the existing `inset.*` copy keys and stays out of the accessibility tree exactly as today. Its events are already announced by the announcer.
5. **[M]** The inset never overlaps the touch Brake button, the HUD meters or the fox (`FOX_CLEAR`).

### 3.6 Settings: Graphics quality

1. **[C] Control.**
   - The Settings panel (from Title and Pause) gains a **Graphics quality** group below the two existing toggles.
   - It is a native radio group (`fieldset` and `legend`) with four options: **Auto**, **High**, **Medium** and **Low**, in that order.
   - Each option has a visible label and a short description.
   - It is fully keyboard operable: Tab into the group, arrow keys between options. It has visible focus with contrast ≥ 3:1.
2. **[C] Auto shows the live tier.** While Auto is selected and the 3D renderer is active, the Auto label reads `settings.quality.autoNow` (for example "Auto (now Medium)").
3. **[C] Persistence.**
   - The choice is saved in `emberrun.settings` as `quality: 'auto' | 'high' | 'medium' | 'low'`, keeping `v: 1`. The field is additive.
   - A missing, invalid or unknown value loads `'auto'`.
   - Existing fields merge field by field as in M1 §3.10 rule 3.
   - If storage is unavailable, the choice lives in memory.
4. **[U/M] Applies immediately,** including from Pause mid-run, without a restart or reload.
   - The tier change completes within 1 frame of the setting change, plus any one-time shader compile.
   - Any compile happens while paused, or is hidden behind a frame that holds the previous image. There is never a black frame.
5. **[C] Under 2D.** When the active renderer is 2D for any reason:
   - the quality group is still visible and focusable but `disabled`;
   - it shows `settings.quality.unavailable` as its description;
   - the stored value is untouched.

### 3.7 Quality tiers

1. **[U] Tier contents.** These budgets are hard caps per frame, including the inset.

   | | High | Medium | Low |
   |---|---|---|---|
   | Bloom | on | on (lower strength) **[PM default]** | off |
   | Heat shimmer | on | off | off |
   | Vignette | post pass | post pass | baked into fog and sky, no pass **[PM default]** |
   | Point lights (fixed pool) | 6 | 4 | 2 |
   | GPU particles (flames, sparks, smoke) | ≤ 1,500 | ≤ 1,500 | ≤ 750 |
   | Pixel ratio cap | 2 desktop / 1.5 coarse pointer | 1.5 / 1.25 **[PM default]** | 1 / 1 **[PM default]** |
   | Foreground props, backdrop rows | all | all | the farthest backdrop row is dropped **[PM default]** |

2. **[U] Starting tier under Auto:** **High** on fine-pointer devices and **Medium** on coarse-pointer devices. **[PM default]** The tier is re-evaluated only by the monitor in rule 3.
3. **[U] Frame-time monitor.**
   - It uses a rolling **2 s** average of frame time.
   - It counts only frames where the run is in `play` mode and the tab is visible.
   - It ignores the first **2 s** after a run start, resize, tier change, tab return or resume. This covers warm-up and shader compiles.
4. **[U] Auto downgrade.**
   - If the average is above **20 ms**, the tier drops one step: High → Medium → Low.
   - After a drop, the monitor waits at least 2 s (rule 3) before it can drop again.
   - A tier drop may happen mid-run, because it doesn't change the scene's content, only its effects.
5. **[U] Fallback request.** If Auto is at **Low** and the average stays above **24 ms** for **5 s** in a row, the 3D renderer requests a 2D fallback. The request is applied at the next run boundary (§3.1 rule 5).
6. **[U] No auto-upgrade** within a session. **(→OQ2)** A new session starts again from rule 2.
7. **[U] Light pool is fixed.**
   - The light count never changes at runtime within a tier. Unused lights have intensity 0, so there's no shader recompile from fires starting or stopping.
   - Lights go to the strongest burning clusters, grouped in 4 m bins, and each frame picks the top N by intensity.
   - A light's position is smoothed so it doesn't jump between clusters in one frame.
8. **[U] Precedence.** Reduced motion and reduced flash (§3.8) apply **on top of** every tier and can only remove effects, never add them.

### 3.8 Reduced motion and reduced flash in 3D

1. **[M] Reduced motion (every tier).**
   - Camera shake is 0, and camera smoothing uses `SMOOTH_S_REDUCED`.
   - Particle caps are halved again from the tier cap.
   - Heat shimmer is off.
   - Foreground props (z > 0) are hidden. This is the 3D equivalent of M1's "parallax ≤ 0.3" rule.
   - Smoke drift and flame-card scroll speed are ≤ 50%.
   - Inset fades are instant.
2. **[M] Reduced flash (every tier).**
   - Light intensity flicker is 0.
   - Flame-card brightness doesn't oscillate above 3 Hz.
   - The banked bloom ramps up over ≥ 300 ms and holds, with no pulse.
   - The spot-fire landing flash is replaced by a steady glow fade-in.
   - Bloom strength is capped at 50% of the tier value.
   - No full-frame luminance swing above 3 Hz anywhere. Check this in a 10 s capture with spot fires and a bank, frame by frame: mean luminance must not alternate direction more than 3 times per second by more than 10%.
3. **[U/M]** Toggling either setting mid-run applies on the next rendered frame without a reload.

### 3.9 Performance budgets

1. **[M] Frame rate.**
   - On a mid desktop (integrated GPU, 2020 or later) at 1280×720 and 1920×1080, High tier: median ≥ 59 fps, and 1% low ≥ 45 fps over a 3-minute scripted autopilot run.
   - On a mid-range phone (Pixel 6 / iPhone 12 class) under Auto: median ≥ 58 fps and 1% low ≥ 45 fps. If no device is available, the proxy is Playwright with 4× CPU throttle under Auto: the tier settles within 15 s, then 1% low ≥ 45 fps for the remaining time. **(→OQ3)**
2. **[M] Draw calls** ≤ 150 per frame (main plus inset plus post), read from `renderer.info.render.calls` in the debug overlay. This holds at the worst [V] checkpoint, which is a crown fire with the inset visible.
3. **[M] Dynamic lights** ≤ 6 point lights, plus 1 hemisphere light and 1 directional sun light.
4. **[M] Particles** ≤ 1,500 alive (tier caps in §3.7), all GPU-instanced and pooled.
5. **[M] No hot-path allocations.** A 3-minute DevTools performance recording shows no GC sawtooth attributable to the render loop. Per-frame code makes no new `Vector3`, `Matrix4`, `Color` or arrays.
6. **[M] Bundle.**
   - The 3D chunk, which is Three.js plus `render/three` plus post-processing, is ≤ **350 KB gzip**.
   - The initial entry JS, before either renderer chunk, is ≤ M1's 400 KB gzip and doesn't grow by more than 5 KB from M1.5. **[PM default]**
   - The 2D path's total JS is no larger than M1.5's.
7. **[M] Load.** Time to Play-interactive is still ≤ 3 s on Fast 4G (title doesn't wait for the renderer). Time to first 3D frame is ≤ 5 s on Fast 4G with a cold cache. **[PM default]**
8. **[M] Debug overlay** (`?debug=1`) adds: renderer kind, tier (and whether it's auto), fps, frame time, draw calls, active lights and alive particles.

### 3.10 Resource lifecycle and context loss

1. **[M] Destroy is complete.** After `destroy()`:
   - the canvas is removed;
   - every geometry, material, texture and render target is disposed;
   - every DOM and `matchMedia` listener is removed;
   - the WebGL context is released.
   
   Exactly one game canvas exists in the stage host at all times, including after a 3D → 2D swap.
2. **[M] No growth over runs.** Do 20 consecutive restarts (Run again, or Restart from Pause) in one session with a fixed seed, recording at the title or run-start of each run:
   - `renderer.info.memory.geometries` and `.textures` return to the run-1 value ±2;
   - the JS heap after a forced GC is within +10% of run 1;
   - there's no new canvas or WebGL context.
3. **[M] Long run.** A 10-minute autopilot run has GPU memory (`info.memory`) bounded. Terrain and backdrop chunks are recycled and never grow with distance.
4. **[M] Context loss** (`webglcontextlost`, or forced via `WEBGL_lose_context.loseContext()`):
   - **During play:** the renderer calls `preventDefault()`. The game **auto-pauses** through the existing pause path, the sim freezes, and the Pause screen shows `notice.contextLost` as a status line.
   - **Restored** within **3 s**: the renderer rebuilds all GPU resources from the current `world`, the status line clears, and the player resumes normally. Nothing in the run is lost.
   - **Not restored** within 3 s, or the rebuild throws: the game swaps to 2D **while paused, keeping the same run and world**. This is the only mid-run swap allowed. The status line becomes `notice.contextFallback`, and the session fallback flag is set. **(→OQ4)**
   - **On title or run-over:** the same recovery happens, without pausing.
   - A second context loss in the same session goes straight to 2D.
5. **[M] Tab hidden or restored** never leaks or duplicates resources, and doesn't trigger a tier change (§3.7 rule 3).

### 3.11 Resize, orientation, DPR

1. **[M] Resize mid-run** never pauses, resets or changes the sim (M1 §3.9 rule 9). Within the same frame, the camera aspect, renderer size, composer targets and inset rect all update. There's no stretched or letterboxed frame for more than 1 frame.
2. **[M]** Phone orientation change: the portrait rotate overlay and pause behave exactly as in M1. Returning to landscape renders correctly before the player resumes.
3. **[M] DPR change**, for example dragging the window to another monitor or browser zoom, takes effect within 1 s, subject to the tier cap.
4. **[M]** The layouts at 320×568 landscape-equivalent, 844×390 and 1920×1080 have no HUD or inset overlap (M1 §3.9 rule 9).

### 3.12 Accessibility (no regressions)

1. **[M]** The 3D canvas has `aria-hidden="true"` and is not focusable, matching the 2D canvas. No new element in the stage is focusable.
2. **[C]** The announcer's events, wording, throttling and merging are unchanged. The only new announced strings are `notice.fallback2d`, `notice.downgraded`, `notice.contextLost` and `notice.contextFallback`. Each is announced once per occurrence, through the existing polite region.
3. **[C]** The focus order on Title, Pause, Settings and Run-over is unchanged, except that the new quality group sits after Reduced flash and before Back.
4. **[M]** The HUD keeps contrast ≥ 4.5:1 against its plates. Bloom and post-processing apply only to the canvas, never to DOM.
5. **[M]** The shape-coded refuge markers and the "never colour alone" rules (M1 §3.11 rule 7) hold in 3D.
6. **[M]** At 200% zoom, Settings, including the quality group, stays usable and scrolls.

### 3.13 Exit test protocol (§6)

1. **[P] Recruits.** 5 people who haven't played Ember Run before (no M1 or M1.5 testers). At least 2 of them play on a phone.
2. **[P] Part A, preference** (about 12 min):
   - Each person plays both renderers with the same fixed seed (`?seed=` chosen so that the first stream is reached in auto-run), 2 runs each.
   - Order is counterbalanced: players 1, 3 and 5 start with 3D; players 2 and 4 start with 2D.
   - The URLs are `?renderer=3d` and `?renderer=2d`, labelled only "A" and "B".
   - No coaching beyond "this is a game about a fox and a wildfire".
   - Then ask: "Which version would you rather keep playing, and why?"
   - **Pass:** ≥ 4 of 5 choose 3D.
3. **[P] Part B, comprehension:**
   - Show two 20 s 3D clips recorded by the scripted autopilot with the HUD hidden by injected CSS in the script only (no product change): one **banked**, one **failed**.
   - Ask after each: "What happened to the rabbits?"
   - **Pass:** ≥ 4 of 5 describe both correctly. A correct answer mentions **the rabbits went into the water** plus **they were safe once the fire passed or stopped** (banked) or **it got too hot and they ran off** (failed).
   - Also record whether they mention the burnt gap. This is tracked, not gating.
4. **[P] Part C, performance.** §3.9 rule 1 passes on the benchmark, and no player's session shows fps below 45 for more than 2 s in a row in the `?debug=1` log.
5. **[P] Fail handling.**
   - If Part A fails, collect the "why" answers and iterate on the art.
   - If Part B fails on 3D but passes on 2D, it is a **blocking parity bug**.
   - M3 doesn't start until all three parts pass.

## 4. Content spec (new strings only, in `src/copy.ts`; the Copywriter finalizes)

Voice: calm, matter-of-fact, never blames the device or the player. Don't use technical jargon (WebGL, GPU, context) in player-facing copy.

| ID | Where | Placeholder | Limit |
|---|---|---|---|
| settings.quality | Settings, fieldset legend | Graphics quality | 24 |
| settings.quality.desc | Under the legend | Auto picks the smoothest look your device can handle. | 120 |
| settings.quality.auto | Radio label | Auto | 12 |
| settings.quality.autoNow | Auto radio label while 3D is active | Auto (now {tier}) | 24 |
| settings.quality.high / .medium / .low | Radio labels; also `{tier}` above | High / Medium / Low | 12 |
| settings.quality.high.desc | Radio description | Glow, heat shimmer and full firelight. | 60 |
| settings.quality.medium.desc | Radio description | Glow and firelight, no heat shimmer. | 60 |
| settings.quality.low.desc | Radio description | Simplest effects. Smoothest on older devices. | 60 |
| settings.quality.unavailable | Group description when 2D is active (replaces .desc) | Quality applies to the 3D view. This device is using the 2D view. | 120 |
| notice.fallback2d | Title footer (with the storage warning area), shown once per session; announced | Using the simpler 2D view on this device. | 60 |
| notice.downgraded | Toast at run start after a performance fallback; announced | Switched to the 2D view to keep play smooth. | 60 |
| notice.contextLost | Pause screen status line; announced | The view paused. Restoring it… | 40 |
| notice.contextFallback | Pause screen status line, replaces the line above; announced | Switched to the 2D view. Resume when ready. | 60 |
| loading.renderer | Play button label while busy | Loading the forest… | 16 |

Debug overlay text is not player-facing and stays out of `copy.ts`.

## 5. Edge cases

| # | Situation | Required behavior |
|---|---|---|
| 1 | `?renderer=3d` on a browser with no WebGL2 | 2D plus `notice.fallback2d`. No error screen. |
| 2 | `?renderer=2D`, `?renderer=`, `?renderer=foo` | Case-insensitive match. Empty or unknown values count as absent (3D default). |
| 3 | WebGL2 present, but it's a software rasterizer (SwiftShader) | Treated as available. The tier monitor drops to Low and requests 2D by run 2. No special detection in M2. **(→OQ5)** |
| 4 | The 3D chunk 404s or the network drops mid-download | Fallback to 2D within 10 s, `notice.fallback2d`, and a console error once. |
| 5 | Play pressed, then Esc, before the renderer is ready | Esc is ignored. The run starts when ready. |
| 6 | Play pressed twice while loading | The second press is a no-op. Exactly one run starts. |
| 7 | Fallback requested mid-run, then the player quits to the title | The swap happens on reaching the title. The next run is 2D. |
| 8 | Fallback requested, then the player switches quality to High in Pause | The request is cancelled (rule 7: manual pins 3D) and the tier is set to High immediately. |
| 9 | Player picks Low manually and it's still slow | Stays 3D Low. No auto 2D. The `?debug=1` overlay shows the measured frame time. |
| 10 | A tier drop triggered by a one-off GC or a tab-switch spike | Prevented by the 2 s average and the 2 s grace period after resume or tab return. |
| 11 | Window backgrounded on a 120 Hz display, then returned | No tier change from the hidden period. Interpolation is unchanged. |
| 12 | Context lost while paused | Recovery runs in the background. The status line shows. Resume is enabled once a renderer exists (restored 3D or the 2D fallback). |
| 13 | Context lost during the run-over lockout | Recover or fall back silently. The run-over screen and lockout are unaffected. |
| 14 | Context restored after the 3 s fallback already happened | Ignored. 2D stays for the session. |
| 15 | Two refuges resolve at once, with the inset showing one | Same shared `pickInsetRefuge` choice as 2D. Both on-screen payoffs render. |
| 16 | Refuge on screen and resolving while pulled back | No inset (inset only for off-screen refuges). The payoff renders in the main view. |
| 17 | 6 rabbits huddled in one 5 m stream | All 6 are visible and not fully overlapping. They spread along z within the water's depth. **[PM default]** |
| 18 | A rabbit scatters from a failed refuge while the inset is visible | The run-off is visible in the inset until it leaves the inset frame. No death imagery. |
| 19 | Fox walks back into ash or burnt ground | Ash ground, charcoal trees and cooling cracks render correctly behind the front. There's no re-greening. |
| 20 | Very long run (5 km and up) | Terrain and backdrop chunks recycle. No precision jitter: the scene origin is rebased once x exceeds 2,000 m **[PM default]**, invisibly. |
| 21 | Viewport under 300 px tall | Inset hidden (shared rule). The 3D main view still renders. |
| 22 | Ultra-wide 3440×1440 or tall desktop window | Dolly equivalence (§3.4 rule 1) keeps the 2D visible width. Pitch and FOV stay fixed. No stretched backdrop and no sky gap. |
| 23 | Browser zoom changes DPR mid-run | Re-render at the capped DPR within 1 s. No sim effect. |
| 24 | Reduced motion follows the OS, and the OS setting changes mid-run | Applies on the next frame (existing `matchMedia` listener). |
| 25 | Storage unavailable | The quality choice is in memory only. The existing storage warning shows, plus the fallback notice if relevant. Both fit in the footer. |
| 26 | Old `emberrun.settings` without a `quality` field | Loads `'auto'`. Other fields are kept. |
| 27 | `quality: 'ultra'` or a number in storage | Loads `'auto'`. The bad value is overwritten on the next save. |
| 28 | 20 restarts within 30 s (rapid Run again) | No leaks (§3.10 rule 2). No more than one renderer at a time. |
| 29 | A GPU driver crash forces repeated context loss | The second loss goes straight to 2D (§3.10 rule 4). No loop of retries. |
| 30 | `?renderer=2d` together with a stored quality choice | Quality group disabled with `.unavailable`. The stored value is unchanged. |

## 6. Out of scope (M2)

| Item | Why |
|---|---|
| Any sim, scoring, control or HUD behavior change | M2 is a renderer swap. Mixing in gameplay changes would invalidate the side-by-side exit test. |
| A player-facing "2D / 3D" choice in Settings | Quality tiers plus auto-fallback cover the need, and a mode switch doubles the QA matrix. `?renderer=` covers QA. Revisit in M30 (ship). |
| glTF or authored models, skeletal animation | The design calls for code-built low-poly actors first. Models can replace them later behind the same actor API. |
| Smoke that limits visibility, day/night, weather, extra biomes | Gameplay-affecting atmosphere is M4 and the world expansion (M17–M20). M2 smoke is visual only. |
| Audio | M3. |
| WebGPU renderer | WebGL2 has the reach. WebGPU adds risk with no exit-test benefit. |
| Auto-upgrading quality tiers mid-session | Upgrade/downgrade flapping is worse than staying a tier low. Revisit with field data (OQ2). |
| Persisting the auto-fallback across sessions | It risks pinning a device to 2D forever after one bad session (OQ1). |
| Shadow maps | They cost draw calls and fill rate beyond the budget. Firelight and the fixed light pool give enough depth. |
| Detecting slow GPUs via renderer strings or benchmarks | Brittle. Frame-time measurement is the source of truth (OQ5). |
| Screen-reader access to the scene contents | Unchanged from M1. Events are announced, and the canvas stays decorative. |
| Analytics on renderer and tier choice | There's no telemetry backend. `?debug=1` logs are enough for the playtest. |

## 7. Open questions (each has a recommended default; engineering proceeds with it)

1. **OQ1 — Should the performance fallback persist across sessions?**
   - **Recommended:** no, it's session-only.
   - **Trade-off:** a genuinely slow device pays one slow run per session before dropping to 2D. If playtests show that's painful, persist a `fallbackUntil` timestamp for 7 days.
2. **OQ2 — Should Auto ever upgrade a tier?**
   - **Recommended:** not in M2.
   - **Trade-off:** a device that dropped tiers during a GC storm stays lower for the session. The 2 s average and grace windows make that rare.
3. **OQ3 — Is the mid-range phone target verified on a real device or a proxy?**
   - **Recommended:** at least 1 real device (Pixel 6 or iPhone 12 class) for the exit test, with the 4× CPU throttle Playwright proxy as the CI-style gate.
   - CPU throttling doesn't model GPU fill rate, so the proxy alone can't prove the "60 fps on a phone" claim.
4. **OQ4 — Is a mid-run swap allowed on context loss?** The architecture says swaps happen only at run boundaries.
   - **Recommended:** yes, as the single exception, done while paused with the world preserved. Otherwise the player has no picture and loses the run.
5. **OQ5 — Should software WebGL (SwiftShader, llvmpipe) be detected and sent straight to 2D?**
   - **Recommended:** no special case. The frame-time monitor handles it within one run.
   - Add `UNMASKED_RENDERER_WEBGL` sniffing only if playtests show the first run is unplayable.
6. **OQ6 — How long do cracks take to cool?** The design says about 10 s; `FIRE_FX.CRACK_COOL_S` is 14 s.
   - **Recommended:** both renderers read `CRACK_COOL_S` and keep 14 s for parity. Update the design doc's "about 10 s" in a later doc pass.
7. **OQ7 — Bloom on Medium?** The design lists only "no shimmer, 4 lights" for Medium.
   - **Recommended:** keep bloom at reduced strength. It's the main contributor to "fire looks hot", and it's cheap at a 1.5 pixel ratio cap.
8. **OQ8 — Where does the next-refuge edge glow live in 3D?**
   - **Recommended:** a screen-space sprite drawn by the 3D renderer, so it stays out of the accessibility tree and the UI layer doesn't change. A DOM version is acceptable if the engineer prefers it, as long as it is `aria-hidden`.

## E2E coverage

Added by QA for M3.5 (see [m3.5/qa-report.md](../m3.5/qa-report.md)). Run with `npm run e2e`. [E2E] marks criteria with an asserting Playwright test; the others stay covered by unit tests (`npx vitest run`), the scripts in `scripts/` or the manual/playtest protocol.

| Criterion | Tag | Test (file › name) |
|---|---|---|
| §3.1.1 Selection: 3D by default | [E2E] | `e2e/m2-renderer.spec.ts` › a fresh session loads the 3D renderer by default |
| §3.1 Fallback: no WebGL2 → 2D, notice, 3D disabled | [E2E] | `e2e/m2-renderer.spec.ts` › without WebGL2 the game falls back to 2D, says so at run start, disables 3D in Settings and still plays |
| §3.1 Fallback: 3D chunk fails to load | [E2E] | `e2e/m2-renderer.spec.ts` › when the 3D chunk fails to load the game falls back to 2D with one warning |
| §3.1 Fallback: first 3D frame throws | [E2E] | `e2e/m2-renderer.spec.ts` › when the first 3D frame throws the game falls back to 2D with one warning and no error screen |
| §3.1.1 `?renderer=2d` | [E2E] | `e2e/m2-renderer.spec.ts` › ?renderer=2d starts the 2D view without loading Three, and it plays |
| §3.6.3 Persistence; §3.6.4 applies immediately | [E2E] | `e2e/m2-renderer.spec.ts` › switching the graphics tier from Pause applies immediately and is saved |
| §3.10.2 No growth over 20 restarts | [E2E] | `e2e/m2-renderer.spec.ts` › 20 restarts keep geometry, texture, canvas and audio counts flat |
| §3.10.4 Context loss | [E2E] | `e2e/m2-renderer.spec.ts` › a lost WebGL context auto-pauses and restores; a second loss offers 2D and the run continues there |
| §3.3 Visual: shrubs stable (blinking regression) | [E2E] | `e2e/m2-renderer.spec.ts` › shrubs keep their places from frame to frame while the view scrolls (no blinking) |
| §3.4 Camera; §3.5 Inset | [E2E] | `e2e/m15-camera.spec.ts` › see the M1.5 rows (shared framing) |
| §3.3 [V] visual acceptance, §3.9 performance, §3.11 orientation, §3.13 playtest | manual / scripts | Not E2E: perceptual and fps budgets; see scripts/m2-qa.mjs and the playtest protocol |
