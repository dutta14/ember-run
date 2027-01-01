import { expect, type ConsoleMessage, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
import type { AdvanceResult } from '../src/game/debugHook';
import type { FeelCueType } from '../src/game/feel';
import type { DiagnosticsOptions, LeaverFact, ThreeDiagnostics } from '../src/render/diagnostics';
import type { World } from '../src/sim/world';
// Type-only: brings in the `window.__ember` global declaration.
export type { EmberDebugHook } from '../src/game/debugHook';

/** Autopilot plans proven on seed 1 by scripts/m3-qa.mjs. */
export const STAY: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 };
export const RUN_ON: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 };
/** Shelter in the first stream without a backburn (inset / refuge resolution). */
export const SHELTER_NO_BURN: AutopilotPlan = { refuge: 1, backburnOffset: null, mode: 'stay', holdS: 1 };

export const VIEWPORTS = {
  desktop: { width: 1280, height: 720 },
  portrait: { width: 430, height: 860 },
  ultrawide: { width: 2560, height: 1080 },
} as const;

export interface OpenOptions {
  seed?: number;
  /** Extra query string, e.g. `halo=1`. */
  query?: string;
  /** Saved settings injected before load (merged over sane test defaults). */
  settings?: Record<string, unknown> | null;
  /** Wait for the renderer to be up (default true). */
  waitReady?: boolean;
}

/**
 * Low quality by default: on CI's software WebGL a High frame takes ~3 s (Low ~1 s), and every
 * Playwright action waits for frames. Tests of a High-only feature (LUT grade, god rays, shadow map, DPR
 * cap) or of the tier itself ask for `quality: 'high'`.
 */
export const DEFAULT_SETTINGS = { v: 1, reducedMotion: false, reducedFlash: false, quality: 'low', sound: true, vibration: false };

/**
 * Known-harmless driver messages from CI's software WebGL (SwiftShader). They describe missing
 * optional extensions, not failures, and must not fail a "no WebGL or shader errors" check.
 */
export const BENIGN_GL = /KHR_parallel_shader_compile extension not supported/;

/** WebGL / shader compile and link problems, whatever the console level. */
export const GL_ERROR = /THREE\.WebGLProgram|shader|GL_INVALID|WebGL: |CONTEXT_LOST|compile/i;

/**
 * Console errors and uncaught page errors. Tests assert this is empty at the end.
 * `allow` lists patterns that a test deliberately provokes (e.g. a stubbed WebGL failure).
 */
export class ConsoleWatch {
  readonly errors: string[] = [];
  readonly warnings: string[] = [];
  constructor(
    page: Page,
    private allow: RegExp[] = [],
  ) {
    page.on('console', (m: ConsoleMessage) => {
      const text = m.text();
      if (m.type() === 'error' && !BENIGN_GL.test(text) && !this.allow.some((r) => r.test(text))) this.errors.push(`[console] ${text}`);
      if (m.type() === 'warning') this.warnings.push(text);
    });
    page.on('pageerror', (e) => {
      if (!this.allow.some((r) => r.test(e.message))) this.errors.push(`[pageerror] ${e.message}`);
    });
  }
  /** WebGL / shader compile and link errors, whatever the console level. */
  glErrors(): string[] {
    return [...this.errors, ...this.warnings].filter((t) => GL_ERROR.test(t) && !BENIGN_GL.test(t));
  }
  expectClean(): void {
    expect(this.errors, 'no console errors or uncaught exceptions').toEqual([]);
  }
}

/** Records every polite announcement (the announcer clears, then sets text on the next frame). */
export async function recordAnnouncements(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __announced: string[] };
    w.__announced = [];
    const seen = new WeakSet<Node>();
    const hook = (el: Element): void => {
      if (seen.has(el)) return;
      seen.add(el);
      new MutationObserver(() => {
        const t = el.textContent?.trim();
        if (t) w.__announced.push(t);
      }).observe(el, { childList: true, characterData: true, subtree: true });
    };
    const scan = (): void => document.querySelectorAll('[aria-live]').forEach(hook);
    new MutationObserver(scan).observe(document, { childList: true, subtree: true });
  });
}

export const announcements = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __announced: string[] }).__announced ?? []);

