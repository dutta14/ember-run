# M3 Feel: QA report

Scope: the uncommitted M3 working tree (movement retune, juice, procedural audio, haptics, backburn readability, D6 escape, D7 spark jumps and copy). Reviewed against the [PM spec](pm-spec.md), [architecture](architecture.md), [design spec](design-spec.md), [copy](copy.md), [decisions](decisions.md) and [Game design](../../GAME_DESIGN.md) §4.1b, D6 and D7.

## Totals

| | Before QA | After QA |
| --- | --- | --- |
| Test files | 40 | **42** |
| Tests | 467 | **483** (all passing); **488** after the review fix below |
| `tsc --noEmit` | clean | clean |
| `npm run build` | green | green (only the existing chunk-size warning) |
| `scripts/m3-qa.mjs` (audio, juice, errors2d) on :4321 | — | every check passes; 0 console errors in 3D and 2D; 60 fps |

New test files: `src/copy.test.ts`, `src/render/three/frame.test.ts`. Extended: `feel.test.ts`, `AudioEngine.test.ts`, `world.test.ts`, `Hud.test.tsx`.

## Bugs

| # | Severity | Bug | Cause | Fix | Regression test |
| --- | --- | --- | --- | --- | --- |
| 1 | Major | The HUD showed "« Fire 18 m behind" (closing-in chevrons, warning colour) under "The fire stopped at your firebreak" (screens 01, 02) | The HUD distance is `fox.x − frontX`. `frontX` includes the backburn flames still running toward the fox beyond the gap, and the HUD had no idea the wild front was held. The stall also flickers off as soon as the wild flames at the gap burn out short of it | `FireWatch.heldX` marks the held wild front. It starts when the "fire stopped" detection fires and ends only when wild fire burns at or past the gap again. The HUD gets `fireHeld`, and while held it shows "Fire stopped {n} m behind" (new copy `hud.fireGapHeld` and `.sr`), measured to the held front, with no chevrons and `data-near=false`. The distance is still honest: sparks can restart it | `feel.test.ts` › "reports the held front only after it has stalled…", `Hud.test.tsx` › "drops the closing-in chevrons…", `copy.test.ts` |
| 2 | Major | "The fire stopped at your firebreak" could fire *after* sparks had already jumped the gap | `frontStalledAtGap` scanned every wild flame from the right and returned the first one sitting at a gap, even with a spot fire burning beyond it | It now only considers the rightmost wild flame | `feel.test.ts` › the same held test (`frontStalledAtGap` is null once a spot burns past the gap) |
| 3 | Major | A dark foreground trunk could sit over the fox and the action while the camera held (screen 05: dead centre between the fox and the spark landing) | `Backdrop.updateFg` placed trunks every 52 m, excluding only ±12 m around refuges in world x. Trunks are at z 4–7, so their screen position is magnified away from the camera, and the M3 camera holds keep them parked | Trunks thin smoothly to nothing (no popping) as their projected position on the strip comes within 13 m of the fox, and are gone inside 7 m. Pure helpers `stripX` and `fgTrunkScale` live in `frame.ts`. Re-shot: trunks now sit at the frame edges, clear of the fox | `frame.test.ts` (projection matches a real `PerspectiveCamera`; the screen-05 case is removed; smooth, monotonic thinning) |
| 4 | Minor | Hiding the tab mid-stinger, or right after the auto-pause, replayed the stinger tail and the pause fade on return (PM edge cases 9, 10) | `setHidden(true)` suspended the context straight after `setPaused` scheduled its 0.15 s fade. Suspending freezes audio time, so the fade and in-flight voices resumed where they froze | Before suspending, the hide cuts all voices and hard-zeros the paused game buses | `AudioEngine.test.ts` › "cuts in-flight sounds and the pause fade when the tab is hidden…" |
| 5 | Minor | After 30 s paused, a menu click or slider preview woke the context, which then suspended again on the very next frame and clipped the sound | `pausedFor` was already ≥ `PAUSE_SUSPEND_S`, so `update()` re-suspended immediately. The ambience preview didn't wake the context at all | UI sounds and previews hold the context awake for `AUDIO.PAUSE_UI_HOLD_S` (1 s) before it suspends again (PM §3.8 rule 3, edge case 12). Hidden tabs still never wake | `AudioEngine.test.ts` › "keeps the context awake for a UI sound after a long pause…", "plays no UI sound through a hidden tab" |

## Review fixes

