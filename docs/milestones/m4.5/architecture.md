# M4.5 Fidelity pass: architecture

**Owner directive:**

> *"The whole design of this app needs to be high fidelity. That is the sole USP of this app, since the game itself is simple."*

**Goal:** close every **M4.5** item in [../../fidelity-audit.md](../../fidelity-audit.md), so that close-ups of every actor, scene and screen pass the art-direction gate (docs/README.md "Fidelity gate").

**Source specs (already approved; no new PM, design or copy round):**
- [actor-fidelity-spec](../m4/actor-fidelity-spec.md), the **M4.5** parts;
- [fidelity-audit](../../fidelity-audit.md), the IDs below;
- the art bible: [m3.5 design-spec](../m3.5/design-spec.md).

Copy changes are limited to U1 (the score label). The copywriter's voice rules from m4/copy.md apply.

**Process** (owner rules):
- fast loops; `tsc` plus touched-file Vitest during the work; the full Vitest run once at the end;
- **no E2E runs**;
- a **fidelity gate**: each engineer views zoomed 1×/2× calm and fire close-ups of everything they touched, and iterates.

## No new gameplay

`src/sim/**` is untouched except for render-facing read-only helpers, if needed. Seeds, rules and tests are unchanged.

## Tracks (5 engineers in parallel, disjoint files)

| Track | Audit IDs | Owns |
|---|---|---|
| **A1 Actor look system** | A1 (spec §2: R1–R5), the perimeter probe (§2.5), the halo deletion criteria (§2.6) | the outline/halo code (`species/instances.ts`, the `materials.ts` outline parts, the halo in `actors.ts`); a new `render/three/look/` module (contour, rims, contact shadow, adaptive backlit edge and backdrop, the contrast sensor); probe scripts. Behind `?halo=0` until the gate passes, then the halo is **deleted** |
| **A2 Actor models and motion** | A6 fox, A7 rabbit, A4 deer D5–D6, A8 swim/soak, M1 gaits, S2 foley | `species/{fox (moved out of actors.ts), rabbit, deer}.ts`, `species/kit.ts` geometry helpers, the pose/gait code in `actors.ts`, audio footstep voices |
| **W Ground and water** | W1 streams, W8 ash, #8 ray mask, W6 grass and understorey, W7 rocks and props, W10 calm ground, W13 haze | `terrain.ts`, `refugeKinds/stream.ts` water, `post.ts` rays, `props.ts`, the haze in the atmosphere (a marked block in `ThreeRenderer.ts`) |
| **T Trees, sky and fire** | W3 aspen, W4 burnt trunks, W5 far forest and ridges, W9 scorch, W11 sky, F1 ground flames, F2 tree flames | `treeKit.ts`, `treeMaterial.ts`, `trees.ts`, `forest.ts`, `ridges.ts`, `backdrop.ts`, `sky.ts`, `flame.ts`, `flameFront.ts`, `fire.ts` |
| **U UI and motion** | U1–U7, M2 camera drift, S3 audio listening pass (code + offline render levels) | `src/ui/**`, CSS, `iconPaths.ts`, `icons.tsx`, `copy.ts` (U1 only), `rig.ts` (drift), the audio mix constants |

## Code architecture (owner: "equally important")

1. **The actor look is one system, not per-species code.**
   - `render/three/look/` exports `ActorLook` (materials plus uniforms: contour, warm and cool rims, contact shadow, backlit edge, backdrop) and one `applyMood(look, mood)`. Every species builder uses it through `species/kit.ts`.
   - Species files define only form, colour and motion.
   - A2 builds models against A1's interface. **A1 publishes `look/types.ts` within its first 10 minutes**; until then A2 uses the existing kit materials.
2. **Palette and tunables in `config.ts` `ART`, in named sub-blocks** (`ART.LOOK`, `ART.WATER`, `ART.ASH`, `ART.ASPEN`, `ART.IMPOSTOR`, `ART.SKY`, `ART.FLAME2`, `ART.UI` if needed).
   - No hex values inline in shaders or meshes except through these blocks.
   - The CSS uses the existing variables; new ones go in the root variable sheet.
3. **One noise library:** reuse `NOISE_GLSL` from `materials.ts`. If you need a new function, add it there (append-only, uniquely named). No copy-pasted noise.
4. **No per-kind branching:**
   - refuge visuals stay behind `RefugeView`; species stay behind `ActorBuilder`;
   - the icon grid is a table of paths;
   - toasts go through one stack component.
5. **Perf budget:**
   - High at 1× p95 ≤ 20 ms;
   - draw calls ≤ M4's count + 4 in total;
   - actor triangles ≤ about 6k (spec);
   - bundle +≤ 25 KB gzip.

   Each track reports its delta.
6. **Shared files** (`ThreeRenderer.ts`, `config.ts`, `materials.ts`, `copy.ts`): re-read before every edit, make small marked blocks, append only.

## Acceptance

1. **Halo removed.** A1 passes the perimeter probe with the halo off in every probe scene, tier and DPR, twice. Then the halo code is deleted (spec §2.6).
2. **No regressions.** M3's readability guarantees hold:
   - the ash strip, the Firebreak label, and fire stopping at a gap;
   - backburn vs wildfire flames distinct;
   - smoke readability from M4.
3. **Fidelity gate.** For each audit ID in scope:
   - a before/after close-up pair in `docs/milestones/m4.5/screens/<ID>-{before,after}-*.png`;
   - a final art-director review (a designer agent) gives pass or fail with fixes;
   - failures are fixed in the milestone.
4. **Tests.** Unit tests for the pure pieces: the probe metric, the look mood blend, the toast stack, the icon grid table, the ray mask, water colour by depth.
5. **Perf and budgets** as above. Pixi fallback: no regressions (A9 is "Later").
