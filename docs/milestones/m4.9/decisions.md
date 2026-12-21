# M4.9 decisions

M4.9 has two parts: automatic ember pickup (owner request), and a physics realism audit and pass (see `physics-audit.md`).

## Ember pickup (owner: "picking up the ember should be automatic instead of E. Only releasing the ember should be E")

| # | Decision | Why |
|---|---|---|
| E-1 | **Pickup is automatic** in `stepEmbers` whenever the fox carries nothing and `emberSource()` finds one: a drift it touches, or flames within `EMBER.PICKUP_RADIUS`. E only drops. | Owner request. Both sources become automatic, because E no longer picks up at all. |
| E-2 | **Re-pickup lockout:** `EMBER.REPICK_LOCK` = 1.5 s after a successful drop. | A drop lights the cell under the fox, which is "flames within reach". Without the lockout the fox would re-grab its own backburn on the next step, and a toast would fire on every drop. 1.5 s at run speed carries the fox well past the 2.5 m reach. |
| E-3 | **The drift reach is a vertical column:** `DRIFT_REACH_ABOVE` 1.2 m and `DRIFT_REACH_BELOW` 3 m around the fox's mouth (it used to be ±1.2 m). | Owner: "if the fox jumps or crosses the ember". A tap jump peaks at about 1.35 m, so a fox jumping over a landed drift used to miss it. |
| E-4 | **E with nothing carried** still emits `noEmber`, at most once every 2 s, with new copy: "No ember yet. Run through one to carry it." | It tells the player how pickup works now, instead of failing silently. |
| E-5 | **`emberInReach` removed** from Snapshot, the HUD store, the hint context and the touch button state. The `grabEmber` hint, its copy, and the touch button's "available" ring and CSS are deleted. | Nothing can be "in reach but not taken" any more, so these were dead code. |
| E-6 | **Copy:** the keyboard controls read "E drop ember". The touch button label is "Drop". The touch backburn hint is "Tap Drop…". The drift hint is "Glowing ember ahead. Run through it to carry it." | The controls describe the only thing the key now does. |
| E-7 | `World.grantEmber` (autopilot/debug) uses `EMBER.LIFE` instead of a literal 14. | Removes a duplicated tuning value next to the change. |
| E-8 | **Accepted side effect:** with flames within 2.5 m, an ember that expires is re-taken straight away, so two toasts fire ("Your ember went out", then "Ember in mouth"). | This only happens in the danger zone right at the fire. It will be revisited with the physics pass if it reads as noisy. |

**Determinism:** the change is to sim rules. Seeds that pass a drift or the fire now carry an ember without pressing E. No golden test needed updating (the full Vitest run passes). The E2E spec `m1-core` was updated to rely on auto-pickup; it was not run, per the owner rule.
