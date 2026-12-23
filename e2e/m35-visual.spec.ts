import { expect, test, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ConsoleWatch, FREEZE_CSS, RUN_ON, STAY, VIEWPORTS, fastForward, fastForwardUntil, hideOverlays, nextFrames, open, startRun } from './helpers';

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

/** Sampled windows over the run: 2 drawn frames each, with this much sim fast-forwarded between them. */
const FG_WINDOWS = 6;
const FG_STEP_S = 9;

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 foreground trunks at ${name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test(`no foreground trunk enters the central 64% of the screen over a 60 s autopilot run (${name})`, async ({ page }) => {
      // Low: foreground trunk placement and the screen-band check (backdrop.ts) don't depend on the tier.
      // Drawn frames are sampled in windows spread over ~60 s of sim, fast-forwarding between them.
      test.setTimeout(180_000);
      await open(page);
      const title = await sampleFg(page, 0, 3, null);
      await startRun(page, RUN_ON);
      const windows: FgResult[] = [];
      for (let k = 0; k < FG_WINDOWS; k++) {
        windows.push(await sampleFg(page, 0, 2, RUN_ON));
        if (k === FG_WINDOWS - 1) break;
        const r = await fastForward(page, FG_STEP_S);
        if (r.reason === 'over') {
          await page.evaluate((p) => {
            window.__ember!.restart();
            window.__ember!.autopilot(p);
          }, RUN_ON);
        }
      }
      const mins = windows.map((w) => w.minInner).filter((v): v is number => v !== null);
      const play: FgResult = {
        samples: windows.reduce((a, w) => a + w.samples, 0),
        trunkFrames: windows.reduce((a, w) => a + w.trunkFrames, 0),
        floating: windows.reduce((a, w) => a + w.floating, 0),
        minInner: mins.length ? Math.min(...mins) : null,
      };
      const all = [title, play];
      const detail = JSON.stringify({ title, play, windows });
      // Was > 600 (60 fps). Now 2 drawn frames in each of 6 windows spread over the run: a floor that they were all drawn.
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
  // 2D: the music runs on the game loop and the audio clock, not the renderer, and 2D frames are cheap on CI.
  test('no music exists before a gesture; after Play the music bus fades in and the scheduler plays notes', async ({ page }) => {
    await open(page, { query: 'renderer=2d' });
    expect(await page.evaluate(() => window.__ember!.audio()!.music)).toBeNull();
    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music?.active ?? false)).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busMusic), { timeout: 8_000 }).toBeGreaterThan(0.9);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.music!.notes), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__ember!.audio()!.musicVoices)).toBeLessThanOrEqual(8);
  });

  test('pause lowers the music by about 6 dB and resume restores it', async ({ page }) => {
    // 2D: the fades run on the audio clock, which falls behind when slow 3D frames on CI's software WebGL
    // hog the CPU; this test is about the music bus, not the picture.
    await open(page, { query: 'renderer=2d' });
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
    await open(page, { query: 'renderer=2d' });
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
      await fastForward(page, 10.5);
      // Draw the run on from there (the fast-forward itself draws nothing).
      await nextFrames(page, 2);
      expect(await page.evaluate(() => window.__ember!.world.time), '10 s of play').toBeGreaterThan(10);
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
 * The run is fast-forwarded to just short of each scene, then plays on in drawn frames (so the camera has
 * caught up with the fox) and pauses on the first step the scene's game-state condition holds, so the asserted
 * state is the frame that gets attached, whatever step the retuned sim (M4.9) reaches it at.
 */
interface SceneGate {
  minGap?: number;
  maxGap?: number;
  minTime?: number;
  firebreak?: boolean;
}

/** Drawn play frames required after arming a gate before it may pause (the camera doesn't follow while paused). */
const GATE_FRAMES = 2;

async function pauseWhen(page: Page, gate: SceneGate, label: string, frames = GATE_FRAMES, timeout = 90_000): Promise<void> {
  // Checked every sim step (onStep), once `frames` frames have been drawn since this call. The pause lands
  // in the step loop, which stops on that step.
  const resume = page.getByRole('button', { name: 'Resume', exact: true });
  await expect(resume, 'the previous pause is closed').toBeHidden();
  await page.evaluate(
    ([g, need]) => {
      const e = window.__ember!;
      let drawn = 0;
      const count = (): void => {
        if (++drawn < need) requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
      e.onStep((w) => {
        if (w.over || drawn < need) return;
        const gap = w.snapshot().fireGap;
        if (g.minGap !== undefined && !(gap > g.minGap)) return;
        if (g.maxGap !== undefined && !(gap < g.maxGap)) return;
        if (g.minTime !== undefined && !(w.time > g.minTime)) return;
        if (g.firebreak && !((e.cues.firebreak ?? 0) >= 1)) return;
        e.onStep(null);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      });
    },
    [gate, frames] as const,
  );
  try {
    await expect(resume).toBeVisible({ timeout });
  } catch (err) {
    throw new Error(`timed out waiting for the ${label} scene: ${String(err)}`);
  } finally {
    await page.evaluate(() => window.__ember!.onStep(null)).catch(() => undefined);
  }
}

/**
 * Quality per key-scene size. High at ultrawide takes minutes just to start on CI's software WebGL, so the large
 * sizes review the framing at Low; portrait reviews the High look on a phone. High at desktop is covered by m37-visual.
 */
const SCENE_QUALITY: Record<string, 'high' | 'low'> = { desktop: 'low', portrait: 'high', ultrawide: 'low' };

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`M3.5 key scenes at ${name}`, () => {
    test.use({ viewport });

    test(`a stay run reaches calm forest, fire approaching and firebreak scenes with no console errors, attaching each frame (${name})`, async ({ page }, info) => {
      test.setTimeout(240_000);
      const watch = new ConsoleWatch(page);
      // Reduced motion stops tree sway and flame/smoke scrolling (AC 31) so the attached frames are stable to review.
      await open(page, { settings: { quality: SCENE_QUALITY[name] ?? 'low', reducedMotion: true } });
      await page.addStyleTag({ content: FREEZE_CSS });
      await startRun(page, STAY);

      const resume = page.getByRole('button', { name: 'Resume', exact: true });
      const shoot = async (file: string): Promise<void> => {
        await hideOverlays(page, true);
        // Two drawn frames of the paused scene.
        await nextFrames(page, 2);
        const i = await page.evaluate(() => window.__ember!.info()!);
        expect(i.kind, 'the 3D renderer drew the paused frame').toBe('3d');
        expect(i.drawCalls).toBeGreaterThan(0);
        await info.attach(file, { body: await page.screenshot(), contentType: 'image/png' });
        await hideOverlays(page, false);
        // Escape resumes from the pause menu (a click waits on several slow frames).
        await page.keyboard.press('Escape');
        await expect(resume).toBeHidden();
      };
      const pace = async (label: string): Promise<void> => {
        const sim = await page.evaluate(() => window.__ember!.world.time);
        const description = `${name} ${label}: sim ${sim.toFixed(1)} s`;
        info.annotations.push({ type: 'pace', description });
        console.log(description);
      };

      // Seed 1 STAY: the fire is more than 50 m behind only from ≈ 17 s to 21.8 s. Fast-forward to 44 m (≈ 14 s), let drawn
      // frames carry the camera on, and pause on the first step past 50 m (no frame count first: one CI frame can carry
      // 4 s of sim, past the end of the window).
      await fastForwardUntil(page, (w) => w.time > 3 && w.snapshot().fireGap > 44, { label: 'the fire 44 m behind' });
      await pauseWhen(page, { minGap: 50, minTime: 3 }, 'calm forest', 0);
      await pace('calm forest');
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap), 'calm: fire more than 50 m behind').toBeGreaterThan(50);
      await shoot(`calm-${name}.png`);

      // Stop a few metres short of the scene so drawn frames carry the camera into it.
      await fastForwardUntil(page, (w) => w.snapshot().fireGap < 52, { label: 'the fire 52 m behind' });
      await pauseWhen(page, { maxGap: 45 }, 'fire approaching');
      await pace('fire approaching');
      expect(await page.evaluate(() => window.__ember!.world.snapshot().fireGap), 'fire inside the 45 m pull-back').toBeLessThan(45);
      await shoot(`fire-approaching-${name}.png`);

      // The firebreak cue is counted per frame (a fast-forward chunk), so this stops within one chunk of it.
      await fastForwardUntil(page, () => (window.__ember!.cues.firebreak ?? 0) >= 1, { label: 'the firebreak' });
      await pauseWhen(page, { firebreak: true }, 'firebreak');
      await pace('firebreak');
      expect(await page.evaluate(() => window.__ember!.cues.firebreak ?? 0), 'the firebreak has formed once').toBe(1);
      // `world.over` is the run-over record, null while the run is alive.
      expect(await page.evaluate(() => window.__ember!.world.over), 'the fox is still alive at the firebreak').toBeNull();
      await shoot(`firebreak-${name}.png`);

      watch.expectClean();
    });
  });
}
