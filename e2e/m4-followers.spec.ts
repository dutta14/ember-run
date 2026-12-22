import { expect, test } from '@playwright/test';
import { ConsoleWatch, STAY, open, startRun, until } from './helpers';

/**
 * M4 A1–A4: owlets ride on the fox and bank with the line; deer follow in their own lane.
 * Owlet spawns depend on the fire front, so the specs turn an idle animal just ahead of the fox into an
 * owlet through the live sim (`?debug=1`) and then let the real pickup / carry / bank rules run.
 */
test.describe('M4 followers', () => {
  test('picking up an owlet shows the carried badge, and the owlet banks with the line', async ({ page }) => {
    // Sim keeps real time (?catchup=1): up to 60 + 60 + 120 s of waits, plus startup.
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await startRun(page, STAY);

    const owletId = await until(
      page,
      () => {
        const w = window.__ember!.world;
        const r = w.followers.rabbits.find((x) => x.kind === 'rabbit' && x.state === 'idle' && x.x > w.fox.x + 6 && x.x < w.fox.x + 40);
        if (!r) return null;
        r.kind = 'owlet';
        return r.id + 1;
      },
      60_000,
      'an idle animal ahead of the fox',
    ).then((n) => n - 1);

    await page.waitForFunction((id) => window.__ember!.world.followers.carried.includes(id), owletId, { timeout: 60_000, polling: 50 });
    const badge = page.locator('.hud-carried');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute('aria-label', /owlet/i);

    const outcome = await page.waitForFunction(
      (id) => {
        const r = window.__ember!.world.followers.rabbits.find((x) => x.id === id);
        return r && (r.state === 'banked' || r.state === 'escaping' || r.state === 'fetched' || r.state === 'scattered') ? r.state : null;
      },
      owletId,
      { timeout: 120_000, polling: 50 },
    );
    expect(await outcome.jsonValue(), 'a carried owlet dismounts into the refuge and banks').toMatch(/^(banked|escaping)$/);
    await expect(badge).toHaveCount(0);
    watch.expectClean();
  });

  test('a deer joins the line and the Following row shows its glyph', async ({ page }) => {
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await startRun(page, STAY);
    await until(
      page,
      () => {
        const w = window.__ember!.world;
        const r = w.followers.rabbits.find((x) => x.kind === 'rabbit' && x.state === 'idle' && x.x > w.fox.x + 6 && x.x < w.fox.x + 40);
        if (r) r.kind = 'deer';
        return r ? true : null;
      },
      60_000,
      'an idle animal ahead of the fox',
    );
    await until(
      page,
      () => window.__ember!.world.followers.rabbits.some((x) => x.kind === 'deer' && x.state === 'following'),
      60_000,
      'the deer to follow',
    );
    await expect(page.locator('.hud-following [data-species="deer"]').first()).toBeVisible();
    watch.expectClean();
  });
});
