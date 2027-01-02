import { expect, test } from '@playwright/test';
import { ConsoleWatch, fastForwardUntil, open, startRun, until } from './helpers';

/**
 * M13.5 criterion 54: the player sees the heat warning before a heat death. Seed 2, hands-off (the sim test's seed and
 * policy, `src/agents/ember/heatWarning.test.ts`): with the radiant pre-heat (decision 36) the heat holds at or above the
 * warning line from about 149.2 s and the front overtakes the fox at 153.1 s. Fast-forward to 10 s before it, then
 * watch real frames: note the sim time the heat meter first shows its warning state (`data-state="warn"`, the
 * `flameAlert` icon, aria value text "Too hot") and the sim time the run-over dialog appears.
 */
const SEED = 2;
type WarnRec = { warnAt: number | null; overAt: number | null };
const DEATH_S = 153.1;

test.describe('M13.5 heat warning', () => {
  test('shows the warning at least 3 sim seconds before the run-over screen (seed 2, hands-off)', async ({ page }) => {
    test.setTimeout(240_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: SEED });
    await startRun(page);
    await fastForwardUntil(page, (w, d) => w.time >= d - 10 || w.over !== null, { max: 150, args: DEATH_S, label: '10 s before the heat death' });
    expect(await page.evaluate(() => window.__ember!.world.over), 'still running before the death').toBeNull();
    // Real frames keep stepping the sim between evaluates (about 1.3 s on CI), so only require the hook to go in before the warning.
    expect(DEATH_S - (await page.evaluate(() => window.__ember!.world.time)), 'sim seconds left when the frame hook goes in').toBeGreaterThan(5);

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
    // A heat death (the heading reads the run's result, e.g. "8 safe. Well run", once animals were saved).
    expect(await page.evaluate(() => window.__ember!.world.fox.heat), 'the run ended in heat').toBeGreaterThanOrEqual(1);
    expect(rec.warnAt, 'the heat meter showed its warning state').not.toBeNull();
    expect((rec.overAt ?? 0) - (rec.warnAt ?? 0), 'sim seconds from the warning to the run-over screen').toBeGreaterThanOrEqual(3);
    watch.expectClean();
  });
});
