import { expect, test, type Page } from '@playwright/test';
import type { Mesh, ShaderMaterial } from 'three';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ART } from '../src/config';
import { ConsoleWatch, fastForwardUntil, nextFrames, open, startRun, until } from './helpers';

/**
 * M4.94 calm-scene fidelity: the sky gradient is anchored to the projected crest of the farthest drawn
 * ridge, the sun disc sits in the visible band above it, and the frame is fully drawn on every tier.
 * Anchor and sun values are read from `window.__ember.renderer` (the live ThreeRenderer; TS-private fields are
 * plain properties at runtime). The frame check reads the WebGL canvas right after the game's frame: an
 * all-transparent canvas (e.g. a NaN spread by bloom) shows only the page background.
 * High is asked for where the feature is High-only (5 cloud octaves, rim light); Low covers the fallback path.
 * Private reads (all documented here, until the M5 typed diagnostics): `sky.sun`, `sky.anchorU`, `sky.skyU.uCloudX`,
 * `ridges.meshes` (visibility and the `uN` haze uniform), `frame.camX` / `frame.n`, and the inset test wraps
 * `skyAnchor.apply` to see the inset's own sun (the main view re-anchors the shared sky right after the inset draw).
 */

const A = ART.SKY_ANCHOR;
/** Criterion 15 names the 390×844 phone (VIEWPORTS.portrait is 430×860). */
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };

interface R3 {
  sky: {
    sun: { x: number; y: number; z: number; w: number };
    anchorU: { uHorizonY: { value: number }; uCloudOct: { value: number } };
    skyU: { uCloudX: { value: number } };
  };
  ridges: { meshes: Mesh<never, ShaderMaterial>[] };
  frame: { camX: number; n: number };
  setFlags(f: { reducedMotion: boolean; reducedFlash: boolean }): void;
}

interface Anchor {
  hY: number;
  oct: number;
  sun: [number, number, number, number];
  ridges: number;
}

const anchor = (page: Page): Promise<Anchor> =>
  page.evaluate(() => {
    const r = window.__ember!.renderer as R3;
    const s = r.sky.sun;
    return {
      hY: r.sky.anchorU.uHorizonY.value,
      oct: r.sky.anchorU.uCloudOct.value,
      sun: [s.x, s.y, s.z, s.w] as [number, number, number, number],
      ridges: r.ridges.meshes.filter((m) => m.visible).length,
    };
  });

/** Mean alpha and brightness (0..255) of the lower half of the game canvas, sampled right after a frame. */
const lowerHalf = (page: Page): Promise<{ a: number; l: number }> =>
  page.evaluate(
    () =>
      new Promise<{ a: number; l: number }>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const src = document.querySelector('canvas')!;
            const c = document.createElement('canvas');
            c.width = 64;
            c.height = 36;
            const g = c.getContext('2d')!;
            g.drawImage(src, 0, 0, 64, 36);
            const d = g.getImageData(0, 18, 64, 18).data;
            let a = 0;
            let l = 0;
            for (let k = 0; k < d.length; k += 4) {
              a += d[k + 3] ?? 0;
              l += ((d[k] ?? 0) + (d[k + 1] ?? 0) + (d[k + 2] ?? 0)) / 3;
            }
            const n = d.length / 4;
            resolve({ a: a / n, l: l / n });
          }),
        ),
      ),
  );

/**
 * The sun disc's distance from every visible top-HUD plate, in css px minus its radius (> 0 = clear).
 * Plates are the meters, distance chip, pause button, stats column and fire chip.
 */
