# M4 Depth: summary

**Status:** ✅ Shipped. 771 unit tests pass and typecheck is clean. **E2E:** specs written (`e2e/m4-followers`, `m4-refuges`, `m4-weather`) but not run, per the owner rule (only on request or before pushing to main). Owner playtest pending.

## What shipped
- **Deer.** A sturdy follower worth 2× a rabbit. It tramples brush into a visibly darker, flattened strip, so the fire crawls slower there.
- **Owlets.** They call from under trees behind you near the fire, with an off-screen edge marker. You carry up to 2 on your back; each slows you a little and they score 2.5×. If the fire reaches one first, a parent owl swoops down and takes it home (neutral; nothing is lost).
- **Rock clearing.** A granite outcrop that replaces about 1 in 3 streams from 600 m. It holds 4 and has no water. Radiant heat is the danger. It banks when the front passes, and a close call scores +50.
- **Burnt meadow.** Your own backburn, at least 14 m wide and ahead of the wildfire, becomes "Burnt ground". Hold ← on it to shelter. It is worth ×1.2 and counts as "Saved by your backburn". It fails if an unburnt patch inside it catches.
- **Wind changes.** Gusts (×1.7) and lulls (×0.3), each with a 4 s warning shown in the HUD, the world and the sound.
- **Smoke visibility.** The view fogs in ahead of you near upwind burning. The fox, the animals, the markers and the HUD always stay readable.

## Code architecture (owner: "equally important")
- **Rules tables:** `SPECIES`, `REFUGE_RULES` plus `refugeTerrain` and `SHIFT_RULES` (weather) hold the rules. There are no kind or species literals outside them.
- **One refuge lookup:** `RefugeRegistry`, by id.
- **One RNG derivation:** `deriveRng`.
- **No circular imports:** the leaf `sim/model.ts` breaks the types cycle.
- **One front each:** one wildfire front and one any-kind front, each computed once per step.
- **`world.ts` stays an orchestrator.**
- **Renderers mirror the sim:** `species/` builders and `refugeKinds/` views.
- **Existing seeds are unchanged:** all new randomness uses separate derived streams, and golden tests cover it.

## Process
- **Pipeline:** architecture → PM, design and copy in parallel → 3 engineers in parallel (followers, refuges, weather) → code review with a bug gate and an architecture gate → fix pass → re-review → orchestrator fixes.
- **Mid-build owner feedback:**
  - "the deer is too cartoon-ish" led to the deer v2 rebuild;
  - "where are the rocks?" led to the rock outcrop v2;
  - "is this the owlet?" led to the owlet rebuild;
  - "the whole design must be high fidelity; it is the sole USP" led to the north-star update, the **fidelity gate** and the new **M4.5 Fidelity pass**.
- **Art direction:** produced [actor-fidelity-spec.md](actor-fidelity-spec.md) and [../../fidelity-audit.md](../../fidelity-audit.md). M4 built only its own assets to the minimum bar.
- **Network outage:** two engineer sessions were cut off; a re-review verified their work.

Docs: [architecture](architecture.md) · [PM](pm-spec.md) · [design](design-spec.md) · [copy](copy.md) · [decisions](decisions.md) · [actor fidelity spec](actor-fidelity-spec.md) · screens in `screens/`, local only and not in git (`fid-*` are the final close-ups).

## Still weak → M4.5
- The white sticker halo still flattens every animal (audit P0 #1).
- The calling owlet on the ground is soft at gameplay zoom.
- Fire light turns small actors brown.
- The deer's tail doesn't flag up when it's scared.
- The rock's base skirt may float slightly on steep slopes.
- Natural smoke rarely reaches the full veil.
- The Pixi fallback owlet wasn't screenshotted.
- The run-over saved-by-species breakdown and the `title.howTo.5` copy were not done.
- E2E runs and baselines are pending the owner's request.
