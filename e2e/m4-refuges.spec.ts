import { expect, test } from '@playwright/test';
import { ConsoleWatch, open, startRun, until } from './helpers';

/**
 * M4 A5–A9: rock clearings and burnt meadows, end to end.
 * Seeds: on seed 6 the third refuge (id 2, x ≈ 730) is a rock clearing that the autopilot reaches with
 * more than 4 animals, so it also shows `refugeFull`. On seed 3 a backburn 30 m before stream 1 qualifies a
 * meadow at ≈ 424–443 m; braking on it commits the line and it banks (checked in the sim, scratch run).
 */
test.describe('M4 refuges', () => {
  test('a rock clearing takes the front of the line, shows its pill and banks', async ({ page }) => {
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 6 });
    const rockId = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      return w.refuges.all().find((r) => r.def.kind === 'rock')?.def.id ?? null;
    });
    expect(rockId, 'seed 6 has a rock clearing before 1200 m').not.toBeNull();
    await startRun(page, { refuge: rockId ?? -1, backburnOffset: 12, mode: 'stay', holdS: 1 });

    await until(page, () => document.querySelector('.hud-refuge')?.getAttribute('data-kind') === 'rock', 120_000, 'the rock pill');
    await expect(page.locator('.hud-refuge[data-kind="rock"]')).toContainText('Rocks');

    await until(page, () => (window.__ember!.cues as Record<string, number>).refugeEntered ?? 0, 120_000, 'animals on the rock');
    await until(
      page,
      () => {
        const r = window.__ember!.world.refuges.all().find((x) => x.def.kind === 'rock');
        return r && (r.state === 'banked' || r.state === 'failed') ? r.state : null;
      },
      60_000,
      'the rock to resolve',
    );
    const r = await page.evaluate(() => {
      const x = window.__ember!.world.refuges.all().find((y) => y.def.kind === 'rock');
      return x ? { state: x.state, count: x.count } : null;
    });
    expect(r?.state).toBe('banked');
    expect(r?.count ?? 0, 'a rock holds at most 4 (REFUGE_KINDS.rock.CAPACITY)').toBeLessThanOrEqual(4);
    expect(r?.count ?? 0).toBeGreaterThan(0);
    watch.expectClean();
  });

  test('a backburn leaves burnt ground that is labelled, sheltered on and banked as saved by the backburn', async ({ page }) => {
    // Sim keeps real time: up to 90 s to the backburn, then the meadow qualifies, shelters and resolves.
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 3 });
    await startRun(page, { refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 });

    // Once the ember is down, take over: hold just ahead of the backburn, then brake back onto the meadow.
    await until(page, () => window.__ember!.world.embers.backburns.length > 0, 90_000, 'the backburn');
    await page.evaluate(() => {
      const e = window.__ember!;
      e.autopilot(null);
      const state = { hover: e.world.fox.x + 6, braking: false };
      (window as unknown as { __hover: typeof state }).__hover = state;
      const key = (type: 'keydown' | 'keyup'): void => void window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
      // Steered every sim step (onStep): per drawn frame (~1 a second on CI) the fox would overshoot the meadow.
      e.onStep((w) => {
        if (w.over) {
          e.onStep(null);
          return;
        }
        const meadow = w.refuges.all().find((r) => r.def.kind === 'meadow');
        if (meadow) state.hover = (meadow.def.x0 + meadow.def.x1) / 2;
        const brake = w.fox.x > state.hover;
        if (brake !== state.braking) key(brake ? 'keydown' : 'keyup');
        state.braking = brake;
      });
    });

    await until(page, () => window.__ember!.world.refuges.all().some((r) => r.def.kind === 'meadow'), 60_000, 'a meadow to qualify');
    await expect(page.locator('[data-key="world.meadow"]')).toBeVisible();
    await expect(page.locator('[data-key="world.meadow"]')).toHaveText('Burnt ground');

    await until(page, () => window.__ember!.world.refuges.all().find((r) => r.def.kind === 'meadow')?.state === 'sheltering' || null, 30_000, 'animals sheltering on the meadow');
    const outcome = await until(
      page,
      () => {
        const r = window.__ember!.world.refuges.all().find((x) => x.def.kind === 'meadow');
        return r && (r.state === 'banked' || r.state === 'failed') ? { state: r.state, protected: r.protected } : null;
      },
      60_000,
      'the meadow to resolve',
    );
    expect(outcome).toEqual({ state: 'banked', protected: true });
    watch.expectClean();
  });
});
