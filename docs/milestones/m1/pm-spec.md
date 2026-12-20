# Ember Run — M1 Product Spec ("fun gate")

Source of truth: `ember-run-design.md` and `ember-run-architecture.md`. All numbers below come from the architecture or `config.ts` unless marked **[PM default]**. Where the architecture is broken or ambiguous, the fix is listed under §7 and the AC assumes the recommended answer. These are marked **(→OQn)**.

---

## 1. Goal

A first-time player understands and enjoys one loop within three runs: outrun the fire, recruit a rabbit, backburn just upwind of a stream, shelter the rabbit there, and see it banked when the fire passes. If that loop isn't fun, we iterate on M1 before building anything else.

**Fun-gate exit criteria (playtest, 5 people new to the game, no verbal coaching):**
- At least 4 of 5 bank a rabbit in a backburn-protected refuge within their first 3 runs.
- At least 3 of 5 start a 4th run on their own.
- At least 4 of 5 can explain in one sentence why the backburn mattered.

## 2. User stories

1. As a **new player**, I want to start running within one click or tap and learn the controls from in-context hints, so I'm playing before I'm reading.
2. As a **player**, I want the fox to feel fast and weighty (momentum, a long leap when I hold jump, a dash burst), so running is satisfying even without the strategy layer.
3. As a **player**, I want to see and feel the fire behind me (glow, warmer palette, heat meter), so I know how much margin I have.
4. As a **player**, I want to grab an ember from the flames and drop it to burn a gap on purpose, so I can shape the fire instead of only fleeing it.
5. As a **player**, I want rabbits to follow me in a line and shelter in a stream, so I have something to protect.
6. As a **player**, I want to learn later whether my sheltered rabbits made it, with a clear reason, so my backburn decision pays off or teaches me something.
7. As a **returning player**, I want my best score and completed objectives remembered, so each run moves me forward.
8. As a **mobile player**, I want touch controls that don't cover the action and don't trigger browser gestures, so I can play one-handed in landscape.
9. As a **keyboard-only player**, I want every menu and setting reachable and operable by keyboard with visible focus.
10. As a **player sensitive to motion or flashing**, I want reduced-motion and reduced-flash modes, with reduced motion defaulting to my OS setting.
11. As a **screen-reader user**, I want menus, scores and key game events announced, so I can navigate the game and follow results. Real-time play itself is not expected to be screen-reader-operable in M1.

## 3. Acceptance criteria

Tags used below:
- **[U]** Vitest unit test on `sim/` or `game/`.
- **[C]** Solid component test.
- **[M]** Manual or browser check.
- **[P]** Playtest or tuning target. These are checked by sim tests with fixed seeds where possible.

### 3.1 Controls

1. **[U] Keyboard mapping:**
   - Right push: hold `→` or `D`.
   - Brake / walk back: hold `←` or `A`.
   - Jump: `Space`, `↑` or `W`. Hold for a long leap.
   - Dash: `Shift`.
   - Ember (pick up or drop): `E`.
   - Pause: `Esc` or `P`.
2. **[U] Edge-triggered presses.** `jumpPressed`, `dashPressed` and `emberPressed` are true for exactly one sim step per physical press. OS key-repeat events (`event.repeat`) are ignored.
3. **[U]** Holding Left and Right together counts as neither. The fox auto-runs. **[PM default]**
4. **[U]** When the window blurs or the page becomes hidden, all held inputs clear. Edge presses made while paused are discarded and never queued into the next step.
5. **[M] Touch layout** shows when `(pointer: coarse)` matches or after the first `touchstart` in the session. Once shown, it stays for the session. All touch targets are at least 48×48 CSS px and respect `env(safe-area-inset-*)`.
   - Jump: tap or hold anywhere in the play area that isn't a button. Jump fires on `pointerdown`.
   - Dash and Ember: buttons at bottom right.
   - Brake: hold button at bottom left.
   - Pause: button at top right.
6. **[M] Mouse:** primary button down or up on the play area works as jump (pressed and held). The HUD buttons above also work with a mouse.
7. **[M] Multi-touch:** holding Brake while tapping Jump works. Touch, mouse and keyboard inputs are OR-ed and can be used in the same step.
8. **[M] No browser gestures on the game surface:** no double-tap zoom, long-press menu, text selection or pull-to-refresh. Use `touch-action: none` and `user-select: none`.
9. **[U] Jump feel:** coyote time of 0.10 s after leaving ground and a jump buffer of 0.10 s before landing. **(→OQ4)**

### 3.2 Fox movement

1. **[U]** The run starts with the fox at x = 20 m, grounded, stamina 1, heat 0. The run begins immediately when the player presses Play.
2. **[U] Auto-run** accelerates toward 7.5 m/s at 10 m/s².
   - Slope changes the target speed: up to −35% at maximum uphill, up to +30% at maximum downhill.
   - Holding Right adds 2 m/s to the target.
3. **[U]** Holding Left brakes toward 0, then walks back down to −3 m/s. Releasing it returns to auto-run.
4. **[U]** The fox can't go below x = 0. **[PM default]**
5. **[U] Jump:**
   - A press while grounded (or within coyote time) sets vy = 9 m/s.
   - Holding jump for up to 0.25 s reduces gravity to 40%. Base gravity is 30 m/s².
   - The fox lands on `terrain.heightAt(x)`.
   - A tap jump clears one burning column. A full-speed held jump clears a 6 m stream.
