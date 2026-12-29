import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, RUN_ON, announcements, closeTitleSheet, fastForward, nextFrames, open, playPrompt, recordAnnouncements, simAdvance, startRun, until } from './helpers';

const kind = (page: Page): Promise<string | undefined> => page.evaluate(() => window.__ember!.info()?.kind);
const steps = (page: Page): Promise<number> => page.evaluate(() => window.__ember!.world.steps);
const canvases = (page: Page): Promise<number> => page.locator('canvas').count();
/** Vite dev serves the lazy 3D chunk as this module. */
const THREE_MODULE = /\/src\/render\/three\/ThreeRenderer\.ts/;
const CANT_START = "The forest can't be drawn here";

/** `getContext('webgl2')` returns null while `window.__noWebGL2` is true (starts as `on`). */
async function switchableNoWebGL2(page: Page, on: boolean): Promise<void> {
  await page.addInitScript((startOn) => {
    const w = window as unknown as { __noWebGL2: boolean };
    w.__noWebGL2 = startOn;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === 'webgl2' && w.__noWebGL2) return null;
      return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof orig;
  }, on);
}
const setNoWebGL2 = (page: Page, on: boolean): Promise<void> =>
  page.evaluate((v) => {
    (window as unknown as { __noWebGL2: boolean }).__noWebGL2 = v;
  }, on);
const kept = (page: Page) =>
  page.evaluate(() => {
    const snap = window.__ember!.world.snapshot();
    return { score: snap.score, distance: snap.distance, following: snap.following, saved: snap.saved, steps: window.__ember!.world.steps };
  });

async function expectPlays(page: Page): Promise<void> {
  const x0 = await page.evaluate(() => window.__ember!.world.fox.x);
  // 3 s more of sim from wherever it is now (the fox cruises at ~8.5 m/s, so 3 s is ~25 m), then a couple of
  // drawn frames so the view keeps drawing the run.
  await fastForward(page, 3);
  await nextFrames(page, 2);
  expect(await page.evaluate(() => window.__ember!.world.fox.x)).toBeGreaterThan(x0 + 10);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
}

