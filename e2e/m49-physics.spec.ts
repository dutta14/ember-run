import { expect, test } from '@playwright/test';
import type { FireKind } from '../src/sim/fire';
import { open, startRun, until } from './helpers';

/**
 * M4.9 real-world physics, seen from the browser: the faster fox, wading, and in-fire heat.
 * Seed 1, hands-off unless stated. Numbers for seed 1 come from the sim (World) itself:
 * the first stream is at x 181–186 (reached at about 20 s), and a fox that stops at x 100 is
 * caught by the wildfire about 2.6 s later.
 */

const KIND_WILD = 0 as FireKind;
const KIND_BACKBURN = 1 as FireKind;

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1] ?? NaN;
};

test.describe('M4.9 physics: fox speed', () => {
  test('a hands-off fox cruises at about 8.5 m/s on flat ground', async ({ page }) => {
    await open(page);
    // Every sim step (onStep, not rAF: CI draws ~1 frame a second), sim time 2–15 s: keep the speed whenever
    // the fox is on flat, dry ground and not accelerating or coasting (|dv/dt| < 1), i.e. it has settled on its cruise target.
    // The tap goes in on the title, before Play: seed 1's only long flat stretch is x < 41 (sim 2–5 s; ~250 samples
    // headless), and on CI the first frames after Play can carry the sim past it before a later tap would be in.
    const flatP = page.evaluate(
      () =>
        new Promise<number[]>((resolve, reject) => {
          const e = window.__ember!;
          const out: number[] = [];
          let pv = NaN;
          let pt = NaN;
          const frame = (w: typeof e.world): void => {
            const f = w.fox;
            if (w.over) {
              e.onStep(null);
              reject(new Error('the run ended'));
              return;
            }
            if (Number.isNaN(pt)) {
              pv = f.vx;
              pt = w.time;
              return;
            }
            if (w.time > pt) {
              const a = (f.vx - pv) / (w.time - pt);
              if (w.time > 2 && f.grounded && !f.inWater && f.dashT === 0 && Math.abs(w.terrain.slopeAt(f.x)) < 0.03 && Math.abs(a) < 1) out.push(f.vx);
              pv = f.vx;
              pt = w.time;
            }
            if (w.time >= 15) {
              e.onStep(null);
              resolve(out);
            }
          };
          e.onStep(frame);
        }),
    );
    await startRun(page);
    const flat = await flatP;
    expect(flat.length, 'steady flat-ground samples').toBeGreaterThanOrEqual(8);
    const v = median(flat);
    expect(v, 'median cruise speed (m/s), was 7.5 before M4.9').toBeGreaterThan(8.2);
    expect(v).toBeLessThan(8.8);
  });

  test('the fox wades through a stream at under half its running speed, then runs on', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page);
    // Installed on the title, so it runs from the first step: on a stalled runner the sim (kept at real time) can
    // reach the stream (~20 s) before a tap installed after Play (CI run 51227306054: no wading samples).
    type Wade = { land: number[]; water: number[]; exitedAt: number; x1: number };
    await page.evaluate(() => {
      (window as unknown as { __wade: Promise<Wade> }).__wade = new Promise<Wade>((resolve, reject) => {
        const e = window.__ember!;
        const land: number[] = [];
        const water: number[] = [];
        let enteredT = -1;
        let x1 = Infinity;
        // Every sim step (onStep): CI draws ~1 frame a second, too few to sample a 2–3 s crossing.
        const frame = (w: typeof e.world): void => {
          const f = w.fox;
          // Seed 1 reaches its first stream at about 20 s of sim time.
          if (w.over || w.time > 45) {
            e.onStep(null);
            reject(new Error(`no stream crossing (over=${!!w.over}, x=${f.x.toFixed(1)})`));
            return;
          }
          if (f.inWater) {
            if (enteredT < 0) {
              enteredT = w.time;
              let c = Math.floor(f.x);
              while (w.terrain.isWater(c)) c++;
              x1 = c;
            }
            // Skip the entry splash, where the fox is still braking down from its land speed.
            if (w.time - enteredT > 0.25) water.push(f.vx);
          } else if (enteredT < 0 && w.time > 2 && f.grounded) {
            land.push(f.vx);
          }
          if (enteredT >= 0 && f.x > x1 + 3) {
            e.onStep(null);
            resolve({ land, water, exitedAt: w.time, x1 });
          }
        };
        e.onStep(frame);
      });
    });
    await startRun(page);
    const r = await page.evaluate(() => (window as unknown as { __wade: Promise<Wade> }).__wade);
    expect(r.water.length, 'samples while wading').toBeGreaterThan(3);
    const vLand = median(r.land);
    const vWater = median(r.water);
    expect(vLand, 'median running speed before the stream (m/s)').toBeGreaterThan(7.5);
    expect(vWater, 'median wading speed (m/s), about 0.45 × cruise').toBeLessThan(4.6);
    expect(vWater / vLand).toBeLessThan(0.6);
    // Out of the water it speeds back up.
    await until(page, () => window.__ember!.world.fox.vx > 7, 10_000, 'the fox to run on after the stream');
  });
});

