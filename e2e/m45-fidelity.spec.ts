import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import { BENIGN_GL, diag3, fastForwardUntil, GL_ERROR } from './helpers';
// Type-only: brings in the `window.__ember` global declaration.
export type { EmberDebugHook } from '../src/game/debugHook';

/**
 * M4.5 Fidelity pass, browser-observable outcomes (docs/milestones/m4.5/README.md, decisions.md).
 *
 * Each test is independent and drives the shortest state it needs through `window.__ember` (seed 1):
 * - title (calm) scene: no run at all;
 * - fire-lit scene: the fox walks back into the fire (the wildfire starts behind it), seconds, no refuge logic;
 * - stream / refuge: the proven seed-1 "stay" autopilot, one shared run for the stream, toast and marker checks.
 * Sim stretches with nothing drawn under test are fast-forwarded (`fastForwardUntil`); drawn output is then
 * checked over real frames. Low quality: nothing here is High-only (the contour, actor and halo materials and
 * the understorey are built on every tier), and a Low frame is ~3× cheaper on CI. Pure title and HUD DOM
 * checks use the 2D view, which has the same Solid UI.
 * "The asset is in the scene" checks (docs/README.md, Definition of done (tests)) read the typed
 * `window.__ember.diagnostics()` snapshot (M5): `actors.layers` (lit, contour, legacy halo per family),
 * `actors.drawn`, `layers` (ground, water, shrubs, tufts) and `detail.groundSurface`; everything else is DOM or sim
 * state.
 */

/** Title and HUD DOM checks: the Solid UI is the same over the 2D view, which draws ~3× faster on CI. */
const TWO_D = 'renderer=2d';
const STAY: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 };
const SETTINGS = { v: 1, reducedMotion: false, reducedFlash: false, quality: 'low', view: '3d', sound: true, vibration: false };

class Console {
  readonly errors: string[] = [];
  readonly gl: string[] = [];
  constructor(page: Page) {
    page.on('console', (m: ConsoleMessage) => {
      const text = m.text();
      if (BENIGN_GL.test(text)) return;
      if (m.type() === 'error') this.errors.push(`[console] ${text}`);
      if ((m.type() === 'error' || m.type() === 'warning') && GL_ERROR.test(text)) this.gl.push(text);
    });
    page.on('pageerror', (e) => this.errors.push(`[pageerror] ${e.message}`));
  }
  expectClean(): void {
    expect(this.errors, 'no console errors or uncaught exceptions').toEqual([]);
    expect(this.gl, 'no WebGL or shader errors').toEqual([]);
  }
}

async function openGame(page: Page, { query = '', settings = {} }: { query?: string; settings?: Record<string, unknown> } = {}): Promise<void> {
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem('__e2e_seeded')) {
      sessionStorage.setItem('__e2e_seeded', '1');
      localStorage.setItem('emberrun.settings', JSON.stringify(s));
    }
  }, { ...SETTINGS, ...settings });
  await page.goto(`/?seed=1&debug=1&catchup=1${query ? `&${query}` : ''}`);
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
  // At least one frame drawn by the renderer.
  await page.waitForFunction(() => (window.__ember?.info()?.drawCalls ?? 1) > 0, null, { timeout: 15_000 });
}

/** Start a run with a real click on the title prompt; a first launch opens How to play, which hides the prompt. */
async function startRun(page: Page, plan: AutopilotPlan | null = null): Promise<void> {
  if (plan) await page.evaluate((p) => window.__ember!.autopilot(p), plan);
  const howto = page.locator('#title-howto');
  // A one-shot read is safe: the title opens How to play on mount (first launch only) and only player input closes
  // it, so it cannot change between this read and the Escape.
  if (await howto.isVisible()) {
    await page.keyboard.press('Escape');
    await expect(howto).toBeHidden();
  }
  await page.locator('.title-col > .title-prompt').click();
  await until(page, () => (window.__ember?.world.time ?? 0) > 0, 20_000, 'the run to start');
}

