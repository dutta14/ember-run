import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, STAY, closeTitleSheet, fastForward, fastForwardUntil, nextFrames, open, playPrompt, startRun, until } from './helpers';

/** The M1 flow is the Solid UI and the sim, the same in both views: 2D draws ~3× faster frames on CI. */
const TWO_D = { query: 'renderer=2d' };

/**
 * `walkIntoFire` from the helpers, fast-forwarded: the same per-step steering into the fire (onStep), but the sim
 * runs to the end of the run without drawing instead of in real time.
 */
async function walkIntoFireFast(page: Page): Promise<void> {
  await page.evaluate(() => {
    const e = window.__ember!;
    e.autopilot(null);
    const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    let held: string | null = null;
    let hop = 0;
    const hold = (code: string | null): void => {
      if (held === code) return;
      if (held) send('keyup', held);
      if (code) send('keydown', code);
      held = code;
    };
    const t0 = e.world.time;
    e.onStep((w) => {
      if (w.over || w.time - t0 > 90) {
        hold(null);
        e.onStep(null);
        return;
      }
      const f = w.fox;
      const front = w.fire.frontX;
      hold(Number.isFinite(front) && front < f.x ? 'ArrowLeft' : 'ArrowRight');
      if (f.grounded && (f.inWater || Math.abs(f.vx) < 0.5) && ++hop % 20 === 0) {
        send('keydown', 'Space');
        send('keyup', 'Space');
      }
    });
  });
  expect((await fastForward(page, 95)).reason, 'run over from heat').toBe('over');
}

/**
 * Hold Space for `holdS` sim seconds and report how high the fox rises above its take-off height.
 * Driven from the per-step hook (onStep), so the hold is measured in sim time and the rise is sampled
 * every sim step, however slowly CI draws frames (with `?catchup=1` one frame can carry ~180 steps).
 * Presses on the first step the fox stands on the ground.
 */
async function jump(page: Page, holdS: number): Promise<{ rise: number; jumps: number }> {
  await until(page, () => window.__ember!.world.fox.grounded && window.__ember!.world.fox.vy === 0, 10_000, 'the fox to be grounded');
  return page.evaluate(
    (hold) =>
      new Promise<{ rise: number; jumps: number }>((resolve, reject) => {
        const e = window.__ember!;
        const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
        const tStart = e.world.time;
        let j0 = 0;
        let y0 = 0;
        let t0 = -1;
        let rise = 0;
        let up = false;
        e.onStep((w) => {
          const fox = w.fox;
          if (t0 < 0) {
            if (w.over || w.time - tStart > 10) {
              e.onStep(null);
              reject(new Error('the fox never stood on the ground'));
            } else if (fox.grounded && fox.vy === 0) {
              j0 = fox.jumps;
              y0 = fox.y;
              t0 = w.time;
              // Reaches the next step's input.
              key('keydown');
            }
            return;
          }
          const dt = w.time - t0;
          rise = Math.max(rise, fox.y - y0);
          if (!up && dt >= hold) {
            key('keyup');
            up = true;
          }
          if (dt >= 1.6 || w.over) {
            e.onStep(null);
            if (!up) key('keyup');
            resolve({ rise, jumps: fox.jumps - j0 });
          }
        });
      }),
    holdS,
  );
}

