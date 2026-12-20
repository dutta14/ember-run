# Ember Run M1: QA report

**Result:** `npm run typecheck` ✅ · `npm run test:run` ✅ · `npm run build` ✅

| | Before QA | After QA |
|---|---|---|
| Test files | 25 | 26 (new: `src/ui/App.test.tsx`) |
| Tests | 162 | 214 (+52) |

## Bugs found and fixed

| # | Severity | Location | Bug | Fix | Test(s) |
|---|---|---|---|---|---|
| 1 | Medium (the reported HUD fire-gap issue) | `src/game/loop.ts` `debugText()` (~L536) | The debug overlay and the HUD measured the fire gap differently. The overlay used `fox.x − frontX`, while the HUD used `fox.x − (frontX + 1)`: frontX is the index of the rightmost burning column, so its right edge is frontX + 1. The overlay also showed `Infinity` when nothing was burning, and it refreshes only every 250 ms while the HUD refreshes at 20 Hz. Together the 1 m offset and the up-to-250 ms lag explain "Fire 2 m behind" vs "gap 4.2". **The HUD value was the correct one.** | The debug overlay now reads `frontX`/`fireGap` from `World.snapshot()`, the same source as the HUD, and shows "—" when the gap isn't finite. | loop.test "shows the same fire gap in the debug overlay as the HUD" |
| 2 | Low | `src/sim/world.ts` `snapshot()` L219 | The front position used `frontX + 1` while burning but the bare `lastFrontX` (no +1) once the fire was out, so the HUD gap jumped by 1 m when burning stopped. | `front = (burning ? frontX : lastFrontX) + 1`. | world.test "measures the fire gap to the trailing edge of the front column" |
| 3 | Low | `src/game/loop.ts` `doPause()` L283 / new `pushSnapshot()` L486 | The 20 Hz HUD fields (fire gap, distance, score) were not refreshed on pause, so the paused HUD could be up to 50 ms behind the frozen sim. | On pause, push the quick and snapshot fields. `pushSnapshot()` was extracted from `updateHud`. | loop.test "freezes the HUD on the exact paused state" |
| 4 | **High** (lost rabbits, wrong score) | `src/sim/world.ts` `onArrive` L78–100 | A committed rabbit that reaches a refuge *after* it banked or failed became `sheltered` but was never resolved. It counted as neither saved, lost nor still sheltering. This happens easily with edge 13 (pre-burnt approach banks within ~1 s while later rabbits are still on their way) and edge 17. | Late arrival at a **banked** refuge → banked, scored with `rabbitPoints` (no second protection bonus), and `refugeBanked` is emitted. Late arrival at a **failed** refuge → scattered and `followerScattered` emitted (counted as ran off). | world.test "banks a committed rabbit that reaches the stream after its refuge already banked"; "counts a committed rabbit that reaches a refuge after it failed as ran off" |
| 5 | Medium (breaks AC 3.3.9 / edge 40 / OQ1) | `src/sim/director.ts` `nearestFuel` L51–60, `stepDirector` | If there was no fuel at or left of the capped ignition point, the fallback searched up to 30 columns **right**. That could ignite inside a sheltering refuge's approach (right of `x0 − 40`) and cause a false bank or fail. | The right-hand search is clamped to `floor(x0 − 40)` while any refuge is sheltering. | director.test "never rubber-bands into the approach of a sheltering refuge, even when everything left of it has burnt"; "re-ignites no closer than 40 m left of a sheltering refuge after the fire burns out" |

All five fixes are minimal and stay within the touched functions. No existing test was changed.

## Traceability: acceptance criteria

Tags: [U] unit, [C] component, [M] manual, [P] playtest. **NEW** marks a test added in this pass.

