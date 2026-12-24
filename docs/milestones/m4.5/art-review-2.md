# M4.5 Fidelity gate, run 2: art review

Reviewer: Art Director.

Build: the combined working tree after every track's fix round (A1-6..12, A2-9..16, W-10..19, T-9..20, U-8..13), built to `node_modules/.dist-gate` and previewed on port 4337. The preview is now stopped.

Capture script: `scripts/m45-gate-shots.mjs`. Changes for this run:
- a `PREFIX` env var;
- runs start with `__ember.restart()`, because the first visit opens How-to-play;
- a new `pause` run that captures pause and settings.

Evidence: `docs/milestones/m4.5/screens/gate2-*-{1x,2x,m390}.png`, with logs `gate2-log-*.txt`.

Conditions: load average 8–56. Every 2× page stayed on WebGL this time, so all shots are 3D.

## Verdict: **NO SHIP. 2 P0 FAILs remain; both are small and local.**

**25 PASS / 4 FAIL** across the 29 audit IDs.

This is a large step up. The streams, ember bed, flames, sky, ground, actors and UI now read as one high-fidelity piece; the water in fire (`gate2-stream-fire-zoom-2x.png`) is the best frame in the game. Two tells remain, and both appear in almost every shot:
1. **cream paper-cut-out trees** in the mid distance (calm and smoke);
2. **a straight glowing seam** where burnt ground meets live ground.

Fix those two, and the build ships with the P1s noted below.

---

## 1. Per-ID results

| ID | Pri | Result | Evidence | Note |
|---|---|---|---|---|
| A1 Halo | P0 | **PASS** (decision §2) | `gate2-actor-halo0-smoke-deer1-2x.png` vs `gate2-actor-halo1-smoke-deer1-2x.png`; `gate2-hud-fire-2x.png` | Halo-off actors read as lit low-poly bodies; halo-on are stickers. Accepted under the revised metric in §2. |
| A4 Deer D5–D6 | P1 | PASS | `gate2-actor-halo0-calm-deer1-1x.png`, `…smoke-deer1-2x.png` | Coat zones and jointed hocks read. In fire the back still washes toward the flank value (P1-5). |
| A6 Fox | P1 | PASS | `gate2-stream-fire-zoom-2x.png`, `gate2-calm-forest-zoom-2x.png` | |
| A7 Rabbit | P1 | PASS | `gate2-calm-forest-zoom-2x.png`, `gate2-actor-halo0-fire-rabbit1-2x.png` | |
| A8 Swim / soak | P1 | PASS | `gate2-stream-calm-zoom-1x.png`, `gate2-stream-fire-zoom-2x.png` | The waterline clip works and the fox no longer floats. |
| W1 Streams | P0 | PASS | `gate2-stream-calm-zoom-1x.png`, `gate2-stream-fire-zoom-2x.png`, `gate2-firebreak-stopped-zoom-1x.png` | Teal in fire, smooth banks, no wedge. The fire streak on the water is soft at 2×, which is acceptable. |
| W3 Aspen crowns | P0 | PASS | `gate2-calm-forest-zoom-2x.png`, `gate2-firebreak-stopped-zoom-1x.png` | The lobes read in calm; burnt aspens become snags. Scorched crowns stay dark lobes until burn 0.7, which is acceptable. |
| W4 Burnt trunks | P0 | PASS | `gate2-firebreak-stopped-zoom-1x.png` | The ember-crack snags are excellent. |
| **W5** Far forest | **P0** | **FAIL** | `gate2-smoke-1x.png`, `gate2-calm-forest-1x.png`, `gate2-crown-fire-zoom-2x.png` | The ridge impostors are fixed. The **3D tree rows at ~30–48 m** fog to cream (`FOG.color` calm `#dcdfcc`, max 0.72) and end up **lighter than the ridge behind them**. That value inversion is what reads as paper cut-outs. See P0-1. |
| W6 Grass | P1 | PASS | `gate2-calm-forest-zoom-2x.png` | |
| W7 Rocks | P1 | PASS | `gate2-rock-calm-1x.png`, `gate2-rock-fire-1x.png` | Rocks at the fire line glow salmon (P1-4). |
| **W8** Ash | P1 | **FAIL** | `gate2-crown-fire-zoom-2x.png` (smoke), `gate2-crown-fire-1x.png` | The base is neutral and flecked, but orange diagonal ray bands cross the ash in smoke and fire (P1-2). |
| W9 Scorched spruces | P1 | PASS | `gate2-hud-fire-2x.png`, `gate2-fire-ground-zoom-1x.png` | No layer cake. |
| W10 Calm ground | P1 | PASS | `gate2-calm-forest-1x.png`, `-zoom-2x.png` | No stripes. |
| W11 Sky | P1 | PASS | `gate2-hud-fire-2x.png`, `gate2-calm-forest-1x.png` | |
| **W13** Calm haze | P2 | **FAIL** | `gate2-smoke-1x.png` | The same root cause as W5: the mid forest still washes to beige/cream. Closes with P0-1. |
| F1 Ground flames | P1 | PASS | `gate2-fire-ground-zoom-1x.png`, `gate2-rock-fire-1x.png` | No lava plane and no card shards; the ember bed reads. See P0-2 for the edge seam. |
| F2 Tree flames | P1 | PASS | `gate2-stream-fire-1x.png`, `gate2-hud-fire-2x.png` | Merged tongues. Small teardrops remain at some whorls (P2). |
| U1–U7 | P1 | PASS ×7 | `gate2-title-{1x,m390}.png`, `gate2-pause-{1x,m390}.png`, `gate2-settings-1x.png`, `gate2-runover-*.png`, `gate2-hud-fire-m390.png` | No mobile overlaps. Wordmark, embers and keycaps are in. Pause, settings and run-over are clean at all three sizes. |
| M1 Gaits / M2 Camera | P1 | PASS (conditional) | Stills + unit tests | Motion has still not been reviewed on video. |
| S2 Foley | P1 | PASS (code) | decisions A2-14 | Implemented; no listening yet. |
| **S3** Listening pass | P2 | **FAIL** | decisions S-3 | Levels were measured offline only; there is still no written listening verdict. |