test.describe('M1 core loop', () => {
  test('pressing Space makes the fox jump once', async ({ page }) => {
    await open(page, TWO_D);
    await startRun(page);
    const r = await jump(page, 0.04);
    expect(r.jumps).toBe(1);
    expect(r.rise).toBeGreaterThan(0.5);
  });

  test('holding Space leaps clearly higher than a tap', async ({ page }) => {
    await open(page, TWO_D);
    await startRun(page);
    await until(page, () => window.__ember!.world.time >= 0.5, 10_000, 'half a second of play');
    const tap = await jump(page, 0.04);
    const hold = await jump(page, 0.45);
    expect(tap.jumps).toBe(1);
    expect(hold.jumps).toBe(1);
    expect(hold.rise, `tap rose ${tap.rise.toFixed(2)} m`).toBeGreaterThan(tap.rise * 1.3);
  });

  test('a dash drains about 0.3 stamina and bursts the fox forward', async ({ page }) => {
    await open(page, TWO_D);
    // All per sim step (onStep; CI draws ~1 frame a second): on the first step with full stamina on the ground,
    // note the state and press Shift (reaches the next step), then track peak speed and lowest stamina over 1.2 s of sim time.
    // Installed on the title, so it runs from the first step whatever the runner does after Play.
    type Dash = { before: { s: number; d: number; vx: number }; seen: { vx: number; stamina: number } };
    await page.evaluate(() => {
      (window as unknown as { __dash: Promise<Dash> }).__dash = new Promise<Dash>((resolve, reject) => {
        const e = window.__ember!;
        const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ShiftLeft', key: 'Shift', bubbles: true }));
        const tStart = e.world.time;
        let before: { s: number; d: number; vx: number } | null = null;
        let t0 = 0;
        let vx = 0;
        let stamina = 1;
        e.onStep((w) => {
          const f = w.fox;
          if (!before) {
            if (w.over || w.time - tStart > 10) {
              e.onStep(null);
              reject(new Error('no grounded full-stamina step to dash from'));
            } else if (f.stamina >= 0.99 && f.grounded) {
              before = { s: f.stamina, d: f.dashes, vx: f.vx };
              t0 = w.time;
              key('keydown');
              key('keyup');
            }
            return;
          }
          vx = Math.max(vx, f.vx);
          stamina = Math.min(stamina, f.stamina);
          if (w.time - t0 >= 1.2 || w.over) {
            e.onStep(null);
            resolve({ before, seen: { vx, stamina } });
          }
        });
      });
    });
    await startRun(page);
    const { before, seen } = await page.evaluate(() => (window as unknown as { __dash: Promise<Dash> }).__dash);
    expect(await page.evaluate(() => window.__ember!.world.fox.dashes)).toBe(before.d + 1);
    expect(before.s - seen.stamina, 'stamina spent on one dash').toBeGreaterThan(0.25);
    expect(before.s - seen.stamina).toBeLessThan(0.35);
    expect(seen.vx, `peak vx vs ${before.vx.toFixed(2)} before`).toBeGreaterThan(before.vx + 3);
  });

  test('running past rabbits raises the Following count in the sim and the HUD', async ({ page }) => {
    await open(page, TWO_D);
    await startRun(page);
    await expect(page.locator('.hud-following')).toContainText('Following 0');
    // Seed 1, hands-off: the first rabbit joins at about 6 s of sim time.
    // Paused on that step: playing on, the rabbit could drop out of the line before the sim and HUD are read.
    await fastForwardUntil(page, (w) => w.snapshot().following > 0, { max: 45, pause: true, label: 'a rabbit to follow' });
    const n = await page.evaluate(() => window.__ember!.world.snapshot().following);
    expect(n).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.hud-following')).toContainText(/Following [1-9]/);
    await expect(page.locator('.hud-following .sr-only')).toHaveText(/1 rabbit following|\d+ rabbits following/);
  });

  test('running through a glowing ember drift picks it up automatically, and E drops it, lighting backburn cells', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page);
    // M4.9: pickup is automatic on contact (seed 1, hands-off: the first pickup is drift 2, at 17.65 s of sim time,
    // x ≈ 166, 1.7 s before the first stream would put it out). No key press for the pickup.
    // Checked and steered every sim step (onStep, installed on the title before Play): on CI one rendered frame can
    // carry ~3 s of sim, so polling from Node could miss the stream, or see the fox already holding the next drift
    // (seed 1 picks drift 3 at 25.2 s). E is pressed on the first step with an ember (again every 0.3 s if a column
    // has nothing to burn), and the result is read on the step the backburn is lit.
    const resultP = page.evaluate(
      () =>
        new Promise<{ picked: number; gap: number; carriedAfter: unknown; layers: { state: number; kind: number }[] }>((resolve, reject) => {
          const e = window.__ember!;
          const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE', key: 'e', bubbles: true }));
          let pressT = -1;
          let gap = NaN;
          let picked = 0;
          let had = false;
          e.onStep((w) => {
            // Pickups counted in the sim (the emberPicked cue is only counted when the frame ends).
            if (w.embers.carried && !had) picked++;
            had = !!w.embers.carried;
            if (w.embers.backburns.length > 0) {
              e.onStep(null);
              const col = Math.floor(w.embers.backburns[0]!.x);
              resolve({
                picked,
                gap,
                carriedAfter: w.embers.carried,
                layers: [0, 1, 2].map((l) => ({ state: w.fire.cellState(col, l), kind: w.fire.cellKind(col, l) })),
              });
              return;
            }
            if (w.over || w.time > 40 || (pressT >= 0 && !w.embers.carried)) {
              e.onStep(null);
              reject(new Error(`no backburn (t=${w.time.toFixed(2)}, pressed=${pressT >= 0}, carried=${!!w.embers.carried})`));
              return;
            }
            if (w.embers.carried && (pressT < 0 || w.time - pressT >= 0.3)) {
              // Drop it while well ahead of the fire.
              if (pressT < 0) gap = w.snapshot().fireGap;
              pressT = w.time;
              key('keydown');
              key('keyup');
            }
          });
        }),
    );
    await startRun(page);
    // The tap resolves on the step the backburn is lit (seed 1: about 18 s).
    await fastForwardUntil(page, (w) => w.embers.backburns.length > 0 || w.over !== null || w.time > 40, { max: 45, label: 'the backburn' });
    const burn = await resultP;
    expect(burn.picked, 'picked up once, before any E press').toBe(1);
    expect(await page.evaluate(() => window.__ember!.cues.emberPicked ?? 0), 'the pickup cue fired').toBeGreaterThanOrEqual(1);
    expect(burn.gap, 'fire gap at the drop (m)').toBeGreaterThan(10);
    expect(burn.carriedAfter).toBeNull();
    expect(burn.layers.some((l) => l.state === 1 && l.kind === 1), JSON.stringify(burn.layers)).toBe(true);
    // Draw the backburn and the run so far, for the console check.
    await nextFrames(page, 2);
    watch.expectClean();
  });

  test('heat rises near the fire, ends the run and shows the run-over screen', async ({ page }) => {
    await open(page, TWO_D);
    // Hold Left (brake, then walk back toward the fire) and let go on the first sim step with heat above 0.3.
    // Per step (onStep): polled from Node, one CI frame (~180 steps) could carry the fox from 0.3 straight to death.
    // Installed on the title (the key goes down on the first step, not on the title), so it runs from the first step.
    type Built = { heat0: number; heat: number; over: boolean };
    await page.evaluate(() => {
      (window as unknown as { __built: Promise<Built> }).__built = new Promise<Built>((resolve, reject) => {
        const e = window.__ember!;
        const key = (type: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }));
        let t0 = -1;
        let heat0 = NaN;
        e.onStep((w) => {
          if (t0 < 0) {
            t0 = w.time;
            heat0 = w.fox.heat;
            key('keydown');
            return;
          }
          if (w.fox.heat > 0.3 || w.over) {
            e.onStep(null);
            key('keyup');
            resolve({ heat0, heat: w.fox.heat, over: !!w.over });
          } else if (w.time - t0 > 20) {
            e.onStep(null);
            key('keyup');
            reject(new Error(`no heat after 20 s walking back (heat ${w.fox.heat.toFixed(2)})`));
          }
        });
      });
    });
    await startRun(page);
    await fastForwardUntil(page, (w) => w.fox.heat > 0.3 || w.over !== null || w.time > 25, { max: 30, label: 'heat above 0.3' });
    const built = await page.evaluate(() => (window as unknown as { __built: Promise<Built> }).__built);
    expect(built.heat0, 'no heat at the start of the run').toBe(0);
    expect(built.over, `heat built to ${built.heat.toFixed(2)} before the run ended`).toBe(false);
    await walkIntoFireFast(page);
    expect(await page.evaluate(() => window.__ember!.world.fox.heat)).toBeGreaterThanOrEqual(1);
    await expect(page.locator('#runover-heading')).toHaveText('The heat turned you back');
    await expect(page.getByRole('button', { name: 'Run again', exact: true })).toBeVisible();
  });

  test('banking rabbits behind a backburn completes and saves the matching objectives', async ({ page }) => {
    await open(page, TWO_D);
    await startRun(page, STAY);
    // Seed 1 STAY: the backburn objective completes at about 55 s of sim time.
    await fastForwardUntil(page, (w) => w.snapshot().objectives.backburnRefuge, { max: 120, label: 'the backburn objective' });
    const obj = await page.evaluate(() => window.__ember!.world.snapshot().objectives);
    expect(obj).toMatchObject({ save3InRun: true, backburnRefuge: true });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.progress') ?? '{}').objectives);
    expect(saved, 'objectives are saved the moment they complete').toMatchObject({ save3InRun: true, backburnRefuge: true });

    await walkIntoFireFast(page);
    const done = page.locator('.runover .obj-item[data-done="true"]');
    await expect(done.filter({ hasText: 'Save 3 animals in one run' })).toBeVisible();
    await expect(done.filter({ hasText: 'Save rabbits using a backburn' })).toBeVisible();
    await expect(page.locator('.runover .obj-item[data-new="true"]')).toHaveCount(2);
  });
});

test.describe('M1 touch controls (phone landscape)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a tap on the play area makes the fox jump and shows the touch layout', async ({ page }) => {
    await open(page, TWO_D);
    await closeTitleSheet(page);
    await playPrompt(page).tap();
    await until(page, () => window.__ember!.world.time > 0.5, 30_000, 'the run');
    await expect(page.locator('.touch[data-visible="true"]')).toBeVisible();
    // The jump count from the same snapshot that saw the fox grounded, and the count the tap moved it to.
    const { j0 } = await until(page, () => (window.__ember!.world.fox.grounded ? { j0: window.__ember!.world.fox.jumps } : null), 10_000, 'the fox on the ground');
    await page.touchscreen.tap(420, 170);
    const jumps = await (await page.waitForFunction((j) => window.__ember!.world.fox.jumps > j && window.__ember!.world.fox.jumps, j0, { timeout: 10_000, polling: 50 })).jsonValue();
    expect(jumps, 'one tap is one jump').toBe(j0 + 1);
    await expect(page.getByRole('button', { name: /dash/i })).toBeVisible();
  });
});
