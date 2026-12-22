import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, closeTitleSheet, open, recordToasts, startRun, toasts, until } from './helpers';

/**
 * M4.9 Ember feel: automatic pickup, E only drops, the re-pick lock, and the copy that goes with it.
 * Seed 1 throughout. Drifts are placed through `window.__ember.world.embers` so a pickup happens at a
 * known place and time instead of waiting for the director's first drift.
 *
 * Timing is read in sim time, never wall-clock. The suite runs with ?catchup=1, so one rendered frame can
 * carry ~180 fixed steps on CI's software WebGL: in-page checks and steering run every sim step through
 * `__ember.onStep`, never per rendered frame, and see the exact step where things happen.
 *
 * The director also drops drifts on its own (seed 1: from 6.8 s, 25–45 m ahead; hands-off, the fox takes drift 2
 * at 17.65 s). On CI a test can be several sim seconds behind its own steps, so a director drift could be picked
 * up before or instead of the test's. `onlyTestDrifts` (on the title, before Play) removes every drift the test
 * didn't place, every sim step; taps that replace it do the same.
 */

const PICKED_TOASTS = ['Ember in mouth', 'Ember carried. Find fuel.', 'Got an ember'];
const DROPPED_TOASTS = ['Backburn lit', 'Burn line started'];
const NO_EMBER_TOAST = 'No ember yet. Run through one to carry it.';
/** EMBER.REPICK_LOCK, EMBER.LIFE and SIM.DT (src/config.ts). */
const REPICK_LOCK_S = 1.5;
const EMBER_LIFE_S = 14;
const DT = 1 / 60;
const KIND_BACKBURN = 1;
const CELL_BURNING = 1;

/** Put a landed, smouldering drift on dry ground about `ahead` metres in front of the fox. Returns its x. */
async function placeLandedDrift(page: Page, ahead: number): Promise<number> {
  return page.evaluate((d) => {
    const w = window.__ember!.world;
    let col = Math.floor(w.fox.x + d);
    while (w.terrain.isWater(col)) col++;
    const x = col + 0.5;
    const g = w.terrain.heightAt(x);
    const id = w.embers.nextDriftId++;
    (window as unknown as { __testDrifts?: number[] }).__testDrifts?.push(id);
    w.embers.drifts.push({ id, x, y: g, groundY: g, landed: true, smolderT: 0, bornT: w.time });
    return x;
  }, ahead);
}

/** Every sim step (onStep), remove any drift the test didn't place with `placeLandedDrift`. Install before Play. */
async function onlyTestDrifts(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window as unknown as { __testDrifts: number[] };
    g.__testDrifts = [];
    window.__ember!.onStep((w) => {
      const ds = w.embers.drifts;
      for (let i = ds.length - 1; i >= 0; i--) if (!g.__testDrifts.includes(ds[i]!.id)) ds.splice(i, 1);
    });
  });
}

/** Start a run and wait until the fox is up to speed on the ground, well ahead of the fire. */
async function startCruising(page: Page): Promise<void> {
  await startRun(page);
  await until(page, () => window.__ember!.world.time > 1 && window.__ember!.world.fox.grounded && window.__ember!.world.fox.vx > 6, 30_000, 'the fox to be running');
}

/**
 * Press drop until a backburn is lit. A column with no fuel (or already burning) answers "nothing to
 * burn" and keeps the ember, so each try waits 0.3 s of sim time, by which the fox is on another column.
 */
async function dropEmber(page: Page, press: () => Promise<void>): Promise<void> {
  for (let i = 0; i < 10; i++) {
    const t0 = await page.evaluate(() => {
      const w = window.__ember!.world;
      if (!w.embers.carried) throw new Error('no ember to drop');
      return w.time;
    });
    await press();
    const h = await page.waitForFunction(
      (t) => {
        const w = window.__ember!.world;
        if (w.embers.backburns.length > 0) return 'lit';
        return w.time - t > 0.3 ? 'miss' : false;
      },
      t0,
      { timeout: 30_000, polling: 50 },
    );
    if ((await h.jsonValue()) === 'lit') return;
  }
  throw new Error('no backburn after 10 drop presses');
}

