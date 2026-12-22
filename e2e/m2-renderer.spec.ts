import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, RUN_ON, nextFrames, open, recordToasts, simAdvance, startRun, toasts, until } from './helpers';

const kind = (page: Page): Promise<string | undefined> => page.evaluate(() => window.__ember!.info()?.kind);
const steps = (page: Page): Promise<number> => page.evaluate(() => window.__ember!.world.steps);
const canvases = (page: Page): Promise<number> => page.locator('canvas').count();
const NOTICE = 'Using the 2D view on this device';
/** Vite dev serves the lazy 3D chunk as this module. */
const THREE_MODULE = /\/src\/render\/three\/ThreeRenderer\.ts/;

/** The toast can come and go during a 2D warm-up stall, so it is read from the toast recorder. */
async function expectNoticeShown(page: Page): Promise<void> {
  await expect.poll(async () => (await toasts(page)).filter((t) => t.includes(NOTICE)).length, { message: 'the 2D notice toast shows once' }).toBe(1);
}

async function expectPlays(page: Page): Promise<void> {
  const x0 = await page.evaluate(() => window.__ember!.world.fox.x);
  // 3 s more of sim from wherever it is now: a 2D warm-up stall can already have carried it past 2.5 s
  // (the fox cruises at ~8.5 m/s, so 3 s is ~25 m). Sim keeps real time, but CI's first frames can take seconds.
  await simAdvance(page, 3, 45_000);
  expect(await page.evaluate(() => window.__ember!.world.fox.x)).toBeGreaterThan(x0 + 10);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
}

test.describe('M2 renderer selection and fallback', () => {
  test('a fresh session loads the 3D renderer by default', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await open(page, { settings: null });
    expect(await kind(page)).toBe('3d');
    expect(requested.some((u) => THREE_MODULE.test(u)), 'the Three chunk is loaded').toBe(true);
    expect(await canvases(page)).toBe(1);
    await startRun(page);
    await expectPlays(page);
    const i = await page.evaluate(() => window.__ember!.info()!);
    expect(i.drawCalls).toBeGreaterThan(0);
    await expect(page.getByText(NOTICE, { exact: true })).toHaveCount(0);
    watch.expectClean();
  });

  test('without WebGL2 the game falls back to 2D, says so at run start, disables 3D in Settings and still plays', async ({ page }) => {
    await recordToasts(page);
    const watch = new ConsoleWatch(page);
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type === 'webgl2') return null;
        return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof orig;
    });
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await open(page, { query: 'renderer=3d' });
    expect(await kind(page)).toBe('2d');
    expect(requested.some((u) => THREE_MODULE.test(u)), 'no WebGL2 never requests the Three chunk').toBe(false);

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('radio', { name: '3D', exact: true })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'High', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await page.getByRole('button', { name: 'Back', exact: true }).click();

    await startRun(page);
    await expectNoticeShown(page);
    await expectPlays(page);
    watch.expectClean();
  });

  test('when the 3D chunk fails to load the game falls back to 2D with one warning', async ({ page }) => {
    await recordToasts(page);
    const watch = new ConsoleWatch(page, [/Failed to fetch dynamically imported module|404|Failed to load resource/i]);
    await page.route(THREE_MODULE, (r) => r.fulfill({ status: 404, body: '' }));
    await open(page);
    expect(await kind(page)).toBe('2d');
    expect(watch.warnings.filter((w) => /Falling back|2D/i.test(w)).length, watch.warnings.join(' | ')).toBe(1);
    expect(await canvases(page)).toBe(1);
    await startRun(page);
    await expectNoticeShown(page);
    await expectPlays(page);
    watch.expectClean();
  });

  test('when the first 3D frame throws the game falls back to 2D with one warning and no error screen', async ({ page }) => {
    await recordToasts(page);
    const watch = new ConsoleWatch(page);
    await page.addInitScript(() => {
      let thrown = false;
      const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const orig = proto[name]!;
        proto[name] = function (this: unknown, ...a: unknown[]) {
          if (!thrown) {
            thrown = true;
            throw new Error('simulated first-frame GPU failure');
          }
          return orig.apply(this, a);
        };
      }
    });
    await open(page, { query: 'renderer=3d', waitReady: false });
    await page.waitForFunction(() => window.__ember?.info()?.kind === '2d', null, { timeout: 30_000 });
    expect(watch.warnings.filter((w) => /3D view failed while drawing/.test(w))).toHaveLength(1);
    expect(await canvases(page)).toBe(1);
    await startRun(page);
    await expectNoticeShown(page);
    await expectPlays(page);
    watch.expectClean();
  });

  test('?renderer=2d starts the 2D view without loading Three, and it plays', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await open(page, { query: 'renderer=2d' });
    expect(await kind(page)).toBe('2d');
    expect(requested.some((u) => THREE_MODULE.test(u))).toBe(false);
    await startRun(page);
    await expectPlays(page);
    watch.expectClean();
  });
});

