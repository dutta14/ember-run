import { expect, test, type Page } from '@playwright/test';
import type { ContentFacts, ThreeDiagnostics } from '../src/render/diagnostics';
import { foxGeometry } from '../src/render/three/content/generators/procedural/fox/body';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, startRun, until } from './helpers';

/**
 * M8 "Asset pipeline + asset contract" (pm-spec §3.H, criteria 33–34): one entry each of the three content shapes
 * (a static authored prop, a skinned authored quadruped, the procedural fox) goes through the same loader call,
 * `?asset=<id>`, and is asserted through the same `__ember.diagnostics().content` facts. One page per id, shared by
 * its serial steps: High first (placement, sockets, the fire-lit colour), then Quality → Low through Pause, then the
 * skeleton and cleanliness checks at Low. No screenshots.
 */

type Placed = NonNullable<ContentFacts['placed']>;
type TierName = 'high' | 'low';

/** The fox generator's triangles (one mesh on every tier); the fixture counts are pinned below. */
const FOX_TRIS = (({ geo }) => (geo.index?.count ?? geo.getAttribute('position').count) / 3)(foxGeometry(false));

interface Case {
  id: string;
  kind: 'authored' | 'procedural';
  skinned: boolean;
  sockets: string[];
  triangles: Record<TierName, number>;
}

/** Fixture triangles per tier are `make-fixtures.ts`'s output, which `make-fixtures.test.ts` pins byte for byte. */
const CASES: Case[] = [
  { id: 'test-crate', kind: 'authored', skinned: false, sockets: [], triangles: { high: 108, low: 12 } },
  { id: 'test-quadruped', kind: 'authored', skinned: true, sockets: ['socket_mouth', 'socket_back', 'socket_head'], triangles: { high: 240, low: 132 } },
  // `content/species/fox.json` lists no sockets yet (the generator makes them); (c) checks what the entry lists.
  { id: 'fox', kind: 'procedural', skinned: true, sockets: [], triangles: { high: FOX_TRIS, low: FOX_TRIS } },
];

const content = async (page: Page): Promise<ContentFacts> => {
  const c = (await diag3(page)).content;
  if (!c) throw new Error('no content block: ?asset= missing');
  return c;
};

const placedNow = async (page: Page): Promise<Placed> => {
  const p = (await content(page)).placed;
  if (!p) throw new Error('nothing placed');
  return p;
};

/** The placed facts and the renderer's tier from one diagnostics snapshot (a quality swap can land between two reads). */
const placedWithTier = async (page: Page): Promise<{ p: Placed; tier: string }> => {
  const d = await diag3(page);
  const p = d.content?.placed;
  if (!p) throw new Error(d.content ? 'nothing placed' : 'no content block: ?asset= missing');
  return { p, tier: d.tier };
};

/**
 * Hold the fire close (5–9 m) by braking with ArrowLeft while the fox pulls away; released by `releaseFire`. Records
 * in `__overDuringHold` whether the run ended on any held step, so the check doesn't depend on when it's read.
 */
async function holdFireClose(page: Page): Promise<void> {
  await page.evaluate(() => {
    const e = window.__ember!;
    const g = window as unknown as { __overDuringHold: boolean };
    g.__overDuringHold = false;
    let held = false;
    const send = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
    e.onStep((w) => {
      if (w.over) g.__overDuringHold = true;
      const brake = !w.over && w.fox.x - w.fire.frontX > 7;
      if (brake !== held) send(brake ? 'keydown' : 'keyup');
      held = brake;
    });
  });
}

async function releaseFire(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__ember!.onStep(null);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
  });
}