test.describe('M2 renderer start and failure', () => {
  test('a fresh session loads the 3D renderer', async ({ page }) => {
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
    watch.expectClean();
  });

  test('without WebGL2 the game shows the can\'t-start screen with Try again focused, never a blank page', async ({ page }) => {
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
    await open(page, { waitReady: false });
    const screen = page.getByRole('alertdialog', { name: CANT_START });
    await expect(screen).toBeVisible({ timeout: 30_000 });
    await expect(screen).toContainText('Ember Run needs WebGL 2.');
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
    expect(requested.some((u) => THREE_MODULE.test(u)), 'no WebGL2 never requests the Three chunk').toBe(false);
    expect(await canvases(page)).toBe(0);
    watch.expectClean();
  });

  test('Try again re-checks WebGL2: a failed retry says so and keeps focus, and once WebGL2 is back it reaches the title', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await switchableNoWebGL2(page, true);
    await recordAnnouncements(page);
    await open(page, { waitReady: false });
    const screen = page.getByRole('alertdialog', { name: CANT_START });
    const retry = page.getByRole('button', { name: 'Try again', exact: true });
    await expect(screen).toBeVisible({ timeout: 30_000 });
    await expect(retry).toBeFocused();
    await expect(screen).not.toContainText('Still not working');

    await retry.click();
    await expect(screen).toContainText('Still not working. Try a fix above first.');
    await expect(retry).toBeFocused();
    await expect
      .poll(() => announcements(page), { message: 'the failed retry is announced' })
      .toContain("Still can't draw the forest. Update your browser or turn on hardware acceleration, then try again.");
    expect(await canvases(page)).toBe(0);

    await setNoWebGL2(page, false);
    await retry.click();
    await expect(screen).toHaveCount(0, { timeout: 30_000 });
    await expect(playPrompt(page)).toBeVisible();
    await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
    expect(await kind(page)).toBe('3d');
    expect(await canvases(page)).toBe(1);
    await startRun(page);
    await expectPlays(page);
    watch.expectClean();
  });

  test('a 3D load that never finishes times out to the can\'t-start screen, and Try again then starts the view', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/took too long to load/]);
    const held: { continue: () => Promise<void> }[] = [];
    let holding = true;
    await page.route(THREE_MODULE, (r) => (holding ? void held.push(r) : r.continue()));
    await open(page, { waitReady: false });
    // The load timeout (RENDER3D.LOAD_TIMEOUT_MS, 10 s) plus 5 s (PM criterion 5); never a blank stage.
    await expect(page.getByRole('alertdialog', { name: CANT_START })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
    expect(await canvases(page)).toBe(0);
    expect(held.length, 'the Three chunk was requested and held').toBeGreaterThan(0);

    holding = false;
    for (const r of held) await r.continue();
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('alertdialog', { name: CANT_START })).toHaveCount(0, { timeout: 30_000 });
    await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
    // The timed-out load is dropped when its chunk finally arrives: exactly one view.
    await nextFrames(page, 2);
    expect(await canvases(page)).toBe(1);
    await startRun(page);
    await expectPlays(page);
    watch.expectClean();
  });

  test('an old ?renderer=2d link and a saved view: 2d load 3D at the saved level, with no View group, and the next save drops view', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await open(page, { query: 'renderer=2d', settings: { quality: 'low', view: '2d' } });
    expect(await kind(page)).toBe('3d');
    expect(await page.evaluate(() => window.__ember!.info()!.tier)).toBe('low');
    expect(requested.some((u) => THREE_MODULE.test(u)), 'the Three chunk is loaded').toBe(true);
    expect(await canvases(page)).toBe(1);

    await closeTitleSheet(page);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Low', exact: true })).toBeChecked();
    await expect(page.getByRole('group', { name: 'View' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /2D|3D/ })).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Reduced flashing' }).check();
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings')!) as Record<string, unknown>))
      .toMatchObject({ reducedFlash: true, quality: 'low' });
    expect(await page.evaluate(() => 'view' in JSON.parse(localStorage.getItem('emberrun.settings')!))).toBe(false);
    await page.keyboard.press('Escape');

    await startRun(page);
    await expectPlays(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Low', exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: 'View' })).toHaveCount(0);
    watch.expectClean();
  });

  test('when the 3D chunk fails to load the game shows the can\'t-start screen', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/Failed to fetch dynamically imported module|404|Failed to load resource/i]);
    await page.route(THREE_MODULE, (r) => r.fulfill({ status: 404, body: '' }));
    await open(page, { waitReady: false });
    await expect(page.getByRole('alertdialog', { name: CANT_START })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
    expect(await canvases(page)).toBe(0);
    watch.expectClean();
  });

  test('when the first 3D frame throws the game rebuilds the 3D view once and keeps playing, with no error screen', async ({ page }) => {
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
    await open(page);
    await startRun(page);
    await expectPlays(page);
    expect(await kind(page)).toBe('3d');
    expect(await canvases(page)).toBe(1);
    watch.expectClean();
  });

  test('when 3D frames keep throwing after the one rebuild the game shows the generic error screen with Reload', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/simulated GPU failure/]);
    await page.addInitScript(() => {
      const w = window as unknown as { __breakDraws: boolean };
      w.__breakDraws = false;
      const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const orig = proto[name]!;
        proto[name] = function (this: unknown, ...a: unknown[]) {
          if (w.__breakDraws) throw new Error('simulated GPU failure');
          return orig.apply(this, a);
        };
      }
    });
    await open(page);
    await startRun(page);
    await page.evaluate(() => {
      (window as unknown as { __breakDraws: boolean }).__breakDraws = true;
    });
    const screen = page.getByRole('alertdialog', { name: 'Something went wrong' });
    await expect(screen).toBeVisible({ timeout: 30_000 });
    await expect(screen).toContainText('Your saved progress is safe.');
    await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
    expect(watch.warnings.filter((t) => /rebuilding it once/.test(t)), 'one rebuild, one warning').toHaveLength(1);
    expect(await canvases(page)).toBeLessThanOrEqual(1);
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
    // Enter on the focused button rather than click(): a click waits on several High frames (seconds each on CI).
    await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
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
    // Low: the per-run resources (terrain chunks, trees, props, actors, fire, smoke, audio) are rebuilt on every
    // tier; High-only resources (composer, LUTs, shadow map) belong to the tier, not the run.
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await startRun(page, RUN_ON);
    // Read every run at the same sim state: fast-forwarded to step 120 and paused exactly there, so no run gets
    // further into the level than another and lazily builds more of it.
    const SAMPLE_STEP = 120;
    const rows: { geo: number; tex: number; nodes: number; contexts: number; voices: number; tier: string }[] = [];
    for (let i = 0; i < 20; i++) {
      // One evaluate, so no frame can step the new run before the fast-forward starts counting.
      await page.evaluate(
        ([p, n]) => {
          window.__ember!.restart();
          window.__ember!.autopilot(p);
          window.__ember!.advance(n / 60, { pause: true });
        },
        [RUN_ON, SAMPLE_STEP] as const,
      );
      await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
      expect(await steps(page), `run ${i + 1} is read at the same sim step`).toBe(SAMPLE_STEP);
      // Let the paused run draw (counts are read from the renderer, which only changes when a frame is drawn).
      await nextFrames(page, 2);
      rows.push(
        await page.evaluate(() => {
          const i = window.__ember!.info()!;
          const a = window.__ember!.audio()!;
          return { geo: i.geometries ?? 0, tex: i.textures ?? 0, nodes: a.nodes, contexts: a.contexts, voices: a.voices, tier: String(i.tier) };
        }),
      );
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
    // Low: shrub placement (understorey.ts) doesn't depend on the tier.
    await open(page);
    await startRun(page);
    await fastForward(page, 2);
    const r = await page.evaluate(
      () =>
        new Promise<{ frames: number; compared: number; missing: number; worst: string }>((resolve) => {
          // Rendered output, so per drawn frame (rAF). Stop once 15 frames have compared more than 100 shrubs, or
          // after 180 frames, 600 compared shrubs or 90 s, whichever comes first. A bigger scroll between frames
          // still leaves an overlap whose shrubs must all stay put.
          const t0 = performance.now();
          // Every drawn shrub's x, from the typed diagnostics snapshot of the frame just drawn (`detail.shrubX`).
          const xs = (): number[] => {
            const d = window.__ember!.diagnostics({ detail: true });
            if (d?.kind !== '3d') throw new Error(`expected 3D diagnostics, got ${d ? d.kind : 'null'}`);
            return d.detail!.shrubX;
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
            frames++;
            const enough = frames >= 15 && compared > 100;
            if (!enough && frames < 180 && compared < 600 && performance.now() - t0 < 90_000) requestAnimationFrame(frame);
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
  test('a lost WebGL context auto-pauses and restores; a second loss shows the dialog and Redraw keeps the run', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/CONTEXT_LOST|context lost/i]);
    // Low: context loss and restore are the same on every tier.
    await open(page);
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
    // At least one full game frame must run in between for this to mean anything: the second rAF callback
    // comes after a whole frame of the game loop.
    await nextFrames(page, 2);
    expect(await steps(page), 'the sim is frozen while the view is lost').toBe(l0);

    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
    await expect(page.getByText('View restored. Still paused.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => steps(page), { timeout: 45_000 }).toBeGreaterThan(l0 + 20);
    expect(await page.evaluate(() => window.__ember!.info()!.drawCalls)).toBeGreaterThan(0);

    const seed = await page.evaluate(() => window.__ember!.world.seed);
    await lose();
    const dialog = page.getByRole('alertdialog', { name: "The view didn't come back" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: 'Redraw', exact: true })).toBeFocused();
    // Escape and P under the dialog must not resume the paused run underneath (decision 12).
    const before = await kept(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyP');
    await nextFrames(page, 2);
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: 'Redraw', exact: true })).toBeFocused();
    expect(await kept(page), 'Escape and P do not resume under the dialog').toEqual(before);

    await page.getByRole('button', { name: 'Redraw', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__ember!.info()?.drawCalls ?? 0), { timeout: 30_000 }).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__ember!.world.seed)).toBe(seed);
    expect(await kept(page), 'the same paused run is kept: score, distance, followers, saved and steps').toEqual(before);
    expect(await canvases(page)).toBe(1);
    expect(await page.evaluate(() => window.__ember!.world.over !== null), 'the run is still on').toBe(false);
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    await expect(resume, 'the kept run is paused, with Resume focused').toBeFocused();

    // A later loss after a successful Redraw starts the cycle again at "Redrawing…", not at the dialog.
    await lose();
    await expect(page.getByText('The view paused. Redrawing…')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
    await expect(page.getByText('View restored. Still paused.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => steps(page), { timeout: 45_000 }).toBeGreaterThan(before.steps + 20);
    watch.expectClean();
  });

  test('a Redraw that cannot build shows the can\'t-start screen, and Try again brings back the same paused run', async ({ page }) => {
    const watch = new ConsoleWatch(page, [/CONTEXT_LOST|context lost/i]);
    await switchableNoWebGL2(page, false);
    await open(page);
    await startRun(page, RUN_ON);
    await until(page, () => window.__ember!.world.time > 0.8, 30_000, 'some play');
    await page.evaluate(() => {
      const w = window as unknown as { __lose: WEBGL_lose_context };
      w.__lose = document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
      w.__lose.loseContext();
    });
    await expect(page.getByText('The view paused. Redrawing…')).toBeVisible();
    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
    await expect(page.getByText('View restored. Still paused.')).toBeVisible();
    // A second loss in the same cycle goes straight to the dialog.
    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.loseContext());
    const dialog = page.getByRole('alertdialog', { name: "The view didn't come back" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    const before = await kept(page);

    await setNoWebGL2(page, true);
    await page.getByRole('button', { name: 'Redraw', exact: true }).click();
    const screen = page.getByRole('alertdialog', { name: CANT_START });
    await expect(screen).toBeVisible({ timeout: 30_000 });
    await expect(dialog, 'the view-lost dialog does not come back over the error screen').toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
    await nextFrames(page, 2);
    expect(await kept(page), 'the sim is held with no view').toEqual(before);

    await setNoWebGL2(page, false);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(screen).toHaveCount(0, { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => window.__ember!.info()?.drawCalls ?? 0), { timeout: 30_000 }).toBeGreaterThan(0);
    expect(await kept(page), 'the same run, still paused').toEqual(before);
    expect(await canvases(page)).toBe(1);
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect.poll(() => steps(page), { timeout: 45_000 }).toBeGreaterThan(before.steps + 20);
    watch.expectClean();
  });
});
