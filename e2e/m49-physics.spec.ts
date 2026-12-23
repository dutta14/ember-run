import { expect, test } from '@playwright/test';
import type { FireKind } from '../src/sim/fire';
import { fastForward, open, startRun } from './helpers';

/**
 * M4.9 real-world physics, seen from the browser: in-fire heat ends the run on the run-over screen.
 * Seed 1: a fox that stops at x 100 is caught by the wildfire about 2.6 s later.
 * Cruise speed, wading speed and standing in its own backburn are sim rules with nothing on screen: they are
 * replayed on the same seed and inputs in src/sim/world.test.ts ('M4.9 seed-1 journeys (moved from E2E)').
 */

const KIND_WILD = 0 as FireKind;

test.describe('M4.9 physics: heat in the flames', () => {
  test('a fox that stops in the open and waits for the wildfire to pass dies in the flames', async ({ page }) => {
    // 2D: the run-over screen is the Solid UI, the same in both views.
    await open(page, { query: 'renderer=2d' });
    // Hands-off to x 100 (open grass on seed 1), then stand still: brake while moving forward, let go once
    // walking back faster than 0.5 m/s, decided every sim step (onStep), so vx stays oscillating around 0
    // however slowly CI draws frames. Installed on the title, so it runs from the first step.
    type Death = { restX: number; restT: number; deathX: number; deathT: number; firstWildT: number; heat: number };
    await page.evaluate(
      (wild) => {
        (window as unknown as { __death: Promise<Death> }).__death = new Promise<Death>((resolve, reject) => {
          const e = window.__ember!;
          const send = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
          let held = false;
          const hold = (on: boolean): void => {
            if (on !== held) send(on ? 'keydown' : 'keyup');
            held = on;
          };
          let stopT = -1;
          let restX = NaN;
          let restT = -1;
          let firstWildT = -1;
          const frame = (w: typeof e.world): void => {
            const f = w.fox;
            if (w.over) {
              e.onStep(null);
              hold(false);
              resolve({ restX, restT, deathX: f.x, deathT: w.time, firstWildT, heat: f.heat });
              return;
            }
            if (w.time > 60 || (stopT >= 0 && w.time - stopT > 30)) {
              e.onStep(null);
              hold(false);
              reject(new Error(`still alive at ${w.time.toFixed(1)} s (x=${f.x.toFixed(1)}, heat=${f.heat.toFixed(2)})`));
              return;
            }
            if (stopT < 0 && f.x >= 100) stopT = w.time;
            if (stopT >= 0) {
              hold(f.vx > 0 || (held && f.vx > -0.5));
              if (restT < 0 && f.vx <= 0.5) {
                restT = w.time;
                restX = f.x;
              }
              if (firstWildT < 0 && f.grounded && w.fire.burningKindAt(f.x, wild)) firstWildT = w.time;
            }
          };
          e.onStep(frame);
        });
      },
      KIND_WILD,
    );
    await startRun(page);
    const ff = await fastForward(page, 70);
    const r = await page.evaluate(() => (window as unknown as { __death: Promise<Death> }).__death);
    expect(ff.reason, 'the fast-forward stopped on the run ending').toBe('over');
    expect(r.restT, 'the fox came to a stop').toBeGreaterThan(0);
    expect(Math.abs(r.deathX - r.restX), 'it stayed where it stopped (m)').toBeLessThan(3);
    expect(r.firstWildT, 'it stood in wildfire flames').toBeGreaterThan(r.restT);
    expect(r.heat).toBeGreaterThanOrEqual(1);
    // Lethal in about 1.1 s in the flames (max 1.47 s across seeds); sampled every sim step (onStep), so exact to 1 step.
    expect(r.deathT - r.firstWildT, 'sim seconds in the flames before the heat took it').toBeLessThan(2.5);
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');
  });
});