for (const c of CASES) {
  test.describe.serial(`M8 content entry ${c.id} (${c.kind})`, () => {
    let page: Page;
    let watch: ConsoleWatch;

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(120_000);
      page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      watch = new ConsoleWatch(page);
      await open(page, { query: `asset=${c.id}`, settings: { quality: 'high' } });
      await startRun(page);
      await until(page, () => (window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.placed?.id ?? null, 90_000, 'the entry placed');
    });

    test.afterAll(async () => {
      await page.close();
    });

    test('(a, b, c, e) places two visible instances of the entry at High with its triangles, sockets and kind', async () => {
      const { p, tier } = await placedWithTier(page);
      expect(p.id).toBe(c.id);
      expect(p.kind).toBe(c.kind);
      expect(p.instances.map((i) => i.visible)).toEqual([true, true]);
      expect(p.tier).toBe('high');
      expect(tier).toBe('high');
      expect(p.triangles).toBe(c.triangles.high);
      expect(p.sockets).toEqual(Object.fromEntries(c.sockets.map((s) => [s, true])));
    });

    test('(f) the probed colour changes by at least 0x10 on a channel once the fire front is within 15 m', async () => {
      // Decision 32: at High (the fire grade), with the fire held 5–9 m behind; a static prop barely warms on Low.
      test.setTimeout(240_000);
      const calm = await until(
        page,
        () => {
          const rgb = (window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.placed?.rgb;
          return rgb?.some((v) => v > 0) ? rgb : null;
        },
        90_000,
        'the calm colour probe',
      );
      await fastForwardUntil(page, (w) => w.fire.burningCount > 0 && w.fox.x - w.fire.frontX < 15, { max: 90, label: 'the fire front within 15 m' });
      await holdFireClose(page);
      try {
        // Waits on game state only: done when a channel has moved, or early (and failed below) if the run ended.
        const ended = await page
          .waitForFunction(
            (rgb0) => {
              const e = window.__ember!;
              const rgb = (e.diagnostics() as ThreeDiagnostics | null)?.content?.placed?.rgb;
              // Which one ended the wait, from the same snapshot: the run can end after the colour moved.
              if (e.world.over) return 'over';
              return !!rgb && rgb.some((v, i) => Math.abs(v - (rgb0[i] ?? 0)) >= 0x10) ? 'moved' : false;
            },
            calm,
            { timeout: 180_000, polling: 250 },
          )
          .catch(async (e: Error) => {
            throw new Error(`calm ${calm.join(',')} → fire ${(await placedNow(page)).rgb.join(',')}: ${e.message.split('\n')[0]}`);
          });
        expect(await ended.jsonValue(), 'the colour moved with the fox alive').toBe('moved');
      } finally {
        // Always lift the brake, or a failed (f) leaves ArrowLeft held under the later steps.
        await releaseFire(page);
      }
      // The fox survived the whole hold and the run is still on after the release, in one snapshot (a dead run
      // would leave (g) and (d) nothing to test).
      const after = await page.evaluate(() => ({
        overDuringHold: (window as unknown as { __overDuringHold: boolean }).__overDuringHold,
        over: window.__ember!.world.over != null,
      }));
      expect(after, 'the fox survived the hold (a dead run would leave (g) and (d) nothing to test)').toEqual({ overDuringHold: false, over: false });
    });

    test('(g) Quality → Low mid-run swaps every instance to the Low model with no missing frame', async () => {
      // Each paused High frame takes seconds on software WebGL (a radio click() took 34 s locally waiting for the
      // element to be "stable" across frames). Keyboard presses on the focused controls skip those frame waits; each
      // step still waits on the UI state it needs, so nothing is skipped: the real Pause → Settings → Low path runs.
      test.setTimeout(240_000);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
      const low = page.getByRole('radio', { name: 'Low', exact: true });
      await low.press('Space', { timeout: 60_000 });
      await expect(low).toBeChecked({ timeout: 60_000 });
      await page.getByRole('button', { name: 'Back', exact: true }).press('Enter', { timeout: 60_000 });
      await page.getByRole('button', { name: 'Resume', exact: true }).press('Enter', { timeout: 60_000 });
      await expect(page.locator('.pause[role="dialog"]')).toHaveCount(0, { timeout: 60_000 });
      await expect.poll(async () => (await placedNow(page)).tier, { timeout: 60_000 }).toBe('low');
      const { p, tier } = await placedWithTier(page);
      expect(tier).toBe('low');
      expect(p.triangles).toBe(c.triangles.low);
      expect(p.missingFrames).toBe(0);
      expect(p.instances.map((i) => i.visible)).toEqual([true, true]);
    });

    test('(d) each instance animates its own skeleton under the gait', async () => {
      const before = (await placedNow(page)).instances.map((i) => i.sampleBoneZ);
      if (!c.skinned) {
        expect(before).toEqual([null, null]);
        return;
      }
      await nextFrames(page, 10);
      const after = (await placedNow(page)).instances.map((i) => i.sampleBoneZ);
      expect(after.every((z) => typeof z === 'number')).toBe(true);
      after.forEach((z, i) => expect(z, `instance ${i} moved`).not.toBe(before[i]));
      expect(after[0]).not.toBe(after[1]);
    });

    test('(h) no content error, console error or WebGL error', async () => {
      expect((await content(page)).errors).toEqual([]);
      expect(watch.glErrors()).toEqual([]);
      watch.expectClean();
    });
  });
}

test.describe('M8 content placement edges', () => {
  test('?count=15 places 15 instances, each on its own gait phase', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'asset=test-quadruped&count=15' });
    await startRun(page);
    await until(page, () => (window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.placed?.id ?? null, 90_000, 'the entry placed');
    await nextFrames(page, 3);
    const p = await placedNow(page);
    expect(p.tier).toBe('low');
    expect(p.instances).toHaveLength(15);
    expect(p.instances.every((i) => i.visible)).toBe(true);
    expect(new Set(p.instances.map((i) => i.sampleBoneZ)).size).toBe(15);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('?asset=nope plays normally, places nothing and reports the unknown id once', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page, { query: 'asset=nope' });
    await startRun(page);
    await until(page, () => ((window.__ember!.diagnostics() as ThreeDiagnostics | null)?.content?.errors.length ?? 0) > 0, 30_000, 'the unknown-id error');
    const t0 = await page.evaluate(() => window.__ember!.world.time);
    await nextFrames(page, 5);
    const c = await content(page);
    expect(c.placed).toBeNull();
    expect(c.errors).toEqual(['Unknown content id "nope"']);
    expect(await page.evaluate(() => window.__ember!.world.time)).toBeGreaterThan(t0);
    watch.expectClean();
  });
});
