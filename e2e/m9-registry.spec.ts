import { expect, test, type Page } from '@playwright/test';
import type { ContentDrawn, ContentFacts, SkinnedCopy, ThreeDiagnostics } from '../src/render/diagnostics';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, RUN_ON, startRun, until } from './helpers';

/**
 * M9 "Content registry for every visual", species (WP-2; pm-spec §3.F, §3.H, §3.I criterion 39). Every gameplay
 * view draws through a content handle, read through `__ember.diagnostics({ content: true }).content.drawn` (decision
 * 21): the procedural species on a plain seeded run, and the M8 `test-quadruped` fixture in place of the fox and the
 * rabbits with `?debug=1&swap=` (dev and test builds only). Low unless the tier is under test, seed 1, no screenshots.
 */

/** Every species id the scene draws (criterion 14); trees, props, rock and scenery join with WP-3. */
const SPECIES = ['deer', 'fox', 'owlet', 'parent-owl', 'rabbit'];
const SWAP = 'swap=fox:test-quadruped,rabbit:test-quadruped';
/** The sim step every outcome is compared at (60 s of sim at the fixed step), and its fast-forward cap. */
const OUTCOME_STEP = 3600;

const content = async (page: Page): Promise<ContentFacts> => {
  const c = (await diag3(page, { content: true })).content;
  if (!c) throw new Error('no content block: diagnostics({ content: true }) returned none');
  return c;
};

const drawn = async (page: Page): Promise<Record<string, ContentDrawn>> => {
  const d = (await content(page)).drawn;
  if (!d) throw new Error('no content.drawn');
  return d;
};

/** Wait until content id `id` draws at least one copy (gameplay, not the debug placement). */
const untilDrawn = (page: Page, id: string): Promise<number> =>
  until(page, () => (window.__ember!.diagnostics({ content: true }) as ThreeDiagnostics | null)?.content?.drawn?.[id]?.instances ?? 0, 90_000, `${id} drawn`).then(Number);

interface Outcome {
  steps: number;
  score: number;
  distance: number;
  saved: number;
  ranOff: number;
  over: boolean;
}

/** The seeded run's outcome at `OUTCOME_STEP` under the same autopilot plan from step 0 (fast-forwarded, paused there). */
async function outcome(page: Page): Promise<Outcome> {
  await fastForwardUntil(page, (w, n) => w.steps >= n, { max: 120, pause: true, args: OUTCOME_STEP, label: `step ${OUTCOME_STEP}` });
  return page.evaluate(() => {
    const w = window.__ember!.world;
    return { steps: w.steps, score: w.score.bankPoints, distance: w.score.distance, saved: w.score.saved, ranOff: w.score.ranOff, over: w.over !== null };
  });
}

