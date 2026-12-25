# M5 Typed test diagnostics: summary

**Status:** ✅ Shipped. The migrated E2E specs are type-checked and await their first CI run.
- **Tests:** 1183 unit tests (+51 over M4.96). The guard test fails if `e2e/` or a migrated script reads `__ember.renderer`, or if the hook type gains an `unknown` field.
- **Code review:** 2 Medium findings, both fixed. **QA:** no Critical or Major bugs; Minor ones fixed or accepted ([QA](qa-report.md)).
- **Scope:** test seam only. `src/sim` is unchanged, GOLDEN wasn't re-pinned, and there is no visual or gameplay change.
- **Skipped files:** no design spec or copy, because M5 has no UI or strings ([decision 4](decisions.md)).

## What changed

- **Typed snapshot.** `__ember.diagnostics()` returns plain data (tier, effects, layer counts, forest LODs and alpha-to-coverage, sky, ridges, inset, actor looks, labels, and an opt-in `detail` block). No Three.js objects or shader names cross the boundary. Contract: `src/render/diagnostics.ts`; producers: `src/render/three/diagnostics.ts` and the Pixi renderer.
- **Typed hook.** `src/game/debugHook.ts` declares the hook once for the app, specs and scripts. `renderer` is gone, `phase` is `AutopilotPhase | null`, and there are new `timeRender`, `snapCamera`, `projectToScreen` and `advance({ settle })` calls (M96-16 camera snap, [decision 2](decisions.md)).
- **Specs.** m2-renderer, m3-feel, m37-visual, m4-weather, m45-fidelity, m494-calm-scene and m495-trees read only the snapshot. State changes go through the Settings UI.
- **Scripts.** m496-shots, m495-shots, m45-actor-shots and m495-perf are migrated ([decision 1](decisions.md)). The other 5 old one-off scripts, which read `__ember.renderer`, are deleted ([decision 7](decisions.md)); they're in git history up to `2774389`.
- **Docs.** tech.md §5.9, §5.10 and the module map; AGENTS.md; CONTRIBUTING.md's hook list.

## Budgets

| | Before | After |
| --- | --- | --- |
| Player bundle (gzip) | index 90.08 kB, ThreeRenderer 246.06 kB | index 90.45 kB, ThreeRenderer 246.76 kB (**+1.07 kB**, budget 2 kB) |
| Debug-only chunks (`?debug=1`) | — | diagnostics 1.63 kB, renderTiming 0.53 kB |
| `ThreeRenderer.ts` / `loop.ts` lines | 1161 / 1288 | 1162 / 1271 ([decision 5](decisions.md)) |
| m495-perf, old vs new script | | Same within noise |

## Still open

- **First CI run** of the 7 migrated specs and the suite's wall time (criteria 26–32, 48).
- **Optional owner step:** a one-off CI run with an effect disabled, to show a spec fails ([decision 3](decisions.md)). Unit tests already prove each fact changes when its effect is off.
- **Owner by-eye check:** the migrated shot scripts' output against the pre-M5 shots (criteria 37–39, 45).
