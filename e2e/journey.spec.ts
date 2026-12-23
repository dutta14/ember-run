import { expect, test, type Page } from '@playwright/test';
import { closeTitleSheet, ConsoleWatch, fastForwardUntil, nextFrames, open, playPrompt, until } from './helpers';

/**
 * helpers.walkIntoFire, fast-forwarded: the same per-step steering toward the fire front (hopping out of water),
 * run without drawing until the heat ends the run (at most 90 s of sim).
 */
async function walkIntoFireFast(page: Page): Promise<void> {
  await page.evaluate(() => {
    const e = window.__ember!;
    e.autopilot(null);
    const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    let held: string | null = null;
    let hop = 0;
    const hold = (code: string | null): void => {
      if (held === code) return;
      if (held) send('keyup', held);
      if (code) send('keydown', code);
      held = code;
    };
    e.onStep((w) => {
      if (w.over) {
        hold(null);
        e.onStep(null);
        return;
      }
      const f = w.fox;
      const front = w.fire.frontX;
      hold(Number.isFinite(front) && front < f.x ? 'ArrowLeft' : 'ArrowRight');
      if (f.grounded && (f.inWater || Math.abs(f.vx) < 0.5) && ++hop % 20 === 0) {
        send('keydown', 'Space');
        send('keyup', 'Space');
      }
    });
  });
  await fastForwardUntil(page, (w) => !!w.over, { max: 90, label: 'run over from heat' });
}

const steps = (page: Page): Promise<number> => page.evaluate(() => window.__ember!.world.steps);
const savedMusic = (page: Page): Promise<unknown> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings') ?? '{}').volMusic);

test.describe('Player journey (M1 flow, M3.5 music setting, M3.6 title)', () => {
  test('title, play, pause, settings, resume, run over, run again and reload keep working with no console errors', async ({ page }) => {
    // The walk into the fire is fast-forwarded; every click and key is real. 3D at Low (the default): the
    // journey also proves the 3D view runs the whole flow with no console errors, and Low keeps CI frames short.
    test.setTimeout(180_000);
    const watch = new ConsoleWatch(page);
    await open(page);

    // Title (M3.6): a first launch opens How to play. The title prompt is hidden while it's open (M4.5 U-10),
    // so the panel's own "Press Enter to play" has focus and Enter starts the run.
    await expect(page.getByRole('heading', { name: 'Ember Run', level: 1 })).toBeVisible();
    const howTo = page.getByRole('region', { name: 'How to play' });
    await expect(howTo).toBeVisible();
    const play = playPrompt(page);
    await expect(play).toBeHidden();
    const panelPlay = howTo.getByRole('button', { name: /^Press Enter to play/ });
    await expect(panelPlay.locator('.title-prompt-label')).toHaveText('Press Enter to play');
    await expect(panelPlay).toBeFocused();

    // Play
    await page.keyboard.press('Enter');
    await until(page, () => window.__ember!.world.time > 1, 30_000, 'the run to start');
    await expect(page.locator('.hud')).toBeVisible();
    await expect(play).toBeHidden();

    // Pause freezes the sim
    await page.keyboard.press('Escape');
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    await expect(resume).toBeVisible();
    const pausedAt = await steps(page);
    // The game loop keeps drawing while paused: two more frames and still no step.
    await nextFrames(page, 2);
    expect(await steps(page), 'the sim does not step while paused').toBe(pausedAt);

    // Settings: move the Music slider; it is saved on change
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const music = page.getByRole('slider', { name: 'Music volume' });
    await expect(music).toBeVisible();
    await music.fill('15');
    await expect(music).toHaveValue('15');
    await expect.poll(() => savedMusic(page)).toBe(15);
    await page.getByRole('button', { name: 'Back', exact: true }).click();

    // Resume
    await resume.click();
    await expect(resume).toBeHidden();
    await expect.poll(() => steps(page), { message: 'the sim steps again after Resume' }).toBeGreaterThan(pausedAt + 30);

    // Run over (walk back into the fire)
    await walkIntoFireFast(page);
    const runOver = page.getByRole('dialog').filter({ has: page.locator('#runover-heading') });
    await expect(runOver).toBeVisible();
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');

    // Run again starts a fresh run
    // Run-over input lockout: the buttons are aria-disabled until it ends.
    await expect(page.getByRole('button', { name: 'Run again', exact: true })).not.toHaveAttribute('aria-disabled', 'true');
    // Read the new run at its first sim step: with ?catchup=1 a CI frame can carry up to 4 s of sim, so by the
    // time the page is read after the click the fox can already be ~100 m in.
    await page.evaluate(() => {
      const e = window.__ember!;
      const old = e.world;
      e.onStep((w) => {
        if (w === old) return;
        e.onStep(null);
        (window as unknown as { __fresh: unknown }).__fresh = { steps: w.steps, over: w.over !== null, x: w.fox.x };
      });
    });
    await page.getByRole('button', { name: 'Run again', exact: true }).click();
    await expect(runOver).toBeHidden();
    const fresh = await until(page, () => (window as unknown as { __fresh?: { steps: number; over: boolean; x: number } }).__fresh, 30_000, 'the new run to step');
    expect(fresh.steps, 'a new run, from its first step').toBe(1);
    expect(fresh.over).toBe(false);
    expect(fresh.x).toBeLessThan(40);
    expect(await page.evaluate(() => window.__ember!.world.over !== null), 'the new run is on').toBe(false);
    await until(page, () => window.__ember!.world.time > 1, 30_000, 'the new run to play');

    // Enter mid-run never goes through the title handler: no restart, same seed
    const before = await page.evaluate(() => {
      (window as unknown as { __w0: unknown }).__w0 = window.__ember!.world;
      (window as unknown as { __t0: number }).__t0 = window.__ember!.world.time;
      return { steps: window.__ember!.world.steps, seed: window.__ember!.world.seed };
    });
    await page.keyboard.press('Enter');
    // Let the sim run on (at CI frame rates 300 ms may not draw a single frame), or stop early if Enter swapped the world.
    await until(
      page,
      () => {
        const w = window.__ember!.world;
        const g = window as unknown as { __w0: unknown; __t0: number };
        return w !== g.__w0 || w.time > g.__t0 + 0.5 || null;
      },
      30_000,
      'the sim to run 0.5 s after Enter',
    );
    const after = await page.evaluate(() => ({
      same: (window as unknown as { __w0: unknown }).__w0 === window.__ember!.world,
      steps: window.__ember!.world.steps,
      seed: window.__ember!.world.seed,
    }));
    expect(after.same, 'Enter mid-run does not restart the run').toBe(true);
    expect(after.seed).toBe(before.seed);
    expect(after.steps).toBeGreaterThan(before.steps);

    // Reload: the Music setting persisted
    await page.reload();
    await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
    expect(await savedMusic(page)).toBe(15);
    await closeTitleSheet(page);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('slider', { name: 'Music volume' })).toHaveValue('15');

    watch.expectClean();
  });
});
