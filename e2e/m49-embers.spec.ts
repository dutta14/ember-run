import { expect, test, type Page } from '@playwright/test';
import type { Drift } from '../src/sim/embers';
import type { World } from '../src/sim/world';
import { ConsoleWatch, closeTitleSheet, open, recordToasts, startRun, toasts, until } from './helpers';

/**
 * M4.9 Ember feel: automatic pickup, E only drops, the re-pick lock, and the copy that goes with it.
 * Seed 1 throughout. Drifts are placed through `window.__ember.world.embers` so a pickup happens at a
 * known place and time instead of waiting for the director's first drift.
 *
 * Timing is read in sim time, never wall-clock. The suite runs with ?catchup=1, so one rendered frame can
 * carry ~180 fixed steps on CI's software WebGL, and a Node-side read can land several sim seconds after the
 * event it waits for (an ember can be picked up, dropped, lost and picked up again in between). So everything
 * these tests assert about a moment is recorded in the page on that exact step, through `__ember.onStep`
 * (see `installQa`), and steering that must happen on a given step (E press, placing a drift) happens there too.
 *
 * The director also drops drifts on its own (seed 1: from 6.8 s, 25–45 m ahead; hands-off, the fox takes drift 2
 * at 17.65 s), and hands-off the fox runs back to the flames' reach later on. `installQa` (on the title, before
 * Play) removes every drift the test didn't place, every sim step, and `noPickup` holds the re-pick lock so no
 * pickup can happen at all while a test needs the fox empty-mouthed.
 */

const PICKED_TOASTS = ['Ember in mouth', 'Ember carried. Find fuel.', 'Got an ember'];
const DROPPED_TOASTS = ['Backburn lit', 'Burn line started'];
const NO_EMBER_TOAST = 'No ember yet. Run through one to carry it.';
/** EMBER.REPICK_LOCK, EMBER.NO_EMBER_TOAST_EVERY and SIM.DT (src/config.ts). */
const REPICK_LOCK_S = 1.5;
const NO_EMBER_TOAST_EVERY_S = 2;
const DT = 1 / 60;
const KIND_BACKBURN = 1;
const CELL_BURNING = 1;

/** Per-step test state in the page (`window.__qa`), kept by the one `__ember.onStep` tap `installQa` installs. */
interface Qa {
  /** The drifts the test placed (by reference); every other drift is removed each step. */
  drifts: Drift[];
  /** Each pickup (carried went null → ember), read on its step. */
  picks: { t: number; life: number; x: number }[];
  had: boolean;
  /** While true, the re-pick lock is held, so nothing can be picked up. */
  noPickup: boolean;
  /** Set `noPickup` on the step of the next pickup, so exactly one is counted however late the test reads. */
  stopAfterPick: boolean;
  /** Sim times of the steps an E / Drop press with no ember reached the sim (it re-arms the toast cooldown). */
  noEmberPresses: number[];
  /** Extra per-step taps, run after the bookkeeping; a tap returning true is removed. */
  taps: ((w: World) => boolean | void)[];
}

/** Install the per-step bookkeeping (`Qa`). Call after `open`, before Play; the tap survives restarts. */
async function installQa(page: Page, opts: { noPickup?: boolean; stopAfterPick?: boolean } = {}): Promise<void> {
  await page.evaluate(
    ([lockS, everyS, o]) => {
      const q: Qa = { drifts: [], picks: [], had: false, noPickup: !!o.noPickup, stopAfterPick: !!o.stopAfterPick, noEmberPresses: [], taps: [] };
      (window as unknown as { __qa: Qa }).__qa = q;
      window.__ember!.onStep((w) => {
        const ds = w.embers.drifts;
        for (let i = ds.length - 1; i >= 0; i--) if (!q.drifts.includes(ds[i]!)) ds.splice(i, 1);
        const c = w.embers.carried;
        if (c && !q.had) {
          q.picks.push({ t: w.time, life: c.life, x: w.fox.x });
          if (q.stopAfterPick) q.noPickup = true;
        }
        q.had = c !== null;
        if (!c && w.embers.noEmberCooldown === everyS) q.noEmberPresses.push(w.time);
        if (q.noPickup) w.embers.repickLock = Math.max(w.embers.repickLock, lockS);
        for (const tap of q.taps.slice()) if (tap(w) === true) q.taps.splice(q.taps.indexOf(tap), 1);
      });
    },
    [REPICK_LOCK_S, NO_EMBER_TOAST_EVERY_S, opts] as const,
  );
}

