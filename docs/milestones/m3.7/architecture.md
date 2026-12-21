# M3.7 Visual fidelity II: architecture

**Goal.** Close the gap to the owner's reference photos by finishing M3.5's deferred art and its "still weak" items. No new gameplay; `src/sim/**` is untouched.

**The art spec is unchanged:** [m3.5/design-spec.md](../m3.5/design-spec.md) remains the source of truth (sections cited below). This milestone adds no new PM/design docs. The acceptance criteria are here, and copy changes are limited to the graphics-quality descriptions (so they match what now ships).

**Process (owner rule, docs/README.md):**
- fast loops, about 45 min per engineer pass and about 15 min per fix pass;
- typecheck plus touched-file Vitest during the work, and the full Vitest run once before commit;
- **no E2E runs** and no baseline regeneration;
- the screenshot script is used for visual review only, and only the shots needed.

## Two engineers, in parallel

**Engineer A: light and grade** (`post.ts`, new `grade.ts`, lights in `ThreeRenderer.ts`, shadow setup, `materials.ts` shadow receive, `frame.ts` tier caps)
1. **Sun and hemisphere lights** per design-spec E.1, blending calm ↔ fire mood by `nearness`.
2. **Shadows** (E.2):
   - **High:** one 1024² directional shadow map; a tight frustum following the camera; casters are trees, the fox and props; PCF soft shadows.
   - **Medium/Low:** instanced blob shadows under the fox, rabbits and near trees.
3. **Colour grade** (E.3): a procedural 32³ LUT generated in code, applied in the post chain, blending a calm LUT and a fire LUT by `nearness`. Keep the existing tone mapping (decision m3.5#5). Cool colours (water, refuge marker) stay cool.
4. **Vignette** (E.4), subtle.
5. **God rays** (D.7, High only): a cheap radial blur from the sun or fire screen position through smoke, at half resolution.
6. **Perf:** High at 2× DPR with a large fire currently gets p95 ≈ 35 ms. Target p95 ≤ 20 ms at 1× and ≤ 25 ms at 2×. If it's not reachable, cap High `dprDesktop` at 1.25 on DPR ≥ 2 screens (decision m3.5#27).

**Engineer B: world detail** (new `props.ts`, `terrain.ts` ground, `smoke.ts`, `treeKit.ts`/`forest.ts`, `fire.ts`/`flameFront.ts`)
1. **Props** (C.7): instanced rocks, fallen logs and stumps, deterministic per 64 m chunk, kept off the run line (the fox band). They burn or char where it makes sense: logs char, rocks don't.
2. **Near-ground detail** (C.6): a litter, needle and soil texture in the ground shader, colour patches, denser varied grass, and ash matching the M3 strip.
3. **Smoke** (D.4): fuller, rolling puffs, two-tone lit (fire-lit below, sky-lit above), growing, rising and shearing with wind. It must read as volumes, not a pale haze.
4. **Mid-distance spruces:** remove the remaining tiered look (B.2): more lobe jitter and broken whorls at the mid LOD.
5. **Spot fires:** a new spot fire grows in (a small flare, then a ramp, like the creeping front) instead of appearing at full size. Visual only.
6. **Backburn glow line:** soften the harsh diagonal strip into an irregular, flickering low edge.

**Both (shared files, append-only):**
- `config.ts` `ART` gets new sub-blocks `ART.GRADE`/`ART.SHADOW` (A) and `ART.PROPS`/`ART.SMOKE2` (B);
- `ThreeRenderer.ts`: each adds its module wiring in a clearly separated block;
- re-read before editing.

**Leftovers handled by me (the orchestrator) after merge, if still needed:**
- the two marginal contrast probes and the rabbit halo weight;
- the music default volume (owner to judge by ear; no change unless asked).

## Acceptance criteria
1. Calm, fire-approaching, crown-fire and firebreak shots read as clearly more finished than M3.6 at the same seeds. The orchestrator compares them side by side.
2. **M3 readability guarantees still hold:**
   - the ash strip, the Firebreak label, the fire visibly stopping, and backburn vs wildfire flames are all distinct;
   - the fox/rabbit contrast probe ≥ the M3.6 result (54/55).
3. **Budgets:**
   - **High:** 60 fps average at 1×; ≤ 80 draw calls; Three chunk ≤ +20 KB gzip vs M3.6.
   - **Medium/Low:** no worse than M3.6.
   - **Memory:** flat over 20 restarts.
4. **Reduced motion:** no smoke roll or god-ray shimmer animation. **Reduced flash:** no flare on spot fires.
5. Unit tests cover the pure pieces: the LUT range, monotonicity and blend; props placement determinism and staying off the run line; the spot-fire ramp; the blob-shadow count capped by the tier.
6. **E2E specs:** add or update [E2E] assertions where meaningful (e.g. no WebGL errors on each tier with shadows on), but **don't run them**.