async function expectSunClearOfHud(page: Page, sun: [number, number, number, number], W: number, H: number): Promise<void> {
  const [x, y, r] = sun;
  const plates = await page.locator('.hud-tl, .hud-tc, .hud-pause, .hud-stats, .hud-fire').evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0).map((b) => ({ l: b.left, t: b.top, r: b.right, b: b.bottom })),
  );
  expect(plates.length, 'the top HUD is on screen').toBeGreaterThan(1);
  const [cx, cy, R] = [x * W, y * H, r * H];
  for (const { l, t, r: rr, b } of plates) {
    const dx = Math.max(l - cx, 0, cx - rr);
    const dy = Math.max(t - cy, 0, cy - b);
    expect(Math.hypot(dx, dy), `sun disc (${cx.toFixed(0)}, ${cy.toFixed(0)}, r ${R.toFixed(0)}) overlaps a HUD plate at ${l},${t}–${rr},${b}`).toBeGreaterThan(R);
  }
}

/** Seed 7, 35 m in: the calm forest ahead of the fox, the fire front still at the left edge. */
async function calmScene(page: Page, quality: 'high' | 'medium' | 'low', reducedMotion = false, pause = true): Promise<void> {
  await open(page, { seed: 7, settings: { quality, reducedMotion } });
  await startRun(page);
  await fastForwardUntil(page, (w) => w.fox.x >= 35, { pause, label: 'fox at x 35' });
  await nextFrames(page, 3);
}

