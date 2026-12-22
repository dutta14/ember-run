import { expect, test, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ConsoleWatch, FREEZE_CSS, RUN_ON, STAY, VIEWPORTS, hideOverlays, nextFrames, open, startRun, until } from './helpers';

/** Owner bug (M3.5 decisions #9): no foreground trunk may enter the central 64% of the screen. */
const FG_BAND = 0.64;

interface FgResult {
  samples: number;
  trunkFrames: number;
  floating: number;
  minInner: number | null;
}

/**
 * Sample the foreground-trunk probe every drawn frame (rendered output, so rAF) for `ms` and at least
 * `minFrames` frames, restarting the run whenever it ends.
 */
function sampleFg(page: Page, ms: number, minFrames: number, plan: AutopilotPlan | null): Promise<FgResult> {
  return page.evaluate(
    ([dur, minN, p]) =>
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
          if (performance.now() - t0 < dur || samples < minN) requestAnimationFrame(frame);
          else resolve({ samples, trunkFrames, floating, minInner: Number.isFinite(min) ? min : null });
        };
        requestAnimationFrame(frame);
      }),
    [ms, minFrames, plan] as const,
  );
}

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 foreground trunks at ${name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test(`no foreground trunk enters the central 64% of the screen over a 60 s autopilot run (${name})`, async ({ page }) => {
      // 60 s of play plus at least 10 drawn frames; High at 2560×1080 draws well under 1 frame a second on CI.
      test.setTimeout(240_000);
      await open(page, { settings: { quality: 'high' } });
      const title = await sampleFg(page, 2000, 3, null);
      await startRun(page, RUN_ON);
      const play = await sampleFg(page, 60_000, 10, RUN_ON);
      const all = [title, play];
      const detail = JSON.stringify({ title, play });
      // Was > 600 (60 fps). CI's software WebGL draws High at 1280×720 at 0.3–1 fps: a sanity floor that frames were drawn.
      expect(play.samples, 'frames were sampled').toBeGreaterThanOrEqual(10);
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
    // Low: the fades run on the audio clock, which falls behind when High frames (2–3 s each on CI's software
    // WebGL) hog the CPU; this test is about the music bus, not the picture.
    await open(page, { settings: { quality: 'low' } });
    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 8_000 }).toBeGreaterThan(0.9);
    await page.keyboard.press('Escape');
    // The pause fades run on the audio clock (wall time); wait for them rather than a fixed delay.
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic)).toBeLessThan(0.6);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busSfx)).toBeLessThan(0.05);
    const paused = await page.evaluate(() => window.__ember!.audio()!);
    expect(paused.busMusic).toBeGreaterThan(0.4);
    expect(paused.busMusic).toBeLessThan(0.6);
    expect(paused.busSfx, 'game effects fade out fully').toBeLessThan(0.05);
    expect(paused.music!.active, 'music keeps playing under the menu').toBe(true);
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 20_000 }).toBeGreaterThan(0.9);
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
      await until(page, () => window.__ember!.world.time > 10, 60_000, '10 s of play');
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
 * Key-scene screenshots are review attachments, never pass/fail (docs/README.md "Definition of done
 * (tests)": screenshots are attachments; baselines are never committed, owner rule 2026-12-22).
 * Each scene pauses in the frame its game-state condition first holds (checked per sim step), so the asserted
 * state is the frame that gets attached, whatever step the retuned sim (M4.9) reaches it at.
 */
interface SceneGate {
  minGap?: number;
  maxGap?: number;
  minTime?: number;
  firebreak?: boolean;
}

async function pauseWhen(page: Page, gate: SceneGate, label: string, timeout = 120_000): Promise<void> {
  // Checked every sim step (onStep). The pause lands in the step loop, which finishes its frame, so with
  // `?catchup=1` the run stops up to one frame's worth of steps (≤ 4 s of sim on CI) after the gate first holds.
  const resume = page.getByRole('button', { name: 'Resume', exact: true });
  await expect(resume, 'the previous pause is closed').toBeHidden();
  await page.evaluate((g) => {
    const e = window.__ember!;
    e.onStep((w) => {
      if (w.over) return;
      const gap = w.snapshot().fireGap;
      if (g.minGap !== undefined && !(gap > g.minGap)) return;
      if (g.maxGap !== undefined && !(gap < g.maxGap)) return;
      if (g.minTime !== undefined && !(w.time > g.minTime)) return;
      if (g.firebreak && !((e.cues.firebreak ?? 0) >= 1)) return;
      e.onStep(null);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    });
  }, gate);
  try {
    await expect(resume).toBeVisible({ timeout });
  } catch (err) {
    throw new Error(`timed out waiting for the ${label} scene: ${String(err)}`);
  } finally {
    await page.evaluate(() => window.__ember!.onStep(null)).catch(() => undefined);
  }
}

/**
 * Quality per key-scene size. On CI's software WebGL a High stay run reached the firebreak in ~2.5 min at portrait,
 * but at desktop it got only as far as the fire-approaching scene in 5 min and at ultrawide (3× desktop's pixels)
 * not past the first, so the large sizes review the framing at Low. High is covered at desktop by m37-visual.
 */
const SCENE_QUALITY: Record<string, 'high' | 'low'> = { desktop: 'low', portrait: 'high', ultrawide: 'low' };

/**
 * Real-time budget per key-scene size: the test and each scene gate. The sim catches up at most 4 s per drawn frame,
 * so once a frame takes longer than that the sim falls behind real time. Desktop (Low) and portrait (High) finish in
 * ~3 min on CI; ultrawide Low (2.6× desktop's pixels) ran out of 360 s before the firebreak (~50 s of sim on seed 1,
 * and no shorter autopilot path forms one sooner), so it gets twice the budget (shard 3 ran 28 min of its 60).
 */
const SCENE_BUDGET: Record<string, { test: number; gate: number }> = {
  desktop: { test: 360_000, gate: 120_000 },
  portrait: { test: 360_000, gate: 120_000 },
  ultrawide: { test: 720_000, gate: 240_000 },
};

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 key scenes at ${name}`, () => {
    test.use({ viewport });

    test(`a stay run reaches calm forest, fire approaching and firebreak scenes with no console errors, attaching each frame (${name})`, async ({ page }, info) => {
      // A stay run up to the firebreak (~50 s of sim) plus 2 drawn frames per scene; see SCENE_BUDGET.
      const budget = SCENE_BUDGET[name] ?? { test: 360_000, gate: 120_000 };
      test.setTimeout(budget.test);
      const watch = new ConsoleWatch(page);
      // Reduced motion stops tree sway and flame/smoke scrolling (AC 31) so the attached frames are stable to review.
      await open(page, { settings: { quality: SCENE_QUALITY[name] ?? 'high', reducedMotion: true } });
      await page.addStyleTag({ content: FREEZE_CSS });
      await startRun(page, STAY);

      const shoot = async (file: string): Promise<void> => {
        await hideOverlays(page, true);
        // Two drawn frames of the paused scene (CI draws 0.3–1 frames a second at High).
        await nextFrames(page, 2);
        const i = await page.evaluate(() => window.__ember!.info()!);
        expect(i.kind, 'the 3D renderer drew the paused frame').toBe('3d');
        expect(i.drawCalls).toBeGreaterThan(0);
        await info.attach(file, { body: await page.screenshot(), contentType: 'image/png' });
        await hideOverlays(page, false);
        await page.getByRole('button', { name: 'Resume', exact: true }).click();
      };
      // Real vs sim seconds at each scene, so a slow size shows how far the sim fell behind real time.
      const t0 = Date.now();
      const pace = async (label: string): Promise<void> => {
        const sim = await page.evaluate(() => window.__ember!.world.time);
        const description = `${name} ${label}: sim ${sim.toFixed(1)} s at ${((Date.now() - t0) / 1000).toFixed(0)} s real`;
        info.annotations.push({ type: 'pace', description });
        console.log(description);
      };

      await pauseWhen(page, { minGap: 50, minTime: 3 }, 'calm forest', budget.gate);
      await pace('calm forest');
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap), 'calm: fire more than 50 m behind').toBeGreaterThan(50);
      await shoot(`calm-${name}.png`);

      await pauseWhen(page, { maxGap: 45 }, 'fire approaching', budget.gate);
      await pace('fire approaching');
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap), 'fire inside the 45 m pull-back').toBeLessThan(45);
      await shoot(`fire-approaching-${name}.png`);

      await pauseWhen(page, { firebreak: true }, 'firebreak', budget.gate);
      await pace('firebreak');
      expect(await page.evaluate(() => window.__ember!.cues.firebreak ?? 0), 'the firebreak has formed once').toBe(1);
      // `world.over` is the run-over record, null while the run is alive.
      expect(await page.evaluate(() => window.__ember!.world.over), 'the fox is still alive at the firebreak').toBeNull();
      await shoot(`firebreak-${name}.png`);

      watch.expectClean();
    });
  });
}