| AC | Test (file › name) |
|---|---|
| 3.1.1 Key mapping | input › classifies game and pause keys |
| 3.1.2 Edge-triggered presses | input › delivers a jump press to exactly one sample; ignores OS key repeat; keeps a quick tap |
| 3.1.3 L+R = neither | input › treats holding both directions as neither; fox › **NEW** auto-runs at normal speed when holding left and right together |
| 3.1.4 Blur/hidden clears input, edges discarded while paused | loop › **NEW** auto-pauses and releases held keys when the window loses focus; **NEW** auto-pauses when the tab becomes hidden; **NEW** does not advance the simulation while paused |
| 3.1.5–3.1.8 Touch layout, mouse, multi-touch, gestures | [M]. Partly covered: TouchControls tests; input › **NEW** combines a touch brake and a keyboard jump in the same sample |
| 3.1.9 Coyote / buffer | fox › still jumps within the coyote window; does not jump once the coyote window has passed. *Jump buffer: GAP (not directly tested)* |
| 3.2.1–3.2.4 Start, auto-run, brake/walk-back, x ≥ 0 | world › starts with the fox ahead…; fox › auto-runs…; brakes and then walks back…; never runs left of x = 0 |
| 3.2.5 Jump | fox › jumps higher when held |
| 3.2.6 Dash | fox › dashes forward for a stamina cost; reports low stamina…; **NEW** dashes in mid-air |
| 3.2.7 Stamina regen / smoke | GAP (not directly tested) |
| 3.2.8 Water speed | GAP (minor) |
| 3.2.9 Distance never decreases | scoring › measures whole metres…; world › **NEW** never lowers the distance when the fox walks back |
| 3.2.10 Camera | [M] |
| 3.3.1–3.3.6 Fire grid, gap, water, wind, uphill | fire.test (8 tests) |
| 3.3.7 Spotting | fire › throws crown spot fires deterministically…; never lands spot fires right of the spot ceiling |
| 3.3.8 Wind/dryness ramp | director › raises wind and spotting… |
| 3.3.9 Rubber band + OQ1 cap | director › rubber-bands…; never rubber-bands past 40 m…; **NEW** never rubber-bands into the approach… (bug 5); waits for the cooldown |
| 3.3.10 Re-ignite | director › **NEW** re-ignites no closer than 40 m left of a sheltering refuge… *(re-ignite at lastFrontX + 20 with no shelter: GAP, minor)* |
| 3.3.11 Active window | world › **NEW** keeps simulating the fire around a sheltering refuge after the fox runs far ahead; fire › retires burning cells… |
| 3.3.12 Determinism | world › is deterministic…; terrain/rng/noise seed tests |
| 3.3.13–14 Pace [P] | world › lets a hands-off fox reach the first stream…; catches a fox that stops running (partial automation of [P]) |
| 3.4.1–3.4.2 Pickup / no-ember toast | embers › picks up…; says there is no ember in reach…; **NEW** refuses a pickup while the fox stands in water |
| 3.4.3 Expiry | embers › warns when fading and goes out when it expires |
| 3.4.4 Water | embers › is put out by water; **NEW** reports a water extinguish, not an expiry… |
| 3.4.5 Drop | embers › drops the ember…; **NEW** lights the column below the fox when dropped in mid-air |
| 3.4.6 Nothing to burn | embers › keeps the ember when there is nothing to burn; **NEW** keeps the ember life counting down…; **NEW** … already burning |
| 3.4.7 Drifts | embers › lets the fox pick up a drift…; lets drifts fall…; never spawns a drift over water; director › spawns ember drifts… |
| 3.5.1 Spawns | terrain › spawns the first rabbit at 70 m… |
| 3.5.2 Recruiting / cap | followers › recruits…; caps the line at six… |
| 3.5.3 Following | followers › keeps followers trailing… |
| 3.5.4 Scattering | followers › scatters a follower that stays in the flames too long |
| 3.5.5 Walk back into fire | followers › **NEW** leads followers back into the fire when the fox walks back, and they scatter |
| 3.5.6 Idle flee | followers › lets an idle rabbit flee… |
| 3.6.1 Layout | terrain › places the first stream near x = 180… |
| 3.6.2 Commit trigger (OQ2) | world › **NEW** commits the line when the fox stands in the stream; **NEW** does not commit… leaps over the stream |
| 3.6.3 Committed scatter is lost | followers › **NEW** loses a committed rabbit that scatters before reaching the refuge; world › **NEW** late arrival at failed refuge |
| 3.6.4 Accepting rabbits | world › **NEW** keeps the line when the fox reaches a banked/failed refuge (it.each); **NEW** adds rabbits to a refuge that is already sheltering |
| 3.6.5 Failure | refuges › fails when the wildfire reaches a stream…; fails when wildfire burns hot beside it; reports rising danger |
| 3.6.6 Banking (OQ1) | refuges › does not bank while unburned ground remains…; **NEW** banks about a second after sheltering when the approach had already burnt out; **NEW** does not bank when only a spot fire right of the refuge has burnt |
| 3.6.7 Protection | refuges › banks with the protected bonus… (8/15/25 m); counts as protected only within 30 m |
| 3.6.8 Safety valve | refuges › banks through the 90-second safety valve…; **NEW** does not use the 90-second safety valve once the refuge has been too hot |
| 3.6.9 Several refuges, ascending x | world › **NEW** resolves several sheltering refuges independently, in ascending x order |
| 3.6.10 Tuning | refuges › usually fails without a backburn and usually banks with one |
| 3.6.11–12 Marker, HUD next refuge | [M]; world › reports the nearest refuge ahead… |
| 3.7.1–3.7.2 Heat / soak | fox › heats up…; is soaked in stream water… |
| 3.7.3 Run ends at heat 1 | world › ends the run on full heat and stops stepping |
| 3.7.4 Close call | fox › awards a close call… |
| 3.7.5–6 Heat warning HUD, smoke icon | Hud › warns in the heat value text…; fox › warns once…; smoke icon [M] |
| 3.8.1 Score | scoring.test (4 tests) |
| 3.8.2–3.8.3 Objectives | scoring › completes each objective…; world › announces each objective once…; progress › persists a completed objective immediately… |
| 3.8.4 Still sheltering not scored (OQ5) | world › **NEW** does not bank or score rabbits still sheltering when the run ends; RunOver › notes rabbits still sheltering… |
| 3.8.5 Best only at runOver | progress › flags a new best only when…; loop › **NEW** records a new best when a run ends; **NEW** does not record a best when quitting… |
| 3.8.6 Level complete | Objectives › switches the heading to level complete… |
| 3.9.1–3.9.2 Screens / title | TitleScreen.test (11); **NEW** moves focus to Play when the title opens; **NEW** describes touch controls once the player has used touch |
| 3.9.3 Pause | PauseMenu.test (7) |
| 3.9.4 Auto-pause, no burst | loop › **NEW** auto-pause (blur, hidden); **NEW** does not catch up on the time spent paused after resuming; PauseMenu › explains an automatic pause |
| 3.9.5 Run-over screen | RunOver.test; **NEW** moves focus to Run again when it opens |
| 3.9.6 Input lockout | RunOver › ignores Run again clicks during the 600 ms lockout…; **NEW** swallows a key that was still held from the run, even after the lockout; **NEW** accepts a fresh key press once the held key was released… |
| 3.9.7 Hints | hints.test (4); progress › **NEW** remembers seen hints across reloads |
| 3.9.8–9 Rotate, resize | [M] |
| 3.9.10 Seeds | loop › parseUrlOptions (4); **NEW** uses the ?seed value for every run, including restarts |
| 3.10.1–3.10.2 Keys / writes | progress, settings round-trip; loop › **NEW** keeps settings across controller instances sharing storage |
| 3.10.3 Corrupt data | progress › loads defaults when corrupt…; keeps valid fields…; settings › falls back to defaults… |
| 3.10.4 Storage unavailable | storage › falls back to memory…; quota exceeded…; **NEW** warns only once…; loop › **NEW** flags storage as unavailable when localStorage throws; TitleScreen › warns when progress cannot be saved |
| 3.11.1 Settings | TitleScreen › opens a settings dialog…; saves a reduced flashing choice…; settings › follows the OS preference… |
| 3.11.2–3 Reduced motion / flash rendering | [M] |
| 3.11.4 Keyboard & focus | PauseMenu › focuses Resume; TitleScreen › **NEW** focus Play; RunOver › **NEW** focus Run again; App › **NEW** moves keyboard focus to the game stage when a run starts; **NEW** hides the game stage… while the pause dialog is open |
| 3.11.5 Meters | Hud › exposes heat and stamina as labelled meters… |
| 3.11.6 Announcer | Announcer.test (2); feedback › announces the highest-priority…; **NEW** announces several quick follower joins as one counted message; **NEW** announces the run result ahead of pending hints… |
| 3.11.7–9 Colour, contrast, zoom | [M] |
| 3.12.1–5, 7 Perf / memory | [M]/[P]. GAP: no step benchmark or memory test |
| 3.12.6 ≤5 steps per frame | loop › **NEW** runs at most five simulation steps in one long frame |

