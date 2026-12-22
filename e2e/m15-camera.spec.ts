import { expect, test } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { open, startRecorder, startRun, timeline, until } from './helpers';

/** FRAMING.FIRE_FRAME_DIST and the calm zoom at 1280×720 (FRAMING.ZOOM_CALM). */
const FIRE_FRAME_DIST = 45;
const ZOOM_CALM = 1.65;
/** Shelter in refuge 1 and run straight on. With seed 4 the refuge is off screen for about 6 s while still sheltering. */
const DROP_AND_GO: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 0.3 };
const INSET_SEED = 4;

test.describe('M1.5 camera and refuge inset', () => {
  test('the camera pulls back when the fire is within 45 m and returns to calm framing when it is far', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page);
    await startRun(page); // auto-run only: the fire closes in and falls back several times
    await startRecorder(page);
    await until(page, () => window.__ember!.world.time > 55, 90_000, '55 s of play');
    const rows = (await timeline(page)).filter((r) => !r.paused && r.t > 3);

    // Rows where the fire has stayed 30–42 m behind for the last second (so the camera has had time to ease).
    const near = rows.filter((r) => r.gap >= 30 && r.gap <= FIRE_FRAME_DIST - 3 && rows.filter((p) => p.t >= r.t - 1 && p.t <= r.t).every((p) => p.gap >= 28 && p.gap <= FIRE_FRAME_DIST - 2));
    // Rows where the fire has stayed > 55 m behind for the last 2 s.
    const far = rows.filter((r) => r.gap > 55 && rows.filter((p) => p.t >= r.t - 2 && p.t <= r.t).every((p) => p.gap > 55));

    expect(near.length, 'the run has fire-near moments to judge').toBeGreaterThan(3);
    expect(far.length, 'the run has calm moments to judge').toBeGreaterThan(3);
    const nearMax = Math.max(...near.map((r) => r.zoom));
    expect(nearMax, `zoom with the fire 30–42 m behind (calm ${ZOOM_CALM})`).toBeLessThan(ZOOM_CALM - 0.15);
    expect(far.some((r) => r.zoom >= ZOOM_CALM - 0.05), 'calm framing is reached with the fire far behind').toBe(true);
  });

  test('the refuge inset appears while a sheltering refuge is off screen and hides about 2.5 s after it resolves', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page, { seed: INSET_SEED });
    await startRun(page, DROP_AND_GO);
    await startRecorder(page);
    // Shelter the rabbits in refuge 1 and run straight on, so it is off screen well before the fire reaches it.
    await until(page, () => window.__ember!.world.refuges.get(1)?.state === 'banked', 120_000, 'refuge 1 to bank');
    await until(page, () => window.__ember!.info()!.inset === -1, 10_000, 'the inset to hide');
    await page.waitForTimeout(300);
    const rows = await timeline(page);
    const stateOf = (r: (typeof rows)[number]): string => r.refuges.split(',').find((s) => s.startsWith('1:'))?.slice(2) ?? '';

    const firstShown = rows.find((r) => r.inset === 1);
    expect(firstShown, 'the inset showed refuge 1').toBeTruthy();
    expect(stateOf(firstShown!), 'it appeared while the rabbits were sheltering').toBe('sheltering');

    const resolved = rows.find((r) => stateOf(r) === 'banked')!;
    expect(resolved.inset, 'the inset is still up at the payoff').toBe(1);
    const hidden = rows.find((r) => r.t > resolved.t && r.inset === -1)!;
    const after = hidden.t - resolved.t; // sim time: the hold is keyed to the sim's banked time
    expect(after, 'seconds the inset lingers after the refuge resolves').toBeGreaterThan(1.8);
    expect(after).toBeLessThan(3.4);
  });
});
