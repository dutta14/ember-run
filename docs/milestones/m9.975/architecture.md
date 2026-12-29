# M9.975: architecture

[← M9.975](README.md) · What gets deleted, what replaces the 2D fallbacks, how E2E moves to 3D Low, and the proof that the 3D game is unchanged. Measured at kickoff on `main` (`de9d72a`).

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `src/render/pixi/`, `src/config/look/pixi/` | 46 files, 5,874 lines: the 2D renderer, its tuning and meta, and its parity test |
| `src/render/createRenderer.ts` | `parseRendererParam` (`?renderer=2d|3d`), `selectRenderer` (explicit 2D, no WebGL 2, session fallback), `create2d`, and `loadRenderer`, which falls back to 2D when 3D throws or times out |
| `src/game/rendererHost.ts` | `sessionFallback`, `forced2d`, `slowFallbackPrev`, `onFallbackRequest`, which switches to 2D after Auto on Low, `setView`, `continueIn2d`, `recoverFromRenderFailure` (3D draw throws, so 2D for the session), and the `fallback2d`/`fallbackSlow` notices |
| `src/game/viewLoss.ts` | Context loss: `lost` → `restored`, or `final` after a second loss or `VIEW_LOSS.LOST_FINAL_MS`; `accept2d` |
| `src/ui/` | `Settings.tsx` (View radio group; Graphics disabled on 2D), `Overlays.tsx` (`ErrorScreen` kinds `webgl`/`generic`; `ViewLostDialog` with "Continue in 2D" and Reload), `App.tsx` |
| `src/copy.ts` | `settings.view*`, `settings.graphics.only3d`, `notice.fallback2d*`, `notice.fallbackSlow*`, `view.lostFinal.*` |
| `src/game/settings.ts` | `view: RendererKind | null` stored in `emberrun.settings` |
| `src/render/types.ts`, `diagnostics.ts`, `game/debugHook.ts` | The `'3d' | '2d'` kind, the 2D diagnostics and the debug hook's 2D branches |
| Config and guards | `config/registry.ts` (2D modules), `valuePins.moved.test.ts` (2D rows), `inline.guard`, `ratchet.guard` and the layering guards (pixi paths and rules), `debugHook.guard`, `criticalBoot.test`, `loadRenderer.test`, `createRenderer.test` |
| Studio | `src/studio-api/registry.ts` `TWO_D` exclusions and their test |
| E2E | 13 specs plus `e2e/helpers.ts` use `?renderer=2d`, mostly as a light harness; `DEFAULT_SETTINGS.view: '3d'` |
| Scripts | `scripts/m2-shots.mjs`, `m3-qa.mjs`, `m4-t1-shots.mjs` have 2D modes |
| Dependency | `pixi.js` ^8.24.0 |

## 2. After: one renderer, three failure states

```
boot ── probe WebGL 2 ─┬─ no ─────────────────────────────► ErrorScreen 'webgl' (retry)
                       └─ yes ─ load 3D (timeout) ─┬─ ok ─► play
                                                   └─ throw/timeout ─► ErrorScreen 'webgl' (retry)
play ── context lost ── auto-pause, "Redrawing…" ─┬─ restored ─► "View restored. Still paused."
                                                  └─ 2nd loss or timer ─► dialog: Redraw (keeps run) | Reload
                                                                            Redraw fails ─► ErrorScreen 'webgl'
play ── 3D frame throws ── 1st in session ─► rebuild 3D in place (run held, kept)
                         └ 2nd in session ─► ErrorScreen 'generic' (reload)
play ── Auto on Low still too slow ─► stays on Low; one-time notice (per install)
```

- **`createRenderer.ts`:** keeps `probeWebGL2` and the 3D load with its timeout and abort. `loadRenderer(host, opts)` throws on failure, and the host shows `error: 'webgl'`. `RendererChoice`, `selectRenderer`, `parseRendererParam`, `create2d` and `LoadedRenderer.notice` are deleted. With no WebGL 2, the host goes straight to the error screen without loading the chunk.
- **`RendererKind` is deleted** from `render/types.ts` along with every `kind` branch. `GameRenderer.kind`, the store's `rendererKind` and `view`, and the debug hook's renderer field are removed or reduced. A diagnostic that needs a name says `'3d'` as a literal (decided by the engineer; recorded).
- **`RendererHost`:**
  - Removed: `sessionFallback`, `viewChosen`, `forced2d`, `slowFallbackPrev`, `setView` and `continueIn2d`.
  - `onFallbackRequest` becomes `onTooSlow`. The 3D renderer calls it once when Auto is on Low and still too slow. The host queues `notice.lowest` once per install (`emberrun.notices`) and changes nothing else.
  - `redraw()` replaces `continueIn2d()`: it clears `viewLost`, then calls `swap()`, which builds a fresh 3D view with the sim held and the run kept (`holdPlay` and `installed` already handle this).
  - `recoverFromRenderFailure` rebuilds 3D once per session through the same path. On a second failure, or a 2nd failure of a rebuild, it sets `error: 'generic'`.
- **`ViewLoss`:** `accept2d` becomes `acceptRedraw`, which also resets the loss count so a later loss starts the cycle again.
- **Settings:**
  - `Settings.view` is deleted.
  - `load()` reads any old `view` and drops it. If it was `'2d'`, it sets `quality: 'low'` and queues `notice.retired2d` once.
  - The settings version (`v`) is unchanged, because old fields are already tolerated; the engineer confirms this in `settings.ts` and records it.
