import { expect, test, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ConsoleWatch, FREEZE_CSS, RUN_ON, STAY, VIEWPORTS, hideOverlays, open, pauseAtStep, startRun, until } from './helpers';

/** Owner bug (M3.5 decisions #9): no foreground trunk may enter the central 64% of the screen. */
const FG_BAND = 0.64;

interface FgResult {
  samples: number;
  trunkFrames: number;
  floating: number;
  minInner: number | null;
}

/** Sample the foreground-trunk probe every frame for `ms`, restarting the run whenever it ends. */
function sampleFg(page: Page, ms: number, plan: AutopilotPlan | null): Promise<FgResult> {
  return page.evaluate(
    ([dur, p]) =>
      new Promise<FgResult>((resolve) => {
        let samples = 0;
        let trunkFrames = 0;
        let floating = 0;
        let min = Infinity;
        const t0 = performance.now();
        const frame = (): void => {
          const e = window.__ember!;
          const i = e.info();
          if (i) {
            samples++;
            const v = i.fgInnerNdc;
            if (v !== undefined && v !== null && Number.isFinite(v)) {
              trunkFrames++;
              min = Math.min(min, v);
            }
            if ((i.fgFloating ?? 0) > 0) floating++;
          }
          if (e.world.over) {
            e.restart();
            if (p) e.autopilot(p);
          }
          if (performance.now() - t0 < dur) requestAnimationFrame(frame);
          else resolve({ samples, trunkFrames, floating, minInner: Number.isFinite(min) ? min : null });
        };
        requestAnimationFrame(frame);
      }),
    [ms, plan] as const,
  );
}

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 foreground trunks at ${name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test(`no foreground trunk enters the central 64% of the screen over a 60 s autopilot run (${name})`, async ({ page }) => {
      test.setTimeout(150_000);
      await open(page, { settings: { quality: 'high' } });
      const title = await sampleFg(page, 2000, null);
      await startRun(page, RUN_ON);
      const play = await sampleFg(page, 60_000, RUN_ON);
      const all = [title, play];
      const detail = JSON.stringify({ title, play });
      expect(play.samples, 'frames were sampled').toBeGreaterThan(600);
      for (const r of all) {
        expect(r.floating, `no trunk end inside the frame: ${detail}`).toBe(0);
        if (r.minInner !== null) expect(r.minInner, detail).toBeGreaterThanOrEqual(FG_BAND);
      }
      if (viewport.width < viewport.height) {
        expect(title.trunkFrames + play.trunkFrames, `portrait frames draw no foreground trunk: ${detail}`).toBe(0);
      }
    });
  });
}

test.describe('M3.5 music bed', () => {
  test('no music exists before a gesture; after Play the music bus fades in and the scheduler plays notes', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => window.__ember!.audio()!.music)).toBeNull();
    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music?.active ?? false)).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 8_000 }).toBeGreaterThan(0.9);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music!.notes), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__ember!.audio()!.musicVoices)).toBeLessThanOrEqual(8);
  });

  test('pause lowers the music by about 6 dB and resume restores it', async ({ page }) => {
    await open(page);
    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 8_000 }).toBeGreaterThan(0.9);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
    const paused = await page.evaluate(() => window.__ember!.audio()!);
    expect(paused.busMusic).toBeGreaterThan(0.4);
    expect(paused.busMusic).toBeLessThan(0.6);
    expect(paused.busSfx, 'game effects fade out fully').toBeLessThan(0.05);
    expect(paused.music!.active, 'music keeps playing under the menu').toBe(true);
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 6_000 }).toBeGreaterThan(0.9);
  });

  test('the Music slider at 0 stops the music on its own; raising it brings the music back', async ({ page }) => {
    await open(page);
    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music?.active ?? false)).toBe(true);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const music = page.getByRole('slider', { name: 'Music volume' });
    await music.fill('0');
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music!.active)).toBe(false);
    const a = await page.evaluate(() => window.__ember!.audio()!);
    expect(a.enabled, 'sound itself stays on').toBe(true);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings')!).volMusic)).toBe(0);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.musicVoices), { timeout: 20_000 }).toBe(0);
    await music.fill('40');
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music!.active)).toBe(true);
  });
});

test.describe('M3.5 shaders compile cleanly on every tier', () => {
  for (const tier of ['high', 'medium', 'low'] as const) {
    test(`the ${tier} tier renders a run with no WebGL or shader errors in the console`, async ({ page }) => {
      const watch = new ConsoleWatch(page);
      await open(page, { settings: { quality: tier } });
      await startRun(page, RUN_ON);
      await until(page, () => window.__ember!.world.time > 10, 30_000, '10 s of play');
      const i = await page.evaluate(() => window.__ember!.info()!);
      expect(i.kind).toBe('3d');
      expect(i.tier).toBe(tier);
      expect(i.drawCalls).toBeGreaterThan(0);
      expect(watch.glErrors()).toEqual([]);
      watch.expectClean();
    });
  }
});

/**
 * Visual baselines. The sim is deterministic per step; each shot pauses at a fixed step from
 * an animation-frame poll, hides the pause dialog and compares the frozen frame
 * (maxDiffPixelRatio 0.03, see playwright.config.ts). Regenerate with `npm run e2e -- --update-snapshots`.
 */
const CALM_STEP = 2100; // t = 35 s: fire ~80 m behind, calm framing
const FIREBREAK_STEP = 3420; // t = 57 s: the firebreak cue fired (~step 3300), fire held at the gap
const APPROACH_STEP = 2640; // t = 44 s: fire ~37 m behind (inside the 45 m pull-back), nearing stream 1

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 visual baselines at ${name}`, () => {
    test.use({ viewport });

    test(`calm forest, fire approaching and firebreak frames match their baselines (${name})`, async ({ page }) => {
      test.setTimeout(150_000);
      // Reduced motion stops tree sway and flame/smoke scrolling (AC 31), which run on the render clock and would
      // otherwise make a paused frame depend on wall time (4–5% edge diffs at ultrawide).
      await open(page, { settings: { quality: 'high', reducedMotion: true } });
      await page.addStyleTag({ content: FREEZE_CSS });
      await startRun(page, STAY);

      const shoot = async (file: string): Promise<void> => {
        await hideOverlays(page, true);
        await page.waitForTimeout(300);
        await expect(page).toHaveScreenshot(file);
        await hideOverlays(page, false);
        await page.getByRole('button', { name: 'Resume', exact: true }).click();
      };

      await pauseAtStep(page, CALM_STEP);
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap)).toBeGreaterThan(50);
      await shoot(`calm-${name}.png`);

      await pauseAtStep(page, APPROACH_STEP);
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap)).toBeLessThan(45);
      await shoot(`fire-approaching-${name}.png`);

      // A fixed step (not "cue + n" read by a poll, whose latency varies) keeps the frame identical run to run.
      await pauseAtStep(page, FIREBREAK_STEP);
      expect(await page.evaluate(() => window.__ember!.cues.firebreak ?? 0), 'the firebreak has formed').toBe(1);
      await shoot(`firebreak-${name}.png`);
    });
  });
}
