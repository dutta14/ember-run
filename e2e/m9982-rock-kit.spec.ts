import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { RockFact } from '../src/render/diagnostics';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, startRun } from './helpers';
import { pendingRepin } from '../src/sim/pendingRepin.fixture';

interface Rock {
  id: number;
  mouth: { x0: number; x1: number };
}

/** The seed's first rock refuge (its mouth from the sim's def). */
async function firstRock(page: Page): Promise<Rock | null> {
  return page.evaluate(() => {
    const w = window.__ember!.world;
    w.terrain.ensure(1200);
    w.refuges.sync(w.terrain);
    const d = w.refuges.all().find((r) => r.def.kind === 'rock')?.def;
    return d && d.kind === 'rock' ? { id: d.id, mouth: { x0: d.shelter.x0, x1: d.shelter.x1 } } : null;
  });
}

/**
 * A kit file's own fetch. The dev server also serves each `.glb` as a module (`?import&url`) at boot; matching that
 * resolved the wait before the kit was asked for, and aborting it broke the module graph (CI run 52901656827).
 */
const kitFile = (url: string, formation = '(pile|knoll)'): boolean =>
  new RegExp(`refuge-rock-${formation}/(high|medium|low)\\.glb`).test(url) && !/[?&]import\b/.test(url);

/**
 * Pause on the first play frame (it asks for the kits of every rock the world holds) and wait for `ready`, so the
 * fast-forward, which draws no frames, can't carry the rock into view before its kit is ready (decision 60).
 */