| # | Severity | Finding | Cause | Fix | Regression tests |
| --- | --- | --- | --- | --- | --- |
| R1 | Minor | The "30 s paused" audio suspend fired at about 15 s on 120 Hz displays and about 12.5 s on 144 Hz. Bug #5's 1 s hold could also let the context thrash between suspended and running during menu use | While paused, `loop.ts` `updateFeel` passed a fixed 1/60 s to `AudioEngine.update()` instead of the frame time. The hold only granted 1 s, so the context suspended again between interactions | `updateFeel` now receives the real frame dt from `tick()`, capped at 0.25 s. Any activity while paused (a pointerdown or keydown unlock, a UI sound, a slider preview, or a sound toggle) resets `pausedFor = 0`. The context then suspends only after a full `PAUSE_SUSPEND_S` of inactivity. This replaces bug #5's 1 s hold, so `AUDIO.PAUSE_UI_HOLD_S` is removed. Hidden tabs still never wake | `AudioEngine.test.ts` › "wakes the context for a UI sound after a long pause and suspends again only after a fresh idle timeout" (replaces the 1 s test), "restarts the paused idle timer on a gesture…", "restarts the paused idle timer when sound is toggled", "plays a click and then a full 1.2 s ambience preview after a long pause without suspending midway", "counts the paused idle timeout in real seconds at a 144 Hz frame rate". `loop.test.ts` › "times the paused audio suspend in real seconds on a 144 Hz display" |

### Investigated, not a bug

- **Movement retune vs refuges.** Commit needs only one grounded frame in the refuge's water. M3 jumps are the same length or shorter than M2's: a tap at push speed goes 4.4 m vs 6.2 m (a dash tap 6.7 vs 9.9), and a full hold is equal at 8.2 m. So an accidental hop over a stream (5–8 m wide) is *less* likely than before. `COAST_DECEL` 4 only applies when not braking, and braking (`FOX.BRAKE` 16) is unchanged. A 40-seed bot comparison (M3 vs `?feel=0`) gave the same commit totals: 437 vs 423 rabbits sheltered, 440 vs 435 when jumping. Guarded by a new `world.test.ts` case: a fox dashing flat out through the first stream (seeds 1–8, both tunings) always stands in its water for at least one frame.
- **D6 scoring.** A straggler reaching a refuge whose rabbits are already escaping is scored exactly once. It gets its own `refugeBanked` (n = 1) and its own `rabbitsEscaping` (n = 1), and the escaping rabbits are never recounted. New test in `world.test.ts`.

## New coverage

- **Sim (D6):**
  - a straggler at an escaping or banked refuge is scored once;
  - a fox running flat out stands in stream water for at least one frame under both tunings;
  - escape determinism was already covered.
- **FireWatch:**
  - "fire stopped" `first` goes to the first firebreak stop of the run only; a second firebreak gets `first: false`;
  - `reset()` clears the held state and the stopped and sparks callouts;
  - the held state survives burn-out at the gap and is released by a spark past it.
- **Audio:**
  - a single context across start, run-over, restart and quit cycles;
  - in-flight voices are cut on hide;
  - the context stays awake for UI sounds after a long pause;
  - no wake while hidden.
  - "No context before a gesture" and "never while sound is off" were already covered, and mute persistence is covered in `settings.test.ts`.
- **Copy:** every M3 backburn, D6 and D7 key exists and is non-empty; "Saved by your backburn"; the "fire never stops" lines; `hud.fireGapHeld` formatting.

## Coverage gaps (manual or [B] items)

- **Loudness balance and the feel of each sound.** Offline peak and RMS only prove nothing is silent or clipping (decision 29). Someone needs to listen.
- **Haptics on real hardware.** This needs an Android Chrome device and a gamepad with rumble. Unit tests cover gating and rate limits only.
- **iOS `interrupted` context** (phone call or Siri, edge case 6). This is untestable with the fake context.
- **2D renderer readability.** Ash stubble, the "Firebreak" label and spark arcs are only checked for zero console errors in 2D, not visually.
- **Foreground trunk thinning.** Verified in screenshots and by the pure helper. The transition while running at speed hasn't been eyeballed on a low-end device.
- **HUD hold wiring.** `loop.ts` wiring of `fireHeld` and `fireGap` is covered end to end only by the screenshot script, not by a unit test.
- **Messaging tension.** The escape screenshot shows "Fire stopped 23 m behind" beside the D7 hint "The fire won't stop. Run on to the next stream." Both are true (it's held now and will resume), but a playtest should confirm players read them as consistent.