6. **[U] Dash:**
   - Works on the ground or in the air when stamina ≥ 0.3: vx += 6 for 0.35 s and stamina −0.3.
   - When stamina < 0.3, nothing happens and the stamina meter shows a "too low" pulse (§3.11).
7. **[U] Stamina** regenerates at 0.15/s. Under high smoke exposure, regen drops to ×0.3.
8. **[U] Water:** walking into a water column doesn't change speed. **[PM default]**
9. **[U] Distance** = `max(fox.x) − 20`, floored to whole meters. Walking back never lowers it.
10. **[M] Camera:**
    - The fox sits about 35% from the left edge.
    - The left edge always shows the fire front, either as visible flames or as the edge glow when the front is off-screen.
    - Render is interpolated, with no jitter at 60, 120 or 144 Hz.

### 3.3 Fire

1. **[U] Fire grid:** three layers per 1 m column.
   - States: unburned, burning, burnt.
   - Ignition threshold: `ignitionHeat × (1 + 2 × moisture)`.
   - Burning cells consume fuel and turn burnt when fuel reaches 0.
2. **[U] Starting fire:** columns −20 to −5 are burning in all layers.
3. **[U]** A gap of 3 or more fuel-less or burnt columns stops ground spread.
4. **[U]** Water columns never ignite and absorb heat.
5. **[U] Wind bias:** with wind > 0, fire reaches a column 10 m downwind sooner than one 10 m upwind (same fuel).
6. **[U] Uphill spread** is faster than flat (same fuel and wind).
7. **[U] Crown spotting:**
   - Burning canopy can ignite ground 15–45 m downwind using the runtime RNG.
   - Spots never land in water.
   - Same seed gives identical spot positions.
8. **[U] Wind** starts at 2.5 m/s, rises 0.5 m/s per 500 m of distance, and is capped at 6. Moisture falls with distance per config.
9. **[U] Rubber band:** when `fox.x − frontX > 85`, or nothing has burned within the fox's active window for 6 s, ignite ground and canopy at `x = min(fox.x − 60, leftmostUnresolvedRefuge.x0 − 40)`. If that column is water, use the nearest fuel column to its left. **(→OQ1)**
10. **[U]** If all burning stops, re-ignite at `lastFrontX + 20` after 3 s.
11. **[U] Active window** is `[min(frontX − 30, leftmostUnresolvedRefuge.x0 − 40), fox.x + 90]`. A sheltering refuge's fire keeps simulating even when the fox is far ahead. **(→OQ1)**
12. **[U] Determinism:** same seed plus the same input sequence for 3,600 steps gives deep-equal snapshots.
13. **[P] Pace:** with no player input (auto-run only), seeds 1–20:
    - The fox reaches the first stream (x ≈ 180) in at least 90% of seeds.
    - Heat ends the run before 1,500 m in at least 80% of seeds.
    - Tune the constants to hit this.
14. **[P]** If the fox stops completely for 4 s at x = 100, the run ends from heat within the next 8 s.

### 3.4 Embers

1. **[U] Pickup** happens when `E` is pressed, the fox isn't carrying an ember, the fox isn't in a water column, and either:
   - a burning cell (any layer) is within 2.5 m, or
   - the fox overlaps an ember drift.
   
   Emits `emberPicked`. Ember life is 14 s.
2. **[U]** Pressing `E` with no valid source is a no-op and shows the "no ember in reach" toast. That toast shows at most once every 2 s.
3. **[U] Carrying:** life counts down. At 0 the ember goes out and emits `emberOut{reason:'expired'}`.
4. **[U] Water:** when the fox enters a water column while carrying, the ember is extinguished immediately and emits `emberOut{reason:'water'}`. There is no way to "drop into water".
5. **[U] Drop:** pressing `E` while carrying ignites the lowest **unburned** layer with fuel > 0 at `floor(fox.x)`. This works on the ground or in the air. It emits `emberDropped` and records `backburns.push({x, t})`.
6. **[U] Drop with nothing to burn:**
   - If every layer in the column is burnt or fuel-less, nothing happens. The fox keeps the ember and the toast says "nothing to burn here".
   - If the target cell is already burning, nothing happens and the fox keeps the ember. **[PM default]**
7. **[U] Ember drifts:**
   - One spawns every 6–10 s at `fox.x + range(10, 40)`, never over water.
   - A drift falls slowly, smolders 9 s on the ground, then disappears.
   - A drift never ignites anything by itself.
8. **[M] Visuals:**
   - While carrying, the ember is visible in the fox's mouth and the HUD shows the remaining life.
   - At ≤ 3 s left, the HUD shows the "fading" state, which is also announced once.

### 3.5 Followers (rabbits)

1. **[U] Spawns:** idle rabbits appear at `rabbitSpawns`, every 120–200 m and never in water.
2. **[U] Recruiting:**
   - An idle rabbit is recruited when the fox comes within 3 m. Emits `followerJoined`.
   - The line holds at most 6. With 6 already following, a 7th rabbit stays idle and the HUD shows "line full" once.
3. **[U] Following:** follower *i* follows the fox's breadcrumb from `(i+1) × 0.32 s` ago, including x and y. Followers replicate jumps, walk-backs and stream crossings.
4. **[U] Scattering:**
   - A follower in a column whose intensity is above the threshold, or whose exposure is above the threshold, builds `scareT`.
   - When `scareT` > 0.6 s, it scatters: emits `followerScattered` and leaves the line.
   - `scareT` decays when the follower is safe.