async function pauseUntil(page: Page, ready: (formation: string) => boolean, formation: string, label: string): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.waitForFunction(ready, formation, { timeout: 120_000, polling: 250 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${label}: ${e.message.split('\n')[0]}`);
  });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeHidden();
}

/** Frames until the rock is placed; its `content.rocks` fact. */
async function placedFact(page: Page, rock: Rock): Promise<RockFact | undefined> {
  let fact: RockFact | undefined;
  for (let i = 0; i < 60 && !fact; i++) {
    await nextFrames(page, 2);
    fact = (await diag3(page, { content: true })).content?.rocks?.find((f) => f.id === rock.id);
  }
  return fact;
}

/**
 * M9.982 (decisions 40, 53): after the swap the rock refuge draws from its formation's kit, or the code-built stand-in
 * while the kit is missing, loading or failed. Read through `diagnostics({ content: true }).content.rocks` (pm-spec 26).
 * Low, no screenshots. Runs at first push (never run locally).
 */
test.describe('M9.982 the rock, authored', () => {
  // pm-spec 27: seed 6's first rock is a knoll, seed 7's a pile.
  for (const [seed, formation] of [
    [6, 'knoll'],
    [7, 'pile'],
  ] as const) {
    test(`seed ${seed}: the first rock draws from the ${formation} kit, its mouth sockets on the shelter, with a clean console`, async ({ page }) => {
      test.skip(pendingRepin(`e2e m9982-rock-kit › seed ${seed} ${formation}`), 'M13.5 pending re-pin (src/sim/pendingRepin.fixture.ts)');
      test.setTimeout(180_000);
      const watch = new ConsoleWatch(page);
      // The first play frame asks for the kit of every rock the world holds (the title draws none).
      const glb = page.waitForResponse((r) => kitFile(r.url(), formation), { timeout: 150_000 });
      await open(page, { seed });
      const rock = await firstRock(page);
      expect(rock, `seed ${seed} has a rock before 1200 m`).not.toBeNull();
      if (!rock) return;
      await startRun(page, { refuge: rock.id, backburnOffset: null, mode: 'stay', holdS: 1 });
      await pauseUntil(page, (f) => window.__ember!.diagnostics({ content: true })?.content?.rockKits?.[f as 'pile' | 'knoll'] != null, formation, `the ${formation} kit ready`);
      expect((await glb).ok(), `the ${formation} kit's file loaded`).toBe(true);
      await fastForwardUntil(page, (w, r) => w.fox.x >= r.mouth.x0 - 25, { max: 120, args: rock, label: 'the fox 25 m before the mouth' });
      const fact = await placedFact(page, rock);
      expect(fact, 'the rock is placed').toBeDefined();
      expect(fact?.formation).toBe(formation);
      expect(fact?.look).toBe('kit');
      expect(fact?.kit?.tier, 'the kit reports its tier').toBeTruthy();
      expect(Math.abs((fact?.sockets[0] ?? 0) - rock.mouth.x0)).toBeLessThan(0.05);
      expect(Math.abs((fact?.sockets[1] ?? 0) - rock.mouth.x1)).toBeLessThan(0.05);
      expect((await diag3(page, { content: true })).content?.errors).toEqual([]);
      watch.expectClean();
    });
  }

  // M9.982 QA (pm-spec 28): with the kits' files aborted, the rock still draws (the stand-in), its mouth on the
  // shelter, and the only errors are the loader's one line per kit tier asked for.
  test('with the kit files aborted, the first rock draws the stand-in on the shelter and the loader records one line per kit', async ({ page }) => {
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page, [/Failed to load resource|net::ERR_FAILED/i]);
    let aborted = 0;
    await page.route((u) => kitFile(u.href), (r) => {
      aborted++;
      return r.abort();
    });
    await open(page, { seed: 6 });
    const rock = await firstRock(page);
    expect(rock, 'seed 6 has a rock before 1200 m').not.toBeNull();
    if (!rock) return;
    await startRun(page, { refuge: rock.id, backburnOffset: null, mode: 'stay', holdS: 1 });
    await pauseUntil(page, () => (window.__ember!.diagnostics({ content: true })?.content?.errors.length ?? 0) > 0, 'knoll', 'the loader’s failure line');
    await fastForwardUntil(page, (w, r) => w.fox.x >= r.mouth.x0 - 25, { max: 120, args: rock, label: 'the fox 25 m before the mouth' });
    const fact = await placedFact(page, rock);
    expect(aborted, 'the kit requests were caught').toBeGreaterThan(0);
    expect(fact?.look).toBe('stand-in');
    expect(Math.abs((fact?.sockets[0] ?? 0) - rock.mouth.x0)).toBeLessThan(0.05);
    expect(Math.abs((fact?.sockets[1] ?? 0) - rock.mouth.x1)).toBeLessThan(0.05);
    const errors = (await diag3(page, { content: true })).content?.errors ?? [];
    expect(errors.length).toBeGreaterThan(0);
    for (const e of errors) expect(e).toMatch(/^refuge-rock-(pile|knoll) (High|Medium|Low): /);
    expect(new Set(errors.map((e) => e.split(':')[0])).size, 'one line per kit tier').toBe(errors.length);

    // The line still shelters in the stand-in: pause once it has and the crawl (1.75 s) is done (as m998-rock-shelter).
    await page.evaluate((r) => {
      const e = window.__ember!;
      let settledAt = -1;
      e.onStep((w) => {
        const mine = w.followers.rabbits.filter((a) => a.refugeId === r.id);
        const settled = w.followers.line.length === 0 && mine.length > 0 && mine.every((a) => a.state === 'sheltered');
        if (settled && settledAt < 0) settledAt = w.time;
        if (settledAt < 0 || w.time < settledAt + 2.5) return;
        e.onStep(null);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      });
    }, rock);
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible({ timeout: 120_000 });
    await page.evaluate(() => window.__ember!.onStep(null));
    const sheltered = await page.evaluate(
      (id) => window.__ember!.world.followers.rabbits.filter((a) => a.refugeId === id && a.state === 'sheltered').length,
      rock.id,
    );
    expect(sheltered, 'the line sheltered').toBeGreaterThan(0);
    await nextFrames(page, 2);
    const shelter = (await diag3(page, { shelter: true })).shelters?.find((s) => s.id === rock.id);
    expect(shelter?.sheltered).toBe(sheltered);
    expect(shelter?.drawnInShelter, 'every sheltered follower drawn inside the stand-in').toBe(sheltered);
    expect((await diag3(page, { content: true })).content?.rocks?.find((f) => f.id === rock.id)?.look).toBe('stand-in');
    watch.expectClean();
  });
});
