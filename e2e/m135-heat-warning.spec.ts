import { expect, test } from '@playwright/test';
import { ConsoleWatch, fastForwardUntil, open, startRun, until } from './helpers';

/**
 * M13.5 criterion 54: the player sees the heat warning before a heat death. Seed 1, hands-off (the sim test's seed and
 * policy, `src/sim/heatWarning.test.ts`): the front overtakes the fox at 146.9 s. Fast-forward to 8 s before it, then
 * watch real frames: note the sim time the heat meter first shows its warning state (`data-state="warn"`, the
 * `flameAlert` icon, aria value text "Too hot") and the sim time the run-over dialog appears.
 */
const SEED = 1;
type WarnRec = { warnAt: number | null; overAt: number | null };
const DEATH_S = 146.9;

test.describe('M13.5 heat warning', () => {
  test('shows the warning at least 2.5 sim seconds before the run-over screen (seed 1, hands-off)', async ({ page }) => {
    // Expected failure until the warning lead is fixed (engineer decision 34): value tuning leaves the lead at about 0.3 s.
    // When a fix lands this passes, Playwright reports the unexpected pass, and the fixer deletes this line.
    test.fail();
    test.setTimeout(240_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: SEED });
    await startRun(page);
    await fastForwardUntil(page, (w) => w.time >= 146.9 - 8 || w.over !== null, { max: 150, label: '8 s before the heat death' });
    expect(await page.evaluate(() => window.__ember!.world.over), 'still running 8 s before the death').toBeNull();
    expect(DEATH_S - (await page.evaluate(() => window.__ember!.world.time))).toBeGreaterThan(7);

    await page.evaluate(() => {
      const rec: WarnRec = { warnAt: null, overAt: null };
      (window as unknown as { __warn: WarnRec }).__warn = rec;
      const meter = document.querySelector('.hud-meter--heat');
      const frame = (): void => {
        const t = window.__ember!.world.time;
        const track = meter?.querySelector('[role="meter"]');
        if (rec.warnAt === null && meter?.getAttribute('data-state') === 'warn' && /Too hot/.test(track?.getAttribute('aria-valuetext') ?? '')) rec.warnAt = t;
        if (rec.overAt === null && document.querySelector('#runover-heading')) rec.overAt = t;
        if (rec.overAt === null) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const rec = await until(page, () => {
      const r = (window as unknown as { __warn: WarnRec }).__warn;
      return r.overAt !== null ? r : null;
    }, 180_000, 'the run-over screen');

    test.info().annotations.push({ type: 'warning lead', description: `warning at ${rec.warnAt ?? 'never seen'} s, run over at ${rec.overAt} s` });
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');
    expect(rec.warnAt, 'the heat meter showed its warning state').not.toBeNull();
    expect((rec.overAt ?? 0) - (rec.warnAt ?? 0), 'sim seconds from the warning to the run-over screen').toBeGreaterThanOrEqual(2.5);
    watch.expectClean();
  });
});