5. **[U] Walking back into fire:** if the fox walks back toward the fire, the followers follow the path into it and scatter by the same rule. The fox gets no immunity for them.
6. **[U] Idle rabbits near fire:** an idle (unrecruited) rabbit in a column over the danger threshold quietly leaves.
   - It emits `idleFled`.
   - It doesn't count as lost and doesn't hurt the score.
7. **[M] Tone:**
   - Scattered rabbits run off-screen right or up, away from the fire.
   - There is never a death animation, body or burning rabbit.
   - The fox at run-over leaps away and fades. It doesn't collapse.

### 3.6 Refuges (streams)

1. **[U] Layout:** the first stream is at x ≈ 180, then every 220–380 m.
   - Width is 5–8 m. Each stream is one refuge `{id, x0, x1}`.
   - Trees are dense within 12 m of the stream.
2. **[U] Commit trigger:** the fox triggers a commit when it is **grounded on a water column** in `[x0, x1]`. Leaping over a stream does not trigger it. **(→OQ2)**
   - On commit, every follower currently in the line becomes **committed**. Committed followers leave the line count and keep following breadcrumbs until they reach `[x0, x1]`. Then each shelters and emits `sheltered{refugeId, n}`.
   - The refuge becomes `sheltering` when the first committed follower arrives.
3. **[U]** A committed follower that scatters before arriving is lost and doesn't count toward the refuge.
4. **[U] Accepting rabbits:**
   - An `idle` or `sheltering` refuge accepts commits. Later commits add to `count`.
   - A `banked` or `failed` refuge triggers nothing. The fox passes through and followers stay in the line.
5. **[U] Failure:** while sheltering, `exposure = fire.exposureAt(center, 10)`. If exposure > `REFUGE_FAIL` for 1.0 s total, the refuge becomes `failed`.
   - Emits `refugeFailed{n}`.
   - All its sheltered rabbits scatter and count as lost.
6. **[U] Banking:** a `sheltering` refuge becomes `banked` when **all** of these are true **(→OQ1)**:
   - (a) no unburned column with fuel > 0 is left in `[x0 − 40, x0)`;
   - (b) nothing has been burning within `[x0 − 10, x1 + 10]` for 1.0 s in a row;
   - (c) it isn't `failed`.

   On banking, emit `refugeBanked{n, protected}` and add score (§3.8).
7. **[U] Backburn protection:** `protected = true` when any backburn was recorded at x ∈ `[x0 − 30, x0]` before banking.
8. **[U] Safety valve:** a refuge sheltering for 90 s without resolving is banked as long as `peakExposure < REFUGE_FAIL`. It counts as protected only per rule 7. **[PM default]**
9. **[U]** Several refuges can be `sheltering` at once and resolve independently. When more than one resolves in the same step, their events come out in ascending x order.
10. **[U] Tuning test, seed fixed in test:**
    - With 1 rabbit sheltered and no backburn, the refuge ends `failed`.
    - With the same seed and a backburn 8–25 m left of `x0` lit at least 5 s before the front arrives, it ends `banked` with `protected = true`.
    - **[P]** Across seeds 1–20 with no backburn, ≥ 70% fail. With a well-placed backburn, ≥ 80% bank.
11. **[M] World marker:** a shape-coded marker sits above every refuge in view and shows its sheltered count. Colour is never the only cue (§3.11).
    - `idle`: water-drop icon.
    - `sheltering`: hourglass plus count.
    - `banked`: check plus count.
    - `failed`: an "away" arrow.
12. **[M] HUD:** shows the distance to the next refuge ahead (one with `x0 > fox.x`). When none is generated yet, the element is hidden.

### 3.7 Heat, stamina and soak

1. **[U] Heat:**
   - Increases by `exposureAt(fox.x, 6) × HEAT_GAIN × dt`.
   - Standing in a burning column adds extra heat.
   - Cools at `HEAT_COOL` when exposure is low.
   - Always clamped to [0, 1].
2. **[U] Soak:**
   - Being in a water column sets `soakT = 3 s` and keeps refreshing it while the fox is in water.
   - Emits `soaked` once per entry.
   - While `soakT > 0`, heat gain is 0. Cooling still applies.
3. **[U]** When heat reaches 1, the run ends with `runOver{reason:'heat'}`. In M1 this is the only way a run ends, apart from Quit.
4. **[U] Close call:** heat > 0.85 and then back below 0.5 awards 50 points and emits `closeCall`. This happens at most once per crossing above 0.85.
5. **[M] HUD heat warning:**
   - At heat ≥ 0.75, the heat meter shows its warning state (icon plus pattern, §3.11).
   - Each time heat crosses up through 0.75, a "too hot" announcement is made once.
6. **[M] Smoke** visibly reduces stamina regen and shows on the stamina meter as a "smoke" icon.

### 3.8 Scoring and objectives

1. **[U] Score:**
   - Distance: 1 point per meter of distance (§3.2 rule 9).
   - Each banked rabbit: `floor(100 × (1 + refuge.x0 / 1000))`. **(→OQ3)**
   - Each banked protected refuge: +250, once per refuge.
   - Close call: +50.
   - The score is an integer and never goes down.
2. **[U] Level 1 objectives** (defined in config):
   - `save3InRun`: 3 or more rabbits **banked** in one run.
   - `backburnRefuge`: at least 1 refuge banked with `protected = true`.
   - `reach800`: distance ≥ 800 m.
