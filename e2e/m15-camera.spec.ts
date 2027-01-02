import { expect, test, type Page } from '@playwright/test';
import { INSET } from '../src/config/look/framing';
import type { AutopilotPlan } from '../src/game/autopilot';
import { fastForwardUntil, nextFrames, open, recordings, startRecorder, startRun, until, type FrameRow, type TimelineRow } from './helpers';
import { pendingRepin } from '../src/sim/pendingRepin.fixture';

/** FRAMING.FIRE_FRAME_DIST and the calm zoom at 1280×720 (FRAMING.ZOOM_CALM). */
const FIRE_FRAME_DIST = 45;
const ZOOM_CALM = 1.65;
/**
 * Shelter in refuge 1 without a backburn and run straight on. With seed 16 (headless) the rabbits shelter at
 * 45.5 s, the fox is 103 m past the refuge when it banks at 57.8 s and 113 m past when they escape, so it is off
 * screen for about 5 s while sheltering and stays off screen through the payoff. With a backburn (the old
 * seed 4 plan) the fox is only ~29 m past at the bank, and the fireStopped and rabbitsEscaping camera cues pull
 * back far enough to bring the refuge on screen, which correctly hides the inset before the linger ends.
 */
const DROP_AND_GO: AutopilotPlan = { refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 0.3 };
const INSET_SEED = 16;
/**
 * Since M4.9 the fire head keeps pace with the fox's 8.5 m/s cruise, so a hands-off run holds the fire under
 * ~25 m almost throughout and never sits 30–42 m or > 55 m behind long enough to judge. The camera test steers
 * instead (see `steerFireGap`). With seed 2 (headless) the gap holds 31–42 m from about 5 s to 27 s and stays
 * > 56 m from about 43 s to past 75 s.
 */
const CAMERA_SEED = 2;
/** Sim time (s) the steering switches from holding the fire 33–39 m behind to dashing away from it. */
const NEAR_UNTIL_S = 30;