test.describe('M4.94 calm-scene fidelity', () => {
  test('High: the sky band is anchored to the far ridge, the sun sits above it, and the frame is fully drawn', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'high');
    const a = await anchor(page);
    expect(a.hY).toBeGreaterThanOrEqual(A.bandMin);
    expect(a.hY).toBeLessThanOrEqual(A.bandMax);
    const [x, y, r, alpha] = a.sun;
    expect(y - r, 'the disc top is inside the frame').toBeGreaterThan(0);
    expect(y + r * (1 - 2 * A.sunCover), 'the disc sits in the band above the crest').toBeLessThan(a.hY);
    expect(x).toBeGreaterThan(0.5);
    expect(x).toBeLessThan(1);
    expect(alpha, 'the calm sun is visible').toBeGreaterThan(0.3);
    expect(a.oct).toBe(A.cloud.oct.high);
    expect(a.ridges).toBe(ART.TIER.high.ridges);
    await expectSunClearOfHud(page, a.sun, DESKTOP.width, DESKTOP.height);
    const px = await lowerHalf(page);
    expect(px.a, 'the canvas is opaque (no NaN frame)').toBeGreaterThan(250);
    expect(px.l, 'the forest and ground are drawn, not just sky').toBeLessThan(160);
    await test.info().attach('m494-calm-high-wide', { body: await page.screenshot(), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('Medium: the anchored sky uses the 4-octave cloud path, the sun shows above the crest, and the frame is fully drawn', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'medium');
    const a = await anchor(page);
    expect(a.oct).toBe(A.cloud.oct.medium);
    expect(a.ridges).toBe(ART.TIER.medium.ridges);
    expect(a.hY).toBeGreaterThanOrEqual(A.bandMin);
    expect(a.hY).toBeLessThanOrEqual(A.bandMax);
    expect(a.sun[3], 'the calm sun is visible').toBeGreaterThan(0.3);
    expect(a.sun[1] + a.sun[2] * (1 - 2 * A.sunCover)).toBeLessThan(a.hY);
    expect((await lowerHalf(page)).a, 'the canvas is opaque (no NaN frame)').toBeGreaterThan(250);
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('reduced motion: the clouds hold still while the run plays on, and drift again with it off', async ({ page }) => {
    // Unpaused, so the renderer clock runs: a paused frame freezes the drift with or without reduced motion.
    // uCloudX = camX × 0.0005 + drift (mod 64); the camera's parallax share is taken out to leave the drift.
    await calmScene(page, 'low', true, false);
    const drift = (): Promise<number> =>
      page.evaluate(() => {
        const r = window.__ember!.renderer as R3;
        return (((r.sky.skyU.uCloudX.value - r.frame.camX * 0.0005) % 64) + 64) % 64;
      });
    // Drift lives on a 64-unit circle: a value at 0 can read back as 63.999… after float error, so compare circularly.
    const gap = (x: number, y: number): number => {
      const d = Math.abs(x - y) % 64;
      return Math.min(d, 64 - d);
    };
    const t0 = await page.evaluate(() => window.__ember!.world.time);
    const a = await drift();
    await nextFrames(page, 6);
    expect(await page.evaluate(() => window.__ember!.world.time), 'the run played on').toBeGreaterThan(t0);
    expect(gap(await drift(), a), 'no cloud drift under reduced motion').toBeLessThan(5e-7);
    // Control: the same run with the flag off drifts, so the check above can fail.
    await page.evaluate(() => (window.__ember!.renderer as R3).setFlags({ reducedMotion: false, reducedFlash: false }));
    await nextFrames(page, 2);
    const b = await drift();
    await nextFrames(page, 6);
    expect(gap(await drift(), b), 'clouds drift with reduced motion off').toBeGreaterThan(1e-4);
  });
});

test.describe.serial('M4.94 calm scene on Low, desktop then phone portrait (seed 7, one run)', () => {
  let page: Page;
  let watch: ConsoleWatch;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    const use = test.info().project.use;
    page = await browser.newPage({ baseURL: use.baseURL, viewport: DESKTOP, deviceScaleFactor: use.deviceScaleFactor });
    watch = new ConsoleWatch(page);
    await calmScene(page, 'low');
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('Low: the anchored sky uses the 3-octave cloud path, three ridges draw, and the frame is fully drawn with no errors', async () => {
    const a = await anchor(page);
    expect(a.oct).toBe(A.cloud.oct.low);
    expect(a.ridges).toBe(ART.TIER.low.ridges);
    expect(a.hY).toBeGreaterThanOrEqual(A.bandMin);
    expect(a.hY).toBeLessThanOrEqual(A.bandMax);
    expect(a.sun[3], 'the calm sun is visible').toBeGreaterThan(0.3);
    expect(a.sun[1] + a.sun[2] * (1 - 2 * A.sunCover)).toBeLessThan(a.hY);
    await expectSunClearOfHud(page, a.sun, DESKTOP.width, DESKTOP.height);
    expect((await lowerHalf(page)).a, 'the canvas is opaque (no NaN frame)').toBeGreaterThan(250);
    await test.info().attach('m494-calm-low-wide', { body: await page.screenshot(), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('portrait phone 390×844: the sun moves left, shows above the crest inside the frame, clear of every HUD plate', async () => {
    await page.setViewportSize(PHONE);
    await nextFrames(page, 3);
    const a = await anchor(page);
    const [x, y, r, alpha] = a.sun;
    const { width: W, height: H } = PHONE;
    expect(x).toBeCloseTo(A.sunX[1], 5);
    expect(alpha, 'the calm sun is visible on the phone').toBeGreaterThan(0.3);
    expect(y - r, 'the disc top is inside the frame').toBeGreaterThan(0);
    expect(x + (r * H) / W).toBeLessThan(1);
    expect(y + r * (1 - 2 * A.sunCover), 'the disc sits in the band above the crest').toBeLessThan(a.hY);
    await expectSunClearOfHud(page, a.sun, W, H);
    await test.info().attach('m494-calm-low-portrait', { body: await page.screenshot(), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });
});

/** M1.5's inset fixture: seed 16, shelter in refuge 1 with no backburn and run on, so the refuge goes off screen. */
const DROP_AND_GO: AutopilotPlan = { refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 0.3 };

test.describe('M4.94 fire-state sanity', () => {
  test('refuge inset: the inset sky is anchored and shows no sun disc, and the frame draws with no errors', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 16, settings: { quality: 'low' } });
    await startRun(page, DROP_AND_GO);
    await fastForwardUntil(page, (w) => w.refuges.get(1)?.state === 'sheltering', { label: 'refuge 1 sheltering' });
    // Record each inset anchoring (the main view re-anchors the shared sky straight after the inset draws).
    await page.evaluate(() => {
      type Sky = { sun: { w: number }; anchorU: { uHorizonY: { value: number } } };
      const r = window.__ember!.renderer as { skyAnchor: { apply: (sky: Sky, ...rest: unknown[]) => void } };
      const log: { w: number; hY: number }[] = [];
      (window as unknown as { __m494Inset: typeof log }).__m494Inset = log;
      const sa = r.skyAnchor;
      const apply = sa.apply.bind(sa);
      sa.apply = (sky: Sky, ...rest: unknown[]): void => {
        apply(sky, ...rest);
        if (rest[8] === true) log.push({ w: sky.sun.w, hY: sky.anchorU.uHorizonY.value });
      };
    });
    await until(page, () => window.__ember!.info()!.inset >= 0, 60_000, 'the inset to show');
    await nextFrames(page, 3);
    await test.info().attach('m494-inset-low', { body: await page.screenshot(), contentType: 'image/png' });
    const log = await page.evaluate(() => (window as unknown as { __m494Inset: { w: number; hY: number }[] }).__m494Inset);
    expect(log.length, 'the inset was drawn').toBeGreaterThan(0);
    for (const s of log) {
      expect(s.w, 'no sun disc in the inset').toBe(0);
      expect(s.hY).toBeGreaterThanOrEqual(A.bandMin);
      expect(s.hY).toBeLessThanOrEqual(A.bandMax);
    }
    expect((await lowerHalf(page)).a, 'the canvas is opaque (no NaN frame)').toBeGreaterThan(250);
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('fire near: ridges take the unchanged fire haze path, the sun dims to its fire value, and the frame draws with no errors', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 7, settings: { quality: 'low' } });
    await startRun(page);
    // A per-step controller (onStep, not rAF: one CI frame can carry seconds of sim) holds the fox 8–12 m ahead
    // of the front, so the drawn frames are at fire nearness ≥ 0.5, where the M4.94 haze weight equals n (decision 13).
    await page.evaluate(() => {
      const e = window.__ember!;
      e.autopilot(null);
      const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
      let held: string | null = null;
      const hold = (code: string | null): void => {
        if (held === code) return;
        if (held) send('keyup', held);
        if (code) send('keydown', code);
        held = code;
      };
      e.onStep((w) => {
        if (w.over) {
          hold(null);
          e.onStep(null);
          return;
        }
        const gap = w.fox.x - w.fire.frontX;
        hold(!Number.isFinite(gap) || gap > 12 ? 'ArrowLeft' : gap < 8 ? 'ArrowRight' : null);
      });
    });
    await until(page, () => window.__ember!.renderer && (window.__ember!.renderer as { frame: { n: number } }).frame.n >= 0.55, 60_000, 'fire nearness ≥ 0.55');
    await nextFrames(page, 2);
    const s = await page.evaluate(() => {
      const r = window.__ember!.renderer as R3;
      const drawn = r.ridges.meshes.filter((m) => m.visible);
      return { n: r.frame.n, uN: drawn.map((m) => m.material.uniforms.uN!.value as number), sunW: r.sky.sun.w, over: !!window.__ember!.world.over };
    });
    await page.evaluate(() => window.__ember!.onStep(null));
    expect(s.over, 'the fox is still running').toBe(false);
    expect(s.n, 'fixture: the drawn frame is a fire-near frame').toBeGreaterThanOrEqual(A.hazeN[1]);
    for (const u of s.uN) expect(u, 'ridge haze follows the pre-M4.94 fire path (factor n)').toBeCloseTo(s.n, 6);
    expect(s.sunW, 'the disc fades under the fire deck as before').toBeLessThanOrEqual(ART.SKY.sunDiscA[1] + 1e-6);
    expect((await lowerHalf(page)).a, 'the canvas is opaque (no NaN frame)').toBeGreaterThan(250);
    await test.info().attach('m494-fire-near-low', { body: await page.screenshot(), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });
});
