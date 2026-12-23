import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { ConsoleWatch, STAY, fastForward, fastForwardUntil, nextFrames, open, startRun, until } from './helpers';

/**
 * M3.7 Visual fidelity II: browser-observable outcomes of the light/grade pass (grade.ts, post.ts,
 * shadows.ts) and world detail (props.ts, smoke roll). Everything is read from the live renderer
 * through `window.__ember.renderer` (untyped by design, E2E only); no behaviour is changed.
 */

/** One frame of M3.7 state, read in the page from the Three renderer internals. */
interface M37Row {
  /** rAF frame timestamp (s): the same clock the game loop derives its frame dt from. */
  wall: number;
  /** Sim time (s). */
  t: number;
  over: boolean;
  gap: number;
  tier: string;
  /** Smoothed fire nearness the grade is driven by. */
  n: number;
  postOn: boolean;
  gradeIsFinal: boolean;
  gradeMat: string;
  lutOn: number;
  lutSizes: number[];
  uG: number;
  uVigA: number;
  overlayVigA: number;
  raysOn: boolean;
  uRaysOn: number;
  rayW: number;
  src: [number, number];
  sunSrc: [number, number];
  castShadow: boolean;
  shadowMap: number;
  blobs: number;
  blobsVisible: boolean;
  props: number;
  propsInScene: boolean;
  propsCastShadow: boolean;
  /** Instance centre z of every drawn prop. */
  propZ: number[];
  smokeFrozen: number;
  pixelRatio: number;
}

declare global {
  interface Window {
    __m37probe?: () => M37Row;
    __m37rows?: M37Row[];
  }
}

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
/** Spec mirrors (M3.7 decisions A#2, A#3): g = smoothstep(0.1, 0.9, n), α = 0.10 + 0.30·smoothstep(0.2, 1, n). */
const gradeBlend = (n: number): number => smoothstep(0.1, 0.9, n);
const vignetteAlpha = (n: number): number => 0.1 + 0.3 * smoothstep(0.2, 1, n);
/** decisions B#1: props never enter the run band z ∈ [−1.5, 3.0]. */
const RUN_BAND: [number, number] = [-1.5, 3.0];

