import { expect, test } from '@playwright/test';
import { ConsoleWatch, open, until, walkIntoFire } from './helpers';

const steps = (page: import('@playwright/test').Page): Promise<number> => page.evaluate(() => window.__ember!.world.steps);
const savedMusic = (page: import('@playwright/test').Page): Promise<unknown> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings') ?? '{}').volMusic);

test.describe('Player journey (M1 flow, M3.5 music setting)', () => {
  test('title, play, pause, settings, resume, run over, run again and reload keep working with no console errors', async ({ page }) => {
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page);

    // Title
    await expect(page.getByRole('heading', { name: 'Ember Run' })).toBeVisible();
    const play = page.getByRole('button', { name: 'Play', exact: true });
    await expect(play).toBeVisible();

    // Play
    await play.click();
    await until(page, () => window.__ember!.world.time > 1, 15_000, 'the run to start');
    await expect(page.locator('.hud')).toBeVisible();
    await expect(play).toBeHidden();

    // Pause freezes the sim
    await page.keyboard.press('Escape');
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    await expect(resume).toBeVisible();
    const pausedAt = await steps(page);
    await page.waitForTimeout(600);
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
    await walkIntoFire(page);
    const runOver = page.getByRole('dialog').filter({ has: page.locator('#runover-heading') });
    await expect(runOver).toBeVisible();
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');

    // Run again starts a fresh run
    await page.waitForTimeout(700); // run-over input lockout
    await page.getByRole('button', { name: 'Run again', exact: true }).click();
    await expect(runOver).toBeHidden();
    const fresh = await page.evaluate(() => ({ over: !!window.__ember!.world.over, x: window.__ember!.world.fox.x }));
    expect(fresh.over).toBe(false);
    expect(fresh.x).toBeLessThan(40);
    await until(page, () => window.__ember!.world.time > 1, 10_000, 'the new run to play');

    // Reload: the Music setting persisted
    await page.reload();
    await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
    expect(await savedMusic(page)).toBe(15);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('slider', { name: 'Music volume' })).toHaveValue('15');

    watch.expectClean();
  });
});