3. **[U] Completing objectives:**
   - An objective completes the moment its condition is met mid-run.
   - It is saved right away, even if the player quits or the tab closes afterwards.
   - It emits `objectiveComplete{id}` once and never again in later runs.
4. **[U]** Sheltered-but-unresolved rabbits at run end are **not** banked or scored. Run-over shows them as "still sheltering". **(→OQ5)**
5. **[U] Best score and best distance** update only at `runOver`, not on Quit.
6. **[M] Level 1 complete:**
   - When all 3 objectives are done, the title shows "Level 1 complete" with all 3 checked.
   - Objectives keep showing as complete.
   - There's no Level 2 in M1.

### 3.9 Screens and flow

1. **[C] Screen states:**
   - `title → playing ⇄ paused`
   - `playing → runOver`
   - `runOver → playing` (Run again) or `title`
   - `paused → title` (Quit) or `playing` (Restart, new seed)
2. **[C] Title screen:**
   - Game name and tagline.
   - **Play** as the primary button with focus on load.
   - **Settings**.
   - Level 1 objectives with a done or not-done state for each.
   - Best score, hidden if 0.
   - A controls summary for keyboard or touch, depending on the input mode.
   - The storage warning when storage is unavailable (§3.10).
3. **[C] Pause:**
   - Triggered by `Esc`, `P` or the pause button.
   - Freezes the sim with no steps.
   - Shows Resume (focused), Restart, Settings and Quit to title.
   - `Esc` or `P` resumes.
   - Restart has no confirmation. **[PM default]**
4. **[M] Auto-pause:** on `visibilitychange → hidden` or window `blur`, a running game goes to `paused`. It never auto-resumes. The loop's accumulator resets on resume, so there is no catch-up burst.
5. **[C] Run-over screen:**
   - Headline (the reason).
   - Score, distance and rabbits saved.
   - Rabbits that ran off: scattered plus failed.
   - Refuges protected.
   - Still sheltering, shown only if > 0.
   - "New best" badge if a best was beaten.
   - Objectives, with ones completed this run highlighted.
   - **Run again** (focused) and **Title** buttons.
6. **[U/C] Input lockout:** the run-over buttons ignore activation for 600 ms after the screen appears, and they ignore any key that was already held when it appeared. This prevents an instant restart from a held Space.
7. **[M] First-time hints** are contextual. Each shows once per install, is tracked in `progress.hintsSeen`, and is worded for keyboard or touch.
   - On start: jump and hold-to-leap.
   - About 4 s later: dash.
   - First rabbit within 15 m: recruit.
   - First time the fox is within 2.5 m of flames, or touching a drift: grab an ember.
   - First time carrying with a refuge 15–40 m ahead: drop the ember upwind of the stream.
   - First time the fox reaches a stream with followers: stop in the stream to shelter.
   - First `sheltering`: "they're safe once the fire passes".
   
   Hints are non-blocking. Only one shows at a time and each lasts 4 s or until its action is done.
8. **[M] Rotate prompt:** on a coarse-pointer device in portrait (aspect < 1), show a "rotate your device" overlay and pause. Returning to landscape doesn't auto-resume. Desktop windows narrower than they are tall still play normally.
9. **[M] Resizing** mid-run never pauses, resets or changes the sim. The renderer and `PX_PER_M` rescale and the HUD reflows. There's no layout overlap at 320×568 landscape-equivalent or at 1920×1080.
10. **[U] Seeds:** each run gets a new random seed (`game/` may use `Math.random`). A `?seed=<int>` URL parameter forces the seed for every run. **[PM default, needed for QA]**

### 3.10 Persistence

1. **[U] Storage keys:**
   - `emberrun.settings`: `{v:1, reducedMotion: boolean|null, reducedFlash: boolean}`. `null` means "follow the OS setting".
   - `emberrun.progress`: `{v:1, bestScore, bestDistance, objectives: {[id]: true}, hintsSeen: string[]}`.
2. **[U] When writes happen:**
   - Settings: on every settings change.
   - Progress: on objective completion, on run over, and when a hint is seen.
3. **[U] Corrupt data:** invalid JSON, wrong types or an unknown `v` loads defaults. Valid known fields are merged in field by field. Nothing is thrown, and the next write overwrites the bad data.
4. **[U] Storage unavailable:** if `localStorage` is missing, throws on access (private mode or blocked), or hits `QuotaExceeded`, the game runs normally with in-memory state. The title screen shows the storage warning. No error reaches the console more than once.

### 3.11 Settings and accessibility

1. **[C] Settings** are reachable from Title and Pause. They hold two toggles as native checkboxes with visible labels and descriptions: **Reduced motion** and **Reduced flash**.
   - The defaults are Reduced motion = OS `prefers-reduced-motion`, and Reduced flash = off.
   - An explicit user choice overrides the OS setting.
   - Changes apply immediately, even mid-run, without a restart.
2. **[M] Reduced motion:** no camera shake, half the particle count, no parallax beyond layer factor 0.3, and HUD transitions ≤ 100 ms or none.
3. **[M] Reduced flash:** no flicker or flash, a steady front glow, and no luminance swing above 3 Hz anywhere.
4. **[C] Keyboard and focus:**
   - Every menu control can be reached with Tab and Shift+Tab and activated with Enter and Space.
   - Focus is visible with a contrast ≥ 3:1.
   - When a screen opens, focus moves to its primary button. When play resumes, focus returns to the game surface.
