import { expect, test } from '@playwright/test';
import { ConsoleWatch, diag3, fastForwardUntil, open, startRun, until } from './helpers';

/**
 * M4 A10/A11: wind shifts and smoke visibility.
 * Debug hook only: `__ember.world.weather` is mutated to start the schedule early (the sim gates it on 350 m),
 * and `world.smoke.value` is pinned to probe the thick-smoke readability floor.
 * M4.5 A1-6/A1-15: the legacy cream halo is off by default (`?halo=1` only); the fox now stays readable in
 * smoke through its actor look (A1), whose rims switch to the smoke row (ART.LOOK.smoke) as smoke thickens.
 * The look is read from the typed `__ember.diagnostics()` snapshot (M5): `actors.foxLook.smoke` is the fox's
 * smoke-row weight, smoothstep(ART.LOOK.smoke.s) of the eased smoke: 0 in clear air, 1 once past s[1] (0.6).
 */
test.describe('M4 weather', () => {
  test('the HUD wind row warns before the wind shifts', async ({ page }) => {
    // 2D: the wind row is the Solid HUD, the same in both views, and 2D draws ~3× faster frames on CI.
    // Real frames, not a fast-forward: the warning is ~4 s of sim, and the row's DOM is only read between frames.
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 7, query: 'renderer=2d' });
    // Every data-phase the HUD wind row takes, with the sim's phase at that moment. The 4 s warning (WEATHER.WARN_S)
    // is one or two drawn frames on CI (a frame carries up to 4 s of sim), so a Node-side check that first polls
    // the sim and then the DOM can land after the next frame has already moved the row on to "active".
    // At most 240 steps per frame means at least one drawn frame always ends inside the warning.
    await page.evaluate(() => {
      const hudLog: { t: number; dom: string | null; sim: string | null; visible: boolean }[] = [];
      (window as unknown as { __hudWind: typeof hudLog }).__hudWind = hudLog;
      let lastDom: string | null | undefined;
      new MutationObserver(() => {
        const el = document.querySelector<HTMLElement>('.hud-wind');
        const dom = el?.getAttribute('data-phase') ?? null;
        if (dom === lastDom) return;
        lastDom = dom;
        const w = window.__ember?.world;
        hudLog.push({ t: w?.time ?? -1, dom, sim: w?.weather.shift?.phase ?? null, visible: !!el && el.checkVisibility() });
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-phase'] });
    });
    // Installed on the title (Play keeps the unstepped world and its tap): on the run's first step, bring the next
    // shift forward to 0.5 s, so it lands on the same sim step every run (seed 7 headless: warning 0.53 s, shift
    // 4.55 s, the fox hands-off and alive). Then log each phase edge on the sim clock, every sim step (a drawn frame
    // can carry up to 240 steps on CI), and remove the tap once the wind has shifted.
    await page.evaluate(() => {
      const e = window.__ember!;
      const log: { t: number; phase: string | null }[] = [];
      (window as unknown as { __windLog: typeof log }).__windLog = log;
      let last: string | null = null;
      e.onStep((world) => {
        if (world.steps === 1) world.weather.untilNext = 0.5;
        const phase = world.weather.shift?.phase ?? null;
        if (phase !== last) {
          log.push({ t: world.time, phase });
          last = phase;
        }
        if (phase === 'active' || world.over) e.onStep(null);
      });
    });
    await startRun(page);
    type Edge = { t: number; phase: string | null };
    type Hud = { t: number; dom: string | null; sim: string | null; visible: boolean };
    const log = await until(
      page,
      () => {
        const l = (window as unknown as { __windLog: Edge[] }).__windLog;
        return l.some((r) => r.phase === 'active') ? l : null;
      },
      60_000,
      'the wind shift',
    );
    const hud = await until(
      page,
      () => {
        const h = (window as unknown as { __hudWind: Hud[] }).__hudWind;
        return h.some((r) => r.dom === 'active' && r.visible) ? h : null;
      },
      60_000,
      'the HUD wind row to show the shift',
    );
    const warn = log.find((r) => r.phase === 'warning');
    const shift = log.find((r) => r.phase === 'active');
    expect(warn, 'a warning was logged').toBeDefined();
    expect(shift, 'a shift was logged').toBeDefined();
    expect((shift?.t ?? 0) - (warn?.t ?? 0), 'the warning leads the shift by ~4 s').toBeGreaterThan(3.8);
    const shown = hud.find((r) => r.dom === 'warning');
    expect(shown, `the HUD wind row showed the warning (${JSON.stringify(hud)})`).toBeDefined();
    expect(shown?.visible, 'the warning row was visible').toBe(true);
    expect(shown?.sim, 'the row warned while the sim was still in its warning phase').toBe('warning');
    expect(shown?.t ?? Infinity, 'the row warned before the wind shifted').toBeLessThan(shift?.t ?? -Infinity);
    watch.expectClean();
  });

  test('the wind row stays visible at 430 px while a shift is active', async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 860 });
    await open(page, { seed: 7, query: 'renderer=2d' });
    await startRun(page);
    await page.evaluate(() => {
      window.__ember!.world.weather.untilNext = 0.2;
    });
    // Paused on the step the warning starts: playing on, the whole shift (~20 s of sim) can pass in a few CI
    // frames, and the row hides again before a live check sees it.
    await fastForwardUntil(page, (w) => w.weather.shift !== null, { max: 30, pause: true, label: 'a wind warning' });
    await expect(page.locator('.hud-wind[data-trend]')).toBeVisible();
  });

  test('thick smoke veils the way ahead but the fox keeps its smoke rim look and the HUD stays readable', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 1 });
    await startRun(page);
    const clear = await diag3(page);
    expect(clear.actors.foxLook.smoke, 'the fox keeps its clear-air rims before the smoke').toBeLessThan(0.5);
    // Pinned after every sim step (onStep), so the sim never overwrites it before a frame is drawn.
    await page.evaluate(() => {
      window.__ember!.onStep((w) => {
        w.smoke.value = 1;
      });
    });
    // The renderer eases the smoke (τ 0.6 s) on its animation clock, which advances ≤ 0.25 s per drawn frame:
    // wait for the look to settle rather than a fixed time (CI draws about one frame a second).
    const smokeLook = (): Promise<number | null> =>
      page.evaluate(() => {
        const d = window.__ember!.diagnostics();
        return d?.kind === '3d' ? d.actors.foxLook.smoke : null;
      });
    await expect.poll(smokeLook, { timeout: 90_000, message: 'the fox look settles on its thick-smoke rim' }).toBeCloseTo(1, 3);
    const probe = await page.evaluate(() => {
      const d = window.__ember!.diagnostics();
      return { smoky: window.__ember!.world.fox.smoky, smoke: d?.kind === '3d' ? d.actors.foxLook.smoke : null };
    });
    expect(probe.smoky).toBe(true);
    expect(probe.smoke, 'the fox look has switched to its thick-smoke rim').toBeCloseTo(1, 3);
    await expect(page.locator('.hud-distance')).toBeVisible();
    expect(watch.glErrors(), 'the veil shader compiles').toEqual([]);
    watch.expectClean();
  });
});
