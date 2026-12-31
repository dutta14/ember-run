import { expect, test, type Page } from '@playwright/test';
import { SOUNDS, type SoundId } from '../src/audio/soundBank';
import type { ContentDrawn, ContentFacts, SkinnedCopy, ThreeDiagnostics } from '../src/render/diagnostics';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, RUN_ON, startRun, until } from './helpers';

/**
 * M9 "Content registry for every visual" (WP-2 species, WP-3 trees, props, rock and scenery; pm-spec §3.F–§3.I,
 * criterion 39). Every gameplay view draws through a content handle, read through
 * `__ember.diagnostics({ content: true }).content.drawn` (decision 21): the procedural entries on a plain seeded run,
 * and the fixtures in place of the fox, the rabbits, pine and log with `?debug=1&swap=` (dev and test builds only).
 * The rock refuge left the registry's drawn ids at M9.982 WP-4: it draws from its formation's kit (or the stand-in),
 * reported by `content.rocks` (`m9982-rock-kit.spec.ts`). Low unless the tier is under test, seed 1, no screenshots.
 */

const SPECIES = ['deer', 'fox', 'owlet', 'parent-owl', 'rabbit'];
/** WP-3's ids: trees, props and scenery draw kits. */
const SCENERY = ['aspen', 'boulder', 'fir', 'log', 'pine', 'shrub', 'stump', 'trunk', 'tuft'];
/** Every visual id (criterion 14). */
const VISUAL = [...SPECIES, ...SCENERY].sort();
const SWAP = 'swap=fox:test-quadruped,rabbit:test-quadruped';
/** WP-3's swaps (criterion 33): the static tree as pine, the crate as log. */
const STATIC_SWAP = 'swap=pine:test-tree,log:test-crate';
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

/**
 * Wait until content id `id` draws at least one copy (gameplay, not the debug placement), and return the whole
 * `drawn` record from that same snapshot: followers run in and out of view, so a second read can find none drawn.
 * `id` goes in as the page function's argument: `until` serialises its function, so a closed-over `id` doesn't
 * exist in the page.
 */
const untilDrawn = async (page: Page, id: string): Promise<Record<string, ContentDrawn>> => {
  const h = await page
    .waitForFunction(
      (i) => {
        const d = (window.__ember!.diagnostics({ content: true }) as ThreeDiagnostics | null)?.content?.drawn;
        return (d?.[i]?.instances ?? 0) > 0 ? d : null;
      },
      id,
      { timeout: 90_000, polling: 50 },
    )
    .catch((e: Error) => {
      throw new Error(`timed out waiting for ${id} drawn: ${e.message.split('\n')[0]}`);
    });
  return (await h.jsonValue())!;
};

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