5. **[C] HUD meters** (heat, stamina, ember life) use `role="meter"` with `aria-label` and `aria-valuenow` from 0 to 100. They are not live-announced continuously.
6. **[C] Announcer:** a single `aria-live="polite"` region.
   - It announces these events: `followerJoined`, `followerScattered`, `sheltered`, `refugeBanked`, `refugeFailed`, `emberPicked`, `emberOut`, `objectiveComplete`, heat warning, `runOver`.
   - Messages are at least 1.5 s apart. Messages of the same type in that window are combined (for example, "2 rabbits joined").
   - Run-over results are announced once.
7. **[M] Never colour alone:**
   - Heat warning: flame icon plus a hatched fill.
   - Stamina too low: an outline pulse, or a static outline under reduced flash.
   - Refuge states use distinct shapes (§3.6 rule 11).
   - Fire versus safe is shown by icon plus shape, not red versus green.
8. **[M] Contrast:** HUD text has contrast ≥ 4.5:1 against its own backing plate, whatever the scene colour behind it.
9. **[M]** At 200% browser zoom, menus stay usable and scroll. The HUD may scale down, but nothing in it is clipped.

### 3.12 Performance

1. **[M] Frame rate:**
   - 60 fps steady on a mid desktop (integrated GPU, 2020 or later).
   - ≥ 50 fps on mid-tier mobile (iPhone 12 / Pixel 6 class) for 3 minutes of play.
2. **[U/M]** A sim step averages ≤ 2 ms on desktop, measured over 3,600 steps in a benchmark test (log only, no hard CI gate).
3. **[M]** No more than 600 particles are alive at once, and they're pooled. There's no GC sawtooth visible in a 3-minute DevTools recording (no per-frame allocations in the step loop).
4. **[M] Render resolution** is `min(devicePixelRatio, 2)`. **(→OQ6)**
5. **[M] Size and load:**
   - Production JS is ≤ 400 KB gzip.
   - Time to Play-button-interactive is ≤ 3 s on Fast 4G emulation.
6. **[M] Slow frames:** after a long frame, at most 5 sim steps run per frame. The game slows down rather than skipping physics.
7. **[U]** Memory grows only linearly with distance, at about 40 B per meter for fire storage. A 20 km run stays under +5 MB.

---

## 4. Content spec (placeholders — Copywriter finalizes)

Voice: calm, hopeful, never morbid. Avoid "die", "dead", "killed" and "burned alive". Use `{}` for interpolations.

Character limits:
- Buttons: ≤ 16.
- HUD labels: ≤ 12.
- Toasts and announcements: ≤ 40.
- Hints: ≤ 60.
- Headlines: ≤ 32.
- Body copy: ≤ 120.