export async function open(page: Page, opts: OpenOptions = {}): Promise<void> {
  const { seed = 1, query = '', settings = {}, waitReady = true } = opts;
  if (settings !== null) {
    await page.addInitScript((s) => {
      // Only seed storage on the first load so persistence can be tested across reloads.
      if (!sessionStorage.getItem('__e2e_seeded')) {
        sessionStorage.setItem('__e2e_seeded', '1');
        localStorage.setItem('emberrun.settings', JSON.stringify(s));
      }
    }, { ...DEFAULT_SETTINGS, ...settings });
  }
  await page.goto(`/?seed=${seed}&debug=1&catchup=1${query ? `&${query}` : ''}`);
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  if (waitReady) await waitReady3(page);
}

export async function waitReady3(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30_000 });
}

/** The title's play prompt ("Press Enter to play", or "Tap to play" after a touch). */
export const playPrompt = (page: Page) => page.getByRole('button', { name: /^(Press Enter|Tap) to play$/ });

/**
 * The first-launch How to play opens over the title. The title prompt is hidden while it's open (M4.5 U-10),
 * and the panel can cover it (a bottom sheet on small screens, centred or docked to the side on wider ones).
 * Close any open flyout (Esc) so the title prompt is back before clicking it.
 */
export async function closeTitleSheet(page: Page): Promise<void> {
  const covering = page.locator('.title-sheet-backdrop, .title-flyout:not([hidden])');
  // A one-shot read is safe here: the flyout's open state is set when the UI mounts (before `open` returns) and
  // changes only on player input, so nothing can open or close it between this read and the Escape.
  if (await covering.first().isVisible()) {
    await page.keyboard.press('Escape');
    await expect(covering).toHaveCount(0);
  }
}

/** Start a run from the title with a real click on the play prompt (also the first audio gesture). */
export async function startRun(page: Page, plan: AutopilotPlan | null = null): Promise<void> {
  // Set the plan on the title (no steps yet, so Play keeps it): the autopilot then drives from
  // step 0 and the run is identical every time, instead of starting a frame-dependent few steps late.
  if (plan) await page.evaluate((p) => window.__ember!.autopilot(p), plan);
  await closeTitleSheet(page);
  await playPrompt(page).click();
  // The first frame after Play can take 2–3 s on CI's software WebGL.
  await page.waitForFunction(() => (window.__ember?.world.time ?? 0) > 0, null, { timeout: 30_000 });
  if (plan) expect(await page.evaluate(() => window.__ember!.phase), 'the autopilot survived Play').not.toBeNull();
}

export interface Sample {
  t: number;
  foxX: number;
  foxY: number;
  gap: number;
  frontX: number;
  following: number;
  over: boolean;
  phase: string | null;
  cues: Record<string, number>;
  info: ReturnType<NonNullable<Window['__ember']>['info']>;
}

export const sample = (page: Page): Promise<Sample> =>
  page.evaluate(() => {
    const e = window.__ember!;
    const w = e.world;
    const s = w.snapshot();
    return {
      t: w.time,
      foxX: w.fox.x,
      foxY: w.fox.y,
      gap: s.fireGap,
      frontX: s.frontX,
      following: s.following,
      over: !!w.over,
      phase: e.phase,
      cues: { ...e.cues } as Record<string, number>,
      info: e.info(),
    };
  });

/** The typed 3D snapshot of the last drawn frame (`__ember.diagnostics()`); fails if there is no renderer. */
export async function diag3(page: Page, opts: DiagnosticsOptions = {}): Promise<ThreeDiagnostics> {
  const d = await page.evaluate((o) => window.__ember!.diagnostics(o), opts);
  if (!d) throw new Error('expected 3D diagnostics, got null (no renderer)');
  return d;
}

/** Poll `fn` (run in the page) until truthy; returns its value. Sim time runs in real time. */
export async function until<T>(page: Page, fn: () => T, timeout = 90_000, label = 'condition'): Promise<NonNullable<T>> {
  const h = await page.waitForFunction(fn, null, { timeout, polling: 50 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${label}: ${e.message.split('\n')[0]}`);
  });
  return (await h.jsonValue()) as NonNullable<T>;
}

/**
 * Wait until `n` more frames have been drawn (each rAF callback is one game frame). CI's software WebGL
 * draws 0.3–3 frames a second, so "wait N ms for a few frames" is never safe; use this instead.
 */
export async function nextFrames(page: Page, n = 2): Promise<void> {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let k = 0;
        const f = (): void => {
          if (++k >= count) resolve();
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
    n,
  );
}

/**
 * Wait until the sim has advanced `seconds` of sim time from now (it keeps real time with `?catchup=1`,
 * but in big per-frame jumps). The default timeout leaves room for a slow first frame on CI.
 */
export async function simAdvance(page: Page, seconds: number, timeout = Math.max(30_000, seconds * 1500 + 20_000)): Promise<void> {
  const t0 = await page.evaluate(() => window.__ember!.world.steps);
  const target = t0 + Math.round(seconds * 60);
  await page.waitForFunction((s) => window.__ember!.world.steps >= s, target, { timeout, polling: 50 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${seconds} s of sim time: ${e.message.split('\n')[0]}`);
  });
}

