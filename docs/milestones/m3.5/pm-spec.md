# M3.5 Visual fidelity: PM spec

Inputs: [architecture](architecture.md), [GAME_DESIGN](../../GAME_DESIGN.md) §4.1b, §6 (M3.5), §7 D6–D8, and [M3](../m3/README.md) with its [decisions](../m3/decisions.md). Baseline numbers below are M3's measured results.

Owner's words:
- *"I would like the trees, hills and the fire to overall feel more realistic."*
- *"The rendering is fine, just need the graphics to be more realistic."*
- *"A permanent soft music like meditation in the background would also be nice."*

## 1. Goal

Make the forest, hills and fire look grounded and believable (D8, *grounded stylized*), and add a soft meditative music bed. Everything M3 made readable must stay readable, and desktop must not lose frames.

## 2. User stories

1. As a player, I want the trees, hills and fire to look like a real forest burning, so the run feels tense and beautiful, not like flat cut-outs.
2. As a player, I want to see trees scorch before they catch, so I can tell where the fire is about to go.
3. As a player, I want calm, slow music behind the fire and wind, so a run feels meditative between the dangerous moments.
4. As a player who finds music distracting, I want to turn the music down or off on its own, without losing the effects I rely on.
5. As a player on a phone or slow laptop, I want the game to stay smooth even if it looks simpler.
6. As a player with motion or flash sensitivity, I want the new swaying, flickering and light effects to respect my settings.
7. As a returning player, I want my music level remembered.

## 3. Acceptance criteria

"Same seed and time" means the Playwright autopilot at a fixed `?seed=` and sim time, as in the M3 screens. Tiers are forced through Settings → Graphics level. Screens go in `screens/`, named like M3's.

### 3.1 Guardrails
1. `src/sim/**` has no diff. All existing tests pass, and the determinism tests give byte-identical outcomes.
2. No new runtime dependencies, and no image, model or audio files are downloaded. All geometry, textures, the LUT and the music are generated in code.
3. `src/render/pixi/**` has no visual change (2D gets the music only).
4. Every tunable number is in `config.ts` (`ART` and `MUSIC` blocks). Every visible string is in `copy.ts`.
5. Every sim tree on the play strip is drawn on every tier. Tiers reduce only backdrop trees and detail, never the trees that burn in play.

### 3.2 Trees
6. There are 3 species (pine, fir, birch or aspen), each with 3 variants. Each mesh is ≤ 400 triangles (unit test), with irregular, jittered layers, not perfect cones.
7. Species and variant come from the tree id only. The same seed always gives the same species at the same spot (unit test). The sim's tree height still sets the scale.
8. In the calm-forest screen, all 3 species are visible, and crowns show a dark-inside-to-light-tips gradient. Trunks show bark striation on High and Medium.
9. Trees sway in the vertex shader. Amplitude rises with the sim wind and with height, and neighbouring trees are out of phase. Sway is off in reduced motion (AC 31).
10. Burn stages read in order: **green → scorched → burning → charred**. Scorch browns the crown from the bottom up before ignition, driven by a read-only lookup of the fire grid. In the fire-approaching screen, at least one tree ahead of the flames is visibly scorched but not burning.
11. Charred trees are black skeletons with branch stubs and glowing cracks that cool over about 10 s, as in M2.
12. Backdrop trees use the same species at lower detail. The far layer is a canopy silhouette band, not single cones.

### 3.3 Hills, ground and sky
13. Ridges are 3D heightfield strips with visible depth: rock on steep faces, grass and needle tint on flats, and darker creases.
14. Aerial perspective: each farther ridge is lighter, less saturated and closer to the sky colour. As the fire nears, the haze on the fire side warms toward smoke.
15. Near ground shows a litter and soil detail texture and scattered rocks and logs. Props are the same for the same seed and chunk, and never sit on the gameplay line (z = 0) or in a stream.
16. The sky shows soft cloud bands. At high fire intensity the sun turns orange through the smoke.

### 3.4 Fire, smoke and embers
17. Flames use the noise-driven shader on the existing batched quads: white-yellow core, orange body, red tips, soft edges, and visibly moving shapes (not a scaled static card).
18. Fire adds no draw calls: one material per batch, as in M3 (unit or debug-counter check).
19. Smoke is two-tone (lit warm from below, cool from above). It grows, rises and shears with the wind, and it's denser near the front.
20. Embers are motion-stretched streaks with varied lifetimes that curl upward.
21. Firelight flickers in intensity and visibly lights tree crowns and ridges near the front, not only the ground.