/** Count drawn frames (rAF) in `window.__m15Frames`, from 0, so a real-time wait can stop after enough of them. */
async function countFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __m15Frames: number; __m15Counting?: boolean };
    w.__m15Frames = 0;
    if (w.__m15Counting) return;
    w.__m15Counting = true;
    const frame = (): void => {
      w.__m15Frames++;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/**
 * Steer the fox every sim step (onStep: CI draws ~1 frame a second and one frame can carry many steps) by key
 * events: until NEAR_UNTIL_S keep the fire 33–39 m behind (push when closer, brake when further), then push and
 * dash until it is 68 m behind and brake beyond 84 m. Hop refuge lips, water and anything that stops the fox.
 * Installed on the title, before any step. The hook has one step tap, so this wraps `onStep`: taps set later
 * (the recorder) run first, then the steering.
 */
async function steerFireGap(page: Page): Promise<void> {
  await page.evaluate((nearUntil) => {
    const e = window.__ember!;
    const set = e.onStep.bind(e);
    const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    const tap = (code: string): void => {
      send('keydown', code);
      send('keyup', code);
    };
    let held: string | null = null;
    const hold = (code: string | null): void => {
      if (held === code) return;
      if (held) send('keyup', held);
      if (code) send('keydown', code);
      held = code;
    };
    let other: ((w: typeof e.world) => void) | null = null;
    e.onStep = (fn) => {
      other = fn;
    };
    // Spans of sim time with no burning cell: the sim's fireGap then falls back to the last front (seed 2:
    // 26.75–29.77 s, gap stuck at 39 m) but the camera has no front to frame and correctly eases back to calm.
    const out: [number, number][] = [];
    (window as unknown as { __fireOut: [number, number][] }).__fireOut = out;
    set((w) => {
      other?.(w);
      const lit = w.fire.burningCount > 0;
      const last = out[out.length - 1];
      if (!lit && (!last || last[1] < w.time - 0.02)) out.push([w.time, w.time]);
      else if (!lit && last) last[1] = w.time;
      if (w.over) {
        hold(null);
        return;
      }
      const f = w.fox;
      const gap = w.snapshot().fireGap;
      let dir: 'ArrowRight' | 'ArrowLeft' | null = null;
      let dash = false;
      if (w.time < nearUntil) {
        if (gap < 33) dir = 'ArrowRight';
        else if (gap > 39) dir = 'ArrowLeft';
      } else if (gap < 68) {
        dir = 'ArrowRight';
        dash = f.grounded && f.stamina > 0.6;
      } else dir = gap > 84 ? 'ArrowLeft' : 'ArrowRight';
      let hop = false;
      for (const r of w.refuges) {
        if (f.grounded && f.x >= r.def.x0 - 2.4 && f.x <= r.def.x0 - 0.6) {
          hop = true;
          dir = 'ArrowRight';
        }
      }
      if (f.grounded && (f.inWater || (dir !== 'ArrowLeft' && Math.abs(f.vx) < 1.5 && w.time > 0.5))) hop = true;
      hold(dir);
      if (hop) tap('Space');
      if (dash) tap('ShiftLeft');
    });
  }, NEAR_UNTIL_S);
}

test.describe('M1.5 camera and refuge inset', () => {
  test('the camera pulls back when the fire is within 45 m and returns to calm framing when it is far', async ({ page }) => {
    // Fast-forwards to each judged stretch, then plays it in real time so the camera eases over drawn frames.
    test.setTimeout(150_000);
    // Camera framing is the same on every tier; Low draws about 3× more frames than High on CI's software WebGL,
    // and the camera only eases when a frame is drawn.
    await open(page, { seed: CAMERA_SEED, settings: { quality: 'low' } });
    await steerFireGap(page);
    await startRun(page);
    await startRecorder(page);
    // The steering runs per sim step, so it also steers through the fast-forwards. The camera only eases on drawn
    // frames, so each judged stretch is played in real time: fire-near (gap 31–42 m from ~5 s to 27 s) until 10
    // frames and 12 s of sim, then fire-far (gap > 56 m from ~43 s) until 14 frames and 52 s; 24 s / 75 s at most.
    await fastForwardUntil(page, (w) => w.time >= 5.5, { label: 'sim 5.5 s' });
    await countFrames(page);
    await until(
      page,
      () => {
        const t = window.__ember!.world.time;
        return t > 24 || ((window as unknown as { __m15Frames: number }).__m15Frames >= 10 && t > 12);
      },
      60_000,
      'fire-near frames',
    );
    await fastForwardUntil(page, (w) => w.time >= 42, { label: 'sim 42 s' });
    await countFrames(page);
    await until(
      page,
      () => {
        const t = window.__ember!.world.time;
        return t > 75 || ((window as unknown as { __m15Frames: number }).__m15Frames >= 14 && t > 52);
      },
      60_000,
      'fire-far frames',
    );
    // One page snapshot: the run plays on between reads, so a frame history read after the sim history would hold
    // frames with no sim rows to judge them by (and `held` would pass them on an empty window).
    const snap = await page.evaluate(() => {
      const g = window as unknown as { __tl: TimelineRow[]; __tlf: FrameRow[]; __fireOut: [number, number][] };
      return { sim: g.__tl, frames: g.__tlf, fireOut: g.__fireOut };
    });
    const { sim, fireOut } = snap;
    const all = snap.frames.filter((r) => !r.paused);
    const rows = all.filter((r) => r.t > 3);

    /**
     * Seconds of camera easing behind drawn frame `r` while the sim gap stayed in [lo, hi]: walk back over drawn
     * frames while every sim row since that frame is in the band. Easing runs on the renderer's animation clock
     * (the recorder counts ≤ 0.25 s per drawn frame), not sim time, so on CI's slow frames it needs several frames, not just sim seconds.
     */
    const eased = (r: FrameRow, lo: number, hi: number): number => {
      const inBand = (from: number): boolean => sim.every((p) => p.t < from || p.t > r.t || (p.gap >= lo && p.gap <= hi));
      let from = r;
      for (let j = all.indexOf(r) - 1; j >= 0 && inBand(all[j]!.t) && all[j]!.gap >= lo && all[j]!.gap <= hi; j--) from = all[j]!;
      return r.anim - from.anim;
    };
    // Only judge frames with a burning front for the last 3 s (and the gap's band held): the camera frames the
    // burning front, and a 0.7 s spring needs ~3 s to settle after the fire relights.
    const held = (r: FrameRow, s: number, lo: number, hi: number): boolean =>
      fireOut.every(([a, b]) => b < r.t - Math.max(s, 3) || a > r.t) && sim.filter((p) => p.t >= r.t - s && p.t <= r.t).every((p) => p.gap >= lo && p.gap <= hi);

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

  test('the refuge inset appears while a sheltering refuge is off screen and hides 2.5–8 s after it resolves, once its animals have left', async ({ page }) => {
    test.skip(pendingRepin('e2e m15-camera › inset seed refuge 1 banks'), 'M13.5 pending re-pin (src/sim/pendingRepin.fixture.ts)');
    test.setTimeout(120_000);
    // Low draws about 3× more frames than High on CI's software WebGL, so the hide is bracketed more tightly.
    await open(page, { seed: INSET_SEED, settings: { quality: 'low' } });
    await startRun(page, DROP_AND_GO);
    await startRecorder(page);
    // Shelter the rabbits in refuge 1 and run straight on, so it is off screen well before the fire reaches it.
    // Fast-forward to the shelter (~45.5 s); the inset and its hold are then watched over drawn frames.
    await fastForwardUntil(page, (w) => w.refuges.get(1)?.state === 'sheltering', { label: 'refuge 1 sheltering' });
    await until(page, () => window.__ember!.world.refuges.get(1)?.state === 'banked', 60_000, 'refuge 1 to bank');
    await until(page, () => window.__ember!.info()!.inset === -1, 30_000, 'the inset to hide');
    // Let the frame recorder log the frame that hid it.
    await nextFrames(page, 2);
    const { sim, frames: rows } = await recordings(page);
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
    // M9.99 (decision 47): while its saved animals walk off, the inset lingers past `LINGER_S`, up to `LEAVE_MAX_S`.
    if (lastShown) expect(lastShown.t - resolved.t, 'last frame still showing it').toBeLessThan(INSET.LEAVE_MAX_S + 0.9);
  });
});
