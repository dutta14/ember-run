import { expect, test, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ConsoleWatch, fastForwardUntil, open, startRun } from './helpers';

/**
 * M3.5 hotfix (owner playtest): "the fire just stopped coming at all", and the rabbit "was waiting
 * forever". A backburn starved the wildfire at a gap while rabbits sheltered; the director could only
 * relight 30 m left of x0 − 40 (all burnt), so the fire stayed out, the refuge never banked (the
 * safety valve was disabled by an earlier close call), and the inset showed only sky as the fox ran on.
 */

// Mirrors src/config/rules/fire.ts + rules/animals.ts (DIRECTOR.REIGNITE_AFTER + RUBBER_BAND_COOLDOWN + REFUGE.CLEAR_TIME, REFUGE.SAFETY_VALVE).
const MAX_EXTINCT_S = 3 + 2 + 1;
const SAFETY_VALVE_S = 90;
/** INSET.LINGER_S (2.5 s after the refuge resolves) plus a margin: real frames run until then. */
const INSET_DONE_S = 3;

/** Seed 22, backburn 3 m before stream 1, then run on: the fire used to stay out ~47 s. */
const BURNT_GAP: AutopilotPlan = { refuge: 0, backburnOffset: 3, mode: 'runOn', holdS: 1 };

interface Watch {
  /** Sim time of the first step the recorder saw (it is installed on the title, so the run's first step). */
  from: number;
  maxExtinct: number;
  insetShown: number;
  insetSky: number;
  shelteredAt: number;
  resolvedAt: number;
  state: string;
  foxPastRefuge: number;
  burning: number;
}

/**
 * In-page recorder, installed on the title before Play (Play keeps the unstepped world and its onStep tap), so it
 * sees every step from the first and any setup it applies lands on the same sim step every run. Sim state every sim step (onStep: with ?catchup=1 one drawn frame can carry ~180 steps, so
 * per-frame sampling would miss short burns and stretch "nothing burning" spans): longest sim-time stretch with
 * nothing burning, and when refuge 0 sheltered and resolved. Inset framing is rendered output, so per drawn frame:
 * the tests fast-forward (no drawing) to the step the line shelters, play real frames while the inset can show the
 * refuge (sheltering, then INSET.LINGER_S after it resolves), then fast-forward the run past it.
 */