/**
 * Fast-forward the running game by `seconds` of sim time without drawing (`__ember.advance`): the same
 * steps, taps, autopilot, HUD, toasts and announcements as playing it, in a second or two instead of
 * minutes on CI. Drawn-frame history (rAF recorders, renderer timers) skips this stretch, so fast-forward
 * to just before the moment under test and watch that moment in real frames.
 */
export async function fastForward(page: Page, seconds: number, opts: { pause?: boolean } = {}): Promise<AdvanceResult> {
  const r = await page.evaluate(([s, pause]) => window.__ember!.advance(s, { pause }), [seconds, opts.pause ?? false] as const);
  expect(r.reason, `fast-forward ${seconds} s`).not.toBe('notRunning');
  return r;
}

/**
 * Fast-forward until `until(world)` holds after a step (checked every step), for at most `max` seconds of
 * sim time. Throws if it never holds. `until` runs in the page: it can't use Node-side variables, only
 * `args` (JSON). `pause` stops on that step (Resume shows); otherwise the game plays on from it.
 */
export async function fastForwardUntil<A = undefined>(
  page: Page,
  until: (world: World, args: A) => boolean,
  opts: { max?: number; pause?: boolean; label?: string; args?: A } = {},
): Promise<AdvanceResult> {
  const { max = 120, pause = false, label = 'condition', args } = opts;
  const r = await page.evaluate(
    ({ src, max, pause, args }) => {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const fn = new Function(`return (${src})`)() as (w: World, a: unknown) => boolean;
      return window.__ember!.advance(max, { until: (w) => fn(w, args), pause });
    },
    { src: until.toString(), max, pause, args: args as unknown },
  );
  if (r.reason !== 'until') throw new Error(`fast-forward never reached ${label}: stopped after ${r.steps} steps (${r.reason})`);
  if (pause) await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  return r;
}

export const cueCount = (page: Page, type: string): Promise<number> => page.evaluate((t) => window.__ember!.cues[t as FeelCueType] ?? 0, type);

export const freezeForSnapshot = async (page: Page): Promise<void> => {
  // Pause the sim (Esc), then hide the pause dialog so the frozen scene can be compared.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug{visibility:hidden !important}' });
  // Let a couple of frames draw the frozen scene (CI draws 0.3–3 frames a second).
  await nextFrames(page, 2);
};

/** Sim state, recorded per sim step (see `startRecorder`). */
export interface TimelineRow {
  t: number;
  steps: number;
  /** Escaping rabbit ids, comma-joined. */
  esc: string;
  rabbits: number;
  gap: number;
  refuges: string;
}

/** Rendered output, recorded per drawn frame (see `startRecorder`). */
export interface FrameRow {
  /** Sim time when the frame was drawn. */
  t: number;
  /** Wall clock (s). */
  wall: number;
  /**
   * Renderer animation clock (s): the sum of the per-frame animation dt the loop passes to the renderer
   * (real frame time clamped to 0.25 s). Render-side timers and camera easing run on it, so on CI's slow
   * frames (1–3 s each, sim catching up) it runs far slower than sim or wall time.
   */
  anim: number;
  steps: number;
  /** DOM "Firebreak" pill shown (3D overlay). */
  fb: boolean;
  /** Its opacity when shown (fades in 0.4 s, holds, fades out from 7 s to 8 s of `anim`), else 0. */
  fbA: number;
  hudFire: string;
  inset: number;
  gap: number;
  zoom: number;
  refuges: string;
  paused: boolean;
}

/**
 * Two recorders, so outcomes are asserted from history rather than polled:
 * - sim state every sim step (onStep; this occupies the single step tap until something else replaces it),
 *   a row whenever escaping rabbits, the rabbit count or refuge states change, plus at least every 0.25 s;
 * - rendered output (DOM labels, HUD, inset, zoom) every drawn frame (rAF), a row whenever it changes,
 *   plus at least every 0.25 s of sim time. CI draws 0.3–3 frames a second, so rendered history is coarse.
 */