### 3.5 Lighting and grade
22. A directional sun and a hemisphere sky light replace the flat ambient. The sun warms as fire nearness rises.
23. Shadows: High has one 1024 shadow map cast by trees, the fox and props. Medium and Low have blob shadows under the fox, rabbits and trees.
24. A procedural 32³ LUT with ACES tone mapping blends from a **calm** to a **fire** grade by `nearness`. The LUT is monotonic and in range (unit test). Calm running still reads cool teal and green (§4.3 colour journey), and amber takes over near the fire.
25. A gentle vignette is added. It never hides HUD content or the fox.

### 3.6 M3 readability must not regress
Checked in the before/after screens for backburn, firebreak, fire stopped, sparks jumped and escape:

26. **Ash:** the burnt strip stays grey-white. Its mean luminance is ≥ 1.5× the adjacent live ground, and within 10% of M3's at the same seed and time, including under the fire grade and in reduced flash. The charred rim still marks the gap's width, and stubble and stumps still show.
27. **Firebreak label:** the DOM "Firebreak" pill still appears once per run over the gap for 8 s, and isn't covered by new props, foreground trunks, light shafts or the vignette.
28. **Fire stopping:** at the gap, flames still gutter (≤ 35% of their height within 1.2 s), sparks fizzle, smoke turns pale, the camera pulls back and the callout shows. The pale "stopped" smoke must look clearly lighter than the new dark front smoke.
29. **Backburn vs wildfire:** backburn flames stay low (≤ 50% of wildfire height), amber and leaning with the wind, using their own colour ramp. A first-time viewer of the backburn screen can point to which fire is the player's (playtest check, 3 of 3 people).
30. **Characters and markers:** the fox, rabbits and refuge marker keep ≥ 3:1 contrast against their local background in every screen, measured from pixels. Spark-jump arcs and escaping rabbits stay visible.

### 3.7 Reduced motion and reduced flash
31. **Reduced motion:** no tree sway, no flame turbulence scrolling, no smoke shear churn and no cloud drift. Flames still flicker in brightness. Smoke still rises slowly. Ember streak stretch is off.
32. **Reduced flash:** firelight flicker amplitude is at most half of normal, light shafts are off, and no full-screen or large-area luminance change happens more than 3 times a second (WCAG 2.3.1). Grade swings between calm and fire are eased over at least 1 s.
33. Both settings work on every tier, apply immediately without a restart, and the 2D view keeps its M3 behaviour.

### 3.8 Performance (3D, autopilot, audio and music on)
34. **High (desktop):** 60 fps average and 5th percentile; draw calls ≤ 80 (median and max); light shafts and the shadow map on.
35. **Medium (desktop, forced):** 60 fps average and 5th percentile; draw calls ≤ 70; no shadow map, no light shafts.
36. **Low (forced):** fps average no lower than M3's Low at the same seed; draw calls no more than M3's Low; no shadows, no LUT, the simple flame shader and fewer backdrop trees.
37. The tier manager may step down mid-run. A step changes detail only (never tree species, positions or gameplay) and causes no frame longer than 100 ms.
38. 20 restarts: geometry and texture counts after the first run don't grow; one AudioContext; live audio nodes stay bounded (no growth across restarts).
39. Bundle (gzip): Three chunk ≤ 199.1 KB (M3 174.1 + 25); entry ≤ 68.4 KB (M3 62.4 + 6); Pixi chunk ≤ +1 KB.
40. Results per tier are recorded in the milestone README, as M3 did.