---

## 2. Halo decision: **(a) accept halo-off, with a revised probe metric**

By eye at gameplay zoom, halo-off is clearly better:
- At 1× and 2× the fox, deer, rabbit and owlets read in calm, smoke and fire.
- The halo-on frames reintroduce the sticker look this milestone exists to remove.

A1 is right that luminance alone can't pass: saturated orange (L ≈ 0.28) on ember ground (L ≈ 0.04) tops out near 3.3:1, yet the eye separates it easily by hue and chroma. The probe must measure what the eye uses, while staying safe for colour-blind players.

**Revised perimeter metric** (`look/perimeter.ts`, replacing the rule at lines 99–106):
- A **sample passes** if **WCAG luminance contrast ≥ 3.0:1 OR OKLab ΔE ≥ 0.15**, where ΔE is computed on both the normal image **and** a deuteranopia simulation (Machado 2009, severity 1.0) and the **smaller** ΔE is used, so a hue-only edge must survive colour-blindness.
- A **cell passes** if:
  - ≥ 90% of samples pass;
  - the median luminance contrast is ≥ 2.5:1;
  - there is no run of more than 6 consecutive samples with luminance < 2.0 **and** ΔE < 0.10.
- **Validity:** measure only frames at ≥ 30 fps. Mark slower cells "skipped", not "failed".
- **Close-out:** two green runs on an unloaded host. Then delete the halo code (shader, config, `?halo` parse) per §2.6. Until then, the code stays behind `?halo=1` for rollback.

**Required look tweaks** (P1-5) so fire and mobile have margin: in fire the fox reads but is soft at 390 px (`gate2-hud-fire-m390.png`):
- backdrop α in fire 0.5 → **0.6**;
- fox lift in fire 0.20 → **0.24** (`ART.LOOK.liftBy`, fire mood only);
- deer dorsal coat L −12% so the back stops washing out in fire.

---

## 3. Remaining P0 FAILs (blocking)

### P0-1: Mid-distance trees fog to cream cut-outs (W5, W13). Owner: T (tree material) + W (fog)
The evidence is in `gate2-smoke-1x.png`, `gate2-calm-forest-1x.png` and `gate2-crown-fire-zoom-2x.png`. The trees at 30–48 m are fogged toward `#dcdfcc` (calm) or the smoke beige, and the W5 darkening in `treeMaterial.ts` only starts at 48 m.