test.describe('M4.9 embers: automatic pickup', () => {
  test('running through a landed ember drift puts the ember in the mouth without any key press', async ({ page }) => {
    await recordToasts(page);
    await open(page);
    await onlyTestDrifts(page);
    await startCruising(page);
    const before = await page.evaluate(() => ({ cues: window.__ember!.cues.emberPicked ?? 0, carried: window.__ember!.world.embers.carried }));
    expect(before.carried).toBeNull();
    const x = await placeLandedDrift(page, 6);

    await until(page, () => window.__ember!.world.embers.carried !== null, 30_000, 'the drift to be picked up');

    const after = await page.evaluate((dx) => {
      const e = window.__ember!;
      return {
        life: e.world.embers.carried!.life,
        driftStillThere: e.world.embers.drifts.some((d) => d.x === dx),
        cues: e.cues.emberPicked ?? 0,
        backburns: e.world.embers.backburns.length,
      };
    }, x);
    expect(after.driftStillThere, 'the touched drift is consumed').toBe(false);
    expect(after.life).toBeGreaterThan(12);
    expect(after.cues).toBe(before.cues + 1);
    expect(after.backburns, 'picking up never lights anything').toBe(0);
    await expect(page.locator('.hud-meter--ember')).toBeVisible();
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
    await onlyTestDrifts(page);
    await startCruising(page);
    // Hold brake (walk back toward the fire) in the page, checked every sim step, until an ember is carried, then let go.
    // Drifts are removed every step (here and before), so the flames are the only source. Seed 1, headless: the
    // fox reaches them 1.9–2.4 s after turning back, 2.5–3.5 m from the front, with no heat.
    const r = await page.evaluate(
      () =>
        new Promise<{ nearFlames: boolean; nearDrift: boolean; dist: number }>((res, rej) => {
          const e = window.__ember!;
          const w = e.world;
          const resolve = (v: { nearFlames: boolean; nearDrift: boolean; dist: number }): void => {
            e.onStep(null);
            res(v);
          };
          const reject = (err: Error): void => {
            e.onStep(null);
            rej(err);
          };
          const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
          const t0 = w.time;
          key('keydown');
          const frame = (): void => {
            const f = w.fox;
            if (w.embers.carried) {
              key('keyup');
              // PICKUP_RADIUS 2.5 (read on the pickup step; the 0.6 m slack is kept from per-frame sampling).
              resolve({
                nearFlames: w.fire.burningWithin(f.x, 2.5 + 0.6),
                nearDrift: w.embers.drifts.some((d) => Math.abs(d.x - f.x) < 1.5),
                dist: f.x - w.fire.frontX,
              });
              return;
            }
            if (w.over || w.time - t0 > 20) {
              key('keyup');
              reject(new Error('no ember from the flames'));
              return;
            }
            w.embers.drifts.length = 0;
          };
          e.onStep(frame);
        }),
    );
    expect(r.nearDrift, 'no drift was involved').toBe(false);
    expect(r.nearFlames, `fox ${r.dist.toFixed(2)} m from the front`).toBe(true);
    expect(await page.evaluate(() => window.__ember!.cues.emberPicked ?? 0)).toBe(1);
  });
});