| ID | Where | Placeholder | Limit |
|---|---|---|---|
| title.name | Title | Ember Run | 16 |
| title.tagline | Title, under the name | Outrun the fire. Bring them home. | 60 |
| title.play | Title, primary button | Play | 16 |
| title.settings | Title button | Settings | 16 |
| title.best | Title | Best: {score} | 24 |
| title.objectivesHeading | Title | Level 1 | 24 |
| title.levelComplete | Title, when all 3 done | Level 1 complete | 32 |
| title.storageWarning | Title footer | Progress can't be saved in this browser. | 120 |
| title.controls.kbd | Title | → push · ← brake · Space jump (hold to leap) · Shift dash · E ember · Esc pause | 120 |
| title.controls.touch | Title | Tap to jump · hold to leap · Dash · Ember · Brake | 120 |
| obj.save3InRun | Objectives (title, pause, run-over, toast) | Save 3 rabbits in one run | 40 |
| obj.backburnRefuge | same | Protect a refuge with a backburn | 40 |
| obj.reach800 | same | Run 800 m | 40 |
| obj.state.done / todo | Objectives, accessible name suffix | Done / Not yet | 12 |
| hud.distance | HUD | {n} m | 12 |
| hud.score | HUD | {n} | 12 |
| hud.following | HUD label + rabbit icons | Following {n} | 12 |
| hud.saved | HUD | Saved {n} | 12 |
| hud.heat | HUD meter label / aria-label | Heat | 12 |
| hud.stamina | HUD meter label / aria-label | Stamina | 12 |
| hud.ember | HUD meter, only while carrying | Ember | 12 |
| hud.soaked | HUD chip while soakT > 0 | Soaked | 12 |
| hud.nextRefuge | HUD | Stream {n} m | 12 |
| hud.wind | HUD arrow + aria-label | Wind {n} | 12 |
| hud.fireGap | Left-edge gap indicator (aria-label) | Fire {n} m behind | 24 |
| hud.pause | Touch pause button aria-label | Pause | 16 |
| touch.dash / touch.ember / touch.brake | Touch buttons (label + aria-label) | Dash / Ember / Brake | 8 |
| toast.followerJoined | Toast + announcer | A rabbit joined you | 40 |
| toast.followersJoined | Announcer (combined) | {n} rabbits joined you | 40 |
| toast.lineFull | Toast | Your line is full | 40 |
| toast.scattered | Toast + announcer | A rabbit ran off | 40 |
| toast.sheltered | Toast + announcer | {n} sheltering in the stream | 40 |
| toast.banked | Toast + announcer | {n} safe! The fire passed. | 40 |
| toast.bankedProtected | Toast + announcer | {n} safe! Your backburn held. | 40 |
| toast.failed | Toast + announcer | Too hot. They fled downstream. | 40 |
| toast.emberPicked | Toast + announcer | Ember in mouth | 40 |
| toast.emberDropped | Toast + announcer | Backburn lit | 40 |
| toast.emberFading | Announcer | Ember fading | 40 |
| toast.emberOutExpired | Toast + announcer | Your ember went out | 40 |
| toast.emberOutWater | Toast + announcer | The water put out your ember | 40 |
| toast.nothingToBurn | Toast | Nothing to burn here | 40 |
| toast.noEmber | Toast | No ember in reach | 40 |
| toast.soaked | Toast | Soaked: heat-proof for a moment | 40 |
| toast.closeCall | Toast + score pop | Close call +50 | 40 |
| toast.tooHot | HUD warning + announcer | Too hot! Find water or space | 40 |
| toast.objective | Toast + announcer | Objective complete: {name} | 60 |
| toast.lowStamina | Announcer only (first time per run) | Not enough stamina | 40 |
| world.refuge.idle/sheltering/banked/failed | Refuge marker aria-free label (render) + count | (icon) / {n} / {n} / (icon) | 4 |
| hint.jump.kbd / .touch | Hint | Space to jump. Hold to leap further. / Tap to jump. Hold to leap further. | 60 |
| hint.dash.kbd / .touch | Hint | Shift to dash. Uses stamina. / Dash bursts ahead. Uses stamina. | 60 |
| hint.recruit | Hint | Run past rabbits to bring them along | 60 |
| hint.grabEmber.kbd / .touch | Hint | Near flames? Press E to grab an ember / Near flames? Tap Ember to grab one | 60 |
| hint.backburn.kbd / .touch | Hint | Press E before the stream to backburn / Tap Ember before the stream to backburn | 60 |
| hint.shelter | Hint | Stop in the stream to shelter your rabbits | 60 |
| hint.waitPass | Hint | They're safe once the fire passes them | 60 |
| pause.heading | Pause | Paused | 32 |
| pause.resume / restart / settings / quit | Pause buttons | Resume / Restart / Settings / Quit to title | 16 |
| settings.heading | Settings | Settings | 32 |
| settings.reducedMotion + .desc | Settings | Reduced motion / Less camera movement and fewer particles | 24 / 120 |
| settings.reducedFlash + .desc | Settings | Reduced flash / No flicker or flashing light | 24 / 120 |
| settings.back | Settings | Back | 16 |
| runOver.heading.heat | Run-over | The fire caught up | 32 |
| runOver.sub | Run-over | The fox slipped away to rest. | 120 |
| runOver.score / distance / saved / lost / protected / sheltering | Run-over stats | Score / Distance / Rabbits saved / Ran off / Refuges protected / Still sheltering | 24 |
| runOver.newBest | Run-over badge | New best! | 16 |
| runOver.again / title | Run-over buttons | Run again / Title | 16 |
| rotate.heading / body | Rotate overlay | Turn your phone sideways / Ember Run plays in landscape. | 32 / 120 |
| meta.title | `<title>` | Ember Run: outrun the wildfire | 60 |
| meta.description | meta description / OG | A fox, a wildfire and the rabbits who follow. A hopeful endless runner. | 155 |

## 5. Edge cases