- **UI:** the View radio group and `settings.graphics.only3d` are removed. `ViewLostDialog` gets "Redraw" (primary) and "Reload". `ErrorScreen` keeps its two kinds with new copy where the copywriter changes it.
- **Copy** (keys owned by the copywriter):
  - deleted: `settings.view*`, `notice.fallback2d*`, `notice.fallbackSlow*`, `view.lostFinal.cta`;
  - new: `notice.lowest`, `notice.retired2d` (each with `.sr`) and `view.lostFinal.redraw`;
  - rewritten: `view.lostFinal.body`, and `error.webgl.body` if the copywriter wants the update-your-browser step.

## 3. The proof that 3D is unchanged

- **Pins that must pass untouched:** the 3D draw-command parity test (`render/three/renderParity.test.ts`), audio parity, the 3D value pins in `valuePins.test.ts` and `valuePins.moved.test.ts` (only 2D rows deleted, no hash edited), and GOLDEN (`sim/world.test.ts`), plus `game/lateGame.parity.test.ts`. `game/loop.trace.test.ts` is re-pinned once, with an entry-by-entry diff (decision 15). A failure goes in the R5 table and stops the work.
- **Bundle:** `gzip -9` of the JS on the 3D load path (`index` + `ThreeRenderer` + its dependent chunks; tech.md's method). It is measured at WP-0 and at ship, and must be the same or smaller. The 2D path is gone, which is checked by no chunk containing Pixi.
- **No-pixi guard:** a guard test fails if any file under `src/`, `studio/` or `e2e/` imports `pixi.js` or `pixi`, or if `package.json` lists it. It is shown to fail on a planted import in a fixture, like the layering guards. It replaces the pixi rules in the three layering guards.

## 4. Work packages

| WP | What | Done when |
| --- | --- | --- |
| 0 | **Baselines.** 3D bundle total; unit files and tests; CI time per E2E shard from main's run [52606264510](https://github.com/dutta14/ember-run/actions/runs/52606264510); confirm the 3D pins pass | Numbers in the README's Evidence |
| 1 | **New failure handling, tests first.** Write the host, `createRenderer` and settings tests for every arrow in §2's diagram; they fail on today's code. Then change `createRenderer.ts`, `rendererHost.ts`, `viewLoss.ts`, `settings.ts`, the UI and the copy (from the copy spec) | The new tests pass; the old 2D-fallback tests are deleted with the code they covered |
| 2 | **Delete 2D.** `src/render/pixi/`, `src/config/look/pixi/`, the registry entries, 2D value-pin rows, guard entries, `RendererKind`, the diagnostics and debug-hook 2D branches, and `pixi.js` (`npm uninstall`). Add the no-pixi guard | `npm ls pixi.js` is empty; typecheck, knip and the unit suite pass; §3's pins pass untouched |
| 3 | **Studio and scripts.** Remove the studio's `TWO_D` filter and its test cases; delete the 2D modes of the three scripts | `typecheck:studio` passes; studio tests pass; the registry the studio lists is unchanged apart from the deleted 2D keys |
| 4 | **E2E move** (§5) | The specs are moved; CI passes on every shard; per-shard times reported |
| 5 | **Docs** (§6) | No live doc describes a 2D view as current |

## 5. E2E

- **`e2e/helpers.ts`:** remove the `renderer=2d` docs and `view` from `DEFAULT_SETTINGS`. `open2d` (`m496-ui`) becomes the default 3D Low `open`.
- **Delete 2D-only assertions:**
  - `m2-renderer` (selection and fallback, `?renderer=2d`);
  - `m6-lifecycle` (3D↔2D switching);
  - `m37-visual` ("2D still plays");
  - `m45-fidelity` (`?renderer=2d` with no overlay).
- **Add to `m2-renderer`** (it owns renderer behaviour):
  - WebGL 2 disabled (stub `getContext('webgl2')` to return null with an init script) shows the "can't start" screen, never a blank page, with Retry focused;
  - a forced context loss (`WEBGL_lose_context`) pauses the run and shows "Redrawing…", and a restore shows "View restored";
  - a second loss shows the dialog, and Redraw brings the view back with the run kept (same score and distance);
  - a saved `view: '2d'` loads 3D at Low.
- **Move to `quality: 'low'` on 3D**, as a plain harness: `m1-core`, `m3-feel`, `m4-weather`, `m35-visual`, `m36-title`, `m49-embers`, `m49-physics`, `m496-ui`. Where an assertion is a pure sim rule, it moves to a unit test, and the README lists each move.
- **`m494-calm-scene`:** its `getContext('2d')` is a measurement canvas, not Pixi. Only the comment "Low covers the fallback path" changes.
- **CI time:** per shard, from main's run and from the PR's final run. If a shard grows more than 25% past today's slowest shard, rebalance (Playwright `--shard` is file-based, so move a heavy spec or split one), then record it.

## 6. Docs

Update these live docs:
- `docs/design/tech.md`: §5.5 and the renderer, fallback, failure, test and module-map sections;
- `AGENTS.md`: the hub rule at line 72 and "2D as the cheap E2E path" at line 95;
- `docs/design/presentation.md`, `refuges.md`, `modes.md`, `systems.md` and `kernel.md`;
- `docs/STUDIO_ROADMAP.md`: the "3D only" note says M9.975 is done;
- later rows of `docs/ROADMAP.md` (M10, M12 and others that mention a 2D budget or path);
- `docs/design/decisions.md`: a log entry for the retirement, done.

The engineer greps `2D|2d|Pixi|pixi` across `docs/` (excluding `docs/milestones/` and `docs/studio-milestones/`) and lists every hit left and why. Frozen milestone records keep their history.

## 7. Out of scope

- A tier below Low: M12 may add one.
- Any 3D, sim or audio change.
- Rewriting frozen records.
- Tuning CI beyond rebalancing shards.
