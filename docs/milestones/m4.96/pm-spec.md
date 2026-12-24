# Ember Run — M4.96 Product Spec: Everything else on screen

Source of truth for *how*: [`architecture.md`](architecture.md). Visual values (ash colours, shimmer and sheet-base constants, halo size, owlet and owl marks, panel opacity, scroll-cue look): `design-spec.md`. Exact strings: the Copywriter's pass. This doc owns **what the player sees and how we prove it**.

Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). Findings M96-1 to M96-21, with screenshots, root causes and targets: [fidelity-audit.md, M4.96 audit](../../fidelity-audit.md#m496-audit-2026-12-23). Gate: [README, fidelity gate](../../README.md#fidelity-gate-owner-rule-2026-12-20). The architect approved the audit's priorities under the owner's delegation (recorded in the milestone README).

**Presentation and UI only.** `src/sim`, seeds, GOLDEN, rules tables, actor hit areas and speeds, and gameplay are unchanged. The 2D (Pixi) renderer is untouched. Trees are M4.95's; this milestone doesn't touch tree files.

Verification tags (every criterion has exactly one primary tag):
- **[Unit]** Vitest on the pure helpers and config values the architecture names (shimmer band and weight, foreground-trunk cull, `soaked` toast merging, run-over labels, ash and halo colour/size checks), beside the existing tests (`post.test.ts`, `fgTrunk.test.ts`, `feedback.test.ts`, `RunOver.test.tsx`, `TitleScreen.test.tsx`, `Settings.test.tsx`, `copy.test.ts`, `terrain.test.ts`, `props.test.ts`, `species.test.ts`).
- **[E2E]** Playwright spec `e2e/m496-ui.spec.ts` (new), plus updates to existing specs. Fixed `?seed=`, driven through `window.__ember`, `renderer=2d` for UI checks. Written and type-checked locally (`npm run typecheck:e2e`); **runs only in GitHub CI**, never locally. Screenshots are `info.attach` only.
- **[Visual]** `scripts/m496-shots.mjs` after-shots at the audit's seeds, distances and scenes, on High, Medium and Low, desktop 1280×720 @2× and phone 390×844 @2× (phone shots emulate touch, so the coarse-pointer path runs), reviewed by the art director side by side with the named `a-*` audit shot. Screens stay local (gitignored).
- **[Perf]** `scripts/m495-perf.mjs` against this milestone's baseline build, and `npm run build` size output, reported in the milestone README.

Each criterion names its finding (**M96-n**) and, for visuals, the audit shot that is its gate. "Optional" criteria belong to the architecture's *if time* items: if the item is attempted, its criteria are binding; if it isn't, the finding stays open in the audit with its reason, and the milestone can still close.

Tier facts this spec relies on:

| Tier | Heat shimmer | Bloom (glow) | Flame octaves | Notes |
| --- | --- | --- | --- | --- |
| High | on (not under reduced motion) | on | full | the only tier with shimmer |
| Medium | off | on | full | |
| Low | off | off | one | M96-17 lives here |

---

## 1. Goal

Nothing else on screen in the current game reads as placeholder: burnt ground looks like burnt earth, fire meets the ground instead of standing on it like paper, the fox carrying an ember is still clearly a fox, props, water and the frame edges hold up in fire light, owlets and the owl read at phone size, and the title, Settings, run-over and toasts are clean and legible, at every tier, on desktop and phone.

## 2. User stories

1. As a **player who just backburned a meadow**, I want the safe ground to look like dark, burnt earth with embers at its edge, so it reads as "burnt, so safe" and not as a snowfield.
2. As a **player watching a wide fire scene on High**, I want heat haze only just above the flames and fire that grows out of glowing ground, so the fire looks real and the background doesn't wobble.
3. As a **player carrying an ember**, I want to see the fox's face with a small glow at its mouth, so I always know where my fox is and what it's carrying.
4. As a **player running past rocks and logs in fire light**, I want sooty, dark rocks with a warm rim and logs that glow only in their cracks, so the scene stays grounded and the bright things on screen are the fire.
5. As a **player sheltering in a stream while the fire passes**, I want water that catches the fire's light instead of showing white paper chunks, so the refuge looks like water.
6. As a **player on a phone**, I want owlets and the parent owl to read as owls at a glance, How to play to list the touch controls I actually use, and Settings panels to show me there's more below, so I can play without guessing.
7. As a **player opening Settings from the title or from pause**, I want a clean, readable panel with nothing showing through it, so I can find and change a setting quickly.
8. As a **player finishing a run**, I want the run-over stats to line up in a tidy grid, so I can read my result at a glance.
9. As a **player who steps in and out of a stream**, I want one "Soaked" message, not two stacked ones, so the HUD stays calm.
10. As a **keyboard or screen-reader player**, I want focus order, focus rings and announcements to behave exactly as before (rings only when I navigate by keyboard), so nothing I rely on breaks.
11. As a **player with reduced motion or reduced flashing on**, I want no new wobble, flicker or pulse from any of these changes.
12. As **the owner**, I want to put each audit screenshot next to its after-shot and see the finding fixed, with the game no slower.

## 3. Acceptance criteria

### 3.A Ground (M96-1, M96-6, M96-8)

1. **M96-1 Ash reads as burnt earth.** All burnt and backburned ground is mostly charcoal (about `0x3a3734`–`0x4a4744`) with sparse mid-grey ash patches and no light-grey areas; the meadow refuge reads as burnt earth, not snow or concrete, at High, Medium and Low, calm and fire-lit. Gate: `a-meadow-high-2x` (and its Medium and Low siblings), `a-burnt-high-2x`. **[Visual]**
2. **M96-1 Colour floor.** The ash base, floor and patch colours in `ART.ASH` all have CIE L\* below 35, except the mid-grey patch colour, which is below L\* 55; the fleck colour is no lighter than the patch colour. **[Unit]**
3. **M96-1 Fewer flecks.** Pale flecks are about 70% fewer than baseline (the density or threshold value in config falls by at least 65%), so no area of ash reads as speckled snow at 2×. **[Unit]** on the config value, confirmed in the gate shots.
4. **M96-1 No self-light under fire.** Burnt ground has no self-light while the fire grade is up (self-light term 0 when the grade is active); in fire light the ash darkens or warms and never turns pink-grey. Gate: `a-stream-fire-high-2x`, `a-fire-stopped-high-2x`. **[Visual]**
5. **M96-1 Ember warmth at live edges.** Ash within a few metres of still-burning cells warms toward ember (a low, dull red-orange), fading out with distance, so the boundary between burning and burnt reads. Under reduced flash the warmth is steady (no pulsing). **[Visual]**
6. **M96-1 Stubble.** Charred stubble on ash reads as low, dark texture against the charcoal, never as black spikes on a pale field, at all tiers. Gate: `a-meadow-high-2x`. **[Visual]**
7. **M96-1 Meadow mechanic still reads.** The meadow refuge's dashed boundary, the fox and its followers stay at least as readable on the darker ash as in the baseline shots (fox and rabbits separate from the ground at phone size). **[Visual]**
8. **M96-6 Far ground band.** The back terrain floor is never lighter than the tree impostors standing on it, in calm and fire light: its fog is capped at the impostors' value and its aerial tint is the horizon colour × 0.6. Gate: `a-burnt-high-2x` (y 550–650), `a-actor-medium-calm-2x`, `a-wide-high-s2-calm120-2x`, `a-actor-high-owl-2x`. **[Visual]**
9. **M96-6** The floor fog cap and aerial tint are pure values or helpers in config/`ground.ts` with a test showing the floor's aerial colour is darker than the impostor aerial colour for the calm and fire palettes. **[Unit]**
10. **M96-8 Frame bottom.** No pale band shows below the ground at the bottom of the frame at any seed, tier or camera height; the front apron reaches +40 m and the renderer's clear colour equals the ground body colour. Gate: `a-crop-bottomedge-high-2x` (seed 4 at about 1,105 m). **[Visual]**
11. **M96-8** The apron extent constant is ≥ 40 m and the clear colour is derived from the ground body colour (not a separate literal). **[Unit]**

### 3.B Fire (M96-2, M96-3; optional M96-18, M96-21)

12. **M96-2 Shimmer only near flames (High).** No visible bending of trees, ridges or terrain more than 2 m from a flame; the haze sits in a thin band just above flame tops, within about ±4 m of the burning columns in x. Gate: `a-rock-fire-high-2x` (tree at x≈300), `a-fire-stopped-high-2x`, `a-wide-high-s2-mid200-2x`, `a-crown-fire-high-2x`. **[Visual]**
13. **M96-2 Shimmer limits.** The shimmer offset amplitude is ≤ 0.0006 (UV) at full strength, its spatial frequency is about 3× the baseline, and the band helper returns zero weight outside the ±4 m band and above the thin vertical band. **[Unit]** (band and weight helper in `post.test.ts`).
14. **M96-2 Dark pixels don't move.** The shimmer is weighted by flame-pass luminance: a dark backdrop pixel (luminance below the design-spec threshold) gets zero offset. **[Unit]** (weight helper) and **[Visual]**.
15. **M96-2 Tiers and reduced motion.** Shimmer is off on Medium and Low, off under reduced motion on High (shimmer strength 0), and off on the title screen when no fire front exists, as today. **[E2E]** (High, reduced motion on, fire on screen: the shimmer strength uniform reads 0 across rendered frames; documented private-field read until M5 diagnostics).
16. **M96-3 No paper-sheet bases.** Flame sheets meet the ground with a noise-eroded, feathered base (bottom 15–20% of the card), so a fire line never ends in a straight horizontal edge, at every tier, in wide and close views. Gate: `a-rock-fire-high-2x` (base at y≈910), `a-fire-close-high-2x`, `a-stream-fire-*`, `a-wide-high-s1-calm60-2x`. **[Visual]**
17. **M96-3 Jitter is stable.** Each sheet card's base height is jittered within ±0.15 m and its z within ±0.3 m, derived from the card's column/index (not `Math.random`, not time), so the same card has the same offset every frame and in every run at the same seed; nothing pops or swims. **[Unit]**
18. **M96-3 Glowing ground strip.** A low additive glow strip runs along the ground under each burning line, so fuel contact reads as glowing ground. It is part of the existing fire batch where possible (draw-call budget, criterion 52). Under reduced flash it is steady; under reduced motion it doesn't animate. **[Visual]**
19. **M96-3 Glow doesn't blow out.** On High and Medium the strip stays below the bloom threshold or adds no visible bloom halo wider than the strip; on Low (no bloom) it reads as dim ember light, not a solid orange bar. **[Visual]**
20. *(Optional, M96-18)* **Spot-fire tufts.** Small spot fires are 2–3 narrower cards staggered in height, reading as small flames, not flat orange triangles or cones, at under 30 px; no extra draw call. Gate: `a-crop-hotprops-high-2x`, `a-rock-fire-high-2x`. **[Visual]**
21. *(Optional, M96-21)* **Fire-stopped beat.** After "Fire stopped", flame cards on the stopped columns collapse over about 2 s (render only) to a low residual flame that still reads as burning while those cells burn, and a steam puff rises at the bank. Sim cell intensity, heat and timing are unchanged. Under reduced motion the collapse is a short fade with no shrink animation; under reduced flash the steam and flames don't flicker. Gate: `a-stream-fire-high-2x`, `a-motion-fire-high-3-2x`. **[Visual]**
22. *(Optional, M96-21)* The collapse factor is a pure function of time since the stop and column state (1 before the stop, falling to the residual floor by about 2 s, never 0 while the cell burns). **[Unit]**

### 3.C Props, water, foreground (M96-5, M96-7, M96-9)

23. **M96-5 Hot rocks.** Boulders near fire go darker and sooty and gain only a warm rim; they never turn salmon-pink or blow out into flat blobs, at any tier. Gate: `a-crop-hotprops-high-2x`, `a-fire-close-high-2x`, `a-stream-fire-*`, `a-actor-low-fire-2x`. **[Visual]**
24. **M96-5** Props have a per-material fire-light gain cap (about 0.5, in `src/config.ts`), and the capped rock colour at full fire light stays below the bloom threshold luminance. **[Unit]**
25. **M96-5 Logs.** Burning logs have a charcoal base with emissive only in the crack mask; no log reads as a flat saturated orange-red slab. Gate: `a-meadow-high-2x`. **[Visual]**
26. **M96-7 Stream foam.** In fire light, foam is tinted by the scene's light and grade, with alpha ≤ 0.25; no opaque white paper or ice chunks, including near the camera on phone. Gate: `a-stream-fire-high-2x`, `a-firebreak-high-2x`, `a-motion-fire-high-3-2x`, `a-stream-fire-high-m390`. **[Visual]**
27. **M96-7 Distance and angle.** Foam flecks fade as they grow large on screen near the camera and thin out at grazing angles, so a stream on a back slope never reads as a white ribbon. Gate: `a-meadow-high-2x`, `a-rock-fire-low-2x`. **[Visual]**
28. **M96-7 Calm water unchanged.** Calm water at gameplay distance still passes (colour, banks, foam at the bank edge visible but subtle) at every tier. **[Visual]**
29. **M96-9 Foreground trunk.** No hair-thin dark line ever runs down the frame: a foreground trunk is culled when its screen scale is below 0.35, or its opacity fades with its width so it is invisible before it is thin. Gate: `a-crop-line-high-2x`, `a-ui-howto-2x`, `a-actor-high-calm-2x`, `a-rock-fire-low-2x` (left edge). **[Visual]**
30. **M96-9** `fgTrunkScreenScale` (or its caller's visibility helper) culls, or reports zero opacity, for every scale below the threshold, and existing `fgTrunk.test.ts` cases still pass. **[Unit]**

### 3.D Actors (M96-4, M96-10)

31. **M96-4 Fox, not orb.** While the fox carries an ember, its face is visible at gameplay scale on desktop and phone; the ember shows as a small bright core at the mouth with a soft halo behind the head, never an orb bigger than the head. Gate: `a-fire-stopped-high-zoom-2x`, `a-wide-high-s2-calm120-fox-2x`, `a-actor-low-fire-2x`, `a-meadow-high-2x`, `a-rock-fire-high-2x`. **[Visual]**
32. **M96-4 Halo limits.** Halo radius is about r × 0.8 (r = the carried-ember radius) and below the fox head width; halo alpha ≤ 0.45; the halo is drawn behind the head (z offset negative relative to the head). **[Unit]** (config values against the fox head width).
33. **M96-4 States still read.** The fading state (last 3 s) is still distinguishable from a fresh ember at phone size (smaller or dimmer); under reduced flash, neither state flickers; the fox's face light from the ember is unchanged. **[Visual]**
34. **M96-10 Owlets read as owls.** At gameplay scale (about 12–14 css px, now ×1.3 visually), an owlet shows ear tufts, a pale facial disc and two dark eye dots, at High, Medium and Low, calm and fire-lit; none reads as a mushroom. Gate: `a-actor-high-calm-2x` (x 1320/1415), `a-actor-medium-calm-2x`. **[Visual]**
35. **M96-10 Scale is visual only.** The owlet's ×1.3 is applied in the render species only; sim hit areas, pickup reach and speeds are unchanged (GOLDEN passes, criterion 57). An owlet riding on the fox's back doesn't hide the fox's head or ears. **[Unit]** (render scale value; sim untouched) and **[Visual]** for the ride.
36. **M96-10 Owl swoop.** The parent owl's swoop shows spread wings with a dark leading edge and visible primaries, reading as a bird, not a brown and white smear. Gate: `a-crop-owl-swoop-high-2x`, `a-actor-medium-calm-2x`. **[Visual]**

### 3.E UI (M96-11 to M96-14)

37. **M96-11 Title Settings is clean.** With Settings open from the title, no title, wordmark or menu text is legible through the panel: the title column is dimmed to opacity ≤ 0.15 (it is already `inert`), or the panel is at least 97% opaque. Gate: `a-ui-settings-2x`, `a-ui-settings-m390`. **[E2E]** (open Settings from the title, assert the title column's computed opacity ≤ 0.15 or the panel background alpha ≥ 0.97, and that the title column is inert or `aria-hidden`).
38. **M96-11 Restored on close.** Closing Settings (Back, Esc, or scrim click) restores the title column to full opacity and returns focus to the Settings button, as today. Under reduced motion the dim and restore are instant. **[E2E]**
39. **M96-11 Flyouts and sheets.** While How to play or Goals is open as a phone bottom sheet, title text behind the sheet doesn't read through the sheet (sheet surface ≥ 97% opaque or the title dimmed), and the sheet backdrop still closes it on tap. On desktop, the docked popover never overlaps the wordmark (unchanged). **[Visual]**
40. **M96-11 Scroll cue.** Any Settings panel (title and pause) and any flyout sheet whose content overflows shows a bottom fade with a scroll cue while there is more content below. Gate: `a-ui-settings-2x`, `a-ui-settings-m390`, `a-ui-pause-settings-2x`. **[E2E]** (phone viewport, pause → Settings and title Settings: the cue is visible when content overflows).
41. **M96-11 Cue behaviour.** The cue hides when the panel is scrolled to within 8 px of the bottom, shows again when scrolled up, isn't shown when content fits, and updates on resize, orientation change and content change (for example the sound-off note appearing). **[Unit]** (the overflow helper) and **[E2E]** for one scroll-to-bottom check.
42. **M96-11 Cue doesn't block.** The cue and fade are decorative (`aria-hidden`, not focusable, `pointer-events: none`); scrolled to the bottom, the last control (Back) is fully visible and clickable; tabbing to a control below the fold scrolls it fully clear of the fade. **[E2E]**
43. **M96-12 Run-over grid.** Every run-over stat label fits on one line at 1280×720 and 390×844 with the default font size, and values in the same grid row share a baseline (top of each value within 1 px), including when "Still sheltering" shows. Gate: `a-ui-runover-2x`, `a-ui-runover-m390`. **[E2E]** (`renderer=2d`, both viewports).
44. **M96-12 Label.** The backburn stat uses the new short label from `copy.ts` (Content spec), and `copy.test.ts` and `e2e/m3-feel.spec.ts` are updated to it as stale-by-design. The `dt`/`dd` pairing and screen-reader reading order are unchanged. **[Unit]**
45. **M96-13 Title actors on their own lane.** On the title screen the walking fox and rabbit stay in a lane below the menu row and the prompt, never behind them, at 1280×720 and 390×844 (portrait) and in phone landscape. Gate: `a-ui-title-2x`. **[Visual]**
46. **M96-13 Hint contrast.** The "Press Enter to play" / "Tap to play" prompt and the "·" separators in the title link row reach ≥ 4.5:1 contrast against the brightest backdrop pixel behind them in the gate shots (calm title scene, all tiers). Gate: `a-ui-title-2x`. **[Visual]** (contrast measured from shot pixels and reported).
47. **M96-13 Heading focus ring.** When How to play opens (first launch, tap, or click), its heading takes focus with no visible ring; when it opens from the keyboard, the ring shows (`:focus-visible` only). Gate: `a-ui-howto-m390`. **[E2E]** (open by tap on a touch viewport: heading's computed outline is none; open by Enter: outline visible).
48. **M96-13 Touch controls on touch devices.** On a coarse-pointer device, How to play lists the touch controls and the title prompt says "Tap to play" from first load, before any input; on a fine-pointer device it lists the keyboard keys, as today. A keyboard press on a touch device switches both to the keyboard version, and a touch switches back (the existing input-mode rule). **[E2E]** (touch-emulated phone context: no `kbd` elements in `.title-controls-list`, touch text present; desktop context unchanged) with **[Unit]** in `TitleScreen.test.tsx` for the initial-mode rule.
49. **M96-14 One Soaked toast.** A second `soaked` event while the newest toast is a `soaked` toast younger than `UI.MERGE_WINDOW_MS` doesn't add a row: the existing row keeps its text (no variant swap), and its lifetime restarts. **[Unit]** (`feedback.test.ts`).
50. **M96-14 Never two at once.** Two Soaked rows are never on screen together: a `soaked` event while any Soaked toast is still visible (including 1.5–2.4 s after it appeared, or with another toast in between) refreshes that row instead of adding one. Other toast types merge and stack exactly as before. **[Unit]** and **[E2E]** (fixed seed, autopilot steps in and out of the first stream: at most one toast with the Soaked text at any sampled frame).

### 3.F Optional: Low smoke (M96-17)

51. *(Optional, M96-17)* On Low, no large soft white balls sit at the flame base by the stream; the source (trunk puffs or water-edge steam) is isolated and recorded in `decisions.md`, and the puffs are graded into the smoke ramp. High and Medium smoke is unchanged. Gate: `a-stream-fire-low-2x`. **[Visual]**

### 3.G Budgets

52. **Draw calls:** at most +1 versus the baseline at every tier in calm and fire scenes (the glow strip in the fire batch is preferred, for +0). **[Perf]** (renderer info, before and after).
53. **Frame time:** `scripts/m495-perf.mjs` on the same seed, distances and scenes, on High 1280×720 at 1× and 2×, Medium at 1×, and Low at phone portrait: **after p95 ≤ baseline p95 × 1.10** for every configuration. Both runs on the same quiet machine and build mode; if the host is loaded, numbers are marked unverified and rerun before close. **[Perf]**
54. **Bundle:** growth ≤ 2 KB gzip (`npm run build` before and after). **[Perf]**

### 3.H Code constraints

55. `ThreeRenderer.ts` grows by **at most 10 lines** in total, and the shimmer band code there doesn't grow; `loop.ts` is unchanged. Hub-file line counts (`ThreeRenderer.ts`, `loop.ts`, `actors.ts`) are reported before and after. Code review.
56. Every new or changed number lives in `src/config.ts` with a comment citing its M96 ID; every new or changed on-screen string lives in `src/copy.ts`; the UI imports no graphics library. Code review.
57. **Sim unchanged:** no file under `src/sim` changes; GOLDEN in `world.test.ts` passes without re-pinning; no new `Math.random` in render paths that must be stable frame to frame. **[Unit]** (existing suite) plus diff check.
58. **2D renderer and trees untouched:** no diff under the Pixi renderer or in M4.95's tree files; existing 2D E2E specs pass in CI. **[E2E]** (existing suite) plus diff check.

### 3.I Tiers and accessibility

59. **Every tier holds:** each in-scope fix is visible and correct at High, Medium and Low, with no tier-only breakage, in the gate shots for desktop and phone. **[Visual]**
60. **Reduced motion:** shimmer stays off; the ember flicker, ground glow strip and ash warmth don't animate beyond today's reduced-motion behaviour; UI dims and cues appear without animation. **[E2E]** (shimmer, criterion 15) plus **[Visual]** for the rest.
61. **Reduced flash:** the ground glow strip, ash warmth and carried ember are steady; no new pulse or flicker anywhere. **[Visual]**
62. **Keyboard and screen reader:** focus order on the title, How to play, Goals, Settings, pause and run-over is unchanged; every interactive control still shows a focus-visible ring; dimmed content stays `inert`; no new live-region announcements except as listed in the Content spec. **[E2E]** (existing title and pause keyboard specs pass, plus criterion 47).
63. **Contrast:** all UI text touched here meets WCAG AA (4.5:1 body, 3:1 large and UI components) on its real backdrop, including panel text over a 97% panel and the scroll cue against the panel. **[Visual]**
64. **Touch targets:** no touched control shrinks below 44×44 px on phone; the scroll fade never covers a tappable control's hit area at the scroll bottom. **[E2E]** (phone viewport bounding boxes).

### 3.J Tests

65. `npm run typecheck`, `npm run typecheck:e2e`, the full `npm run test:run` and `npm run build` pass. Existing tests that assert changed strings or structure (`copy.test.ts` run-over label, `e2e/m3-feel.spec.ts` run-over stat, any title or Settings spec reading the changed DOM) are updated with the reason given in the QA report as stale by design, citing this milestone. **[Unit]**
66. `qa-report.md` maps every criterion above to its test or review, marks optional criteria not attempted as "not attempted", and states whether CI has verified the E2E ones. Code review.

### 3.K Exit test, gate and docs

67. **Owner exit test:** for every in-scope finding (M96-1 to M96-14, plus any optional item attempted), the after-shot beside its audit shot shows the finding fixed, in calm and fire light, at every tier, on desktop and phone. Nothing on screen reads as placeholder or low-poly in wide and close views. **[Visual]**
68. **Art-director pass** on the full re-run of `scripts/m496-shots.mjs`: pass, or fail with specific fixes that are fixed in this milestone. "Still weak" may not contain any P0 or P1 finding. **[Visual]**
69. **Docs:** the milestone README (exit-test result, perf and bundle table, hub-file counts, still weak), `decisions.md` (any spec deviation, the M96-17 root cause if attempted, the Soaked rule in criterion 50), the `docs/design/tech.md` review, and the fidelity audit (each finding marked resolved, open with reason, or moved). The moved findings (Out of scope) appear in their target milestone's roadmap row or spec. Doc review.

## 4. Content spec

All strings live in `src/copy.ts`. **Copywriter to finalise** every string below; the PM proposals are defaults if the Copywriter pass doesn't change them.

| Key | Today | Change | Constraint |
| --- | --- | --- | --- |
| `runOver.protected` | "Saved by your backburn" | **Shorter label.** Proposal: "Backburn saves". *Copywriter to finalise.* | One line at 390 px in the stat grid (uppercase styled); must keep the stat's meaning: the number of **refuges** your backburn protected (`refugesProtected`), not animals |
| `title.controls.touch`, `title.controls.touch.sr` | exist | **No text change.** Now shown on coarse pointers from first load (criterion 48). *Copywriter to confirm* the list still matches the touch controls (Tap, hold, Dash, Drop, Brake, ‖) | |
| `title.prompt.touch` | "Tap to play" | **No text change.** Shown on coarse pointers from first load | |
| `toast.soaked` | two variants | **No text change.** A merged Soaked toast keeps the variant it first showed; no count or "again" text | *Copywriter to confirm* no merged string is wanted |
| Scroll cue | — | **No visible text** by default: a decorative chevron and bottom fade, `aria-hidden`. Screen-reader users reach the content by normal navigation | *Copywriter to confirm* that no visible "More below"-style string is needed; if one is added, it goes in `copy.ts` and must not be announced on every scroll |

No other on-screen, toast, announcement or ARIA string changes. No new settings or toggles.

## 5. Edge cases

| Case | Expected behaviour |
| --- | --- |
| **Fox and rabbits on dark ash** | Fox, followers and the meadow boundary stay readable on phone (criterion 7); the ember glow isn't brightened to compensate. |
| **Ash next to an unburnt cell** | Charcoal meets the grass with the ember warmth only where cells still burn; a cold burnt edge is plain charcoal with no glow. |
| **Calm frame after a run restart** | No stale pale ash from the previous run (the audit's `a-stale-*` cause); burnt cells reset with the run as today. |
| **Very high or low camera** | No clear-colour band at the frame bottom (apron +40 m, clear colour = ground body). |
| **Many fire columns on screen (crown fire)** | Shimmer stays in thin bands over flames; glow strips don't stack into a bloom wall; p95 within budget. |
| **Single isolated spot fire** | Its base is feathered like a line fire; glow strip only under it. |
| **Fire front off screen** | No shimmer anywhere. |
| **Ember fading (last 3 s)** | Smaller or dimmer halo, still behind the head; reduced flash: no flicker. |
| **Ember lost in water** | Halo disappears with the ember, as today. |
| **Owlet carried on the fox's back** | ×1.3 owlet doesn't hide the fox's head; carried and following states still read. |
| **Several owlets bunched** | Each still reads as an owl; overlapping is not worse than baseline. |
| **Rock refuge in fire** | Rocks darken with a warm rim; sheltering animals on top remain readable (crowding itself is M96-19, out of scope). |
| **Stream seen at grazing angle / near camera** | Foam thins and fades; no white ribbon or giant flecks. |
| **Foreground trunk at frame edge** | Gone or transparent before it's a hairline; no popping as it crosses the threshold (fade, or cull at a scale where it's already near-invisible). |
| **Settings content fits (tall desktop)** | No scroll cue, no fade. |
| **Settings content changes while open** (sound turned off adds a note; view change note) | Cue re-evaluates immediately. |
| **Phone landscape / short viewport (≤ 479 px tall)** | Sheets and Settings scroll with the cue; title actors stay below the menu; touch controls listed. |
| **Narrow desktop window (fine pointer, < 480 px wide)** | Sheet layout, but **keyboard** controls are listed (pointer type decides, not width). |
| **Touch laptop or tablet with keyboard** | Starts on touch text if the primary pointer is coarse; first key press switches to keyboard text (existing input-mode rule). |
| **Settings opened from pause in fire** | Panel readable over the fire; HUD behind doesn't read through; cue shows if content overflows. |
| **Esc while Settings scrolled** | Closes or goes back as today; focus restored to the opener. |
| **Run over with "Still sheltering" row** | Five stat rows; every row's values aligned; all labels one line. |
| **Run over at 200% browser zoom / large text** | Labels may wrap, but values stay baseline-aligned per row (alignment, not single-line, is the guarantee at large text). |
| **Soaked, then another toast, then Soaked** | One Soaked row, refreshed; the other toast keeps its place; max 2 rows overall (criterion 50). |
| **Soaked repeatedly for many seconds (hopping in a stream)** | One Soaked row, its lifetime refreshed each time; it disappears 2.4 s after the last soak. |
| **New run while a Soaked toast is showing** | Toasts reset as today. |
| **WebGL context loss / fallback to 2D** | 3D restores with the same visuals; 2D is unchanged. UI fixes apply in both renderers. |
| **Perf budget missed** | Cut the costliest change's cost first (glow-strip width, shimmer sample count, foam fade work) until p95 is within +10%; record the trade in `decisions.md` and re-review the look. |

## 6. Out of scope

- **M96-15 → M13** (difficulty curve): what a refuge's "failed" glyph means once the fire has stopped needs a design call; no change to `overlay.ts` glyphs or sim refuge state here.
- **M96-16 → M5** (test diagnostics): `__ember.advance` snapping the camera rig; tooling, not player-facing. The shots script keeps its settle step.
- **M96-19 → M22** (living wildlife): shelter poses and placement on the rock refuge.
- **M96-20 → M16.1** (forest floor and foreground): litter and detail in the near foreground.
- **Optional items not attempted** (M96-21, -18, -17): stay open in the audit with a target milestone recorded by the architect at close.
- **Trees** (M4.95), the **2D renderer**, the **sim** (rules, seeds, GOLDEN, hit areas, heat), new species, new settings, new sounds, and authored assets.
- **Typed renderer diagnostics:** M5. E2E reads private fields only where this spec says, documented in the spec file.

## 7. Open questions

None blocking. Assumptions (override in `design-spec.md` or `decisions.md` if wrong):

- **Soaked rule (criterion 50):** the player outcome is "never two Soaked rows". If merging only within `UI.MERGE_WINDOW_MS` (1.5 s) leaves a gap (a re-soak 1.5–2.4 s later, or another toast in between), the `soaked` case refreshes the visible Soaked row instead. Recorded in `decisions.md` as a small extension of the architecture's merge rule.
- **Settings fix:** either dimming the title (≤ 0.15) or a ≥ 97% panel satisfies criterion 37; the design spec picks one. The pause panel uses the same opacity choice.
- **Scroll cue:** decorative, no text, unless the Copywriter adds one.
- **Run-over label:** the short label is the fix; grid-baseline alignment is also required (criterion 43) so the grid holds at large text sizes.
- **Touch controls:** "coarse pointer" means `matchMedia('(pointer: coarse)')` at load, matching the tier manager's existing check; after that the existing `state.input` rule wins.
- **Ash L\* thresholds:** base, floor and dark < 35; mid-grey patch < 55 (so patches read as ash, not snow).
- **Perf baseline:** captured by `scripts/m495-perf.mjs` on the M4.96 baseline build before any fix. If M4.95's tree changes land in the branch mid-milestone, the baseline is re-captured on that commit so tree cost isn't charged to M4.96.
- **Bundle ceiling:** 2 KB gzip, the architecture's estimate.
- **E2E spec name:** `e2e/m496-ui.spec.ts`; phone shots and phone E2E use a touch-emulated context.
- **Optional items:** attempted in the architecture's order (M96-21, then -18 alongside M96-3, then -17), after every P0, P1 and in-scope P2 criterion passes; each is all-or-nothing against its criteria.
