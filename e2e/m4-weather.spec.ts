import { expect, test } from '@playwright/test';
import { ConsoleWatch, open, startRun, until } from './helpers';

/**
 * M4 A10/A11: wind shifts and smoke visibility.
 * Debug hook only: `__ember.world.weather` is mutated to start the schedule early (the sim gates it on 350 m),
 * and `world.smoke.value` is pinned to probe the thick-smoke readability floor.
 * M4.5 A1-6/A1-15: the legacy cream halo is off by default (`?halo=1` only); the fox now stays readable in
 * smoke through its actor look (A1), whose rims switch to the smoke row (ART.LOOK.smoke) as smoke thickens.
 */

/** ART.LOOK.smoke.warmPow: the fox's warm rim exponent once smoke is past ART.LOOK.smoke.s[1] (0.6). */
const SMOKE_WARM_POW = 2.6;
test.describe('M4 weather', () => {
  test('the HUD wind row warns before the wind shifts', async ({ page }) => {
    test.setTimeout(90_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 7 });
    await startRun(page);
    await page.evaluate(() => {
      const w = window.__ember!.world.weather;
      w.untilNext = 0.5;
      // Log each phase edge on the sim clock, every sim step (onStep; a drawn frame can carry ~180 steps on CI),
      // with the HUD row state as last drawn.
      const log: { t: number; phase: string | null; hud: string | null }[] = [];
      (window as unknown as { __windLog: typeof log }).__windLog = log;
      let last: string | null = null;
      window.__ember!.onStep((world) => {
        const phase = world.weather.shift?.phase ?? null;
        if (phase !== last) {
          log.push({ t: world.time, phase, hud: document.querySelector('.hud-wind')?.getAttribute('data-phase') ?? null });
          last = phase;
        }
      });
    });
    await until(page, () => window.__ember!.world.weather.shift?.phase === 'warning', 30_000, 'the wind warning');
    await expect(page.locator('.hud-wind[data-phase="warning"]')).toBeVisible();
    await until(page, () => window.__ember!.world.weather.shift?.phase === 'active', 30_000, 'the wind shift');
    await expect(page.locator('.hud-wind[data-phase="active"]')).toBeVisible();
    const log = await page.evaluate(() => (window as unknown as { __windLog: { t: number; phase: string | null }[] }).__windLog);
    const warn = log.find((r) => r.phase === 'warning');
    const shift = log.find((r) => r.phase === 'active');
    expect(warn, 'a warning was logged').toBeDefined();
    expect(shift, 'a shift was logged').toBeDefined();
    expect((shift?.t ?? 0) - (warn?.t ?? 0), 'the warning leads the shift by ~4 s').toBeGreaterThan(3.8);
    watch.expectClean();
  });

  test('the wind row stays visible at 430 px while a shift is active', async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 860 });
    await open(page, { seed: 7 });
    await startRun(page);
    await page.evaluate(() => {
      window.__ember!.world.weather.untilNext = 0.2;
    });
    await until(page, () => window.__ember!.world.weather.shift !== null, 30_000, 'a wind warning');
    await expect(page.locator('.hud-wind[data-trend]')).toBeVisible();
  });

  test('thick smoke veils the way ahead but the fox keeps its smoke rim look and the HUD stays readable', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 1 });
    await startRun(page);
    // Pinned after every sim step (onStep), so the sim never overwrites it before a frame is drawn.
    await page.evaluate(() => {
      window.__ember!.onStep((w) => {
        w.smoke.value = 1;
      });
    });
    // The renderer eases the smoke (τ 0.6 s) on its animation clock, which advances ≤ 0.25 s per drawn frame:
    // wait for the look to settle rather than a fixed time (CI draws about one frame a second).
    const warmPow = (): Promise<number | null> =>
      page.evaluate(() => {
        // Debug-only reach into the Three renderer's actors (private fields are plain properties at runtime).
        const r = window.__ember!.renderer as { actors?: { foxLook?: { uniforms: { uWarmPow: { value: number } } } } } | null;
        return r?.actors?.foxLook?.uniforms.uWarmPow.value ?? null;
      });
    await expect.poll(warmPow, { timeout: 90_000, message: 'the fox look settles on its thick-smoke rim' }).toBeCloseTo(SMOKE_WARM_POW, 2);
    const probe = await page.evaluate(() => {
      // Debug-only reach into the Three renderer's actors (private fields are plain properties at runtime).
      const r = window.__ember!.renderer as { actors?: { foxLook?: { uniforms: { uWarmPow: { value: number } } } } } | null;
      return { smoky: window.__ember!.world.fox.smoky, warmPow: r?.actors?.foxLook?.uniforms.uWarmPow.value ?? null };
    });
    expect(probe.smoky).toBe(true);
    expect(probe.warmPow, 'the fox look has switched to its thick-smoke rim').toBeCloseTo(SMOKE_WARM_POW, 2);
    await expect(page.locator('.hud-distance')).toBeVisible();
    expect(watch.glErrors(), 'the veil shader compiles').toEqual([]);
    watch.expectClean();
  });
});