Fix:
- `src/render/three/treeMaterial.ts` ~L286:
  - `smoothstep(48.0, 58.0, dV)` → **`smoothstep(30.0, 42.0, dV)`**;
  - `smoothstep(70.0, 82.0, dV)` → **`smoothstep(50.0, 62.0, dV)`**.
- `src/config.ts` `ART.FOG`:
  - `color[0]` `0xdcdfcc` → **`0x9fabb4`**;
  - `max[0]` 0.72 → **0.58**.
- `src/config.ts` `ART.HAZE.calm` `0xb2bec8` → **`0x8a9aac`**, the same value as `IMPOSTOR.aerialCalm`.
- `src/render/three/ThreeRenderer.ts` ~L962: the smoke fog lerp `0.55 * s` → **`0.35 * s`**.
- **Acceptance:** in `smoke` and `calm-forest`, every mid-row tree is ≥ 0.05 L *darker* than the ridge directly behind it, so there are no tree shapes lighter than the ridge or sky.

### P0-2: Straight glowing seam at the burnt/live boundary (new; F1/W8 interaction). Owner: W (terrain)
The evidence is in `gate2-hud-fire-1x.png`, `gate2-hud-fire-2x.png`, `gate2-hud-fire-m390.png`, `gate2-burnt-1x.png` and `gate2-rock-fire-1x.png`. The surface one-hot (`aSurf`) and the per-column warmth both switch at a constant x across all depth. The result is a ruler-straight edge with a glowing orange rim that projects as a diagonal **light beam** through the foreground of every fire shot, plus a slab-like plateau edge in `gate2-fire-ground-zoom-1x.png`.

Fix in `src/render/three/terrain.ts`:
- Jitter the column lookup for both `aSurf` and the warmth by **x + 1.2 · (2·fbm(z · 0.25, seed) − 1)** metres.
- Feather the burning/ash/grass blend over **1.5 m** (smoothstep on the jittered distance to the boundary, not a one-hot switch).
- Scale the ember-bed emissive by **0.5** within 0.6 m of the boundary, so there is no bright rim line.
- Do not add any vertical offset at the boundary: the ash surface must sit flush with the grass (y delta 0).
- **Acceptance:** no straight line longer than 3 m along z in any fire frame.

---

## 4. P1s to note at ship (not blocking)

1. **Refuge glass column:** a translucent cylinder rises from the stream marker (`gate2-actor-halo0-smoke-deer1-2x.png`). In `refuge.ts` / `refugeGround.ts`, take column α → **0.06**, or remove it; the ring and glyph already mark the refuge.
2. **Ray bands on ash (W8):** in `src/config.ts` set `ART.RAYS.groundCap` 0.05 → **0**. In `post.ts`, when `uHorizon = −1` (unknown), treat the horizon as **0.55** rather than letting rays through everywhere.
3. **Foreground lip:** a pale grey slab sits along the bottom edge in calm at 2× and in every mobile frame (`gate2-calm-forest-zoom-2x.png`, `gate2-pause-m390.png`). Extend the near terrain skirt **4 m** toward the camera.
4. **Hot rocks at the fire line:** salmon-glowing rocks (`gate2-rock-fire-1x.png`). Cap rock emissive from the fire at **0.3** and tint it toward `#3a1a12`, not pink.
5. **Fire-mood actor margin:** see §2 (backdrop 0.6, fox fire lift 0.24, deer dorsal L −12%).
6. **Mobile framing:** at 390 px the fox is about 13% of the frame width. In portrait, zoom in **+15%**.

P2 items:
- teardrop remnants at the spruce whorls;
- the foreground trunk crossing the HUD stats glass (`gate2-hud-fire-2x.png`): keep fgTrunk out of the top 25% of the right edge;
- S3 written listening pass;
- a motion review of M1 and M2 on video.

---

## Gate 3: verification of the final fixes

**Build:** combined tree, built to `node_modules/.dist-gate` and previewed on port 4337. Host load was 48–107, so frame pacing was poor and nothing below is a performance claim.

