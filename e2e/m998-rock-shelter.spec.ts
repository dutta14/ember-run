import { expect, test } from '@playwright/test';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, startRun } from './helpers';
import { pendingRepin } from '../src/sim/pendingRepin.fixture';

/**
 * M9.98 "A rock refuge that makes sense" (pm-spec criterion 67): the line ends inside the crack, in the sim and as
 * drawn, and the rock banks when the front passes. Seed 6, Low: the third refuge (id 2, x0 ≈ 730, mouth ≈ 738–742)
 * is a rock the autopilot reaches with 6 animals and no backburn; the front reaches its x1 ≈ 9 s after they shelter
 * and it banks on that step (checked headless). State waits only, no screenshots.
 */
test.describe('M9.98 rock shelter', () => {
  test('the line ends inside the crack, drawn there, and the rock banks as the front passes', async ({ page }) => {
    test.skip(pendingRepin('e2e m998-rock-shelter › fox stays at the seed 6 rock'), 'M13.5 pending owner call (src/sim/pendingRepin.fixture.ts, decision 40)');
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 6 });
    const rock = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      const d = w.refuges.all().find((r) => r.def.kind === 'rock')?.def;
      return d && d.kind === 'rock' ? { id: d.id, x1: d.x1, mouth: { x0: d.shelter.x0, x1: d.shelter.x1 } } : null;
    });
    expect(rock, 'seed 6 has a rock before 1200 m').not.toBeNull();
    if (!rock) return;
    await startRun(page, { refuge: rock.id, backburnOffset: null, mode: 'stay', holdS: 1 });

    // A few sim seconds before the line commits, then real frames.
    await fastForwardUntil(page, (w, r) => w.fox.x >= r.mouth.x0 - 25, { max: 120, args: rock, label: 'the fox 25 m before the mouth' });

    // Pause once the whole line has sheltered and the crawl (CRAWL_S, 1.75 s of sim) has had time to finish. Checked
    // every step: one CI frame can carry ~3 s of sim, and the front reaches x1 only ≈ 9 s after they shelter.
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

    // (a) In the sim: every sheltered follower stands in [shelter.x0, shelter.x1).
    const sim = await page.evaluate((r) => {
      const w = window.__ember!.world;
      const ref = w.refuges.get(r.id);
      const xs = w.followers.rabbits.filter((a) => a.refugeId === r.id && a.state === 'sheltered').map((a) => a.x);
      return { state: ref?.state ?? null, xs };
    }, rock);
    expect(sim.state, 'still sheltering at the pause').toBe('sheltering');
    expect(sim.xs.length, 'the line sheltered').toBeGreaterThan(4);
    for (const x of sim.xs) {
      expect(x, 'sheltered x at or past the mouth').toBeGreaterThanOrEqual(rock.mouth.x0);
      expect(x, 'sheltered x before the mouth ends').toBeLessThan(rock.mouth.x1);
    }

    // (a) As drawn: the renderer reports every one of them inside the mouth.
    await nextFrames(page, 2);
    const fact = (await diag3(page, { shelter: true })).shelters?.find((s) => s.id === rock.id);
    expect(fact, 'the diagnostics shelter fact for this rock').toBeDefined();
    expect(fact?.sheltered).toBe(sim.xs.length);
    expect(fact?.drawnInShelter, 'every sheltered follower drawn inside the mouth').toBe(sim.xs.length);

    // (b) It banks on or after the step the front reaches x1, and never fails.
    await page.evaluate((r) => {
      const rec: { front: number; failed: boolean } = { front: -1, failed: false };
      (window as unknown as { __m998: typeof rec }).__m998 = rec;
      window.__ember!.onStep((w) => {
        if (rec.front < 0 && w.fire.frontX >= r.x1) rec.front = w.steps;
        if (w.refuges.get(r.id)?.state === 'failed') rec.failed = true;
      });
    }, rock);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeHidden();
    const done = await fastForwardUntil(
      page,
      (w, r) => {
        const s = w.refuges.get(r.id)?.state;
        return s === 'banked' || s === 'failed';
      },
      { max: 60, args: rock, label: 'the rock to resolve' },
    );
    const rec = await page.evaluate((r) => {
      window.__ember!.onStep(null);
      const w = window.__ember!.world;
      const m = (window as unknown as { __m998: { front: number; failed: boolean } }).__m998;
      // The stopping step may run the until check before the step tap.
      if (m.front < 0 && w.fire.frontX >= r.x1) m.front = w.steps;
      return { ...m, steps: w.steps };
    }, rock);
    const state = await page.evaluate((id) => window.__ember!.world.refuges.get(id)?.state ?? null, rock.id);
    expect(state).toBe('banked');
    expect(rec.failed, 'never failed').toBe(false);
    expect(rec.front, 'the front reached x1').toBeGreaterThan(0);
    expect(rec.steps, `banked on or after the front reached x1 (stopped after ${done.steps} steps)`).toBeGreaterThanOrEqual(rec.front);
    watch.expectClean();
  });
});