| # | Situation | Required behavior |
|---|---|---|
| 1 | Press `E` in water, not carrying | No pickup, even if flames are within 2.5 m. Show the `toast.noEmber` toast. |
| 2 | Carrying an ember into water, including via followers or a dash | The ember is extinguished on the first water step and emits `emberOut{water}`. |
| 3 | Drop with no fuel (burnt, ash or fuel-less column) | No ignition. The fox keeps the ember and the toast says "nothing to burn here". The 14 s timer keeps running. |
| 4 | Drop onto an already-burning cell | No-op. The fox keeps the ember. |
| 5 | Drop in mid-air | Ignites the column below `floor(fox.x)`. |
| 6 | Drop downwind (right) of a refuge | Ignites normally. It doesn't count toward `protected` (outside `[x0−30, x0]`). |
| 7 | The backburn itself overheats the refuge (lit too close or too late) | The refuge can fail. This is intended skill expression. |
| 8 | The fox's backburn spreads back onto the fox or followers | Normal heat and scatter rules apply. There is no friendly-fire exemption. |
| 9 | The fox walks back into the fire with followers | Followers trace the path into it and scatter by the `scareT` rule. Each one is announced. |
| 10 | The fox stands in burnt-out ash behind the front | Allowed. Exposure comes only from burning cells, so the fox can be safe in the black. |
| 11 | The fox leaps clean over a stream | No commit and no soak. Followers trace the jump and stay in the line. |
| 12 | The fox reaches a stream with 0 followers | Soak only. The refuge stays `idle`. |
| 13 | The refuge's surroundings already burnt (e.g. by a spot fire) before the fox arrives | Commit works. Banking happens quickly once rules (a) and (b) hold. This rewards the player, not a bug. |
| 14 | Reaching a `banked` or `failed` refuge | No commit. The followers stay in the line. |
| 15 | Adding rabbits to a refuge that is already `sheltering` | They join that refuge's count and its pending outcome. |
| 16 | Several refuges `sheltering` at once | Each resolves independently. Toasts queue in ascending x order. Scoring is per refuge. |
| 17 | A committed rabbit en route when the fox leaves the stream | It continues along breadcrumbs to the stream and shelters. If it scatters first, it's lost. |
| 18 | Run ends while refuges are `sheltering` | Not banked and not scored. They're listed as "Still sheltering {n}". They don't count toward `save3InRun`. |
| 19 | A crown spot fire lands right of a sheltering refuge | It doesn't count as "front passed". Banking requires rule 6(a), so no false bank. |
| 20 | The fox runs far ahead of a sheltering refuge | The rubber band ignites left of the refuge (`x0 − 40`). The refuge's area keeps simulating. The 90 s safety valve resolves it. |
| 21 | 7th rabbit while the line has 6 | The rabbit stays idle. Toast `toast.lineFull`, once per rabbit. |
| 22 | An idle rabbit is caught by the fire | It flees silently. Not counted as lost, no toast. |
| 23 | Dash with stamina < 0.3 | No dash. The meter shows the "too low" cue. Announced once per run. |
| 24 | Jump and dash pressed in the same step | Both apply. |
| 25 | Left and Right held together | Auto-run only. |
| 26 | Key held when the tab is hidden or blurred | The game auto-pauses and held inputs clear. On resume, the fox doesn't keep braking or pushing until the key is pressed again. |
| 27 | Tab hidden for a long time | The game stays paused. The accumulator resets on resume and there is no burst of steps. |
| 28 | Resize or orientation change mid-run | The sim is unaffected. A coarse-pointer device in portrait shows the rotate overlay and pauses. |
| 29 | Very long frame (e.g. a GC or a backgrounded iOS tab) | At most 5 steps per frame. No tunneling through terrain, because landing is clamped to `heightAt` every step. |
| 30 | 120 or 144 Hz display | Same game speed as 60 Hz. Interpolated render. |
| 31 | Touch and keyboard together | Inputs are OR-ed. Touch controls stay visible. Hints use the touch wording when touch was used most recently. |
| 32 | Space still held when run-over appears | The 600 ms lockout plus held-key ignore apply. No accidental Run again. |
| 33 | Pause pressed on the run-over or title screen | Ignored. `Esc` on Settings goes back. |
| 34 | `localStorage` throws, is missing, or hits its quota | In-memory fallback, title warning, game fully playable. |
| 35 | `localStorage` corrupt or older/unknown version | Defaults plus a field-wise merge of valid fields. Overwritten on the next save. |
| 36 | Two tabs open | Last write wins. No cross-tab sync in M1. |
| 37 | `?seed=` is invalid (NaN, negative, huge) | Coerce with `>>> 0`. If it's NaN, ignore it and use a random seed. |
| 38 | Fox at the left world limit (x = 0) | Clamped, with no error. The fire at x < 0 still burns. |
| 39 | Spot fire or rubber-band target lands on water | Shift it to the nearest fuel column to the left. |
| 40 | All fire burns out (for example after a big backburn gap) | Re-ignite at `lastFrontX + 20` after 3 s. If a sheltering refuge sits to the right of that, the ignition is still placed at or before `x0 − 40`. |
| 41 | An ember drift spawns inside a burning area | Allowed, as it's ahead of the front by design. Pickup rules unchanged. |
| 42 | Objective completed, then the player quits or closes the tab | The objective is already saved (§3.8 rule 3). Best score is not updated. |
| 43 | Settings changed mid-run from Pause | Applied immediately on resume, with no reload. |
| 44 | Screen reader active during play | Announcer events only, with no per-frame chatter. Menus are fully operable. |
| 45 | 200% zoom or a very small viewport | Menus scroll. The HUD scales, and touch buttons never overlap each other or the HUD. |

## 6. Out of scope (M1)

| Item | Why |
|---|---|
| Other biomes, day/night, weather (lightning, rain, wind-shift telegraphs) | The fun gate is the core loop. Atmosphere variety only matters once the loop works. |
| Owlet, deer, other playable characters | One follower type is enough to test the "lead and protect" fantasy. |
| Audio and adaptive music | The architecture excludes it. The loop should be fun silently first, and audio is added in M2. |
| Zen mode, levels beyond 1, unlockables | Progression only matters if the loop retains players. |
| One-button mode | It's in the design, but not in the M1 architecture. The control scheme may still change after the fun gate. Revisit in M2. |
| Swipe-to-dash | It conflicts with tap-to-jump latency. A button is unambiguous. **(→OQ7)** |
| "Ember plays" and other score bonuses beyond §3.8 | Keep scoring readable while we test the core. |
| Rock-clearing refuges | Streams alone prove the refuge mechanic. |
| PWA, offline, leaderboards, accounts, cloud save, cross-tab sync | Not needed to answer "is it fun?". |
| Analytics and telemetry | No backend in M1. The playtest is observed in person. A local `?debug=1` overlay is enough (OQ8). |
| Full screen-reader playability of real-time action | Not feasible for a real-time runner in M1. Menus and results stay accessible. |
| Localization | The strings are centralized in one module to make it possible later. |
| Gamepad | It's cheap to add later. Not needed for the gate. |

## 7. Open questions (each has a recommended default; engineering proceeds with it)