**Shots:**
- `screens/gate3-*`: 1×, 2× and m390.
- `screens/gate3c-*`: the crown run was re-shot because the first pass timed out into the run-over screen.
  - Invalid frames: `gate3-crown-fire-*`, `gate3-firebreak-stopped-*` and `gate3-burnt-*` all show the run-over card. Ignore them.
  - Script change: the crown predicate was relaxed to crowns ≥3 and gap <16, with an over guard.

### P0 verdicts

| P0 | Verdict | Evidence |
|---|---|---|
| **P0-1: cream mid-row trees** | **PASS** | `gate3-calm-forest-1x/2x`, `gate3-smoke-1x/2x`, `gate3c-crown-fire-1x`, `gate3c-burnt-2x`, `gate3-hud-fire-m390`. Mid rows now read as blue-grey or umber silhouettes, darker than the ridge, in calm, smoke and fire. There are no cream cut-outs. The residual: 2–3 spruces at the far right edge of `gate3-smoke-1x/2x` (x ≈ 950–1030 css) sit in a near-camera smoke veil and are about equal to the ridge in value. That is local and is logged as P1-3. |
| **P0-2: straight glowing burnt/live seam** | **PASS** | `gate3-hud-fire-1x/2x/m390`, `gate3c-crown-fire-1x`, `gate3c-burnt-2x`, `gate3-fire-ground-zoom-1x`. The diagonal light-beam seam is gone. The ember-bed edge is now irregular and soft, with no rim line and no straight edge longer than 3 m. In `gate3-fire-ground-zoom-1x` the plateau edge is gone and the ground reads as continuous ash. |

### New P0s

None. There are no new blockers: no blank frames, no renderer fallbacks in the logs, and the HUD, pause and run-over screens are intact at 1×, 2× and 390 px (`gate3-pause-m390`, `gate3-settings-m390`, `gate3-runover-*`).

Regressions or unverified claims, all P1:
- **The refuge glass column is still visible.** It shows as a translucent cyan pillar over the stream marker when the refuge resolves ("Safe 4") in `gate3c-firebreak-stopped-1x`. Decision U/W said it was removed, so either a different path (the save celebration) still draws it, or the fix missed one renderer path.
- **Stream bank ledge in fire.** In `gate3-stream-fire-1x/2x` the ash ground left of the stream ends in a raised, flat-topped lip with a vertical face against the bank (x ≈ 420–600, y ≈ 470–540 css). It reads as a slab, not a bank. It's minor at gameplay zoom, but it's the one remaining "geometry" tell.

### Ship verdict

**SHIP WITH NOTED P1s.** Both P0s pass by eye at 1×, 2× and 390 px. The halo-off decision from §Halo stands: actors read at gameplay zoom in calm, smoke and fire (`gate3c-crown-fire-1x`, `gate3c-burnt-2x`, `gate3-stream-fire-2x`).

### P1 log (carry into the world expansion)

1. **Halo debt.** Delete the `?halo=1` code after two green runs of the revised probe on an unloaded host (load <8, ≥30 fps). This gate could not validate the probe: 27 of 38 cells were invalid under load.
2. **Mobile portrait zoom** (owner decision). `FRAMING.ZOOM_PORTRAIT` is 1. My recommendation is **1.15** (not 1.4), with the fire-front clamp kept in frame. At 390 px the fox is still about 13% of the frame width (`gate3-hud-fire-m390`).
3. **Residual pale trees in the smoke veil** at the frame edges (`gate3-smoke-2x`, right). Clamp the near-camera smoke fog contribution on tree materials to ≤ ridge L − 0.03.
4. **Refuge column on save.** Remove it, or set α ≤0.06, in every path (`gate3c-firebreak-stopped-1x`).
5. **Stream bank ledge in fire.** Ash height must equal the bank height within 0.05 m within 1 m of the water edge (`gate3-stream-fire-1x`).
6. **Fire-mood actor margin.** The deer's darker back still sinks into umber ground in fire (`gate3c-crown-fire-1x`). Use backdrop α 0.6 and fox fire lift 0.24, per §2.
7. **Ray bands on ash.** These were not reproduced in gate3 frames, so keep `RAYS.groundCap` at 0 and re-check on video.
8. **Foreground trunk crossing the HUD glass** (P2, unchanged).
9. **S3 listening pass and M1/M2 motion review on video** (P2, unchanged).
10. **Whorl teardrops** (P2, unchanged).