/** Install `window.__m37probe` and, if `record`, a per-frame recorder into `window.__m37rows`. */
async function installProbe(page: Page, record = false): Promise<void> {
  await page.evaluate((rec) => {
    type U<T> = { value: T };
    interface R3 {
      tier: string;
      n: number;
      dpr: number;
      gl: { getPixelRatio(): number };
      scene: { getObjectByName(n: string): unknown };
      post: {
        enabled: boolean;
        composer: { passes: unknown[] };
        grade: {
          renderToScreen: boolean;
          material: { name: string };
          uniforms: {
            uLutOn: U<number>;
            uG: U<number>;
            uVigA: U<number>;
            uRaysOn: U<number>;
            uLutA: U<{ image: { width: number; height: number; depth: number } }>;
            uLutB: U<{ image: { width: number; height: number; depth: number } }>;
          };
        };
        rays: { enabled: boolean; weight: number; src: { x: number; y: number } };
      };
      sky: { sun: { x: number; y: number }; overlayU: { uVignetteA: U<number> } };
      sun: { castShadow: boolean; shadow: { mapSize: { x: number } } };
      treeBlobs: { mesh: { count: number; visible: boolean } };
      props: { mesh: { count: number; castShadow: boolean; instanceMatrix: { array: ArrayLike<number> } } };
      smoke: { fx: { uFrozen: U<number> } };
    }
    const probe = (): M37Row => {
      const e = window.__ember!;
      const r = e.renderer as R3;
      const g = r.post.grade;
      const u = g.uniforms;
      const pm = r.props.mesh;
      const propZ: number[] = [];
      for (let i = 0; i < pm.count; i++) propZ.push(pm.instanceMatrix.array[i * 16 + 14]!);
      const lut = (t: { image: { width: number; height: number; depth: number } }): number[] => [t.image.width, t.image.height, t.image.depth];
      const passes = r.post.composer.passes;
      return {
        wall: performance.now() / 1000,
        t: e.world.time,
        over: !!e.world.over,
        gap: e.world.snapshot().fireGap,
        tier: r.tier,
        n: r.n,
        postOn: r.post.enabled,
        gradeIsFinal: passes[passes.length - 1] === g && g.renderToScreen,
        gradeMat: g.material.name,
        lutOn: u.uLutOn.value,
        lutSizes: [...lut(u.uLutA.value), ...lut(u.uLutB.value)],
        uG: u.uG.value,
        uVigA: u.uVigA.value,
        overlayVigA: r.sky.overlayU.uVignetteA.value,
        raysOn: r.post.rays.enabled,
        uRaysOn: u.uRaysOn.value,
        rayW: r.post.rays.weight,
        src: [r.post.rays.src.x, r.post.rays.src.y],
        sunSrc: [r.sky.sun.x, 1 - r.sky.sun.y],
        castShadow: r.sun.castShadow,
        shadowMap: r.sun.shadow.mapSize.x,
        blobs: r.treeBlobs.mesh.count,
        blobsVisible: r.treeBlobs.mesh.visible,
        props: pm.count,
        propsInScene: r.scene.getObjectByName('props') === pm,
        propsCastShadow: pm.castShadow,
        propZ,
        smokeFrozen: r.smoke.fx.uFrozen.value,
        pixelRatio: r.gl.getPixelRatio(),
      };
    };
    window.__m37probe = probe;
    if (!rec) return;
    const rows: M37Row[] = [];
    window.__m37rows = rows;
    const loop = (ts: number): void => {
      const row = probe();
      row.wall = ts / 1000;
      row.propZ = [];
      rows.push(row);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }, record);
}

const probe = (page: Page): Promise<M37Row> => page.evaluate(() => window.__m37probe!());
const rows = (page: Page): Promise<M37Row[]> => page.evaluate(() => window.__m37rows ?? []);
async function attachShot(page: Page, info: TestInfo, name: string): Promise<void> {
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

/** Shelter in the first stream (seed 1, refuge 0, no backburn) and stay in the water. */
const SHELTER_BY_FIRE: AutopilotPlan = { refuge: 0, backburnOffset: null, mode: 'stay', holdS: 1e6 };
/** Sim time to fast-forward to before drawing: in the water (~16 s), before the fire reaches the bank (~21 s). */
const BEFORE_FIRE_S = 18;

/**
 * Get the fox right up to the fire and keep it there: the run was started with SHELTER_BY_FIRE, so the fox
 * shelters in the first stream and stays in the water (the autopilot holds mid-stream; soaked, the fox takes no
 * heat) while the fire burns up to the bank and out. Nearness then stays high: with nothing burning it is measured
 * from where the front stopped. Headless (seed 1): in the water at 16 s, the fire burns at the bank with raw
 * n > 0.9 for ~7 s from ~21 s, then n holds at 0.94. Fast-forwards to BEFORE_FIRE_S (nothing near the fire is
 * drawn before then), then draws until the fire is out and a drawn frame shows smoothed n > 0.9 and grade > 0.5
 * (the grade eases per drawn frame and slews under reduced flash), or until `limitS` of sim time; the assertions
 * then report. Why not hover in front of the fire: within the ~5 m where n > 0.9 the front surges at the fox's top
 * speed and the heat takes it in seconds, before the look has caught up at CI's 0.3–1 fps.
 * Needs the per-frame recorder (`installProbe(page, true)`).
 */
async function shelterBesideFire(page: Page, limitS = 150): Promise<void> {
  await fastForwardUntil(page, (w, s) => w.time >= s, { args: BEFORE_FIRE_S, label: `${BEFORE_FIRE_S} s of sim` });
  const t0 = await page.evaluate(() => window.__ember!.world.time);
  await page.waitForFunction(
    ([start, lim]: [number, number]) => {
      const w = window.__ember!.world;
      const all = window.__m37rows ?? [];
      const last = all[all.length - 1];
      const settled = !!last && !last.over && last.n > 0.9 && last.uG > 0.5 && w.fire.burningCount === 0;
      return w.over || w.time - start > lim || settled;
    },
    [t0, limitS] as [number, number],
    { timeout: 150_000, polling: 100 },
  );
}

/**
 * End the run the honest way, like `walkIntoFire` in helpers.ts (same per-step steering toward the fire front,
 * hopping out of water), but fast-forwards the walk until the fox is within 15 m of a burning front or starts to
 * heat up, then draws the last stretch until the heat takes it.
 */
async function walkIntoFireFast(page: Page, limitS = 90): Promise<void> {
  await page.evaluate((lim) => {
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
      if (w.over || w.time - t0 > lim) {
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
  }, limitS);
  const r = await page.evaluate(
    (lim) =>
      window.__ember!.advance(lim, {
        until: (w) => w.fox.heat > 0.2 || (w.fire.burningCount > 0 && Math.abs(w.fox.x - w.fire.frontX) < 15),
      }),
    limitS,
  );
  expect(['until', 'over'], `fast-forward toward the fire stopped: ${JSON.stringify(r)}`).toContain(r.reason);
  await until(page, () => !!window.__ember!.world.over, limitS * 1000, 'run over from heat');
}

function expectPropsOutOfRunBand(r: M37Row): void {
  expect(r.props, 'props are drawn').toBeGreaterThan(0);
  const inBand = r.propZ.filter((z) => z >= RUN_BAND[0] && z <= RUN_BAND[1]);
  expect(inBand, 'no prop centre sits in the run band').toEqual([]);
}

test.describe('M3.7 grade, god rays and shadows per quality tier', () => {
  test('on High the frame ends in the LUT grade pass with two 32³ LUTs, god rays, a 1024² sun shadow map and no tree blobs', async ({ page }, info) => {
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high' } });
    await installProbe(page, true);
    await startRun(page);
    await fastForward(page, 6);
    await nextFrames(page, 2);
    const r = await probe(page);
    await attachShot(page, info, 'm37-high-run.png');

    expect(r.tier).toBe('high');
    expect(r.postOn, 'the composer runs').toBe(true);
    expect(r.gradeIsFinal, 'GradePass is the last, on-screen pass').toBe(true);
    expect(r.gradeMat).toBe('ErGrade');
    expect(r.lutOn).toBe(1);
    expect(r.lutSizes).toEqual([32, 32, 32, 32, 32, 32]);
    expect(r.castShadow, 'the sun casts a shadow map').toBe(true);
    expect(r.shadowMap).toBe(1024);
    expect(r.blobs, 'no Medium tree blobs on High').toBe(0);
    expect(r.overlayVigA, 'the vignette moved into the grade pass').toBeLessThan(0.02);
    expect(r.uVigA).toBeGreaterThanOrEqual(0.1 - 1e-6);
    const play = (await rows(page)).filter((x) => !x.over && x.wall > 0);
    expect(play.some((x) => x.raysOn && x.uRaysOn === 1 && x.rayW > 0), 'god rays drew on some frame').toBe(true);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('on Medium the LUT grade runs without god rays or a shadow map, and up to 48 blob shadows sit under near trees', async ({ page }, info) => {
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'medium' } });
    await installProbe(page, true);
    await startRun(page);
    await fastForward(page, 6);
    await nextFrames(page, 2);
    const r = await probe(page);
    await attachShot(page, info, 'm37-medium-run.png');

    expect(r.tier).toBe('medium');
    expect(r.postOn).toBe(true);
    expect(r.gradeIsFinal).toBe(true);
    expect(r.lutOn).toBe(1);
    expect(r.castShadow, 'no shadow map on Medium').toBe(false);
    const all = await rows(page);
    expect(all.some((x) => x.raysOn || x.uRaysOn !== 0), 'god rays never draw on Medium').toBe(false);
    const blobMax = Math.max(...all.map((x) => x.blobs));
    expect(blobMax, 'tree blob shadows are drawn').toBeGreaterThan(0);
    expect(blobMax).toBeLessThanOrEqual(48);
    expect(all.every((x) => x.blobsVisible === x.blobs > 0)).toBe(true);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('on Low there is no composer or LUT, the overlay draws the vignette, and there are no rays, shadow map or tree blobs', async ({ page }, info) => {
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'low' } });
    await installProbe(page, true);
    await startRun(page);
    await fastForward(page, 6);
    await nextFrames(page, 2);
    const r = await probe(page);
    await attachShot(page, info, 'm37-low-run.png');

    expect(r.tier).toBe('low');
    expect(r.postOn, 'Low renders straight to the canvas').toBe(false);
    expect(r.lutOn).toBe(0);
    expect(r.castShadow).toBe(false);
    const all = (await rows(page)).filter((x) => !x.over);
    expect(all.some((x) => x.raysOn || x.uRaysOn !== 0)).toBe(false);
    expect(Math.max(...all.map((x) => x.blobs))).toBe(0);
    // Without the grade pass the sky overlay carries the vignette (≥ α(n); a near-miss can add to it).
    for (const x of all) expect(x.overlayVigA).toBeGreaterThanOrEqual(vignetteAlpha(x.n) - 0.01);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('High caps the pixel ratio at 1.25 on a 2× desktop screen instead of its usual 1.5', async ({ browser }, info) => {
    const ctx = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const watch = new ConsoleWatch(page);
    try {
      await open(page, { settings: { quality: 'high' } });
      await installProbe(page);
      const r = await probe(page);
      expect(r.tier).toBe('high');
      expect(r.pixelRatio).toBe(1.25);
      const [cw, css] = await page.locator('canvas').evaluate((c: HTMLCanvasElement) => [c.width, c.clientWidth]);
      expect(Math.abs(cw! - css! * 1.25), `backing store ${cw} for ${css} CSS px`).toBeLessThanOrEqual(1);
      watch.expectClean();
    } finally {
      await ctx.close();
    }
  });
});

test.describe('M3.7 grade blends calm → fire', () => {
  test('as the fox walks into the fire the grade tracks smoothstep(0.1, 0.9, n), the vignette darkens and the god-ray source moves to the fire', async ({ page }, info) => {
    // Drawn from just before the fire reaches the bank until it is out, then the last of the walk into it.
    test.setTimeout(240_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high' } });
    await installProbe(page, true);
    const title = await probe(page);
    expect(title.n, 'the title is calm').toBe(0);
    expect(title.uG, 'calm LUT on the title').toBe(0);
    expect(title.uVigA).toBeCloseTo(0.1, 5);
    await attachShot(page, info, 'm37-grade-calm.png');
    await startRun(page, SHELTER_BY_FIRE);
    await shelterBesideFire(page);
    await walkIntoFireFast(page);
    await attachShot(page, info, 'm37-grade-fire.png');
    const play = (await rows(page)).filter((x) => !x.over);
    expect(Math.max(...play.map((x) => x.n)), 'the fox got right up to the fire').toBeGreaterThan(0.85);

    for (const x of play) {
      expect(x.uG).toBeCloseTo(gradeBlend(x.n), 3);
      expect(x.uVigA).toBeCloseTo(vignetteAlpha(x.n), 3);
    }
    const near = play.filter((x) => x.n > 0.9);
    expect(near.length).toBeGreaterThan(0);
    expect(Math.max(...near.map((x) => x.uG)), 'fire LUT dominates near the fire').toBeGreaterThan(0.95);
    expect(Math.max(...near.map((x) => x.uVigA))).toBeGreaterThan(0.35);
    // Away from the fire the rays come from the sun; near it (n ≥ 0.85) they come from the projected front.
    for (const x of play.filter((y) => y.raysOn && y.n < 0.6)) {
      expect(x.src[0]).toBeCloseTo(x.sunSrc[0], 5);
      expect(x.src[1]).toBeCloseTo(x.sunSrc[1], 5);
    }
    const moved = play.filter((x) => x.raysOn && x.n > 0.85).map((x) => Math.hypot(x.src[0] - x.sunSrc[0], x.src[1] - x.sunSrc[1]));
    expect(moved.length, 'rays drew near the fire').toBeGreaterThan(0);
    expect(Math.max(...moved), 'the ray source left the sun for the fire front').toBeGreaterThan(0.05);
    for (const x of play.filter((y) => y.raysOn)) {
      expect(x.src[0]).toBeGreaterThanOrEqual(0.1 - 1e-6);
      expect(x.src[0]).toBeLessThanOrEqual(0.9 + 1e-6);
    }
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('under reduced flash the grade changes by at most 0.5 per second and god-ray weight is halved', async ({ page }) => {
    // Drawn from just before the fire reaches the bank until it is out, then the last of the walk into it.
    test.setTimeout(240_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high', reducedFlash: true } });
    await installProbe(page, true);
    await startRun(page, SHELTER_BY_FIRE);
    await shelterBesideFire(page);
    await walkIntoFireFast(page);
    const play = (await rows(page)).filter((x) => !x.over);
    expect(Math.max(...play.map((x) => x.n))).toBeGreaterThan(0.85);
    expect(Math.max(...play.map((x) => x.uG)), 'the grade still reaches the fire look').toBeGreaterThan(0.4);
    // The loop steps the grade by ≤ 0.5·dt with dt = min(0.25 s, rAF delta), and rows carry the same rAF timestamp.
    const live = play.filter((x) => x.t > 0);
    for (let i = 1; i < live.length; i++) {
      const a = live[i - 1]!;
      const b = live[i]!;
      const dt = b.wall - a.wall;
      if (dt <= 0) continue;
      expect(Math.abs(b.uG - a.uG), `grade slew between rows ${i - 1} and ${i}`).toBeLessThanOrEqual(0.5 * dt + 1e-4);
    }
    const lit = play.filter((x) => x.raysOn);
    expect(lit.length, 'rays still draw (softer)').toBeGreaterThan(0);
    // Full weight is 0.35·(0.2 + 0.8·smoke) ≤ 0.35; reduced flash halves it.
    for (const x of lit) expect(x.rayW).toBeLessThanOrEqual(0.175 + 1e-6);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('under reduced motion the god-ray source stays on the sun near the fire and the smoke roll is frozen', async ({ page }) => {
    // Drawn from just before the fire reaches the bank until it is out, then the last of the walk into it.
    test.setTimeout(240_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high', reducedMotion: true } });
    await installProbe(page, true);
    await startRun(page, SHELTER_BY_FIRE);
    await shelterBesideFire(page);
    await walkIntoFireFast(page);
    const play = (await rows(page)).filter((x) => !x.over);
    expect(Math.max(...play.map((x) => x.n))).toBeGreaterThan(0.85);
    const lit = play.filter((x) => x.raysOn);
    expect(lit.filter((x) => x.n > 0.85).length, 'rays drew near the fire').toBeGreaterThan(0);
    for (const x of lit) {
      expect(x.src[0]).toBeCloseTo(x.sunSrc[0], 5);
      expect(x.src[1]).toBeCloseTo(x.sunSrc[1], 5);
    }
    expect(play.filter((x) => x.t > 0.5).every((x) => x.smokeFrozen === 1), 'smoke roll frozen').toBe(true);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });
});

test.describe('M3.7 world detail and scene health', () => {
  test('props are one shadow-casting instanced mesh in the scene, thinner on lower tiers, and never in the run band', async ({ page }, info) => {
    // One load at Low, paused early in the run, then Medium and High picked from the pause menu's Settings: the
    // renderer switches tier live and rebuilds the props every drawn frame, so each tier is probed on the same paused
    // frame (same camera, same chunks). Low first so the menu clicks run on cheap frames until the last switch.
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'low' } });
    await installProbe(page);
    await startRun(page);
    // Fast-forward to step 120 (2 s) and pause exactly there.
    await fastForward(page, 2, { pause: true });
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    const at = await page.evaluate(() => window.__ember!.world.steps);
    info.annotations.push({ type: 'paused-at-step', description: String(at) });
    const counts: Record<string, number> = {};
    for (const quality of ['low', 'medium', 'high'] as const) {
      if (quality !== 'low') {
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await page.getByRole('radio', { name: quality === 'medium' ? 'Medium' : 'High', exact: true }).check();
        await page.getByRole('button', { name: 'Back', exact: true }).click();
      }
      await nextFrames(page, 1);
      const r = await probe(page);
      expect(r.tier, 'the renderer is on the picked tier').toBe(quality);
      expect(await page.evaluate(() => window.__ember!.world.steps), 'still paused on the same step').toBe(at);
      expect(r.propsInScene, `${quality}: the mesh named "props" is in the scene`).toBe(true);
      expect(r.propsCastShadow, `${quality}: props cast shadows`).toBe(true);
      expectPropsOutOfRunBand(r);
      counts[quality] = r.props;
    }
    expect(counts.high!, JSON.stringify(counts)).toBeGreaterThan(counts.low!);
    expect(counts.medium!, JSON.stringify(counts)).toBeGreaterThan(counts.low!);
    watch.expectClean();
  });

  test('a stay run renders calm, fire-approaching and firebreak scenes on High with no console or WebGL errors, graded by nearness', async ({ page }, info) => {
    // Fast-forwarded to each scene, then two drawn frames there (camera and nearness catch up) before probing.
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: 'high' } });
    await installProbe(page, true);
    await startRun(page, STAY);

    await fastForwardUntil(page, (w) => w.snapshot().fireGap > 50 && w.time > 3, { label: 'calm forest' });
    await nextFrames(page, 2);
    const calm = await probe(page);
    expect(calm.uG).toBeCloseTo(gradeBlend(calm.n), 3);
    expectPropsOutOfRunBand(calm);
    await attachShot(page, info, 'm37-stay-calm.png');

    await fastForwardUntil(page, (w) => w.snapshot().fireGap < 45, { label: 'fire approaching' });
    await nextFrames(page, 2);
    await attachShot(page, info, 'm37-stay-approach.png');

    // The firebreak cue is counted per frame (a fast-forward chunk), so this stops within one chunk of it.
    await fastForwardUntil(page, () => (window.__ember!.cues.firebreak ?? 0) >= 1, { label: 'firebreak' });
    await nextFrames(page, 2);
    const fb = await probe(page);
    expect(fb.gradeIsFinal).toBe(true);
    expect(fb.uG).toBeCloseTo(gradeBlend(fb.n), 3);
    await attachShot(page, info, 'm37-stay-firebreak.png');

    const play = await rows(page);
    expect(Math.max(...play.map((x) => x.n)), 'nearness rose as the fire closed in').toBeGreaterThan(Math.max(0.01, calm.n));
    for (const x of play) expect(x.uG).toBeCloseTo(gradeBlend(x.n), 3);
    const i = await page.evaluate(() => window.__ember!.info()!);
    expect(i.kind).toBe('3d');
    expect(i.drawCalls).toBeGreaterThan(0);
    expect(watch.glErrors()).toEqual([]);
    watch.expectClean();
  });

  test('the 2D renderer (?renderer=2d) still plays with no console errors and no Three grade', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await open(page, { query: 'renderer=2d' });
    expect(await page.evaluate(() => window.__ember!.info()?.kind)).toBe('2d');
    await startRun(page);
    const x0 = await page.evaluate(() => window.__ember!.world.fox.x);
    // 3 more sim seconds; hands-off the fox runs ~8.4 m/s on seed 1. Then draw on in 2D.
    await fastForward(page, 3);
    await nextFrames(page, 2);
    expect(await page.evaluate(() => window.__ember!.world.fox.x)).toBeGreaterThan(x0 + 10);
    expect(requested.some((u) => /\/src\/render\/three\/(grade|post|props|shadows)\.ts/.test(u)), 'no M3.7 Three modules load in 2D').toBe(false);
    watch.expectClean();
  });
});