test.describe.serial('M9 species on a plain seeded run (criteria 19, 39a, 39b, 39g)', () => {
  let page: Page;
  let watch: ConsoleWatch;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch = new ConsoleWatch(page);
    await open(page);
    await startRun(page, RUN_ON);
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('(19) every critical species is preloaded by the first drawn frame', async () => {
    expect([...(await content(page)).preloaded].sort()).toEqual(SPECIES);
  });

  test('(a, b) every species draws a procedural handle: the fox a model, the followers batches', async () => {
    await untilDrawn(page, 'rabbit');
    const d = await drawn(page);
    expect(Object.keys(d).sort()).toEqual(SPECIES);
    for (const id of SPECIES) expect(d[id]?.kind, id).toBe('procedural');
    expect(d.fox?.form).toBe('model');
    expect(d.fox?.instances).toBe(1);
    for (const id of SPECIES.filter((s) => s !== 'fox')) expect(d[id]?.form, id).toBe('batch');
    expect(d.rabbit?.copies, 'a batch reports no skinned copies').toBeUndefined();
  });

  test('(g) no content error, console error or WebGL error', async () => {
    expect((await content(page)).errors).toEqual([]);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 test-quadruped swapped in as the fox and the rabbits (criteria 33–35, 39c, 39d)', () => {
  let page: Page;
  let watch: ConsoleWatch;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch = new ConsoleWatch(page);
    await open(page, { query: SWAP });
    await startRun(page, RUN_ON);
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('(33, c) the fox and the rabbits draw the authored fixture in their gameplay views, with no error', async () => {
    await untilDrawn(page, 'rabbit');
    const d = await drawn(page);
    expect(d.fox).toMatchObject({ form: 'model', kind: 'authored', instances: 1 });
    expect(d.rabbit).toMatchObject({ form: 'model', kind: 'authored' });
    expect(d.rabbit?.instances).toBeGreaterThan(0);
    expect(d.deer?.kind, 'an id without a swap keeps its procedural entry').toBe('procedural');
    const c = await content(page);
    expect(c.placed, 'no debug placement: the swap draws in gameplay').toBeNull();
    expect(c.errors).toEqual([]);
  });

  test('(35, d) every skinned rabbit stays within 0.05 m of its batch twin over 60 drawn frames, and its legs move', async () => {
    test.setTimeout(240_000);
    // One rAF per drawn frame, read in the page: a frame count, never a time wait.
    const frames = await page.evaluate(
      (n) =>
        new Promise<SkinnedCopy[][]>((resolve) => {
          const out: SkinnedCopy[][] = [];
          const f = (): void => {
            const d = window.__ember!.diagnostics({ content: true }) as ThreeDiagnostics | null;
            out.push(d?.content?.drawn?.rabbit?.copies ?? []);
            if (out.length >= n) resolve(out);
            else requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        }),
      60,
    );
    expect(frames).toHaveLength(60);
    expect(frames.some((cs) => cs.length > 0), 'skinned rabbits drawn').toBe(true);
    frames.forEach((cs, i) => cs.forEach((c, k) => expect(Math.abs(c.x - c.twinX), `frame ${i} copy ${k}`).toBeLessThanOrEqual(0.05)));
    expect(frames.flat().every((c) => typeof c.sampleBone === 'number'), 'the fixture has fore_upper_r').toBe(true);
    const legs = new Set(frames.flat().map((c) => c.sampleBone?.toFixed(4)));
    expect(legs.size, 'the sampled leg rotation changes between frames').toBeGreaterThan(1);
  });

  test('(g) no content error, console error or WebGL error', async () => {
    expect((await content(page)).errors).toEqual([]);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 a swap changes nothing the sim decides (criteria 36, 39e)', () => {
  test('the same seed and autopilot give the same outcome with and without the swap', async ({ browser }) => {
    test.setTimeout(240_000);
    const results: Outcome[] = [];
    for (const query of ['', SWAP]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await open(page, { query });
      await startRun(page, RUN_ON);
      results.push(await outcome(page));
      await page.close();
    }
    const [plain, swapped] = results;
    expect(plain?.steps).toBe(OUTCOME_STEP);
    expect(swapped).toEqual(plain);
  });
});

test.describe.serial('M9 a refused swap (pm-spec §4 errors)', () => {
  test('an owl swap records one error and the owlet keeps drawing its procedural entry', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'swap=owlet:test-quadruped' });
    await startRun(page);
    await nextFrames(page, 3);
    const c = await content(page);
    expect(c.errors).toEqual(['Swap "owlet:test-quadruped": owlet accepts no authored model']);
    expect(c.drawn?.owlet).toMatchObject({ form: 'batch', kind: 'procedural' });
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 species across a quality change (criterion 39f)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, RUN_ON);
    await untilDrawn(page, 'fox');
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('Quality → Low via the settings UI mid-run: every species keeps drawing with no missing frame', async () => {
    // The same keyboard path as M8's (g): each paused High frame takes seconds on software WebGL.
    test.setTimeout(240_000);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
    const low = page.getByRole('radio', { name: 'Low', exact: true });
    await low.press('Space', { timeout: 60_000 });
    await expect(low).toBeChecked({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Back', exact: true }).press('Enter', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Resume', exact: true }).press('Enter', { timeout: 60_000 });
    await expect(page.locator('.pause[role="dialog"]')).toHaveCount(0, { timeout: 60_000 });
    await expect.poll(async () => (await diag3(page)).tier, { timeout: 60_000 }).toBe('low');
    await nextFrames(page, 3);
    const d = await drawn(page);
    expect(d.fox?.instances).toBe(1);
    for (const id of SPECIES) expect(d[id]?.missingFrames, id).toBe(0);
  });

  // Decision 31: the species views keep the boot tier's handle for the renderer's life (procedural species are the same
  // at every tier), so `tier` stays at the boot tier. Per-view tier swaps for species are with the Architect.
  test.fixme('Quality → Low: every drawn species reports tier low', async () => {
    const d = await drawn(page);
    for (const id of SPECIES) expect(d[id]?.tier, id).toBe('low');
  });
});
