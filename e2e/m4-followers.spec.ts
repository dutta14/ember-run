import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, STAY, open, startRun, until } from './helpers';

/**
 * M4 A1–A4: owlets ride on the fox and bank with the line; deer follow in their own lane.
 * Owlet spawns depend on the fire front, so the specs turn an idle animal just ahead of the fox into an
 * owlet (or a deer) through the live sim (`?debug=1`) and then let the real pickup / carry / bank rules run.
 *
 * With ?catchup=1 one CI frame can carry up to 4 s of sim, so an animal can be picked up (or join) and bank
 * between two Node-side reads. Everything therefore happens on its sim step, in one `__ember.onStep` tap
 * installed before Play: the conversion, a pause on the step the HUD should show the animal (the HUD then
 * holds that state while the test reads it), and the animal's outcome.
 */
interface Watch {
  id: number;
  paused: boolean;
  outcome: string | null;
}

async function watchAnimal(page: Page, kind: 'owlet' | 'deer'): Promise<void> {
  await page.evaluate((k) => {
    const o: Watch = { id: -1, paused: false, outcome: null };
    (window as unknown as { __animal: Watch }).__animal = o;
    window.__ember!.onStep((w) => {
      if (o.id < 0) {
        const r = w.followers.rabbits.find((x) => x.kind === 'rabbit' && x.state === 'idle' && x.x > w.fox.x + 6 && x.x < w.fox.x + 40);
        if (r) {
          r.kind = k;
          o.id = r.id;
        }
        return;
      }
      const r = w.followers.rabbits.find((x) => x.id === o.id);
      const shown = k === 'owlet' ? w.followers.carried.includes(o.id) : r?.state === 'following';
      if (!o.paused && shown) {
        o.paused = true;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      }
      if (o.outcome === null && r && (r.state === 'banked' || r.state === 'escaping' || r.state === 'fetched' || r.state === 'scattered')) o.outcome = r.state;
    });
  }, kind);
}

test.describe('M4 followers', () => {
  test('picking up an owlet shows the carried badge, and the owlet banks with the line', async ({ page }) => {
    // Sim keeps real time (?catchup=1): up to 120 s to the pickup and 120 s to the bank, plus startup.
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await watchAnimal(page, 'owlet');
    await startRun(page, STAY);

    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    await expect(resume, 'paused on the step the owlet was picked up').toBeVisible({ timeout: 120_000 });
    const badge = page.locator('.hud-carried');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute('aria-label', /owlet/i);

    await resume.click();
    const outcome = await until(page, () => (window as unknown as { __animal: Watch }).__animal.outcome, 120_000, 'the owlet to dismount');
    expect(outcome, 'a carried owlet dismounts into the refuge and banks').toMatch(/^(banked|escaping)$/);
    await expect(badge).toHaveCount(0);
    watch.expectClean();
  });

  test('a deer joins the line and the Following row shows its glyph', async ({ page }) => {
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page);
    await open(page);
    await watchAnimal(page, 'deer');
    await startRun(page, STAY);

    await expect(page.getByRole('button', { name: 'Resume', exact: true }), 'paused on the step the deer joined').toBeVisible({ timeout: 120_000 });
    await expect(page.locator('.hud-following [data-species="deer"]').first()).toBeVisible();
    watch.expectClean();
  });
});