/** Start a run and wait until the fox is up to speed on the ground, well ahead of the fire. */
async function startCruising(page: Page): Promise<void> {
  await startRun(page);
  await until(page, () => window.__ember!.world.time > 1 && window.__ember!.world.fox.grounded && window.__ember!.world.fox.vx > 6, 30_000, 'the fox to be running');
}

test.describe('M4.9 embers: automatic pickup', () => {
  test('running through a landed ember drift puts the ember in the mouth without any key press', async ({ page }) => {
    await recordToasts(page);
    await open(page);
    await installQa(page, { stopAfterPick: true });
    // On the first cruising step, lay a drift 6 m ahead; on the pickup step, record what the pickup did.
    // Seed 1, headless: placed at 1.00 s, taken at 1.62 s with 13.98 s of life left.
    await page.evaluate(() => {
      const g = window as unknown as { __qa: Qa; __r89?: { consumed: boolean; backburns: number; carriedBefore: boolean }; __meter89?: boolean };
      const q = g.__qa;
      let drift: Drift | null = null;
      let carriedBefore = false;
      // The ember meter can come and go between Node-side polls at CI frame rates (the ember burns out in 14 s of
      // sim time): record whether it was ever shown. The fox has no ember before this drift (asserted below).
      new MutationObserver(() => {
        const m = document.querySelector('.hud-meter--ember');
        if (m && m.getBoundingClientRect().width > 0) g.__meter89 = true;
      }).observe(document.body, { subtree: true, childList: true, attributes: true });
      q.taps.push((w) => {
        if (!drift) {
          if (!(w.time > 1 && w.fox.grounded && w.fox.vx > 6)) return;
          carriedBefore = w.embers.carried !== null;
          let col = Math.floor(w.fox.x + 6);
          while (w.terrain.isWater(col)) col++;
          const x = col + 0.5;
          const gy = w.terrain.heightAt(x);
          drift = { id: w.embers.nextDriftId++, x, y: gy, groundY: gy, landed: true, smolderT: 0, bornT: w.time };
          q.drifts.push(drift);
          w.embers.drifts.push(drift);
          return;
        }
        if (q.picks.length === 0) return;
        g.__r89 = { consumed: !w.embers.drifts.includes(drift), backburns: w.embers.backburns.length, carriedBefore };
        return true;
      });
    });
    await startRun(page);
    await until(page, () => (window as unknown as { __r89?: unknown }).__r89 !== undefined, 30_000, 'the drift to be picked up');

    const r = await page.evaluate(() => {
      const g = window as unknown as { __qa: Qa; __r89: { consumed: boolean; backburns: number; carriedBefore: boolean } };
      return { ...g.__r89, picks: g.__qa.picks };
    });
    expect(r.carriedBefore, 'no ember before the drift').toBe(false);
    expect(r.picks.length, 'exactly one pickup').toBe(1);
    expect(r.consumed, 'the touched drift is consumed').toBe(true);
    // Read on the pickup step: a fresh ember (EMBER.LIFE 14 s, less the step it was taken on).
    expect(r.picks[0]!.life).toBeGreaterThan(12);
    expect(r.backburns, 'picking up never lights anything').toBe(0);
    // Feel cues are counted at the end of the frame; `stopAfterPick` means no second pickup can follow.
    await expect.poll(() => page.evaluate(() => window.__ember!.cues.emberPicked ?? 0)).toBe(1);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __meter89?: boolean }).__meter89 === true), {
        message: 'the ember meter was shown',
      })
      .toBe(true);
    await expect.poll(async () => (await toasts(page)).filter((t) => PICKED_TOASTS.some((p) => t.startsWith(p))).length).toBe(1);
  });

  test('jumping over a landed drift takes it from the air, beyond the old ±1.2 m reach', async ({ page }) => {
    await open(page);
    await startCruising(page);
    // In the page, every sim step: hold Space; at the top of the leap, lay a drift on the ground 1–2 m ahead,
    // choosing the column whose ground puts it about 2.2 m under the fox's mouth (inside the new 3 m
    // column, outside the old 1.2 m reach), so the result doesn't depend on the local slope.
    // `dy` is drift height minus mouth height (mouth = fox.y + 0.45), read on the pickup step itself.
    const r = await page.evaluate(
      () =>
        new Promise<{ dyPlaced: number; dyAtPickup: number; grounded: boolean }>((res, rej) => {
          const e = window.__ember!;
          const w = e.world;
          const resolve = (v: { dyPlaced: number; dyAtPickup: number; grounded: boolean }): void => {
            e.onStep(null);
            res(v);
          };
          const reject = (err: Error): void => {
            e.onStep(null);
            rej(err);
          };
          const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
          const MOUTH = 0.45;
          let drift: { x: number; groundY: number } | null = null;
          let dyPlaced = NaN;
          const t0 = w.time;
          const j0 = w.fox.jumps;
          let pressedAt = w.time;
          key('keydown');
          const frame = (): void => {
            const f = w.fox;
            // If the press landed while the fox was briefly off the ground (crest), press again.
            if (f.jumps === j0 && f.grounded && w.time - pressedAt > 0.3) {
              key('keyup');
              key('keydown');
              pressedAt = w.time;
            }
            if (w.embers.carried) {
              key('keyup');
              if (!drift) return reject(new Error('picked up something before the drift was placed'));
              resolve({ dyPlaced, dyAtPickup: drift.groundY - (f.y + MOUTH), grounded: f.grounded });
              return;
            }
            if (!drift && f.jumps > j0 && !f.grounded && f.vy <= 0) {
              let best: { x: number; g: number; dy: number } | null = null;
              for (const c of [Math.floor(f.x + 1), Math.floor(f.x + 2)]) {
                if (w.terrain.isWater(c)) continue;
                const x = c + 0.5;
                const g = w.terrain.heightAt(x);
                const dy = g - (f.y + MOUTH);
                if (dy >= -2.9 && dy < -1.5 && (!best || Math.abs(dy + 2.2) < Math.abs(best.dy + 2.2))) best = { x, g, dy };
              }
              if (!best) {
                key('keyup');
                return reject(new Error(`no ground 1.5–2.9 m under the mouth at the apex (fox ${(f.y - w.terrain.heightAt(f.x)).toFixed(2)} m up)`));
              }
              const d = { id: w.embers.nextDriftId++, x: best.x, y: best.g, groundY: best.g, landed: true, smolderT: 0, bornT: w.time };
              w.embers.drifts.push(d);
              drift = d;
              dyPlaced = best.dy;
            }
            if (w.over || w.time - t0 > 3) {
              key('keyup');
              return reject(new Error(`no pickup within 3 s of sim time (placed=${!!drift})`));
            }
          };
          e.onStep(frame);
        }),
    );
    expect(r.dyPlaced, 'drift placed under the old reach').toBeLessThan(-1.2);
    expect(r.grounded, 'picked up mid-air').toBe(false);
    expect(r.dyAtPickup, 'drift was more than 1.2 m below the mouth at pickup').toBeLessThan(-1.2);
  });


  test('walking back to within reach of the wildfire flames takes an ember from them without any key press', async ({ page }) => {
    await open(page);
    await installQa(page, { stopAfterPick: true });
    // From the first cruising step, hold brake (walk back toward the fire) until the pickup step, then let go.
    // Every other drift is removed each step, so the flames are the only source, and `stopAfterPick` stops any
    // second pickup before the test reads. Seed 1, headless: taken 2.17 s after turning back, 3.31 m from the front, no heat.
    await page.evaluate(() => {
      type R = { nearFlames: boolean; nearDrift: boolean; dist: number; picksBefore: number; picksAt: number; err?: string };
      const g = window as unknown as { __qa: Qa; __r190?: R };
      const q = g.__qa;
      const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
      let t0 = -1;
      let picksBefore = 0;
      q.taps.push((w) => {
        if (t0 < 0) {
          if (!(w.time > 1 && w.fox.grounded && w.fox.vx > 6)) return;
          t0 = w.time;
          picksBefore = q.picks.length;
          key('keydown');
          return;
        }
        const f = w.fox;
        if (q.picks.length > picksBefore) {
          key('keyup');
          // PICKUP_RADIUS 2.5, read on the pickup step (0.6 m slack for the fire moving on the same step).
          g.__r190 = {
            nearFlames: w.fire.burningWithin(f.x, 2.5 + 0.6),
            nearDrift: w.embers.drifts.some((d) => Math.abs(d.x - f.x) < 1.5),
            dist: f.x - w.fire.frontX,
            picksBefore,
            picksAt: q.picks.length,
          };
          return true;
        }
        if (w.over || w.time - t0 > 20) {
          key('keyup');
          g.__r190 = { nearFlames: false, nearDrift: false, dist: f.x - w.fire.frontX, picksBefore, picksAt: q.picks.length, err: `no ember from the flames (over=${w.over !== null})` };
          return true;
        }
      });
    });
    await startRun(page);
    await until(page, () => (window as unknown as { __r190?: unknown }).__r190 !== undefined, 60_000, 'the walk back to the flames');
    const r = await page.evaluate(() => (window as unknown as { __r190: { nearFlames: boolean; nearDrift: boolean; dist: number; picksBefore: number; picksAt: number; err?: string } }).__r190);
    expect(r.err).toBeUndefined();
    expect(r.picksBefore, 'no ember before turning back').toBe(0);
    expect(r.picksAt, 'exactly one pickup, from the flames').toBe(1);
    expect(r.nearDrift, 'no drift was involved').toBe(false);
    expect(r.nearFlames, `fox ${r.dist.toFixed(2)} m from the front`).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__ember!.cues.emberPicked ?? 0)).toBe(1);
  });
});

