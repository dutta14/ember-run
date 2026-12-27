import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, RUN_ON, fastForward, nextFrames, open, startRun } from './helpers';

const steps = (page: Page): Promise<number> => page.evaluate(() => window.__ember!.world.steps);
const kind = (page: Page): Promise<string | undefined> => page.evaluate(() => window.__ember!.info()?.kind);
const gpu = (page: Page): Promise<{ geo: number; tex: number }> =>
  page.evaluate(() => {
    const i = window.__ember!.info()!;
    return { geo: i.geometries ?? 0, tex: i.textures ?? 0 };
  });

/** Restart, keep the same autopilot and fast-forward the new run the same sim time, in one evaluate. */
async function restartAndRun(page: Page, seconds: number): Promise<void> {
  await page.evaluate(
    ([p, s]) => {
      window.__ember!.restart();
      window.__ember!.autopilot(p);
      window.__ember!.advance(s, { pause: true });
    },
    [RUN_ON, seconds] as const,
  );
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
}

test.describe('M6 lifecycle: no resource build-up after the hub split', () => {
  test('5 restarts on Low with a fixed seed end with the same geometry and texture counts', async ({ page }) => {
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 3 });
    await startRun(page, RUN_ON);
    // The first run steps a frame-dependent few real frames before any fast-forward, so the baseline is itself a
    // restart: every sample is then read at exactly the same sim step (and the same lazily built level).
    await restartAndRun(page, 20);
    const step = await steps(page);
    await nextFrames(page, 2);
    const first = await gpu(page);
    for (let i = 0; i < 5; i++) {
      await restartAndRun(page, 20);
      expect(await steps(page), `restart ${i + 1} is read at the same sim step`).toBe(step);
      await nextFrames(page, 2);
      expect(await gpu(page), `restart ${i + 1}`).toEqual(first);
    }
    watch.expectClean();
  });

  test('3D → 2D → 3D three times on the title keeps one canvas and returns to the first load’s geometry count', async ({ page }) => {
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await nextFrames(page, 2);
    const first = await gpu(page);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    for (let i = 0; i < 3; i++) {
      await page.getByRole('radio', { name: '2D', exact: true }).check();
      await expect.poll(() => kind(page), { timeout: 30_000 }).toBe('2d');
      await expect(page.locator('.app-stage canvas')).toHaveCount(1);
      await page.getByRole('radio', { name: '3D', exact: true }).check();
      await expect.poll(() => kind(page), { timeout: 45_000 }).toBe('3d');
      await expect(page.locator('.app-stage canvas')).toHaveCount(1);
    }
    await nextFrames(page, 2);
    expect((await gpu(page)).geo).toBe(first.geo);
    watch.expectClean();
  });

  test('on the 2D view 5 restarts keep at most one audio context and a stable node count', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'renderer=2d' });
    await startRun(page, RUN_ON);
    await fastForward(page, 5, { pause: true });
    const audio = (): Promise<{ contexts: number; nodes: number; voices: number }> =>
      page.evaluate(() => {
        const a = window.__ember!.audio()!;
        return { contexts: a.contexts, nodes: a.nodes, voices: a.voices };
      });
    // `advance` fires its sim seconds of one-shots in one wall-clock burst, so how many are still sounding depends on
    // the machine. Paused, none start and finished ones are reaped each frame: sample once they have drained, so the
    // count is the chain and the music alone. A leaked voice never reaps and fails the poll.
    const read = async (): Promise<{ contexts: number; nodes: number; voices: number }> => {
      const burst = (await audio()).voices;
      await expect.poll(async () => (await audio()).voices, { message: 'one-shot voices drain while paused', timeout: 15_000 }).toBe(0);
      return { ...(await audio()), voices: burst };
    };
    const rows = [await read()];
    for (let i = 0; i < 5; i++) {
      await restartAndRun(page, 5);
      rows.push(await read());
    }
    // Play was a real click (the first gesture), so the audio path is live: exactly one context, never a second.
    for (const r of rows) expect(r.contexts).toBe(1);
    expect(rows[0]!.nodes, 'the audio graph is built').toBeGreaterThan(0);
    // Music plays on across restarts, so the total moves with the music phase (a few voices); a leak grows run on run.
    const nodes = rows.map((r) => r.nodes);
    expect(Math.max(...nodes) - Math.min(...nodes), `audio nodes ${nodes.join(' ')}`).toBeLessThan(60);
    expect(Math.max(...rows.map((r) => r.voices))).toBeLessThanOrEqual(24);
    watch.expectClean();
  });
});
