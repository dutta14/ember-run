# M4.5 Fidelity pass — summary

**Status:** ✅ Shipped. Art-direction gate 3: **SHIP WITH NOTED P1s** (`art-review-2.md`). 856 unit tests passing, tsc is clean, and the build succeeds. E2E spec authored in `e2e/m45-fidelity.spec.ts`; TypeScript checked, verified green on GitHub-hosted CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175)). Owner review closed 2026-12-25.

**Why:** the owner said *"the whole design of this app needs to be high fidelity; that is the sole USP"*. M4.5 brings the whole app up to the actor standard (`../m4/actor-fidelity-spec.md`) and works through the top items of `../../fidelity-audit.md` before M17.

## Process

Architecture (`architecture.md`) → 5 parallel tracks → **art gate 1: 14 pass / 15 fail** (`art-review.md`) → fix round → **gate 2: 25/4, no ship** → final fixes → **gate 3: ship with P1s** → code review, with a bug gate and an architecture gate → fix pass, re-verified with tsc, the full Vitest run and the build.

## What changed, by track

| Track | Result |
|---|---|
| **A1 Look** (`render/three/look/`) | The sticker halo is replaced by a contour, a rim lit by mood, a per-species body lift, a soft backdrop (calm 0.3, fire 0.6), contact darkening and a cool leg rim in fire. A non-blocking GPU sensor samples the real ground brightness behind each actor and recovers from context loss or a fence timeout. The revised readability probe counts luminance plus colour difference that holds up under deuteranopia. The halo is off and isolated in `actorsHalo.ts`, behind `?halo=1`. |
| **A2 Models** (`species/*`) | Fox moved to `species/fox.ts` (2–3 draws, ≤ 1,200 tris). Rabbit rebuilt. Deer with coat zones, jointed and lighter lower legs, and a darker back. Owlets read as owls: facial disc, eyes, tufts. Swim/soak: waterline clip, V-shaped wake, wet fur. Species foley: hoof click, rabbit thump, trample rustle, from the 3 nearest followers only, with a 90 ms gap. Look specs live on the builders (`lift`, `senseW`). `actors.ts` split into water, fx and halo files. |
| **W Ground & water** (`terrain/`) | Smooth ground normals, which removed the perspective stripes. A jittered, blended burnt/live edge. An ember bed instead of lava. Water keeps its teal depth colour, with Fresnel, flow and soft fire glints. Smooth bank slopes, so no notch and no floating fox. A failed refuge reads as desaturated water. Dark, fire-lit rocks. `terrain.ts` split into `ground`, `water`, `understorey` and `shared`. |
| **T Trees, sky & fire** | Aspens, cracked charcoal trunks, an even scorch wipe. Merged crown flame tongues instead of whorl candles. A three-colour fire sky. Motion-stretched spark streaks. Far forest −25% L, with a fog cut on the mid tree rows (no cream cut-outs). God rays limited to air by a mask. Ash kept neutral by the grade. `FLAME_CARD_MODE` is shared by TS and GLSL. |
| **U UI** | One toast stack (max 2). Glass panels with secondary text at ≥ 5:1. Icon grid. Refuge DOM marker with type icon and countdown arc. Title: a heavier wordmark, brighter embers, `M` keycap. Mobile layout fixes. Enter on How-to-play starts the run (regression fixed). The refuge light column is deleted. `FRAMING.ZOOM_PORTRAIT` exists but is off. |

There is also a shared `render/three/colorMath.ts` (smoothstep, sRGB→linear, luminance, `LUMA_GLSL`), which replaces four duplicate helpers.

## Budgets

| Budget | Result |
|---|---|
| Draw calls ≤ M4 + 4 | ✅ Unchanged or lower: calm 55, fire 69–71; the halo-off default saves about 9. |
| Bundle ≤ +25 KB gzip | ⚠️ **+26.7 KB gzip** (476.5 → 503.2 KB): 1.7 KB over. Deleting the halo will recover part of it. |
| High 1× p95 ≤ 20 ms | ⚠️ **Unverified.** The host load average was 28–107 throughout, so frame timings are invalid. Re-measure on a quiet machine. |

## Logged P1s (carried forward)

1. **Halo code:** delete `actorsHalo.ts` and `?halo=1` after two green probe runs on a quiet machine. Under load, only 2 of 11 valid cells passed.
2. **Mobile portrait zoom:** owner decision. The art director recommends `FRAMING.ZOOM_PORTRAIT` 1.15. At 1.4 the fire leaves the frame.
3. The deer's darker back still sinks into the ground in fire.
4. Spruce crowns: flames sit on the lower and mid crown; tops stay dark.
5. Faint soft bands on ash in fire, probably tree and flame lighting.
6. Pale smoke veil on 2–3 right-edge spruces in smoke.
7. The foreground trunk can cross the HUD.
8. A per-animal wet tint (currently per species).
9. **Audio:** a listening pass for the mix (`AMB_TRIM` +4, `MUSIC.TRIM` −8.5) and the new foley.
10. A motion review on video.

## Files

- `architecture.md`: tracks, code rules, acceptance
- `decisions.md`: per-track decisions (A1-*, A2-*, W-*, T-*, U-*)
- `art-review.md`: gate 1
- `art-review-2.md`: gates 2 and 3
- `screens/`: per-track `*-fix*` and `*-cr-*` shots, plus `gate*`