test.describe('M4.9 physics: heat in the flames', () => {
  test('a fox that stops in the open and waits for the wildfire to pass dies in the flames', async ({ page }) => {
    await open(page);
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
    const r = await page.evaluate(() => (window as unknown as { __death: Promise<Death> }).__death);
    expect(r.restT, 'the fox came to a stop').toBeGreaterThan(0);
    expect(Math.abs(r.deathX - r.restX), 'it stayed where it stopped (m)').toBeLessThan(3);
    expect(r.firstWildT, 'it stood in wildfire flames').toBeGreaterThan(r.restT);
    expect(r.heat).toBeGreaterThanOrEqual(1);
    // Lethal in about 1.1 s in the flames (max 1.47 s across seeds); sampled every sim step (onStep), so exact to 1 step.
    expect(r.deathT - r.firstWildT, 'sim seconds in the flames before the heat took it').toBeLessThan(2.5);
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');
  });

  test('a fox standing in its own backburn takes only light heat and survives it', async ({ page }) => {
    await open(page);
    // All in the page, step by step (onStep: CI draws ~1 frame a second), in sim time, installed on the title so
    // it runs from the first step and every run takes the same sim path (the first frame after Play can carry
    // 4 s of sim on CI, past the stop below). Checked headless, seed 1: the drop lands at x 52.9 and the fox
    // stands 1.95 s in its backburn flames with heat 0.001. Exposure depends on the column's fuel (0.08–6 s for
    // stops between x 35 and 100), so the stop is fixed, not "wherever the first frame left the fox".
    //  1. hands-off to x 50, then stand still (as above);
    //  2. once still on a column that has unburned fuel and isn't burning, grant an ember (debug hook)
    //     and press E; if that column turns out unusable, walk on 0.3 s and try again (max 8 tries);
    //  3. from the drop, add up the sim time spent grounded in backburn flames with no wildfire there,
    //     and the highest heat reached meanwhile. Stop 1 s after leaving the flames, or 8 s after the drop.
    type Result = { inBurn: number; maxHeat: number; over: boolean; dropX: number; x: number; tries: number };
    await page.evaluate(
      ([wild, back]) => {
        (window as unknown as { __bb: Promise<Result> }).__bb = new Promise<Result>((resolve, reject) => {
          const e = window.__ember!;
          let w = e.world;
          const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
          let held = false;
          const hold = (on: boolean): void => {
            if (on !== held) send(on ? 'keydown' : 'keyup', 'ArrowLeft');
            held = on;
          };
          const usable = (col: number): boolean => {
            if (w.fire.isBurning(col) || w.terrain.isWater(col)) return false;
            for (let l = 0; l < 3; l++) if (w.fire.cellState(col, l) === 0 && w.fire.cellFuel(col, l) > 0) return true;
            return false;
          };
          let phase: 'run' | 'stand' | 'pressed' | 'walk' | 'burn' = 'run';
          let phaseT = 0;
          let tries = 0;
          let pt = w.time;
          let dropT = -1;
          let dropX = NaN;
          let inBurn = 0;
          let maxHeat = 0;
          let outSince = -1;
          const done = (): void => {
            e.onStep(null);
            hold(false);
            resolve({ inBurn, maxHeat, over: !!w.over, dropX, x: w.fox.x, tries });
          };
          const fail = (msg: string): void => {
            e.onStep(null);
            hold(false);
            reject(new Error(msg));
          };
          const frame = (cur: typeof e.world): void => {
            w = cur;
            const f = w.fox;
            const dt = w.time - pt;
            pt = w.time;
            if (w.over && phase !== 'burn') return fail(`run ended before the backburn (phase ${phase})`);
            if (w.time > 40) return fail(`timed out in phase ${phase}`);
            if (phase === 'run') {
              if (f.x >= 50) phase = 'stand';
            } else if (phase === 'walk') {
              hold(false);
              if (w.time - phaseT > 0.3) phase = 'stand';
            } else {
              hold(f.vx > 0 || (held && f.vx > -0.5));
            }
            if (phase === 'stand' && Math.abs(f.vx) <= 0.5 && f.grounded && usable(Math.floor(f.x))) {
              if (++tries > 8) return fail('no usable column to drop on');
              if (!w.embers.carried) w.grantEmber();
              send('keydown', 'KeyE');
              send('keyup', 'KeyE');
              phase = 'pressed';
              phaseT = w.time;
            } else if (phase === 'pressed') {
              const bb = w.embers.backburns[0];
              if (bb) {
                phase = 'burn';
                dropT = bb.t;
                dropX = bb.x;
              } else if (w.time - phaseT > 0.2) {
                phase = 'walk';
                phaseT = w.time;
              }
            } else if (phase === 'burn') {
              if (f.grounded && w.fire.burningKindAt(f.x, back) && !w.fire.burningKindAt(f.x, wild)) {
                inBurn += dt;
                maxHeat = Math.max(maxHeat, f.heat);
                outSince = -1;
              } else if (outSince < 0) {
                outSince = w.time;
              }
              if (w.over || (inBurn > 0 && outSince >= 0 && w.time - outSince > 1) || w.time - dropT > 8) return done();
            }
          };
          e.onStep(frame);
        });
      },
      [KIND_WILD, KIND_BACKBURN] as const,
    );
    await startRun(page);
    const r = await page.evaluate(() => (window as unknown as { __bb: Promise<Result> }).__bb);
    expect(Math.abs(r.x - r.dropX), 'the fox stayed on its backburn (m)').toBeLessThan(2);
    expect(r.inBurn, 'sim seconds standing in its own backburn flames').toBeGreaterThan(1.5);
    expect(r.over, 'the backburn did not kill it').toBe(false);
    // Wildfire flames alone add 0.4/s on top of the intensity terms; its own backburn adds none.
    expect(r.maxHeat / r.inBurn, `heat ${r.maxHeat.toFixed(3)} over ${r.inBurn.toFixed(2)} s`).toBeLessThan(0.2);
  });
});
