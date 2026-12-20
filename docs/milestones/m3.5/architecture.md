# M3.5 Visual fidelity: architecture

**Goal.** Make the trees, hills and fire look grounded and believable, add lighting that ties the scene together, and add a soft meditative music bed. The renderer, camera, sim and gameplay stay unchanged (decision D8; owner: *"the rendering is fine, just need the graphics to be more realistic"*).

## Constraints (non-negotiable)
- **Sim is untouched.** `src/sim/**` has no changes. Determinism tests stay green, with byte-identical outcomes.
- **No new runtime dependencies.** Geometry and textures are generated procedurally, with no image or model downloads. This keeps the "no asset pipeline" property and the bundle small.
- **Budgets on the High tier (desktop):**
  - 60 fps average and 5th percentile with the autopilot. Today's median is 58 draw calls; the budget is **≤ 80**.
  - Three chunk ≤ +25 KB gzip.
  - Main chunk ≤ +6 KB gzip (music).
  - GPU memory flat across 20 restarts.
- **Tiers.** The existing `tierManager` High/Medium/Low drives what's on:
  - **Low:** no shadows, no grading LUT, simple flame shader, fewer trees.
  - **Medium:** fake contact shadows and grading.
  - **High:** everything.
- **Accessibility.**
  - Reduced motion: no tree sway and no flame turbulence animation. Flames still flicker in brightness.
  - Reduced flash keeps working.
  - Contrast of the fox, rabbits and refuge marker against the new backgrounds stays ≥ 3:1. Gameplay silhouettes must read better than before, not worse.
- The 2D Pixi fallback gets **no** art pass, only the music.

## Work areas and module boundaries

### 1. Trees (`render/three/geometry.ts`, `trees.ts`, `backdrop.ts`)
- **Species.** A procedural generator `treeKit.ts` produces 3 species × 3 variants:
  - pine: tiered, drooping branch whorls;
  - fir: narrow and dense;
  - birch or aspen: a pale trunk with a rounded, clumped crown.
  
  Each is a merged low-poly mesh (≤ 400 tris) with irregular, jittered layers, not perfect cones. Species are chosen deterministically from `h01(treeId)`, and the sim tree's height still sets the scale.
- **Materials.** A crown shader adds the following to the existing `emissiveLambert` path:
  - vertex-colour gradients: darker inside and at the base, lighter at the tips and toward the sun;
  - a cheap translucency rim when backlit by fire.
  
  Trunks get bark: procedural vertical noise striation in the fragment shader.
- **Sway.** Wind sway lives in the vertex shader. Its amplitude is proportional to the sim's wind and the vertex height, the phase comes from the instance id, and reduced motion turns it off.
- **Burn stages.** Driven by the existing per-instance `aEm` and burn state:
  1. **green;**
  2. **scorched:** the crown browns and desaturates from the bottom up as heat rises, before ignition. This uses the existing ignition wipe and a new `aScorch` value from the layer heat (a read-only fire grid lookup);
  3. **burning;**
  4. **charred:** a black skeleton with ember cracks (already exists), which gets branch stubs from the species kit.
- **Backdrop trees** use the same kit at lower detail, plus a canopy-silhouette impostor band for the far layer.

### 2. Hills and terrain (`backdrop.ts`, `terrain.ts`, `sky.ts`)
- **Ridges become 3D.** Replace the flat ridge strips with **heightfield ridges**: strip meshes with depth (displaced in 2D by fbm), with slope-based shading (rock on steep faces, grass and needle-litter tint on flats) and per-vertex AO from curvature.
- **Haze.** Aerial perspective: a `materials.ts` fog upgrade to a height-plus-distance fog with sun in-scatter. Far ridges desaturate and shift toward the sky colour. Fire-side haze takes on a warm smoke tint, driven by the existing `nearness`.
- **Ground.** The ground near the camera gets a procedural detail texture (a noise-based litter/soil mix in the shader) and scattered rock and log props (instanced, deterministic per chunk). The ash strip from M3 is kept, with a matching detail texture.
- **Sky.** The sky gains soft cloud bands (an fbm shader). At higher fire intensity the sun is filtered orange through the smoke.

### 3. Fire and smoke (`fire.ts`, `smoke.ts`, `post.ts`)
- **Flame shader.** Flames move from flat tinted billboards to **a noise-driven flame shader on the same batched quads**:
  - scrolling domain-warped fbm;
  - a temperature-to-colour ramp: white-yellow core, orange body, red tips, fading to smoke;
  - soft edges, and additive and alpha layers.
  
  Wildfire and backburn keep distinct ramps (M3 readability). The draw-call count stays the same, because one material per batch is preserved.
