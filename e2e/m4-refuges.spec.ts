import { expect, test } from '@playwright/test';
import { ConsoleWatch, open, startRun, until } from './helpers';

/**
 * M4 A5–A9: rock clearings and burnt meadows, end to end.
 * Seeds: on seed 6 the third refuge (id 2, x ≈ 730) is a rock clearing that the autopilot reaches with
 * more than 4 animals, so it also shows `refugeFull`. On seed 3 a backburn 30 m before stream 1 qualifies a
 * meadow at ≈ 423–439 m; braking on it commits the line and it banks (checked headless after M4.9).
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
    // All in one per-step tap (onStep), so the takeover happens on the step the backburn lands: after M4.9 the fox
    // runs 8.5 m/s, and a Node-side poll a frame late (up to 4 s on CI) leaves it 30+ m past, where no meadow
    // qualifies. Seed 3, checked headless: backburn ≈ 38.3 s at x ≈ 425, meadow 423–439 qualifies ≈ 46.5 s,
    // shelters ≈ 47.3 s and banks ≈ 48.5 s. Sheltering lasts ≈ 1.2 s (under one drawn frame on CI), so it and
    // the outcome are recorded per step and asserted from that record.
    await page.evaluate(() => {
      const e = window.__ember!;
      const rec = { takenAt: -1, hover: 0, braking: false, qualifiedAt: -1, shelteredAt: -1, sheltering: 0, outcome: null as { state: string; protected: boolean } | null };
      (window as unknown as { __meadow: typeof rec }).__meadow = rec;
      const key = (type: 'keydown' | 'keyup'): void => void window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
      e.onStep((w) => {
        if (w.over || rec.outcome) {
          if (rec.braking) key('keyup');
          rec.braking = false;
          e.onStep(null);
          return;
        }
        if (rec.takenAt < 0) {
          if (w.embers.backburns.length === 0) return;
          e.autopilot(null);
          rec.takenAt = w.time;
          rec.hover = w.fox.x + 6;
        }
        const meadow = w.refuges.all().find((r) => r.def.kind === 'meadow');
        if (meadow) {
          rec.hover = (meadow.def.x0 + meadow.def.x1) / 2;
          if (rec.qualifiedAt < 0) rec.qualifiedAt = w.time;
          if (meadow.state === 'sheltering' && rec.shelteredAt < 0) {
            rec.shelteredAt = w.time;
            rec.sheltering = meadow.count;
          }
          if (meadow.state === 'sheltering') rec.sheltering = Math.max(rec.sheltering, meadow.count);
          if (meadow.state === 'banked' || meadow.state === 'failed') rec.outcome = { state: meadow.state, protected: meadow.protected };
        }
        const brake = w.fox.x > rec.hover;
        if (brake !== rec.braking) key(brake ? 'keydown' : 'keyup');
        rec.braking = brake;
      });
    });
    type Rec = { takenAt: number; qualifiedAt: number; shelteredAt: number; sheltering: number; outcome: { state: string; protected: boolean } | null };

    await until(page, () => (window as unknown as { __meadow: Rec }).__meadow.takenAt >= 0 || null, 90_000, 'the backburn');
    await until(page, () => (window as unknown as { __meadow: Rec }).__meadow.qualifiedAt >= 0 || null, 60_000, 'a meadow to qualify');
    await expect(page.locator('[data-key="world.meadow"]')).toBeVisible();
    await expect(page.locator('[data-key="world.meadow"]')).toHaveText('Burnt ground');

    const outcome = await until(page, () => (window as unknown as { __meadow: Rec }).__meadow.outcome, 60_000, 'the meadow to resolve');
    const r = await page.evaluate(() => (window as unknown as { __meadow: Rec }).__meadow);
    expect(r.shelteredAt, 'animals sheltered on the meadow').toBeGreaterThanOrEqual(r.qualifiedAt);
    expect(r.sheltering, 'animals sheltered on the meadow').toBeGreaterThan(0);
    expect(outcome).toEqual({ state: 'banked', protected: true });
    watch.expectClean();
  });
});