## Traceability: edge cases

| # | Test |
|---|---|
| 1 | embers › **NEW** refuses a pickup while the fox stands in water… |
| 2 | embers › is put out by water; **NEW** water vs expiry on the same step |
| 3 | embers › keeps the ember when nothing to burn; **NEW** life keeps counting down |
| 4 | embers › **NEW** already burning |
| 5 | embers › **NEW** mid-air drop |
| 6 | refuges › counts as protected only for a backburn within 30 m left |
| 7 | refuges › fails when wildfire burns hot beside it (proxy) |
| 8 | Covered implicitly (no friendly-fire exemption in code); no dedicated test |
| 9 | followers › **NEW** walk back into fire |
| 10 | fox › heats up… / cools down away (exposure from burning cells only) |
| 11 | world › **NEW** leap over the stream does not commit |
| 12 | fox › soaked in stream water; refuge stays idle (implicit in world › commit tests) |
| 13 | refuges › **NEW** pre-burnt approach banks within ~1.1 s; world › **NEW** late arrival (bug 4) |
| 14 | world › **NEW** banked/failed refuge keeps the line |
| 15 | world › **NEW** adds rabbits to a sheltering refuge |
| 16 | world › **NEW** ascending x order |
| 17 | followers › sends committed rabbits into the refuge; world › **NEW** late arrival tests |
| 18 | world › **NEW** run over while sheltering |
| 19 | refuges › **NEW** spot fire right of refuge |
| 20 | world › **NEW** fire simulated around a sheltering refuge; director › never rubber-bands past 40 m… |
| 21 | followers › caps the line at six… |
| 22 | followers › idle rabbit flees |
| 23 | fox › reports low stamina…; feedback › announces low stamina only once per run; Hud › says when stamina is too low |
| 24 | fox › **NEW** jump and dash on the same step |
| 25 | input › both directions; fox › **NEW** L+R |
| 26 | loop › **NEW** blur auto-pause clears held keys |
| 27 | loop › **NEW** no catch-up after resume |
| 28 | [M] |
| 29 | loop › **NEW** max five steps |
| 30 | [M] (interpolation) |
| 31 | input › **NEW** touch brake + keyboard jump; TitleScreen › **NEW** touch wording |
| 32 | RunOver › lockout; **NEW** held Space swallowed |
| 33 | loop › **NEW** pause key ignored on title. Run-over: the controller ignores pause outside `playing` (same code path); no separate test |
| 34 | storage tests; loop › **NEW** storage unavailable |
| 35 | progress / settings corrupt tests |
| 36 | [M] (last write wins, no sync) |
| 37 | loop › coerces seeds…; ignores a non-numeric seed |
| 38 | fox › never runs left of x = 0 |
| 39 | fire › finds the nearest unburned fuel to the left, skipping water |
| 40 | director › **NEW** re-ignite capped left of the sheltering refuge (bug 5) |
| 41 | Allowed by design; no test |
| 42 | progress › persists a completed objective immediately; loop › **NEW** quit does not record best |
| 43 | loop › **NEW** settings persist (flags applied via `applyFlags`); visual application [M] |
| 44 | Announcer / feedback tests (no per-frame chatter: HUD meters are not live) |
| 45 | [M] |

## Remaining gaps and notes (not fixed)

- **Untested [U] items (minor):**
  - Jump buffer (3.1.9).
  - Smoke-reduced stamina regen (3.2.7).
  - Water doesn't change speed (3.2.8).
  - Re-ignite exactly at `lastFrontX + 20` with no shelter (3.3.10).
  - Sim-step benchmark and memory growth (3.12.2, 3.12.7).
- **Manual only [M]/[P]:** touch layout and gestures, camera, visuals, reduced motion/flash rendering, contrast, zoom, rotate and resize, 120/144 Hz, pace across seeds 1–20, frame rate and bundle size.
- **Minor behaviour notes for PM/engineering (not bugs per the spec):**
  - Pressing E over a burning column while carrying is silent (no toast).
  - Pressing E while carrying as the fox enters water emits `nothingToBurn` and `emberOut` together.
  - `loadSettings` ignores an unknown `v` and still merges fields. The spec says to load defaults and then merge field by field, so this is acceptable.
- **jsdom limitation:** jsdom doesn't implement `inert`. The App test checks `el.inert` (the property Solid sets), which browsers reflect to the attribute.
