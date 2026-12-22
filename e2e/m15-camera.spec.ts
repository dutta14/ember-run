import { expect, test } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { frameTimeline, nextFrames, open, startRecorder, startRun, timeline, until, type FrameRow } from './helpers';

/** FRAMING.FIRE_FRAME_DIST and the calm zoom at 1280×720 (FRAMING.ZOOM_CALM). */
const FIRE_FRAME_DIST = 45;
const ZOOM_CALM = 1.65;
/** Shelter in refuge 1 and run straight on. With seed 4 the refuge is off screen for about 6 s while still sheltering. */
const DROP_AND_GO: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 0.3 };
const INSET_SEED = 4;

test.describe('M1.5 camera and refuge inset', () => {
  test('the camera pulls back when the fire is within 45 m and returns to calm framing when it is far', async ({ page }) => {
    // Sim keeps real time: 55 s of play plus startup on CI.
    test.setTimeout(150_000);
    // Camera framing is the same on every tier; Low draws about 3× more frames than High on CI's software WebGL,
    // and the camera only eases when a frame is drawn.
    await open(page, { settings: { quality: 'low' } });
    await startRun(page); // auto-run only: the fire closes in and falls back several times
    await startRecorder(page);
    await until(page, () => window.__ember!.world.time > 55, 110_000, '55 s of play');
    const sim = await timeline(page);
    const all = (await frameTimeline(page)).filter((r) => !r.paused);
    const rows = all.filter((r) => r.t > 3);

    /**
     * Seconds of camera easing behind drawn frame `r` while the sim gap stayed in [lo, hi]: walk back over drawn
     * frames while every sim row since that frame is in the band. Easing runs on the renderer's animation clock
     * (≤ 0.25 s per drawn frame), not sim time, so on CI's slow frames it needs several frames, not just sim seconds.
     */
    const eased = (r: FrameRow, lo: number, hi: number): number => {
      const inBand = (from: number): boolean => sim.every((p) => p.t < from || p.t > r.t || (p.gap >= lo && p.gap <= hi));
      let from = r;
      for (let j = all.indexOf(r) - 1; j >= 0 && inBand(all[j]!.t) && all[j]!.gap >= lo && all[j]!.gap <= hi; j--) from = all[j]!;
      return r.anim - from.anim;
    };
    const held = (r: FrameRow, s: number, lo: number, hi: number): boolean => sim.filter((p) => p.t >= r.t - s && p.t <= r.t).every((p) => p.gap >= lo && p.gap <= hi);

    // Frames where the fire has stayed 30–42 m behind for the last second of sim time and of camera easing.
    const near = rows.filter((r) => r.gap >= 30 && r.gap <= FIRE_FRAME_DIST - 3 && held(r, 1, 28, FIRE_FRAME_DIST - 2) && eased(r, 28, FIRE_FRAME_DIST - 2) >= 1);
    // Frames where the fire has stayed > 55 m behind for the last 2 s of sim time and of camera easing.
    const far = rows.filter((r) => r.gap > 55 && held(r, 2, 56, Infinity) && eased(r, 56, Infinity) >= 2);

    // Was > 3 recorded rows (≥ 0.75 s of such moments at 60 fps). CI draws ~1 frame a second, so one judged frame each.
    expect(near.length, 'the run has fire-near moments to judge').toBeGreaterThanOrEqual(1);
    expect(far.length, 'the run has calm moments to judge').toBeGreaterThanOrEqual(1);
    const nearMax = Math.max(...near.map((r) => r.zoom));
    expect(nearMax, `zoom with the fire 30–42 m behind (calm ${ZOOM_CALM})`).toBeLessThan(ZOOM_CALM - 0.15);
    expect(far.some((r) => r.zoom >= ZOOM_CALM - 0.05), 'calm framing is reached with the fire far behind').toBe(true);
  });

  test('the refuge inset appears while a sheltering refuge is off screen and hides about 2.5 s after it resolves', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page, { seed: INSET_SEED });
    await startRun(page, DROP_AND_GO);
    await startRecorder(page);
    // Shelter the rabbits in refuge 1 and run straight on, so it is off screen well before the fire reaches it.
    await until(page, () => window.__ember!.world.refuges.get(1)?.state === 'banked', 120_000, 'refuge 1 to bank');
    await until(page, () => window.__ember!.info()!.inset === -1, 30_000, 'the inset to hide');
    // Let the frame recorder log the frame that hid it.
    await nextFrames(page, 2);
    const sim = await timeline(page);
    const rows = await frameTimeline(page);
    const stateOf = (r: { refuges: string }): string => r.refuges.split(',').find((s) => s.startsWith('1:'))?.slice(2) ?? '';

    const firstShown = rows.find((r) => r.inset === 1);
    expect(firstShown, 'the inset showed refuge 1').toBeTruthy();
    expect(stateOf(firstShown!), 'it appeared while the rabbits were sheltering').toBe('sheltering');

    // The sim step it resolved on (exact), then the drawn frames around the hide. CI draws a frame every 1–3 s,
    // so the hide is only known to lie between the last frame showing the inset and the first frame without it:
    // both bounds are checked against that bracket (a failure means the hold is definitely wrong).
    const resolved = sim.find((r) => stateOf(r) === 'banked')!;
    expect(resolved, 'refuge 1 banked in the sim history').toBeTruthy();
    const after = rows.filter((r) => r.t >= resolved.t);
    const early = after.filter((r) => r.t - resolved.t < 1.8);
    expect(
      early.every((r) => r.inset === 1),
      `the inset is still up at the payoff: ${early.map((r) => `${(r.t - resolved.t).toFixed(2)}:${r.inset}`).join(' ')}`,
    ).toBe(true);
    const hidden = after.find((r) => r.inset === -1)!;
    const lastShown = [...after].reverse().find((r) => r.inset === 1 && r.t < hidden.t);
    // sim time: the hold is keyed to the sim's banked time
    expect(hidden.t - resolved.t, 'seconds the inset lingers after the refuge resolves (first frame without it)').toBeGreaterThan(1.8);
    if (lastShown) expect(lastShown.t - resolved.t, 'last frame still showing it').toBeLessThan(3.4);
  });
});