test.describe('M4.9 embers: E only drops', () => {
  test('pressing E with no ember shows "No ember yet. Run through one to carry it." and lights nothing', async ({ page }) => {
    await recordToasts(page);
    await open(page);
    // No pickup at all in this test (the fox must have no ember when E lands, however late that is).
    await installQa(page, { noPickup: true });
    await startCruising(page);
    expect(await page.evaluate(() => window.__ember!.world.embers.carried)).toBeNull();

    await page.keyboard.press('KeyE');

    await until(page, () => (window as unknown as { __qa: Qa }).__qa.noEmberPresses.length > 0, 30_000, 'the E press to reach the sim');
    // Every toast row ever mounted is recorded (recordToasts): a toast lives UI.TOAST_MS (2.4 s) of wall time and
    // shares the two-row stack with the first-run hint, so at CI's 0.3–1 fps it can come and go between polls of
    // the live DOM. The recorded row carries the exact text.
    await expect.poll(() => toasts(page), { timeout: 30_000, message: 'the "No ember yet" toast was shown' }).toContain(NO_EMBER_TOAST);
    const s = await page.evaluate(() => ({ carried: window.__ember!.world.embers.carried, backburns: window.__ember!.world.embers.backburns.length }));
    expect(s).toEqual({ carried: null, backburns: 0 });
  });

  test('pickup → E drop → backburn runs with no console errors, and the fox cannot re-grab for 1.5 s after the drop', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await recordToasts(page);
    await open(page);
    await installQa(page);
    // The whole scenario runs in the page, every sim step, so no step of it waits on a CI frame:
    // 1. on the first cruising step, lay a drift 6 m ahead;
    // 2. on its pickup step, press E (a key event dispatched in a step reaches the next one); a column with no fuel
    //    answers "nothing to burn" and keeps the ember, so press again every 0.3 s, up to 10 times;
    // 3. on the drop step, read the backburn's cells (the next Node-side poll can come after the cell burned out);
    // 4. from then on, keep a landed drift just ahead of the fox's mouth every step: only the lock can stop an
    //    instant re-grab, and the re-grab step is the second recorded pickup. No pickup after that one.
    // Seed 1, headless: taken at 1.62 s, dropped at 1.63 s (one press), re-grabbed 1.517 s later.
    await page.evaluate(() => {
      type R = { dropT: number; pickT: number; picks: number; presses: number; burn: { state: number; kind: number }[]; err?: string };
      const g = window as unknown as { __qa: Qa; __r259?: R };
      const q = g.__qa;
      const pressE = (): void => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
      };
      let phase: 'wait' | 'pick' | 'drop' | 'relock' = 'wait';
      let t0 = 0;
      let pressT = 0;
      let presses = 0;
      let dropT = -1;
      let burn: { state: number; kind: number }[] = [];
      let drift: Drift | null = null;
      const lay = (w: World, x0: number): Drift => {
        let col = Math.floor(x0);
        while (w.terrain.isWater(col)) col++;
        const x = col + 0.5;
        const gy = w.terrain.heightAt(x);
        const d: Drift = { id: w.embers.nextDriftId++, x, y: gy, groundY: gy, landed: true, smolderT: 0, bornT: w.time };
        q.drifts.push(d);
        w.embers.drifts.push(d);
        return d;
      };
      const fail = (w: World, err: string): true => {
        g.__r259 = { dropT, pickT: -1, picks: q.picks.length, presses, burn, err: `${err} (phase ${phase}, t=${w.time.toFixed(2)})` };
        return true;
      };
      q.taps.push((w) => {
        if (phase === 'wait') {
          if (!(w.time > 1 && w.fox.grounded && w.fox.vx > 6)) return;
          t0 = w.time;
          lay(w, w.fox.x + 6);
          phase = 'pick';
          return;
        }
        if (w.over || w.time - t0 > 20) return fail(w, w.over ? 'the run ended' : 'timed out in sim time');
        if (phase === 'pick') {
          if (q.picks.length === 0) return;
          pressE();
          pressT = w.time;
          presses = 1;
          phase = 'drop';
          return;
        }
        if (phase === 'drop') {
          const bb = w.embers.backburns[0];
          if (!bb) {
            if (!w.embers.carried) return fail(w, 'the ember was lost before it was dropped');
            if (w.time - pressT < 0.3) return;
            if (presses >= 10) return fail(w, 'no backburn after 10 drop presses');
            pressE();
            pressT = w.time;
            presses++;
            return;
          }
          dropT = bb.t;
          const col = Math.floor(bb.x);
          burn = [0, 1, 2].map((l) => ({ state: w.fire.cellState(col, l), kind: w.fire.cellKind(col, l) }));
          phase = 'relock';
        }
        if (q.picks.length >= 2) {
          q.noPickup = true;
          g.__r259 = { dropT, pickT: q.picks[1]!.t, picks: q.picks.length, presses, burn };
          return true;
        }
        const x = w.fox.x + 0.3;
        const gy = w.terrain.heightAt(x);
        if (!drift || !w.embers.drifts.includes(drift)) drift = lay(w, x);
        drift.x = x;
        drift.y = drift.groundY = gy;
        drift.smolderT = 0;
      });
    });
    await startRun(page);
    await until(page, () => (window as unknown as { __r259?: unknown }).__r259 !== undefined, 60_000, 'pickup, drop and re-grab');
    const r = await page.evaluate(
      () => (window as unknown as { __r259: { dropT: number; pickT: number; picks: number; presses: number; burn: { state: number; kind: number }[]; err?: string } }).__r259,
    );
    expect(r.err).toBeUndefined();
    expect(
      r.burn.some((c) => c.state === CELL_BURNING && c.kind === KIND_BACKBURN),
      JSON.stringify(r.burn),
    ).toBe(true);

    const wait = r.pickT - r.dropT;
    // The lock counts down 90 steps of 1/60 s; float rounding can make it 91.
    expect(wait, 'no re-grab inside the lock (sim s)').toBeGreaterThanOrEqual(REPICK_LOCK_S - 0.005);
    expect(wait, 'pickup re-arms as soon as the lock ends (sim s)').toBeLessThanOrEqual(REPICK_LOCK_S + 2 * DT + 0.005);
    expect(r.picks, 'the drift, then the re-grab').toBe(2);
    await expect.poll(() => page.evaluate(() => window.__ember!.cues.emberPicked ?? 0)).toBe(2);

    // The backburn spreads on its own: more than one backburn cell burns or has burned.
    await until(
      page,
      () => {
        const w = window.__ember!.world;
        const c0 = Math.floor(w.embers.backburns[0]!.x);
        let n = 0;
        for (let c = c0 - 10; c <= c0 + 30; c++) for (let l = 0; l < 3; l++) if (w.fire.cellKind(c, l) === 1 && w.fire.cellState(c, l) !== 0) n++;
        return n >= 3;
      },
      60_000,
      'the backburn to spread',
    );
    expect((await toasts(page)).some((t) => DROPPED_TOASTS.some((p) => t.startsWith(p)))).toBe(true);
    watch.expectClean();
  });
});