export async function startRecorder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const e = window.__ember!;
    const g = window as unknown as { __tl: unknown[]; __tlf: unknown[] };
    const sim: unknown[] = [];
    const frames: unknown[] = [];
    g.__tl = sim;
    g.__tlf = frames;
    const refugesOf = (w: typeof e.world): string => [...w.refuges].map((r) => `${r.def.id}:${r.state}`).join(',');
    let simKey = '';
    let simT = -1;
    e.onStep((w) => {
      const rs = w.followers.rabbits;
      const row = {
        t: w.time,
        steps: w.steps,
        esc: rs
          .filter((r) => r.state === 'escaping')
          .map((r) => r.id)
          .join(','),
        rabbits: rs.length,
        gap: Math.round(w.snapshot().fireGap),
        refuges: refugesOf(w),
      };
      const key = `${row.esc}|${row.rabbits}|${row.refuges}`;
      if (key !== simKey || w.time - simT >= 0.25) {
        sim.push(row);
        simKey = key;
        simT = w.time;
      }
    });
    let frameKey = '';
    let frameT = -1;
    let anim = 0;
    let lastTs = -1;
    const loop = (ts: number): void => {
      // Same timestamp the game's frame got this frame, so the same clamped dt it gave the renderer.
      // The renderer's clock stands still while paused.
      if (lastTs >= 0 && !document.querySelector('.pause')) anim += Math.min(0.25, (ts - lastTs) / 1000);
      lastTs = ts;
      const i = e.info();
      if (i) {
        const w = e.world;
        const fbEl = document.querySelector<HTMLElement>('.er3d-firebreak');
        const row = {
          t: w.time,
          wall: performance.now() / 1000,
          anim,
          steps: w.steps,
          fb: !!fbEl && fbEl.style.display !== 'none',
          fbA: fbEl && fbEl.style.display !== 'none' ? Number(fbEl.style.opacity || 1) : 0,
          hudFire: document.querySelector('.hud-fire')?.textContent?.trim() ?? '',
          inset: i.inset,
          gap: Math.round(w.snapshot().fireGap),
          zoom: Math.round(i.zoom * 100) / 100,
          refuges: refugesOf(w),
          paused: !!document.querySelector('.pause'),
        };
        const key = `${row.fb}|${row.hudFire}|${row.inset}|${row.refuges}|${row.paused}`;
        if (key !== frameKey || w.time - frameT >= 0.25) {
          frames.push(row);
          frameKey = key;
          frameT = w.time;
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/**
 * Both `startRecorder` histories in one page snapshot. The game plays on between two reads, so separate reads of
 * the sim and the frame history can disagree (frames drawn after the sim history was read, or the reverse).
 */
export const recordings = (page: Page): Promise<{ sim: TimelineRow[]; frames: FrameRow[] }> =>
  page.evaluate(() => {
    const g = window as unknown as { __tl?: TimelineRow[]; __tlf?: FrameRow[] };
    return { sim: g.__tl ?? [], frames: g.__tlf ?? [] };
  });

/** Number of separate times `pred` went from false to true across the rows. */
export function risingEdges<R>(rows: R[], pred: (r: R) => boolean): number {
  let n = 0;
  let prev = false;
  for (const r of rows) {
    const v = pred(r);
    if (v && !prev) n++;
    prev = v;
  }
  return n;
}

/** Records the text of every HUD toast that appears (toasts are aria-hidden; the announcer carries the sr text). */
/**
 * Record each toast once when it appears (`window.__toasts`). A node that mounts with the same
 * `data-key` (the stack's row key, one per toast id) as a row on screen just before is that toast
 * re-mounted, not a new one: those go to `__toastRemounts`.
 */
export async function recordToasts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __toasts: string[]; __toastRemounts: string[] };
    w.__toasts = [];
    w.__toastRemounts = [];
    const seen = new WeakSet<Node>();
    let before = new Set<string>();
    new MutationObserver(() => {
      const now = new Set<string>();
      document.querySelectorAll('.hud-toast').forEach((el) => {
        const text = el.textContent?.trim() ?? '';
        // The stack's row key: a new node for a key already on screen is a re-mount. Two toasts of one type
        // can be on screen together (an event outside the 1.5 s merge window starts a new toast).
        const key = (el as HTMLElement).dataset.key ?? text;
        now.add(key);
        if (seen.has(el)) return;
        seen.add(el);
        (before.has(key) ? w.__toastRemounts : w.__toasts).push(text);
      });
      before = now;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
}

export const toasts = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __toasts: string[] }).__toasts ?? []);