test.describe('M2 graphics tiers and resources', () => {
  test('switching the graphics tier from Pause applies immediately and is saved', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, RUN_ON);
    expect(await page.evaluate(() => window.__ember!.info()!.tier)).toBe('high');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('radio', { name: 'Low', exact: true }).check();
    await expect.poll(() => page.evaluate(() => window.__ember!.info()!.tier), { timeout: 45_000 }).toBe('low');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings')!).quality)).toBe('low');
    await page.getByRole('radio', { name: 'Medium', exact: true }).check();
    await expect.poll(() => page.evaluate(() => window.__ember!.info()!.tier), { timeout: 45_000 }).toBe('medium');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    // One sim second; the first Medium frame recompiles shaders, which takes seconds on CI's software WebGL.
    await simAdvance(page, 1, 60_000);
    expect(await page.evaluate(() => window.__ember!.info()!.tier)).toBe('medium');
    watch.expectClean();
  });

  test('20 restarts keep geometry, texture, canvas and audio counts flat', async ({ page }) => {
    // Each restart waits for 3 drawn frames, and CI's High tier draws 0.3–1 frames a second.
    test.setTimeout(420_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, RUN_ON);
    await until(page, () => window.__ember!.world.time > 3, 60_000, '3 s of play');
    // Read every run at the same sim state: paused at step 120 (the pause lands inside the frame, so a slow CI
    // frame can't carry one run further into the level than another and lazily build more of it).
    // The step tap is kept across restarts.
    const SAMPLE_STEP = 120; // also inlined in the page-side `until` below
    await page.evaluate((at) => {
      window.__ember!.onStep((w) => {
        if (w.steps === at) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      });
    }, SAMPLE_STEP);
    const rows: { geo: number; tex: number; nodes: number; contexts: number; voices: number; tier: string }[] = [];
    try {
      for (let i = 0; i < 20; i++) {
        await page.evaluate((p) => {
          window.__ember!.restart();
          window.__ember!.autopilot(p);
        }, RUN_ON);
        await until(page, () => window.__ember!.world.steps >= 120 && document.querySelector('.pause') !== null, 60_000, `run ${i + 1} paused at step ${SAMPLE_STEP}`);
        expect(await steps(page), `run ${i + 1} is read at the same sim step`).toBe(SAMPLE_STEP);
        // Let the paused run draw (counts are read from the renderer, which only changes when a frame is drawn).
        await nextFrames(page, 3);
        rows.push(
          await page.evaluate(() => {
            const i = window.__ember!.info()!;
            const a = window.__ember!.audio()!;
            return { geo: i.geometries ?? 0, tex: i.textures ?? 0, nodes: a.nodes, contexts: a.contexts, voices: a.voices, tier: String(i.tier) };
          }),
        );
      }
    } finally {
      await page.evaluate(() => window.__ember!.onStep(null)).catch(() => undefined);
    }
    const first = rows[0]!;
    for (const r of rows) {
      expect(Math.abs(r.geo - first.geo), `geometries ${rows.map((x) => x.geo).join(' ')} (tiers ${rows.map((x) => x.tier).join(' ')})`).toBeLessThanOrEqual(2);
      expect(Math.abs(r.tex - first.tex), `textures ${rows.map((x) => x.tex).join(' ')}`).toBeLessThanOrEqual(2);
      expect(r.contexts).toBe(1);
    }
    const nodes = rows.map((r) => r.nodes);
    expect(Math.max(...nodes) - Math.min(...nodes), `audio nodes ${nodes.join(' ')}`).toBeLessThan(120);
    expect(Math.max(...rows.map((r) => r.voices))).toBeLessThanOrEqual(24);
    expect(await canvases(page)).toBe(1);
    watch.expectClean();
  });

  test('shrubs keep their places from frame to frame while the view scrolls (no blinking)', async ({ page }) => {
    await open(page, { settings: { quality: 'high' } });
    await startRun(page);
    await until(page, () => window.__ember!.world.time > 2, 45_000);
    const r = await page.evaluate(
      () =>
        new Promise<{ frames: number; compared: number; missing: number; worst: string }>((resolve) => {
          // Rendered output, so per drawn frame (rAF). CI draws 0.3–1 frames a second, so stop after 180 frames,
          // 600 compared shrubs or 90 s, whichever comes first. A bigger scroll between frames still leaves
          // an overlap whose shrubs must all stay put.
          const t0 = performance.now();
          // Debug-only accessor (loop.ts installDebugHook): the Three renderer's shrub InstancedMesh.
          type Shrubs = { count: number; instanceMatrix: { array: ArrayLike<number> } };
          const shrubs = (window.__ember!.renderer as { terrain: { shrubs: Shrubs } }).terrain.shrubs;
          const xs = (): number[] => {
            const out: number[] = [];
            for (let i = 0; i < shrubs.count; i++) out.push(shrubs.instanceMatrix.array[i * 16 + 12]!);
            return out;
          };
          let prev: number[] | null = null;
          let frames = 0;
          let compared = 0;
          let missing = 0;
          let worst = '';
          const frame = (): void => {
            const cur = xs();
            if (prev && prev.length && cur.length) {
              const lo = Math.max(Math.min(...prev), Math.min(...cur)) + 1;
              const hi = Math.min(Math.max(...prev), Math.max(...cur)) - 1;
              for (const x of prev) {
                if (x < lo || x > hi) continue;
                compared++;
                if (!cur.some((y) => Math.abs(y - x) < 1e-3)) {
                  missing++;
                  if (!worst) worst = `shrub at x=${x.toFixed(2)} vanished at frame ${frames}`;
                }
              }
            }
            prev = cur;
            if (++frames < 180 && compared < 600 && performance.now() - t0 < 90_000) requestAnimationFrame(frame);
            else resolve({ frames, compared, missing, worst });
          };
          requestAnimationFrame(frame);
        }),
    );
    // Was > 500 over 180 frames at 60 fps; at CI's frame rate a sanity floor: enough frames and shrubs compared.
    expect(r.frames, 'frames drawn').toBeGreaterThanOrEqual(10);
    expect(r.compared, 'shrubs were on screen to compare').toBeGreaterThan(100);
    expect(r.missing, r.worst).toBe(0);
  });
});

