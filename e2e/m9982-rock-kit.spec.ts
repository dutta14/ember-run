import { expect, test } from '@playwright/test';
import type { RockFact } from '../src/render/diagnostics';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, startRun } from './helpers';

/**
 * M9.982 WP-4 (decision 53): after the swap the rock refuge draws only from its formation's kit, or the code-built
 * stand-in while the kit loads. Read through `diagnostics({ content: true }).content.rocks` (pm-spec 26). Seed 6, Low,
 * no screenshots. Runs at first push (never run locally).
 */
test.describe('M9.982 the rock, authored', () => {
  test('a rock in view draws from its kit or the stand-in, its mouth sockets on the shelter, with no content or console error', async ({ page }) => {
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 6 });
    const rock = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      const d = w.refuges.all().find((r) => r.def.kind === 'rock')?.def;
      return d && d.kind === 'rock' ? { id: d.id, mouth: { x0: d.shelter.x0, x1: d.shelter.x1 } } : null;
    });
    expect(rock, 'seed 6 has a rock before 1200 m').not.toBeNull();
    if (!rock) return;
    await startRun(page, { refuge: rock.id, backburnOffset: null, mode: 'stay', holdS: 1 });
    await fastForwardUntil(page, (w, r) => w.fox.x >= r.mouth.x0 - 25, { max: 120, args: rock, label: 'the fox 25 m before the mouth' });
    let fact: RockFact | undefined;
    for (let i = 0; i < 60 && !fact; i++) {
      await nextFrames(page, 2);
      fact = (await diag3(page, { content: true })).content?.rocks?.find((f) => f.id === rock.id);
    }
    expect(fact, 'the rock is placed').toBeDefined();
    // Placed before its kit loaded, a rock keeps the stand-in until it leaves (decision 10); either way its mouth
    // sockets land on the shelter.
    expect(['kit', 'stand-in']).toContain(fact?.look);
    expect(Math.abs((fact?.sockets[0] ?? 0) - rock.mouth.x0)).toBeLessThan(0.05);
    expect(Math.abs((fact?.sockets[1] ?? 0) - rock.mouth.x1)).toBeLessThan(0.05);
    // The kits load with the run's first rocks: by now every rock placed reports its tier and maps, or is the stand-in.
    const rocks = (await diag3(page, { content: true })).content?.rocks ?? [];
    for (const f of rocks) expect(f.look === 'kit' ? f.kit?.tier : 'stand-in', String(f.id)).toBeTruthy();
    expect((await diag3(page, { content: true })).content?.errors).toEqual([]);
    watch.expectClean();
  });
  // M9.982 QA (pm-spec 28): with the kits' files aborted, the rock still draws (the stand-in), its mouth on the
  // shelter, and the only errors are the loader's one line per kit tier asked for.
  test('with the kit files aborted, the first rock draws the stand-in on the shelter and the loader records one line per kit', async ({ page }) => {
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page, [/Failed to load resource|net::ERR_FAILED/i]);
    let aborted = 0;
    await page.route(/refuge-rock-(pile|knoll)\/(high|medium|low)\.glb/, (r) => {
      aborted++;
      return r.abort();
    });
    await open(page, { seed: 6 });
    const rock = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      const d = w.refuges.all().find((r) => r.def.kind === 'rock')?.def;
      return d && d.kind === 'rock' ? { id: d.id, mouth: { x0: d.shelter.x0, x1: d.shelter.x1 } } : null;
    });
    expect(rock, 'seed 6 has a rock before 1200 m').not.toBeNull();
    if (!rock) return;
    await startRun(page, { refuge: rock.id, backburnOffset: null, mode: 'stay', holdS: 1 });
    await fastForwardUntil(page, (w, r) => w.fox.x >= r.mouth.x0 - 25, { max: 120, args: rock, label: 'the fox 25 m before the mouth' });
    let fact: RockFact | undefined;
    for (let i = 0; i < 60 && !fact; i++) {
      await nextFrames(page, 2);
      fact = (await diag3(page, { content: true })).content?.rocks?.find((f) => f.id === rock.id);
    }
    expect(aborted, 'the kit requests were caught').toBeGreaterThan(0);
    expect(fact?.look).toBe('stand-in');
    expect(Math.abs((fact?.sockets[0] ?? 0) - rock.mouth.x0)).toBeLessThan(0.05);
    expect(Math.abs((fact?.sockets[1] ?? 0) - rock.mouth.x1)).toBeLessThan(0.05);
    const errors = (await diag3(page, { content: true })).content?.errors ?? [];
    expect(errors.length).toBeGreaterThan(0);
    for (const e of errors) expect(e).toMatch(/^refuge-rock-(pile|knoll) (High|Medium|Low): /);
    expect(new Set(errors.map((e) => e.split(':')[0])).size, 'one line per kit tier').toBe(errors.length);
    watch.expectClean();
  });
});