test.describe('M4.9 embers: keyboard copy', () => {
  test('How to play lists "E drop ember" and nothing about grabbing an ember', async ({ page }) => {
    await open(page);
    const panel = page.locator('#title-howto');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.title-controls-list li').filter({ hasText: /E\s*drop ember/ })).toHaveCount(1);
    await expect(panel.locator('p.sr-only')).toContainText('E to drop an ember');
    expect(await panel.innerText()).not.toMatch(/grab|pick up/i);
  });
});

test.describe('M4.9 embers: touch (phone landscape)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('the touch button is labelled "Drop", never shows an "available" state, and tapping it drops the carried ember', async ({ page }) => {
    // Two phases of real taps at CI's pace (CI run 51196456392: the no-ember half alone took ~2 min at High).
    // Low quality draws faster frames; nothing here depends on the renderer.
    test.setTimeout(330_000);
    const watch = new ConsoleWatch(page);
    await recordToasts(page);
    await open(page, { settings: { quality: 'low' } });
    // Close the first-launch How to play with the keyboard first, then touch so the game switches to
    // touch input (the same switch m36-title relies on).
    await closeTitleSheet(page);
    await page.touchscreen.tap(20, 20);
    const prompt = page.getByRole('button', { name: 'Tap to play', exact: true });
    await expect(prompt).toBeVisible();
    // No pickup until the test lays its own drift: hands-off, seed 1 runs back into the flames' reach and takes an
    // ember from them at 46.9 s, and on CI the first tap can land that late (CI run 51188552136: ~2 min after start).
    await installQa(page, { noPickup: true });
    await prompt.tap();
    await until(page, () => window.__ember!.world.time > 1 && window.__ember!.world.fox.grounded, 30_000, 'the run');
    await expect(page.locator('.touch[data-visible="true"]')).toBeVisible();

    const drop = page.locator('.touch-ember');
    await expect(drop).toBeVisible();
    await expect(drop).toHaveAttribute('aria-label', 'Drop');
    await expect(drop.locator('.touch-label')).toHaveText('Drop');
    await expect(drop).toHaveAttribute('data-state', 'idle');
    // Every data-state the button takes from here on, and the sim's state at each pointerdown on it.
    await drop.evaluate((el) => {
      const g = window as unknown as { __emberStates: string[]; __dropTaps: { t: number; over: boolean; carried: boolean }[] };
      const seen: string[] = [el.getAttribute('data-state') ?? ''];
      g.__emberStates = seen;
      g.__dropTaps = [];
      new MutationObserver(() => seen.push(el.getAttribute('data-state') ?? '')).observe(el, { attributes: true, attributeFilter: ['data-state'] });
      el.addEventListener('pointerdown', () => {
        const w = window.__ember!.world;
        g.__dropTaps.push({ t: w.time, over: w.over !== null, carried: w.embers.carried !== null });
      });
    });
    // Seed 1 hands-off ends in the heat at 87.9 s; on CI the steps above can take that long. Restart so the tap
    // lands well inside a live run.
    const restartIfLate = async (): Promise<void> => {
      if (await page.evaluate(() => window.__ember!.world.over !== null || window.__ember!.world.time > 30)) {
        await page.evaluate(() => window.__ember!.restart());
        await until(page, () => window.__ember!.world.over === null && window.__ember!.world.time > 1 && window.__ember!.world.fox.grounded, 30_000, 'the restarted run');
      }
    };
    await restartIfLate();
    await expect(drop).toBeVisible();

    // A real tap (touch → pointer events, as the M1 touch-jump test relies on). No ember yet: Drop explains pickup.
    const jumps = await page.evaluate(() => window.__ember!.world.fox.jumps);
    await drop.tap();
    const tap = await page.evaluate(() => (window as unknown as { __dropTaps: { t: number; over: boolean; carried: boolean }[] }).__dropTaps[0]);
    expect(tap, 'the Drop button received the tap').toBeDefined();
    expect(tap!.over, `the run was still on at the tap (t=${tap!.t.toFixed(2)})`).toBe(false);
    expect(tap!.carried, 'no ember in the mouth at the tap').toBe(false);
    await until(page, () => (window as unknown as { __qa: Qa }).__qa.noEmberPresses.length > 0, 30_000, 'the Drop press to reach the sim');
    // Recorded rows, not the live DOM: the toast can expire between polls at CI frame rates (see the E test).
    await expect.poll(() => toasts(page), { timeout: 30_000, message: 'the "No ember yet" toast was shown' }).toContain(NO_EMBER_TOAST);
    expect(await page.evaluate(() => window.__ember!.world.fox.jumps), 'a tap on Drop is not a jump').toBe(jumps);

    // Pick up a drift, then tap Drop until a backburn is lit. A column with no fuel answers "nothing to burn" and
    // keeps the ember ('miss', 0.3 s of sim time after the tap); on CI a tap can also land after the ember burned
    // out or went out in water ('lost'): then the test lays a new drift. The pickup is armed in the page (one
    // pickup, then the lock is held so the fox can't re-grab after the drop), the outcome of each tap is judged from
    // the sim time of its pointerdown, and the loop is capped at 30 s of sim time (well before the heat at 87.9 s).
    // Each wait fails within 20 s with the state at the last tap, instead of running into the test timeout.
    type DropState = {
      t: number;
      over: boolean;
      carried: boolean;
      life: number;
      x: number;
      water: boolean;
      backburns: number;
      picks: number;
      taps: number;
      lastTap: { t: number; over: boolean; carried: boolean } | null;
    };
    const state = (): Promise<DropState> =>
      page.evaluate(() => {
        const g = window as unknown as { __qa: Qa; __dropTaps: { t: number; over: boolean; carried: boolean }[] };
        const w = window.__ember!.world;
        return {
          t: w.time,
          over: w.over !== null,
          carried: w.embers.carried !== null,
          life: w.embers.carried?.life ?? 0,
          x: w.fox.x,
          water: w.terrain.isWater(Math.floor(w.fox.x)),
          backburns: w.embers.backburns.length,
          picks: g.__qa.picks.length,
          taps: g.__dropTaps.length,
          lastTap: g.__dropTaps[g.__dropTaps.length - 1] ?? null,
        };
      });
    const tries: string[] = [];
    const waitFor = async (fn: (k: number) => unknown, arg: number, label: string): Promise<unknown> => {
      try {
        return await (await page.waitForFunction(fn, arg, { timeout: 20_000, polling: 50 })).jsonValue();
      } catch (e) {
        throw new Error(`${label}: ${(e as Error).message.split('\n')[0]}\nstate: ${JSON.stringify(await state())}\ntries: ${tries.join(' | ')}`);
      }
    };
    await restartIfLate();
    const t0 = (await state()).t;
    let lit = false;
    for (;;) {
      const s = await state();
      if (s.backburns > 0) {
        lit = true;
        break;
      }
      expect(s.over, `the run ended before a backburn was lit: ${JSON.stringify(s)}; tries: ${tries.join(' | ')}`).toBe(false);
      expect(s.t - t0, `a backburn within 30 s of sim time: ${JSON.stringify(s)}; tries: ${tries.join(' | ')}`).toBeLessThan(30);
      if (!s.carried) {
        await page.evaluate(() => {
          const q = (window as unknown as { __qa: Qa }).__qa;
          const w = window.__ember!.world;
          let col = Math.floor(w.fox.x + 6);
          while (w.terrain.isWater(col)) col++;
          const x = col + 0.5;
          const gy = w.terrain.heightAt(x);
          const d: Drift = { id: w.embers.nextDriftId++, x, y: gy, groundY: gy, landed: true, smolderT: 0, bornT: w.time };
          q.drifts.push(d);
          w.embers.drifts.push(d);
          q.stopAfterPick = true;
          q.noPickup = false;
          // noPickup held the lock at 1.5 s; left to count down, the fox runs past a drift 6 m ahead first.
          w.embers.repickLock = 0;
        });
        await waitFor((k) => (window as unknown as { __qa: Qa }).__qa.picks.length > k, s.picks, 'the laid drift to be picked up');
        tries.push(`picked up at t=${(await state()).t.toFixed(2)}`);
        continue;
      }
      await drop.tap();
      const v = await waitFor(
        (k) => {
          const taps = (window as unknown as { __dropTaps: { t: number }[] }).__dropTaps;
          if (taps.length <= k) return false;
          const w = window.__ember!.world;
          if (w.embers.backburns.length > 0) return 'lit';
          if (!w.embers.carried) return 'lost';
          return w.time - taps[k]!.t > 0.3 ? 'miss' : false;
        },
        s.taps,
        'the Drop tap to reach the button and resolve',
      );
      const after = await state();
      tries.push(`${String(v)}: tap at t=${after.lastTap?.t.toFixed(2)} carried=${after.lastTap?.carried} x=${after.x.toFixed(1)} water=${after.water}`);
    }
    expect(lit, 'a tap on Drop lit a backburn').toBe(true);
    expect(await page.evaluate(() => window.__ember!.world.embers.carried)).toBeNull();
    await expect(drop).toHaveAttribute('data-state', 'idle');

    // 'carrying' is read from the recorded states: at CI frame rates the live attribute can be gone between polls.
    const states = await page.evaluate(() => (window as unknown as { __emberStates: string[] }).__emberStates);
    expect(states).toContain('carrying');
    expect(states.every((s) => s === 'idle' || s === 'carrying' || s === 'fading'), states.join(',')).toBe(true);
    watch.expectClean();
  });
});