1. **OQ1 — False banking (architecture bug).**
   - **Problem:** the architecture banks a refuge when `frontX > x1 + 10`, where `frontX` is the rightmost burning column *anywhere*. That breaks in two ways:
     - A crown spot fire 15–45 m downwind, or the rubber-band spot at `fox.x − 60` once the fox is more than 60 m past the refuge, pushes `frontX` beyond the refuge. The refuge then banks without the main front ever arriving, so backburning becomes pointless and the fun gate is invalid.
     - The active window `frontX − 30` also freezes the real front behind the refuge.
   - **Recommended fix** (assumed in the AC):
     - (a) Banking requires the approach `[x0 − 40, x0)` to be fully burnt or fuel-less, plus 1 s with nothing burning near the refuge (§3.6 rule 6).
     - (b) Rubber-band and re-ignite positions are capped at `leftmostUnresolvedRefuge.x0 − 40`.
     - (c) The active window extends to cover unresolved refuges.
     - (d) A 90 s safety valve.
   - **Trade-off:** fire pressure on the fox drops while a refuge is pending. Playtest it. If pressure feels too low, allow a second rubber-band spot ahead of the refuge, still never between `x0 − 10` and `x1 + 10`.
2. **OQ2 — Shelter trigger.** The architecture says the fox is "within [x0,x1] and presses nothing", which an airborne leap also satisfies, and followers trail up to about 14 m behind.
   - **Recommended:** trigger only when the fox is grounded on water, and committed followers walk in along the breadcrumbs (§3.6 rule 2). This lets players deliberately skip a stream.
3. **OQ3 — Which distance sets the rabbit multiplier.** Fox distance at bank time, or refuge position?
   - **Recommended:** `refuge.x0`. It's deterministic, it isn't affected by how far the fox has run on since, and it rewards deeper refuges.
4. **OQ4 — Coyote time and jump buffer.** These aren't in the architecture.
   - **Recommended:** 0.10 s each, defined in `config.ts`. They're standard runner feel and cheap to add.
5. **OQ5 — Pending shelter at run end.** Simulating forward to resolve it would be more generous, but it adds complexity and delay.
   - **Recommended:** don't count them; list them as "Still sheltering". Revisit after the playtest if players feel cheated.
6. **OQ6 — DPR cap.** The architecture uses the raw `devicePixelRatio`. At DPR 3 on phones that triples the fill cost.
   - **Recommended:** `min(dpr, 2)`.
7. **OQ7 — Swipe to dash** (in the design).
   - **Recommended:** a button only in M1. Revisit with one-button mode.
8. **OQ8 — Debug overlay.**
   - **Recommended:** `?debug=1` shows fps, seed, `frontX`, wind, fox x and heat, and refuge states. It's not shipped as a visible control, and it's useful for tuning the [P] targets.
9. **OQ9 — Fire spread constants.** The architecture leaves `ignitionHeat`, `burnRate`, `windBias`, `REFUGE_FAIL`, `HEAT_GAIN` and `HEAT_COOL` unset.
   - **Recommended:** Engineering picks the starting values. The [P] targets in §3.3 rules 13–14 and §3.6 rule 10 are the acceptance bar, enforced with seed-sweep sim tests.

## E2E coverage

Added by QA for M3.5 (see [m3.5/qa-report.md](../m3.5/qa-report.md)). Run with `npm run e2e`. [E2E] marks criteria with an asserting Playwright test; the others stay covered by unit tests (`npx vitest run`), the scripts in `scripts/` or the manual/playtest protocol.

| Criterion | Tag | Test (file › name) |
|---|---|---|
| §3.1.1 Keyboard mapping (Space jump) | [E2E] | `e2e/m1-core.spec.ts` › pressing Space makes the fox jump once |
| §3.1.5 Touch layout; §3.1.6 tap to jump | [E2E] | `e2e/m1-core.spec.ts` › a tap on the play area makes the fox jump and shows the touch layout |
| §3.2.5 Jump; §3.1.9 hold for a long leap | [E2E] | `e2e/m1-core.spec.ts` › holding Space leaps clearly higher than a tap |
| §3.2.6 Dash; §3.2.7 stamina | [E2E] | `e2e/m1-core.spec.ts` › a dash drains about 0.3 stamina and bursts the fox forward |
| §3.4 Embers (pick up and drop a drift; backburn cells) | [E2E] | `e2e/m1-core.spec.ts` › E picks up a glowing ember drift and E again drops it, lighting backburn cells |
| §3.5.3 Following | [E2E] | `e2e/m1-core.spec.ts` › running past rabbits raises the Following count in the sim and the HUD |
| §3.6.6 Banking; §3.6.7 backburn protection; §3.8.2–3 objectives | [E2E] | `e2e/m1-core.spec.ts` › banking rabbits behind a backburn completes and saves the matching objectives |
| §3.7.1 Heat; §3.7.3 heat death; §3.9.5 run-over screen | [E2E] | `e2e/m1-core.spec.ts` › heat rises near the fire, ends the run and shows the run-over screen |
| §3.9.2–3, §3.9.5 Title, pause, run over, run again; §3.11.1 Settings; §3.10 persistence | [E2E] | `e2e/journey.spec.ts` › title, play, pause, settings, resume, run over, run again and reload keep working with no console errors |
| §3.2.10 Camera | [E2E] | `e2e/m15-camera.spec.ts` › the camera pulls back when the fire is within 45 m and returns to calm framing when it is far |
| §3.11.6 Announcer | [E2E] | `e2e/m3-feel.spec.ts` › the fire stopping at the firebreak is announced through the polite live region once |
| §3.12 Performance, §3.1.7–8 multi-touch/gestures, hints, auto-pause | unit / manual | Not E2E: timing budgets and multi-touch are covered by unit tests, scripts and manual checks |