async function startWatch(page: Page, closeCall = false): Promise<void> {
  await page.evaluate((cc) => {
    const e = window.__ember!;
    const s = { from: -1, maxExtinct: 0, insetShown: 0, insetSky: 0, shelteredAt: -1, resolvedAt: -1, state: 'idle', foxPastRefuge: 0, burning: 0 };
    (window as unknown as { __hotfix: typeof s }).__hotfix = s;
    let lastBurning = e.world.time;
    e.onStep((w) => {
      if (s.from < 0) s.from = w.time;
      if (w.fire.burningCount > 0) lastBurning = w.time;
      s.maxExtinct = Math.max(s.maxExtinct, w.time - lastBurning);
      s.burning = w.fire.burningCount;
      const r = w.refuges.get(0);
      if (r) {
        if (r.state === 'sheltering' && s.shelteredAt < 0) {
          s.shelteredAt = w.time;
          // The owner's state, set on the very step the line shelters (a Node-side poll would land a frame or more
          // later): a brief close call earlier, and a fuel-free cut left of the approach that keeps the fire off.
          if (cc) {
            r.peakExposure = 0.32;
            for (let c = r.def.x0 - 46; c <= r.def.x0 - 40; c++) for (let l = 0; l < 3; l++) w.fire.fuel[(c - w.fire.minCol) * 3 + l] = 0;
          }
        }
        if ((r.state === 'banked' || r.state === 'failed') && s.resolvedAt < 0) s.resolvedAt = w.time;
        s.state = r.state;
        s.foxPastRefuge = w.fox.x - r.def.x1;
      }
      if (w.over) e.onStep(null);
    });
    const frame = (): void => {
      const i = e.info();
      if (i && i.inset >= 0) {
        s.insetShown++;
        if (i.insetFramed !== true) s.insetSky++;
      }
      if (!e.world.over) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, closeCall);
}

/** Real frames (the inset is drawn output) until refuge 0 has resolved and the inset's linger is over. */
async function playUntilInsetDone(page: Page): Promise<void> {
  await page
    .waitForFunction(
      (done) => {
        const s = (window as unknown as { __hotfix: Watch }).__hotfix;
        return s.resolvedAt >= 0 && window.__ember!.world.time >= s.resolvedAt + done;
      },
      INSET_DONE_S,
      { timeout: 120_000, polling: 50 },
    )
    .catch((e: Error) => {
      throw new Error(`timed out waiting for the refuge to resolve and the inset to linger: ${e.message.split('\n')[0]}`);
    });
}

/** The watch and the live fire gap in one page snapshot (call while paused, so `burning` and `gap` are the same step). */
const readWatch = (page: Page): Promise<Watch & { gap: number }> =>
  page.evaluate(() => ({ ...(window as unknown as { __hotfix: Watch }).__hotfix, gap: window.__ember!.world.snapshot().fireGap }));

test.describe('Hotfix: the wildfire never stops, sheltering always resolves', () => {
  test('after a backburn starves the fire at a gap, it relights within seconds, the refuge banks and the inset frames the refuge', async ({ page }) => {
    // Real frames from the shelter (≈ 16 s, seed 22 headless) to just after the inset lingers past the bank (≈ 30 s).
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 22 });
    await startWatch(page);
    await startRun(page, BURNT_GAP);
    await fastForwardUntil(page, () => (window as unknown as { __hotfix: Watch }).__hotfix.shelteredAt >= 0, { max: 60, label: 'rabbits to shelter in stream 1' });
    await playUntilInsetDone(page);
    await fastForwardUntil(
      page,
      (w) => {
        const r = w.refuges.get(0);
        return !!r && r.state !== 'sheltering' && w.fox.x > r.def.x1 + 250;
      },
      // Paused on that step: playing on, the fire could die down or fall back between the reads below.
      { max: 200, pause: true, label: 'the refuge to resolve and the fox to run 250 m past it' },
    );

    const s = await readWatch(page);
    expect(s.from, 'the recorder saw the run from its first step').toBeLessThan(0.1);
    expect(s.state, 'the starved refuge banks').toBe('banked');
    expect(s.resolvedAt - s.shelteredAt, 'it banks within the safety valve').toBeLessThanOrEqual(SAFETY_VALVE_S + 0.5);
    expect(s.maxExtinct, `the fire was never out longer than ${MAX_EXTINCT_S} s`).toBeLessThanOrEqual(MAX_EXTINCT_S + 0.5);
    expect(s.burning, 'the wildfire is burning behind the fox').toBeGreaterThan(0);
    expect(s.gap, 'the fire is back on the fox’s heels (HUD indicator range)').toBeLessThan(95);
    expect(s.insetShown, 'the inset showed the sheltering refuge').toBeGreaterThan(0);
    expect(s.insetSky, 'the inset never framed unbuilt ground (sky)').toBe(0);
    watch.expectClean();
  });

  test('a refuge that had a close call and then never sees the fire again still banks by the safety valve', async ({ page }) => {
    // Real frames from the shelter (≈ 16.1 s) to just after the inset lingers past the bank (≈ 22 s).
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 3 });
    // Installed before Play: the close call and the cut are applied on the step the line shelters (≈ 16.1 s).
    // Installed after Play, it could start ≥ 20 s in on CI (a few 4 s frames), apply them too late and the fire
    // fails the refuge (seen on CI; headless: applied from ≤ 18 s it banks, from ≥ 20 s it fails).
    await startWatch(page, true);
    await startRun(page, { refuge: 0, backburnOffset: null, mode: 'runOn', holdS: 1 });
    // Seed 3 (M4.9 tuning, checked headless): the line shelters in stream 1 at ≈ 16.1 s and, with the cut, banks at
    // ≈ 21.9 s; without it the fire fails it at ≈ 23.8 s. Sheltering is a few drawn frames on CI, so wait on the
    // per-step record rather than a Node-side poll for 'sheltering'.
    await fastForwardUntil(page, () => (window as unknown as { __hotfix: Watch }).__hotfix.shelteredAt >= 0, { max: 60, label: 'rabbits to shelter in stream 1' });
    await playUntilInsetDone(page);
    await fastForwardUntil(page, (w) => w.fox.x > w.refuges.get(0)!.def.x1 + 200, { max: 120, pause: true, label: 'the fox to run 200 m past the refuge' });

    const s = await readWatch(page);
    expect(s.from, 'the close call was set up from the run’s first step').toBeLessThan(0.1);
    expect(s.state).toBe('banked');
    expect(s.resolvedAt - s.shelteredAt, 'banked by the safety valve').toBeLessThanOrEqual(SAFETY_VALVE_S + 0.5);
    expect(s.maxExtinct).toBeLessThanOrEqual(MAX_EXTINCT_S + 0.5);
    expect(s.burning, 'the wildfire is burning behind the fox').toBeGreaterThan(0);
    expect(s.insetSky).toBe(0);
    watch.expectClean();
  });
});