/**
 * Pause once the sim reaches `step` (checked every sim step via onStep). The pause key lands in the step
 * loop, which finishes the frame it is in, so with `?catchup=1` the run can stop up to one frame's worth of
 * steps later (~180 on CI): the actual step is returned. Occupies the step tap until then.
 */
export async function pauseAtStep(page: Page, step: number, timeout = 120_000): Promise<number> {
  await page.evaluate((s) => {
    const e = window.__ember!;
    e.onStep((w) => {
      if (w.steps < s) return;
      e.onStep(null);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    });
  }, step);
  try {
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible({ timeout });
  } finally {
    await page.evaluate(() => window.__ember!.onStep(null)).catch(() => undefined);
  }
  return page.evaluate(() => window.__ember!.world.steps);
}

/**
 * End the run the honest way: steer the fox into the fire until the heat takes it. Steers every sim
 * step (onStep, not rAF: CI draws ~1 frame a second and one frame can carry ~180 steps): toward the fire
 * front (behind or, after a firebreak, a spot fire ahead), hopping out of water. Gives up (keys released,
 * tap removed) after `timeout` ms worth of sim time.
 */
export async function walkIntoFire(page: Page, timeout = 90_000): Promise<void> {
  await page.evaluate((limitS) => {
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
      if (w.over || w.time - t0 > limitS) {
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
  }, timeout / 1000);
  await until(page, () => !!window.__ember!.world.over, timeout, 'run over from heat');
}

/** M9.99: one drawn frame's leavers (`diagnostics({ leavers: true })`) at its sim time. */
export interface LeaverRow {
  t: number;
  leavers: LeaverFact[];
}

type LeaverWindow = { __leaverRows?: LeaverRow[]; __leaverDone?: boolean; __drive?: (w: World) => void };

/**
 * Record the leavers on every drawn frame from now (rAF); read them with `leaverRows`. Passive: the run plays on, so
 * on CI one row can be seconds of sim after the last.
 */
export async function recordLeavers(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window as unknown as LeaverWindow;
    const rows: LeaverRow[] = (g.__leaverRows = []);
    const f = (): void => {
      const e = window.__ember;
      const leavers = e?.diagnostics({ leavers: true })?.leavers ?? [];
      if (e && (leavers.length > 0 || (rows.at(-1)?.leavers.length ?? 0) > 0)) rows.push({ t: e.world.time, leavers });
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}

export const leaverRows = (page: Page): Promise<LeaverRow[]> => page.evaluate(() => (window as unknown as LeaverWindow).__leaverRows ?? []);

/**
 * Sample the leavers every `everyS` of sim time for `forS` from now, each on a drawn frame. The step tap pauses the
 * run once `everyS` has passed (calling `window.__drive`, a per-step driver the test installed, first); two frames
 * later the row is read and the run resumes (the Resume button). With catch-up CI draws a frame every 1–4 s of sim,
 * too coarse for a 0.8 s climb; this is dense in sim time at any frame rate. Called on a paused run, the first row is
 * read there (two frames on) before resuming. Occupies the step tap until it's done.
 */
export async function sampleLeavers(page: Page, everyS: number, forS: number, timeout = 240_000): Promise<LeaverRow[]> {
  await page.evaluate(
    ([every, span]) => {
      const e = window.__ember!;
      const g = window as unknown as LeaverWindow;
      const rows: LeaverRow[] = (g.__leaverRows = []);
      g.__leaverDone = false;
      const t0 = e.world.time;
      let next = t0;
      const resume = (): void => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click();
      let held = [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Resume');
      let k = 0;
      e.onStep((w) => {
        g.__drive?.(w);
        if (held || w.time < next) return;
        held = true;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      });
      const f = (): void => {
        if (held && ++k >= 2) {
          const t = e.world.time;
          rows.push({ t, leavers: e.diagnostics({ leavers: true })?.leavers ?? [] });
          held = false;
          k = 0;
          next = t + every;
          if (t >= t0 + span || e.world.over) {
            e.onStep(g.__drive ?? null);
            g.__leaverDone = true;
          }
          resume();
          if (g.__leaverDone) return;
        }
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    },
    [everyS, forS] as const,
  );
  await until(page, () => (window as unknown as LeaverWindow).__leaverDone || null, timeout, 'the leaver samples');
  return leaverRows(page);
}