/** Poll an in-page predicate until truthy: sim time runs in real time, so wait on state, never on sleeps. */
async function until<T>(page: Page, fn: () => T, timeout: number, label: string): Promise<NonNullable<T>> {
  const h = await page.waitForFunction(fn, null, { timeout, polling: 50 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${label}: ${e.message.split('\n')[0]}`);
  });
  return (await h.jsonValue()) as NonNullable<T>;
}

/**
 * Walk the fox back toward the wildfire (which starts behind it) until it is within `gap` m, then let go.
 * Fast-forwarded and checked every sim step, so the fox stops exactly there; at most 60 s of sim time.
 */
async function approachFire(page: Page, gap = 10): Promise<void> {
  const key = (type: string): Promise<boolean> =>
    page.evaluate((t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true })), type);
  await key('keydown');
  try {
    await fastForwardUntil(page, (w, g) => w.snapshot().fireGap < g, { max: 60, args: gap, label: `the fire within ${gap} m` });
  } finally {
    await key('keyup');
  }
}

/** Resolve after `n` more frames have been drawn (rendered checks; CI draws ~0.3–3 fps). */
const nextFrames = (page: Page, n = 2): Promise<void> =>
  page.evaluate(
    (k) =>
      new Promise<void>((resolve) => {
        let left = k;
        const f = (): void => {
          if (--left <= 0) resolve();
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
    n,
  );
/** `until` with one serialisable argument for the predicate. */
async function untilArg<T>(page: Page, fn: (a: number) => T, arg: number, timeout: number, label: string): Promise<NonNullable<T>> {
  const h = await page.waitForFunction(fn, arg, { timeout, polling: 50 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${label}: ${e.message.split('\n')[0]}`);
  });
  return (await h.jsonValue()) as NonNullable<T>;
}

/** Which actor look layers are drawn in the scene, per family (fox, rabbit, deer, owlet). */
const actorLayers = async (page: Page) => (await diag3(page)).actors.layers;