- **Smoke.** Lit volumetric-looking puffs:
  - two-tone, lit by fire from below and by sky from above;
  - they grow, rise, shear with the wind and darken with density;
  - they shade more opaque near the front.
  
  This uses the existing smoke pool.
- **Embers.** Drifting embers gain motion-stretched streaks and a random lifetime, and turbulence curls them upward.
- **Firelight.** The existing clustered point lights (`clusterFireLights`) keep their positions. They gain an intensity flicker from the noise, and **fire-coloured light now also reaches the trees and ridges** (currently mostly the ground). Fake light shafts through smoke are a High-only post effect, a cheap radial blur from the fire's screen position.

### 4. Lighting and grade (`ThreeRenderer.ts`, `post.ts`, new `grade.ts`)
- **Sun and sky.** A directional sun plus a hemisphere sky light replace the flat ambient. The sun's colour shifts warmer as fire nearness rises.
- **Shadows.**
  - **High:** one 1024 directional shadow map, cast only by trees, the fox and props, with a tight frustum around the view.
  - **Medium and Low:** blob shadows under the fox, rabbits and trees, as instanced decals.
- **Colour grade.** A procedural 3D LUT (32³ generated in code) applied in the existing post chain: lifted shadows, warm highlights and a filmic tone curve via `ACESFilmicToneMapping`. The LUT blends between a **calm** grade and a **fire** grade by `nearness`. A gentle vignette is added.

### 5. Music bed (`src/audio/music.ts`, the M3 `AudioEngine`)
- **New `Music` source.** Generative and procedural, matching how M3 audio works:
  - slow evolving pads: 2–3 detuned saw or triangle voices through a low-pass, with a long attack and release;
  - a drifting chord progression in a calm modal key (e.g. D Dorian / Lydian), with chords changing every 8–16 s;
  - sparse bell or pluck notes from a pentatonic set, placed by a seeded RNG (Math.random is OK here because the audio isn't in the sim, but seed it for testability);
  - a convolution-free reverb (feedback-delay network) reusing the M3 synth helpers.
- **Routing.** A new **music bus** sits under master with its own **Music volume slider** (Settings). Defaults:
  - volume 40;
  - it ducks gently for big cues;
  - pausing fades it the same way as the game buses, and it obeys the 30 s suspend;
  - M mutes all audio including music.
  
  Music starts with the first gesture (the M3 unlock rule) and is continuous across restarts, so it doesn't restart each run.
- **Tests.** Using the M3 fake context: the bus exists; the slider persists; no node leak over 20 restarts; the scheduler stays bounded (≤ 8 voices); nothing is created before a gesture.

## File plan
- **New:** `render/three/treeKit.ts`, `render/three/grade.ts`, `render/three/props.ts`, `render/three/shaders/flame.ts`, `audio/music.ts`.
- **Tests:** a test for each new module (pure generators: triangle budgets, deterministic species choice, LUT monotonicity and range, music scheduler bounds).
- **Modified:** `geometry.ts`, `trees.ts`, `backdrop.ts`, `terrain.ts`, `sky.ts`, `fire.ts`, `smoke.ts`, `materials.ts`, `post.ts`, `ThreeRenderer.ts`, `frame.ts` (tier caps), `config.ts` (`ART` and `MUSIC` blocks), `copy.ts` (Music slider label), the Settings UI, and `AudioEngine.ts`.

## Verification
- **Playwright before/after screenshots** at the same seed and time: calm forest, fire approaching, backburn plus firebreak, fire stopped at the gap, crown fire close-up, and the run-over. These go in `docs/milestones/m3.5/screens/`, next to the M2/M3 versions.
- **Acceptance:** an M2/M3 vs M3.5 screenshot comparison looks like a different, better game, and M3 readability is preserved: ash, the Firebreak label and the fire stopping are still obvious.
- Perf measurements: fps, draw calls, a 20-restart memory check and bundle size, per tier.

## Parallelism
Two engineers in parallel with disjoint files:
- **Visual engineer:** everything under `render/`, plus `config.ts` `ART`.
- **Audio engineer:** `audio/music.ts`, `AudioEngine.ts`, the Settings slider, `copy.ts` music keys and `config.ts` `MUSIC`.

Shared files (`config.ts`, `copy.ts`) get separate, append-only blocks to avoid conflicts.