test.describe('M4.9 embers: E only drops', () => {
  test('pressing E with no ember shows "No ember yet. Run through one to carry it." and lights nothing', async ({ page }) => {
    await recordToasts(page);
    await open(page);
    await onlyTestDrifts(page);
    await startCruising(page);
    expect(await page.evaluate(() => window.__ember!.world.embers.carried)).toBeNull();

    await page.keyboard.press('KeyE');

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
    await onlyTestDrifts(page);
    await startCruising(page);
    await placeLandedDrift(page, 6);
    await until(page, () => window.__ember!.world.embers.carried !== null, 30_000, 'the drift to be picked up');

    // The backburn's cells are read on the drop step itself: on CI the next poll can be seconds later, when the
    // lit cell has already burned out (state 2).
    // From the drop on, keep a landed drift just ahead of the fox's mouth every sim step (onStep): the only thing that
    // can stop an instant re-grab is the lock. The re-grab step's time is exact, from the new ember's life
    // (it loses one DT on the step it is taken).
    const relock = page.evaluate(
      ([life, dt]) =>
        new Promise<{ dropT: number; pickT: number; burn: { state: number; kind: number }[] }>((res, rej) => {
          const e = window.__ember!;
          const w = e.world;
          const resolve = (v: { dropT: number; pickT: number; burn: { state: number; kind: number }[] }): void => {
            e.onStep(null);
            res(v);
          };
          const reject = (err: Error): void => {
            e.onStep(null);
            rej(err);
          };
          const t0 = w.time;
          let dropT = -1;
          let burn: { state: number; kind: number }[] = [];
          let drift: { id: number; x: number; y: number; groundY: number; landed: boolean; smolderT: number; bornT: number } | null = null;
          const frame = (): void => {
            if (w.over || w.time - t0 > 15) {
              reject(new Error(`timed out in sim time (dropT=${dropT})`));
              return;
            }
            const bb = w.embers.backburns[0];
            if (dropT < 0 && bb) {
              dropT = bb.t;
              const col = Math.floor(bb.x);
              burn = [0, 1, 2].map((l) => ({ state: w.fire.cellState(col, l), kind: w.fire.cellKind(col, l) }));
            }
            const ds = w.embers.drifts;
            for (let i = ds.length - 1; i >= 0; i--) if (ds[i] !== drift) ds.splice(i, 1);
            if (dropT >= 0) {
              const c = w.embers.carried;
              if (c) {
                resolve({ dropT, pickT: w.time - (life - c.life) + dt, burn });
                return;
              }
              const x = w.fox.x + 0.3;
              const g = w.terrain.heightAt(x);
              if (!drift || !w.embers.drifts.includes(drift)) {
                drift = { id: w.embers.nextDriftId++, x, y: g, groundY: g, landed: true, smolderT: 0, bornT: w.time };
                w.embers.drifts.push(drift);
              }
              drift.x = x;
              drift.y = drift.groundY = g;
              drift.smolderT = 0;
            }
          };
          e.onStep(frame);
        }),
      [EMBER_LIFE_S, DT] as const,
    );
    await dropEmber(page, () => page.keyboard.press('KeyE'));
    const { dropT, pickT, burn } = await relock;
    expect(
      burn.some((c) => c.state === CELL_BURNING && c.kind === KIND_BACKBURN),
      JSON.stringify(burn),
    ).toBe(true);

    const wait = pickT - dropT;
    // The lock counts down 90 steps of 1/60 s; float rounding can make it 91.
    expect(wait, 'no re-grab inside the lock (sim s)').toBeGreaterThanOrEqual(REPICK_LOCK_S - 0.005);
    expect(wait, 'pickup re-arms as soon as the lock ends (sim s)').toBeLessThanOrEqual(REPICK_LOCK_S + 2 * DT + 0.005);
    expect(await page.evaluate(() => window.__ember!.cues.emberPicked ?? 0)).toBe(2);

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
    const watch = new ConsoleWatch(page);
    await recordToasts(page);
    await open(page);
    // Close the first-launch How to play with the keyboard first, then touch so the game switches to
    // touch input (the same switch m36-title relies on).
    await closeTitleSheet(page);
    await page.touchscreen.tap(20, 20);
    const prompt = page.getByRole('button', { name: 'Tap to play', exact: true });
    await expect(prompt).toBeVisible();
    await onlyTestDrifts(page);
    await prompt.tap();
    await until(page, () => window.__ember!.world.time > 1 && window.__ember!.world.fox.grounded, 30_000, 'the run');
    await expect(page.locator('.touch[data-visible="true"]')).toBeVisible();

    const drop = page.locator('.touch-ember');
    await expect(drop).toBeVisible();
    await expect(drop).toHaveAttribute('aria-label', 'Drop');
    await expect(drop.locator('.touch-label')).toHaveText('Drop');
    await expect(drop).toHaveAttribute('data-state', 'idle');
    // Every data-state the button takes from here on.
    await drop.evaluate((el) => {
      const seen: string[] = [el.getAttribute('data-state') ?? ''];
      (window as unknown as { __emberStates: string[] }).__emberStates = seen;
      new MutationObserver(() => seen.push(el.getAttribute('data-state') ?? '')).observe(el, { attributes: true, attributeFilter: ['data-state'] });
    });

    // A real tap (touch → pointer events, as the M1 touch-jump test relies on). No ember yet: Drop explains pickup.
    const jumps = await page.evaluate(() => window.__ember!.world.fox.jumps);
    await drop.tap();
    // Recorded rows, not the live DOM: the toast can expire between polls at CI frame rates (see the E test).
    await expect.poll(() => toasts(page), { timeout: 30_000, message: 'the "No ember yet" toast was shown' }).toContain(NO_EMBER_TOAST);
    expect(await page.evaluate(() => window.__ember!.world.fox.jumps), 'a tap on Drop is not a jump').toBe(jumps);

    await placeLandedDrift(page, 6);
    await until(page, () => window.__ember!.world.embers.carried !== null, 30_000, 'the drift to be picked up');
    await expect(drop).toHaveAttribute('data-state', 'carrying');

    await dropEmber(page, () => drop.tap());
    expect(await page.evaluate(() => window.__ember!.world.embers.carried)).toBeNull();
    await expect(drop).toHaveAttribute('data-state', 'idle');

    const states = await page.evaluate(() => (window as unknown as { __emberStates: string[] }).__emberStates);
    expect(states).toContain('carrying');
    expect(states.every((s) => s === 'idle' || s === 'carrying' || s === 'fading'), states.join(',')).toBe(true);
    watch.expectClean();
  });
});