test.describe.serial('M9 every visual on a plain seeded run (criteria 19, 39a, 39b, 39g)', () => {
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

  test('(19) every critical visual is preloaded by the first drawn frame', async () => {
    expect([...(await content(page)).preloaded].sort()).toEqual(VISUAL);
  });

  test('(a, b) every visual draws a procedural handle: the fox and the rabbit, deer and owlet models (M9.985), the parent owl a batch, the scenery kits', async () => {
    const d = await untilDrawn(page, 'rabbit');
    expect(Object.keys(d).sort()).toEqual(VISUAL);
    for (const id of VISUAL) expect(d[id]?.kind, id).toBe('procedural');
    for (const id of SCENERY) expect(d[id]?.form, id).toBe('kit');
    for (const id of ['pine', 'fir', 'shrub', 'tuft']) expect(d[id]?.instances, id).toBeGreaterThan(0);
    expect(d.fox?.form).toBe('model');
    expect(d.fox?.instances).toBe(1);
    for (const id of ['rabbit', 'deer', 'owlet']) expect(d[id]?.form, id).toBe('model');
    expect(d['parent-owl']?.form, 'the parent owl stays batched (M9.985 decision 5)').toBe('batch');
    expect(d.rabbit?.copies?.length, 'the skinned rabbits report their copies').toBeGreaterThan(0);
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
    const d = await untilDrawn(page, 'rabbit');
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
    // An idle rabbit stands still on both paths (stride 0), so the legs are watched on one that follows the running fox.
    await fastForwardUntil(page, (w) => w.followers.rabbits.some((r) => r.kind === 'rabbit' && r.state === 'following'), { max: 90, label: 'a rabbit following' });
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
    // x is the drawn body bone's world x; twinX is the batch path's matrix applied to that bone's rest point.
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

test.describe.serial('M9 the static tree and crate swapped in as pine and log (criteria 33, 39c)', () => {
  let page: Page;
  let watch: ConsoleWatch;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch = new ConsoleWatch(page);
    await open(page, { query: STATIC_SWAP });
    await startRun(page, RUN_ON);
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('(33, c) each fixture draws in its gameplay view with copies on screen and no error', async () => {
    test.setTimeout(240_000);
    // Each id checked in the snapshot that saw its copies drawn: scenery scrolls in and out of view, so a later
    // read can find an id with none on screen.
    for (const [id, form] of [['pine', 'kit'], ['log', 'model']] as const) {
      const d = await untilDrawn(page, id);
      expect(d[id], id).toMatchObject({ form, kind: 'authored' });
      if (id === 'pine') expect(d.fir?.kind, 'an id without a swap keeps its procedural entry').toBe('procedural');
    }
    const c = await content(page);
    expect(c.placed, 'no debug placement: the swap draws in gameplay').toBeNull();
    expect(c.errors).toEqual([]);
  });

  test('(g) no content error, console error or WebGL error', async () => {
    expect((await content(page)).errors).toEqual([]);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 a swap changes nothing the sim decides (criteria 36, 39e)', () => {
  test('the same seed and autopilot give the same outcome with and without the swap', async ({ browser }) => {
    test.setTimeout(360_000);
    const results: Outcome[] = [];
    for (const query of ['', SWAP, STATIC_SWAP]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await open(page, { query });
      await startRun(page, RUN_ON);
      results.push(await outcome(page));
      await page.close();
    }
    const [plain, swapped, statics] = results;
    expect(plain?.steps).toBe(OUTCOME_STEP);
    expect(swapped).toEqual(plain);
    expect(statics).toEqual(plain);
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
    expect(c.drawn?.owlet, 'the owlet is a skinned model since M9.985').toMatchObject({ form: 'model', kind: 'procedural' });
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 what can be placed or swapped (criterion 12, pm-spec §4 errors)', () => {
  // M9.985 decision 24: the rabbit, deer and owlet are models now, so the parent owl is the batch that can't be placed.
  test('?asset=parent-owl places nothing, keeps playing and reports once that a batch is not placeable', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'asset=parent-owl' });
    await startRun(page);
    await until(page, () => ((window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.errors.length ?? 0) > 0, 30_000, 'the not-placeable error');
    const t0 = await page.evaluate(() => window.__ember!.world.time);
    await nextFrames(page, 5);
    const c = await content(page);
    expect(c.placed).toBeNull();
    expect(c.errors).toEqual(['Content id "parent-owl" is a batch; only models and kits can be placed']);
    expect(await page.evaluate(() => window.__ember!.world.time)).toBeGreaterThan(t0);
    watch.expectClean();
  });

  test('?asset=pine places two LOD0 copies of the kit with no rig or sockets and no error (decision 60)', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'asset=pine' });
    await startRun(page);
    await until(page, () => ((window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.placed?.instances.every((i) => i.visible) ?? false), 30_000, 'the placed pine');
    const c = await content(page);
    expect(c.errors).toEqual([]);
    expect(c.placed).toMatchObject({ id: 'pine', kind: 'procedural', bones: 0, sockets: {} });
    expect(c.placed?.instances.map((i) => i.sampleBoneZ)).toEqual([null, null]);
    watch.expectClean();
  });

  test('an unknown swap id or fixture records one error each and every entry keeps drawing procedurally', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'swap=fox:nope,nope:test-quadruped' });
    await startRun(page, RUN_ON);
    await untilDrawn(page, 'fox');
    const c = await content(page);
    expect([...c.errors].sort()).toEqual(['Swap "nope:test-quadruped": unknown content id "nope"', 'Unknown swap fixture "nope" for "fox"']);
    expect(c.drawn?.fox).toMatchObject({ form: 'model', kind: 'procedural', instances: 1 });
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 every visual across a quality change (criterion 39f)', () => {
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

  test('Quality → Low via the settings UI mid-run: every visual keeps drawing with no missing frame', async () => {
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
    // Copies the renderer reached this frame; these line every play frame.
    for (const id of ['pine', 'fir', 'shrub', 'tuft', 'trunk']) expect(d[id]?.instances, id).toBeGreaterThan(0);
    // Each id counts play frames on which it drew nothing after drawing once, while its view wanted copies.
    for (const id of VISUAL) expect(d[id]?.missingFrames, id).toBe(0);
  });

  // Decision 31: each view moves to the new tier (a procedural entry records it; an authored one rebuilds).
  test('Quality → Low: every drawn visual reports tier low', async () => {
    const d = await drawn(page);
    for (const id of VISUAL) expect(d[id]?.tier, id).toBe('low');
  });
});

test.describe.serial('M9 authored swaps across a quality change (criterion 39f, decision 31)', () => {
  /** Every M9 swap at once: each authored entry rebuilds from its Low file when the tier drops. */
  const AUTHORED = ['fox', 'rabbit', 'pine', 'log'];
  let page: Page;
  let watch: ConsoleWatch;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch = new ConsoleWatch(page);
    await open(page, { query: `${SWAP},${STATIC_SWAP.slice('swap='.length)}`, settings: { quality: 'high' } });
    await startRun(page, RUN_ON);
    for (const id of ['fox', 'rabbit', 'pine']) await untilDrawn(page, id);
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('Quality → Low mid-run: each authored entry moves to its Low tier, still authored and drawing, with no error', async () => {
    test.setTimeout(300_000);
    const before = await drawn(page);
    for (const id of AUTHORED) expect(before[id], id).toMatchObject({ kind: 'authored', tier: 'high' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
    const low = page.getByRole('radio', { name: 'Low', exact: true });
    await low.press('Space', { timeout: 60_000 });
    await expect(low).toBeChecked({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Back', exact: true }).press('Enter', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Resume', exact: true }).press('Enter', { timeout: 60_000 });
    await expect(page.locator('.pause[role="dialog"]')).toHaveCount(0, { timeout: 60_000 });
    // An authored entry's Low file loads while its High keeps drawing (decision 31), so poll until every rebuild
    // lands. Tier, kind and the drawn copies come from one snapshot per poll: the run plays on, so pines (and the
    // fox's view) change between reads. Each poll lists what is still off.
    await expect
      .poll(
        async () => {
          const d = await drawn(page);
          const off = AUTHORED.filter((id) => d[id]?.tier !== 'low' || d[id]?.kind !== 'authored').map((id) => `${id}: ${d[id]?.kind}/${d[id]?.tier}`);
          if (d.fox?.instances !== 1) off.push(`fox instances ${d.fox?.instances}`);
          if (!((d.pine?.instances ?? 0) > 0)) off.push(`pine instances ${d.pine?.instances}`);
          return off;
        },
        { timeout: 90_000, message: 'every authored entry is on its Low tier, still authored, with the fox and pines drawn' },
      )
      .toEqual([]);
    await nextFrames(page, 3);
    const c = await content(page);
    expect(c.errors).toEqual([]);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe.serial('M9 every sound effect renders offline through the resolver (criteria 42, 43)', () => {
  test('each SoundId renders an audible, unclipped one-shot from its audio entry', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page);
    for (const id of Object.keys(SOUNDS) as SoundId[]) {
      // A SoundId the resolver had no recipe for would render silence (−∞ dBFS).
      const r = await page.evaluate((i) => window.__ember!.renderOffline(i, {}, 1), id);
      expect(r.id, id).toBe(id);
      expect(r.peakDb, id).toBeGreaterThan(-100);
      expect(r.peakDb, id).toBeLessThan(0);
    }
  });
});