/** The families with a legacy halo layer in the scene. */
const haloFamilies = (l: Awaited<ReturnType<typeof actorLayers>>): string[] =>
  Object.entries(l)
    .filter(([, x]) => x.legacyHalo)
    .map(([k]) => k);

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test.describe('M4.5 A1 actor look: legacy halo off by default, only behind ?halo=1', () => {
  test('the calm title scene has the M4.5 contour look and no legacy halo, with no console errors', async ({ page }) => {
    const watch = new Console(page);
    await openGame(page);
    const l = await actorLayers(page);
    expect(haloFamilies(l), JSON.stringify(l)).toEqual([]);
    expect(l.fox.contour, 'the fox contour is in the scene').toBe(true);
    expect(l.fox.lit, 'the M4.5 lit actor material is in the scene').toBe(true);
    watch.expectClean();
  });

  test('the fire-lit scene still draws no legacy halo, and renders with no console or WebGL errors', async ({ page }) => {
    test.setTimeout(150_000);
    const watch = new Console(page);
    await openGame(page);
    await startRun(page);
    await approachFire(page);
    await nextFrames(page, 2);
    // `fireLeadX` is recomputed every frame and is null while nothing burns: wait for a frame that draws the fire.
    await until(page, () => window.__ember!.info()?.fireLeadX != null, 30_000, 'the wildfire drawn');
    const l = await actorLayers(page);
    expect(haloFamilies(l), JSON.stringify(l)).toEqual([]);
    expect(l.fox.contour).toBe(true);
    watch.expectClean();
  });

  test('with ?halo=1 the legacy fox and animal halos are built into the scene', async ({ page }) => {
    const watch = new Console(page);
    await openGame(page, { query: 'halo=1' });
    const l = await actorLayers(page);
    expect(l.fox.legacyHalo, 'the legacy fox halo is in the scene').toBe(true);
    expect(l.rabbit.legacyHalo, 'the legacy animal halo is in the scene').toBe(true);
    expect(l.fox.contour).toBe(true);
    watch.expectClean();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test.describe('M4.5 W ground and water', () => {
  test('the ground, stream water, shrubs and grass tufts are part of the scene, and shrubs and tufts are drawn', async ({ page }) => {
    const watch = new Console(page);
    await openGame(page);
    const { ground, water, shrubs, tufts } = (await diag3(page)).layers;
    const t = { ground: ground.attached, water: water.attached, shrubs: shrubs.attached, tufts: tufts.attached, shrubN: shrubs.count, tuftN: tufts.count };
    expect(t).toMatchObject({ ground: true, water: true, shrubs: true, tufts: true });
    expect(t.shrubN, 'shrubs drawn').toBeGreaterThan(0);
    expect(t.tuftN, 'grass tufts drawn').toBeGreaterThan(0);
    watch.expectClean();
  });

  test('ground the wildfire has passed shows as burnt (ash or embers), not grass', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new Console(page);
    await openGame(page);
    await startRun(page);
    await approachFire(page);
    // `groundSurface` counts the ground's vertices by one-hot surface weight: grass, ash, burning.
    const burnt = await until(
      page,
      () => {
        const d = window.__ember!.diagnostics({ detail: true });
        const g = d?.kind === '3d' ? d.detail?.groundSurface : undefined;
        const n = g ? g.ash + g.burning : 0;
        return n > 0 ? n : null;
      },
      30_000,
      'burnt ground vertices',
    );
    expect(burnt).toBeGreaterThan(0);
    watch.expectClean();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test.describe('M4.5 A2 species models', () => {
  test('a deer and an owlet near the fox are drawn with their own species models', async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new Console(page);
    await openGame(page);
    // Deer and owlet spawns depend on the run: turn idle animals just ahead into them (as m4-followers does), the
    // first into a deer (it joins the line) and the next into an owlet (the fox picks it up). After M4.9 (fox 8.5 m/s,
    // recruiting at range) two idle animals are never in that window at once, and each one passes through it in
    // ≈ 4 s, so this is done per sim step (onStep), installed before Play so the run is the same every time.
    // Seed 1 STAY, checked headless: deer at ≈ 1.5 s, owlet at ≈ 19.6 s, carried from ≈ 23.7 s, and both stay
    // by the fox until the line shelters at ≈ 48 s.
    await page.evaluate(() => {
      const e = window.__ember!;
      const made: string[] = [];
      (window as unknown as { __made: string[] }).__made = made;
      e.onStep((w) => {
        const r = w.followers.rabbits.find((x) => x.kind === 'rabbit' && x.state === 'idle' && x.x > w.fox.x + 6 && x.x < w.fox.x + 40);
        if (!r) return;
        r.kind = made.length === 0 ? 'deer' : 'owlet';
        made.push(r.kind);
        if (made.length === 2) e.onStep(null);
      });
    });
    await startRun(page, STAY);
    await fastForwardUntil(page, () => (window as unknown as { __made: string[] }).__made.length === 2, { max: 60, label: 'a deer and an owlet ahead of the fox' });
    await until(
      page,
      () => {
        const d = window.__ember!.diagnostics();
        return d?.kind === '3d' && d.actors.drawn.deer > 0 && d.actors.drawn.owlet > 0;
      },
      30_000,
      'the deer and the owlet to be drawn',
    );
    watch.expectClean();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
type MarkerRow = { t: number; kind: string; badge: string; count: number; arc: number };
type MarkerRec = { rows: MarkerRow[]; id: number };

/**
 * One seed-1 STAY run (checked headless after M4.9): the fox reaches the first stream at ≈ 20 s, the line shelters
 * in stream 2 at ≈ 46.4 s and it banks at ≈ 54.6 s. The recorders don't touch the run, so the checks share it.
 */
test.describe.serial('M4.5 seed-1 stay run: stream, toast stack and refuge marker', () => {
  let page: Page;
  let watch: Console;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    const use = test.info().project.use;
    page = await browser.newPage({ baseURL: use.baseURL, viewport: use.viewport ?? null, deviceScaleFactor: use.deviceScaleFactor });
    watch = new Console(page);
    await openGame(page);
    await page.evaluate(() => {
      const e = window.__ember!;
      // Toast rows on screen: sampled every drawn frame, and every sim step so the fast-forwarded stretches
      // (no frames drawn) are covered too. The stack's two-row cap and its leaving flags are set synchronously.
      const w = window as unknown as { __rows: { max: number; seen: number } };
      w.__rows = { max: 0, seen: 0 };
      const count = (): void => {
        const n = document.querySelectorAll('.hud-toasts .hud-toast:not([data-leaving])').length;
        w.__rows.max = Math.max(w.__rows.max, n);
        if (n > 0) w.__rows.seen++;
      };
      e.onStep(count);
      const loop = (): void => {
        count();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      // The sheltering marker, sampled every drawn frame after the game's own frame, with the refuge's live count.
      const rows: { t: number; kind: string; badge: string; count: number; arc: number }[] = [];
      const rec = { rows, id: -1 };
      (window as unknown as { __marker: typeof rec }).__marker = rec;
      const frame = (): void => {
        const r = e.world.refuges.all().find((x) => x.state === 'sheltering');
        const el = document.querySelector<HTMLElement>('.er3d-marker[data-state="sheltering"]');
        if (r && el) {
          if (rec.id < 0) rec.id = r.def.id;
          rows.push({
            t: e.world.time,
            kind: el.dataset.kind ?? '',
            badge: el.querySelector('.er3d-count')?.textContent ?? '',
            count: r.count,
            arc: parseFloat(el.querySelector<SVGElement>('.er3d-arc-fill')?.style.strokeDasharray ?? ''),
          });
        }
        if (!e.world.over) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    await startRun(page, STAY);
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test('when the fox reaches the first stream its water is drawn, with no console or WebGL errors', async () => {
    await fastForwardUntil(page, (w) => w.fox.inWater, { max: 60, label: 'the fox in the stream' });
    await until(
      page,
      () => {
        const d = window.__ember!.diagnostics();
        return d?.kind === '3d' && d.layers.water.visible && d.layers.water.count > 0;
      },
      30_000,
      'the stream water to be drawn',
    );
    watch.expectClean();
  });

  test('the toast stack never shows more than two rows at once while hints and refuge toasts arrive', async () => {
    // Up to the line sheltering: the run's hints plus the stream's toasts. Fast-forward to a few seconds before it,
    // so the sheltering marker below is drawn in real frames from its first moment.
    await fastForwardUntil(page, (w) => w.time >= 42 || w.refuges.all().some((r) => r.state === 'sheltering'), { max: 60, label: 'just before the line shelters' });
    await until(page, () => window.__ember!.world.refuges.all().some((r) => r.state === 'sheltering' && r.count > 0), 60_000, 'the line to reach the stream');
    await until(page, () => (window as unknown as { __rows: { seen: number } }).__rows.seen > 0, 30_000, 'a toast or hint row');
    const rows = await page.evaluate(() => (window as unknown as { __rows: { max: number } }).__rows.max);
    expect(rows).toBeLessThanOrEqual(2);
  });

  test('a sheltering stream marker shows the stream glyph, the live animal count and a countdown arc that runs down', async () => {
    // Sheltering lasts ≈ 8 s of sim: a few drawn frames at Low on CI, each sampled by the recorder.
    await until(page, () => (window as unknown as { __marker: MarkerRec }).__marker.id >= 0 || null, 60_000, 'the line to shelter');
    await until(
      page,
      () => {
        const id = (window as unknown as { __marker: MarkerRec }).__marker.id;
        const st = window.__ember!.world.refuges.get(id)?.state;
        return st !== 'sheltering' || null;
      },
      60_000,
      'the stream to resolve',
    );
    const { rows } = await page.evaluate(() => (window as unknown as { __marker: MarkerRec }).__marker);
    const dump = JSON.stringify(rows);
    expect(rows.length, `the sheltering marker was drawn (${dump})`).toBeGreaterThan(0);
    expect(rows.every((r) => r.kind === 'stream'), `the sheltering marker shows the stream glyph (${dump})`).toBe(true);
    // The badge tracks the refuge's count in the same drawn frame.
    expect(rows.some((r) => r.count > 0 && r.badge === String(r.count)), `the badge shows the sheltering count (${dump})`).toBe(true);
    const first = rows.find((r) => Number.isFinite(r.arc));
    expect(first, `the countdown arc is drawn (${dump})`).toBeDefined();
    expect(rows.some((r) => r.t > first!.t && Number.isFinite(r.arc) && r.arc < first!.arc - 0.02), `the countdown arc runs down (${dump})`).toBe(true);
    watch.expectClean();
  });

  test('a banked stream marker reads "Safe N" with the number of animals saved', async () => {
    const id = await page.evaluate(() => (window as unknown as { __marker: MarkerRec }).__marker.id);
    expect(id, 'the line sheltered').toBeGreaterThanOrEqual(0);
    // The outcome and its count from the same snapshot.
    const { state, count } = await untilArg(
      page,
      (rid) => {
        const r = window.__ember!.world.refuges.all().find((x) => x.def.id === rid);
        return r && (r.state === 'banked' || r.state === 'failed') ? { state: r.state, count: r.count } : null;
      },
      id,
      30_000,
      'the stream to resolve',
    );
    expect(state, 'the seed-1 stay plan banks its stream').toBe('banked');
    await expect(page.locator('.er3d-marker[data-state="banked"] .er3d-pill')).toHaveText(`Safe ${count}`);
    watch.expectClean();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test.describe('M4.5 U interface', () => {
  test('the HUD labels the score with a visual "Score" label hidden from screen readers', async ({ page }) => {
    await openGame(page, { query: TWO_D });
    await startRun(page);
    const label = page.locator('.hud-score .hud-score-label');
    await expect(label).toBeVisible();
    await expect(label).toHaveText('Score');
    await expect(label).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.hud-score .sr-only')).toHaveCount(1);
  });

  test('the title shows 24 animated ember motes around the wordmark', async ({ page }) => {
    await openGame(page, { query: TWO_D });
    const motes = page.locator('.title-motes i');
    await expect(motes).toHaveCount(24);
    await expect(page.locator('.title-motes')).not.toHaveCSS('display', 'none');
    await expect(motes.first()).not.toHaveCSS('animation-name', 'none');
  });

  test('with reduced motion the title shows no ember motes', async ({ page }) => {
    await openGame(page, { query: TWO_D, settings: { reducedMotion: true } });
    await expect(page.locator('.app')).toHaveAttribute('data-reduced-motion', 'true');
    await expect(page.locator('.title-motes')).toHaveCSS('display', 'none');
  });

  test('at 1280×720 the first-launch How to play sits beside the wordmark without covering it, and the duplicate prompt is hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openGame(page, { query: TWO_D });
    const panel = page.locator('#title-howto');
    await expect(panel).toBeVisible();
    const name = page.locator('.title-name');
    await expect(name).toBeVisible();
    // Placement settles after layout: poll the boxes rather than reading them once.
    await expect
      .poll(async () => {
        const [p, w] = await Promise.all([panel.boundingBox(), name.boundingBox()]);
        if (!p || !w) return 'unmeasured';
        return p.x < w.x + w.width && w.x < p.x + p.width && p.y < w.y + w.height && w.y < p.y + p.height ? 'overlap' : 'clear';
      })
      .toBe('clear');
    await expect(page.locator('.title-col > .title-prompt')).toHaveCSS('visibility', 'hidden');
  });

  test('the How to play controls show M as a keycap', async ({ page }) => {
    await openGame(page, { query: TWO_D });
    await expect(page.locator('#title-howto')).toBeVisible();
    await expect(page.locator('#title-howto .title-controls-list kbd', { hasText: /^M$/ })).toHaveCount(1);
  });

  test('on first launch the How to play play button has focus and Enter starts the run', async ({ page }) => {
    await openGame(page, { query: TWO_D });
    await expect(page.locator('#title-howto .title-flyout-play')).toBeFocused();
    await page.keyboard.press('Enter');
    await until(page, () => (window.__ember?.world.time ?? 0) > 0, 20_000, 'the run to start');
    await expect(page.locator('#title-howto')).toBeHidden();
  });

  test('pausing hides the toast stack and the 3D refuge overlay, and resuming shows them again', async ({ page }) => {
    await openGame(page);
    await startRun(page);
    await expect(page.locator('.er3d-overlay')).toHaveCount(1);
    await page.keyboard.press('Escape');
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    await expect(resume).toBeVisible();
    await expect(page.locator('.hud-toasts')).toHaveCSS('visibility', 'hidden');
    await expect(page.locator('.er3d-overlay')).toHaveCSS('visibility', 'hidden');
    await resume.click();
    await expect(page.locator('.hud-toasts')).toHaveCSS('visibility', 'visible');
    await expect(page.locator('.er3d-overlay')).toHaveCSS('visibility', 'visible');
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test.describe('M4.5 2D fallback', () => {
  test('?renderer=2d still loads and plays a run with no console errors and no 3D overlay', async ({ page }) => {
    const watch = new Console(page);
    await openGame(page, { query: 'renderer=2d' });
    expect(await page.evaluate(() => window.__ember!.info()!.kind)).toBe('2d');
    await startRun(page);
    const x0 = await page.evaluate(() => window.__ember!.world.fox.x);
    await page.keyboard.down('ArrowRight');
    try {
      await untilArg(page, (x) => window.__ember!.world.fox.x > x + 2, x0, 30_000, 'the fox to move right');
    } finally {
      await page.keyboard.up('ArrowRight');
    }
    await expect(page.locator('.er3d-overlay')).toHaveCount(0);
    watch.expectClean();
  });
});