### 3.9 Music bed
41. **Sound:** slow pads (long attack and release), a drifting calm modal progression with chord changes every 8–16 s, and sparse bell or pluck notes from a pentatonic set. No beat and no percussion. It's generative, so there's no audible loop point.
42. **Never more than 8 music voices** at once (unit test with the fake context).
43. **Level:** at default volumes (Master 80, Music 40) a 30 s offline render peaks ≤ −20 dBFS, with RMS at least 3 dB below the M3 fire bed's RMS (−40.4 dBFS). It's never silent for more than 4 s, and has no clicks (no sample-to-sample jump above the limiter's ceiling at note starts and ends).
44. **Routing:** a music bus sits under master. Master and Music volume both scale it. Effects and Ambience sliders don't affect it.
45. **Ducking:** for big cues (banked, firebreak, fire stopped, run over) music drops about 4 dB within 0.2 s and recovers over 2 s. Overlapping cues don't stack the duck.
46. **Start:** nothing audio is created before the first gesture (the M3 unlock rule, test). Music fades in over 3 s from that gesture, on the title screen or in a run.
47. **Continuity:** music keeps playing through run over, restart and quit-to-title, without restarting its progression or leaving a gap.
48. **Pause:** music lowers by 6 dB over 0.3 s while the game buses fade out, so menus stay calm and the Music slider can be heard. After 30 s of inactivity in pause (M3 #34 timer), music fades out over 2 s, then the context suspends. Resume restores music over 2 s. (Deviation from the architecture's "fades the same way as the game buses"; see §7.)
49. **Hidden tab:** music fades out within 0.1 s and the context suspends, as M3. On return it fades back in over 2 s from the current place in the progression, with no burst of notes missed while hidden.
50. **M key and Sound switch:** M toggles all sound including music, with the M3 fades and toast. Sound off means no music.
51. **Settings:** a Music volume slider (0–100, default 40, step 1) sits between Master and Effects. Moving it changes the live music within 0.1 s. It has the same keyboard, label, value and `aria-valuetext` behaviour as the M3 sliders.
52. **Persistence:** the value is saved as `volMusic` in the existing `emberrun.settings` record (still `v: 1`). Missing or invalid values load as 40, numbers are clamped to 0–100 and rounded, and other settings are untouched (unit tests).
53. **`?feel=0`:** no music, as no AudioContext is created in that arm (M3 #5). The slider is shown but inert, like the rest of the Sound section.
54. **Both views:** music behaves the same in 3D and 2D, and through a switch between them.
55. The `?debug=1` `audio()` hook reports music voices, the bus gain and the scheduler state, for scripted checks.

## 4. Content spec

The Copywriter may polish these; keys and meanings are fixed. M3 conventions apply ("volume", never "bus" or "track").

```ts
// New slider, between Master and Effects
'settings.volume.music': 'Music volume',
'settings.volume.music.desc': 'Soft background music.',

// Updated: the switch now covers music too
'settings.sound.on.desc.kbd': 'Music, fire, wind, footsteps and cues. M turns it on or off.',
'settings.sound.on.desc.touch': 'Music, fire, wind, footsteps and cues.',
```

Value and value text reuse `settings.volume.value`, `settings.volume.valuetext` and `settings.volume.valuetextZero`. No new toasts, callouts or HUD text. The "Tap to enable sound" line stays unbuilt (M3 copy §4): music starts on the first gesture without explanation.

## 5. Edge cases

1. **Low tier (auto or forced):** play-strip trees all draw; only backdrop density and effects drop. Readability ACs 26–30 still pass on Low, which has no LUT or shadows, so the ash and flame colours must work without them.
2. **Mid-run tier change:** detail swaps in place. Burn states, scorch and char carry over, and nothing is re-randomised.
3. **WebGL context lost:** M3 behaviour stays (auto-pause, retry, 2D offer after a second loss). On restore, the shadow map, LUT and procedural textures are rebuilt, with no console errors. Music follows the pause rule (AC 48) and isn't interrupted by the loss itself.
4. **2D fallback (forced, automatic or after a loss):** visuals are the M3 2D look. Music and the slider work identically, and the switch doesn't restart the music.
5. **Tab hidden while music plays:** AC 49. When hidden while paused, the tab stays suspended until visible and resumed. No double fade-in if it was already fading.
6. **Music volume 0 (or Master 0, or Sound off):** the scheduler stops creating notes, so there's no CPU cost and nothing to leak. Raising the volume again fades music in over 2 s without a burst of queued notes.
7. **Restarts:** music continues (AC 47). 20 fast restarts never stack a second music instance or grow the node count.
8. **First gesture is on the title or Settings screen:** music starts there. If the context fails to start, retry silently on the next gesture, as M3.
9. **Audio unavailable:** the slider is hidden with the rest of the Sound controls, and the M3 "Sound isn't available" note shows. Visuals are unaffected.
10. **Storage blocked or corrupt:** the default of 40 is used and the game doesn't throw (the M3 `SafeStorage` path).
11. **Very long run (10+ min):** the music still varies (no stuck chord or voice), and the voice count stays ≤ 8.
12. **Strong wind:** sway stays bounded and never moves a crown more than about 0.5 m, so trees never visually cross the fox or the gameplay line.
13. **Backburn lit in heavy smoke:** the amber backburn flames and the Firebreak pill stay visible through smoke and haze.

## 6. Out of scope

| Item | Why |
| --- | --- |
| Adaptive music (layers that react to the fire) | M29 builds on this bed. A calm constant bed is what the owner asked for |
| Title-screen music before any gesture, and the "Sound starts when you press Play" line | Browsers block it. Revisit in M29 (M3 copy §4) |
| A 2D art pass | 2D is the fallback, and the cost isn't justified. It gets the music only |
| New fox and rabbit models | The owner asked about trees, hills and fire. Characters read well today |
| Photorealism, texture or model files, glTF | D8: grounded stylized. Files break the no-asset-pipeline and bundle budgets |
| Sim, camera, gameplay or tuning changes | D8 and owner: "the rendering is fine". Determinism must stay byte-identical |
| Smoke that limits visibility | A gameplay system, M4 |
| Day/night, weather and new biomes | M17–M20 |
| Water surface upgrade | Not requested, and the streams already read |
| Player choice of music track, or user-supplied music | Adds UI and files for no requested value |
| Real-phone fps verification | No device in the loop. Low tier is checked on desktop; the phone check stays pending, as in M2 |

## 7. Open questions (with defaults)

1. **Does pause silence the music?** The architecture says music fades on pause like the game buses. **Default: no.** Music lowers by 6 dB and keeps playing (AC 48) until the 30 s idle suspend. Reasons: the owner asked for *permanent* music, a silent pause would make the Music slider in the pause menu impossible to judge by ear, and a meditative bed suits a menu. Record this in `decisions.md` if accepted.
2. **Mode and key.** **Default:** D Dorian, with Lydian colour on some chords, as the architecture suggests. To be confirmed in the owner's listening pass, which is needed before M3.5 is marked shipped.

## E2E coverage

Added by QA for M3.5 (see [m3.5/qa-report.md](qa-report.md)). Run with `npm run e2e`. [E2E] marks criteria with an asserting Playwright test; the others stay covered by unit tests (`npx vitest run`), the scripts in `scripts/` or the manual/playtest protocol.

| Criterion | Tag | Test (file › name) |
|---|---|---|
| AC 18, 23, 34–36 (shader compile on every tier, draw calls > 0) | [E2E] | `e2e/m35-visual.spec.ts` › the {high,medium,low} tier renders a run with no WebGL or shader errors in the console |
| Decisions #9 (owner bug): no foreground trunk in the central 64% | [E2E] | `e2e/m35-visual.spec.ts` › no foreground trunk enters the central 64% of the screen over a 60 s autopilot run ({desktop,portrait,ultrawide}) |
| AC 8, 13–17, 22, 24–25 (look): visual baselines | [E2E] (screenshot) | `e2e/m35-visual.spec.ts` › calm forest, fire approaching and firebreak frames match their baselines ({desktop,portrait,ultrawide}) |
| AC 27 Firebreak label | [E2E] | `e2e/m3-feel.spec.ts` › the backburn shows the Firebreak label over the gap exactly once |
| AC 38 20 restarts flat | [E2E] | `e2e/m2-renderer.spec.ts` › 20 restarts keep geometry, texture, canvas and audio counts flat |
| AC 42 ≤ 8 voices; AC 44 music bus; AC 46 start after gesture; AC 55 debug hook | [E2E] | `e2e/m35-visual.spec.ts` › no music exists before a gesture; after Play the music bus fades in and the scheduler plays notes |
| AC 48 Pause −6 dB | [E2E] | `e2e/m35-visual.spec.ts` › pause lowers the music by about 6 dB and resume restores it |
| AC 51 Music slider; edge case 6 (volume 0) | [E2E] | `e2e/m35-visual.spec.ts` › the Music slider at 0 stops the music on its own; raising it brings the music back |
| AC 52 Persistence of volMusic | [E2E] | `e2e/journey.spec.ts` › title, play, pause, settings, resume, run over, run again and reload keep working with no console errors |
| AC 1–7, 9–12, 26, 28–33, 37, 39–41, 43, 45, 47, 49–50, 53–54 | unit / scripts / manual | Not E2E: sim diffs, per-pixel luminance/contrast, fps and bundle budgets, offline loudness and ducking are covered by vitest, scripts/m35-shots.mjs and scripts/m35-pacing.mjs |