test.describe('M2 context loss', () => {
  test('a lost WebGL context auto-pauses and restores; a second loss offers 2D and the run continues there', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/CONTEXT_LOST|context lost/i]);
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, RUN_ON);
    await until(page, () => window.__ember!.world.time > 0.8, 30_000, 'some play');
    const lose = (): Promise<void> =>
      page.evaluate(() => {
        const gl = document.querySelector('canvas')!.getContext('webgl2')!;
        (window as unknown as { __lose: WEBGL_lose_context }).__lose = gl.getExtension('WEBGL_lose_context')!;
        (window as unknown as { __lose: WEBGL_lose_context }).__lose.loseContext();
      });

    await lose();
    await expect(page.getByText('The view paused. Redrawing…')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    const l0 = await steps(page);
    // At least one full game frame must run in between for this to mean anything.
    await page.waitForTimeout(400);
    await nextFrames(page, 2);
    expect(await steps(page), 'the sim is frozen while the view is lost').toBe(l0);

    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
    await expect(page.getByText('View restored. Still paused.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => steps(page), { timeout: 45_000 }).toBeGreaterThan(l0 + 20);
    expect(await page.evaluate(() => window.__ember!.info()!.drawCalls)).toBeGreaterThan(0);

    const seed = await page.evaluate(() => window.__ember!.world.seed);
    await lose();
    const offer = page.getByRole('alertdialog', { name: "The 3D view couldn't restart" });
    await expect(offer).toBeVisible();
    const s2 = await steps(page);
    await page.getByRole('button', { name: 'Continue in 2D' }).click();
    await page.waitForFunction(() => window.__ember!.info()?.kind === '2d', null, { timeout: 15_000 });
    expect(await page.evaluate(() => window.__ember!.world.seed)).toBe(seed);
    expect(await steps(page), 'the same paused run is kept').toBe(s2);
    expect(await canvases(page)).toBe(1);
    expect(await page.evaluate(() => window.__ember!.world.over !== null), 'the run is still on').toBe(false);
    await expect(page.getByRole('button', { name: 'Resume', exact: true }), 'the kept run is paused').toBeVisible();
    await page.keyboard.press('Escape');
    const stalled = await expect
      .poll(() => steps(page), { timeout: 45_000 })
      .toBeGreaterThan(s2 + 20)
      .then(
        () => null,
        (e: Error) => e,
      );
    if (stalled) {
      // Surface why the 2D run didn't move (a render error, still paused, an error screen) before failing.
      watch.expectClean();
      const state = await page.evaluate(() => ({
        steps: window.__ember!.world.steps,
        over: window.__ember!.world.over,
        kind: window.__ember!.info()?.kind ?? null,
        paused: document.querySelector('.pause') !== null,
        dialogs: [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].map((d) => d.textContent?.slice(0, 80)),
      }));
      throw new Error(`the run didn't continue in 2D: ${JSON.stringify(state)}\n${stalled.message}`);
    }
    watch.expectClean();
  });
});
