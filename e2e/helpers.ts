import { expect, type ConsoleMessage, type Page } from '@playwright/test';
import type { AutopilotPlan } from '../src/game/autopilot';
// Type-only: brings in the `window.__ember` global declaration.
export type { EmberDebugHook } from '../src/game/loop';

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
  /** Extra query string, e.g. `renderer=2d`. */
  query?: string;
  /** Saved settings injected before load (merged over sane test defaults). */
  settings?: Record<string, unknown> | null;
  /** Wait for the renderer to be up (default true). */
  waitReady?: boolean;
}

export const DEFAULT_SETTINGS = { v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: true, vibration: false };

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
  await page.waitForFunction(() => (window.__ember?.world.time ?? 0) > 0, null, { timeout: 10_000 });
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

/** Poll `fn` (run in the page) until truthy; returns its value. Sim time runs in real time. */
export async function until<T>(page: Page, fn: () => T, timeout = 90_000, label = 'condition'): Promise<NonNullable<T>> {
  const h = await page.waitForFunction(fn, null, { timeout, polling: 50 }).catch((e: Error) => {
    throw new Error(`timed out waiting for ${label}: ${e.message.split('\n')[0]}`);
  });
  return (await h.jsonValue()) as NonNullable<T>;
}

export const cueCount = (page: Page, type: string): Promise<number> => page.evaluate((t) => (window.__ember!.cues as Record<string, number>)[t] ?? 0, type);

export const freezeForSnapshot = async (page: Page): Promise<void> => {
  // Pause the sim (Esc), then hide the pause dialog so the frozen scene can be compared.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug{visibility:hidden !important}' });
  await page.waitForTimeout(400);
};

export interface TimelineRow {
  t: number;
  /** Wall clock (s): render-side timers (labels, inset) run on it, the sim can lag it in a stall. */
  wall: number;
  steps: number;
  /** Escaping rabbit ids, comma-joined. */
  esc: string;
  rabbits: number;
  /** DOM "Firebreak" pill shown (3D overlay). */
  fb: boolean;
  /** Its opacity when shown (fades in 0.4 s, holds, fades out from 7 s to 8 s), else 0. */
  fbA: number;
  hudFire: string;
  inset: number;
  gap: number;
  zoom: number;
  refuges: string;
  paused: boolean;
}

/**
 * Per-frame recorder (rAF, in the page): stores a row whenever anything but time/zoom changes,
 * plus at least every 0.25 s of sim time. Outcomes are then asserted from the recorded history.
 */
export async function startRecorder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const out: unknown[] = [];
    (window as unknown as { __tl: unknown[] }).__tl = out;
    let lastKey = '';
    let lastT = -1;
    const loop = (): void => {
      const e = window.__ember;
      const i = e?.info();
      if (e && i) {
        const w = e.world;
        const rs = w.followers.rabbits;
        const fbEl = document.querySelector<HTMLElement>('.er3d-firebreak');
        const row = {
          t: w.time,
          wall: performance.now() / 1000,
          steps: w.steps,
          esc: rs
            .filter((r) => r.state === 'escaping')
            .map((r) => r.id)
            .join(','),
          rabbits: rs.length,
          fb: !!fbEl && fbEl.style.display !== 'none',
          fbA: fbEl && fbEl.style.display !== 'none' ? Number(fbEl.style.opacity || 1) : 0,
          hudFire: document.querySelector('.hud-fire')?.textContent?.trim() ?? '',
          inset: i.inset,
          gap: Math.round(w.snapshot().fireGap),
          zoom: Math.round(i.zoom * 100) / 100,
          refuges: [...w.refuges].map((r) => `${r.def.id}:${r.state}`).join(','),
          paused: !!document.querySelector('.pause'),
        };
        const key = `${row.esc}|${row.rabbits}|${row.fb}|${row.hudFire}|${row.inset}|${row.refuges}|${row.paused}`;
        if (key !== lastKey || w.time - lastT >= 0.25) {
          out.push(row);
          lastKey = key;
          lastT = w.time;
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

export const timeline = (page: Page): Promise<TimelineRow[]> => page.evaluate(() => (window as unknown as { __tl: TimelineRow[] }).__tl ?? []);

/** Number of separate times `pred` went from false to true across the timeline. */
export function risingEdges(rows: TimelineRow[], pred: (r: TimelineRow) => boolean): number {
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
 * `data-kind` as a toast on screen just before is that toast re-mounted (or merged), not a new one:
 * those go to `__toastRemounts`.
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
        const kind = (el as HTMLElement).dataset.kind ?? text;
        now.add(kind);
        if (seen.has(el)) return;
        seen.add(el);
        (before.has(kind) ? w.__toastRemounts : w.__toasts).push(text);
      });
      before = now;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
}

export const toasts = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __toasts: string[] }).__toasts ?? []);
export const toastRemounts = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __toastRemounts: string[] }).__toastRemounts ?? []);

/** Pause at an exact sim step (checked every animation frame) so snapshots are repeatable. */
export async function pauseAtStep(page: Page, step: number, timeout = 120_000): Promise<number> {
  await page.waitForFunction(
    (s) => {
      const e = window.__ember;
      if (!e || e.world.steps < s) return false;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      return true;
    },
    step,
    { polling: 'raf', timeout },
  );
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  return page.evaluate(() => window.__ember!.world.steps);
}

/** Hide the pause dialog, toasts and debug text so a paused frame can be compared. */
export async function hideOverlays(page: Page, hide: boolean): Promise<void> {
  await page.evaluate((h) => document.documentElement.classList.toggle('e2e-freeze', h), hide);
}

export const FREEZE_CSS = '.e2e-freeze .pause,.e2e-freeze .hud-toasts,.e2e-freeze .app-debug{visibility:hidden !important}';

/** Hold Left (brake, then walk back) until the run ends from heat. */
/**
 * End the run the honest way: steer the fox into the fire until the heat takes it. Runs in-page per
 * frame: toward the fire front (behind or, after a firebreak, a spot fire ahead), hopping out of water.
 */
export async function walkIntoFire(page: Page, timeout = 90_000): Promise<void> {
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
    const loop = (): void => {
      const w = e.world;
      if (w.over) {
        hold(null);
        return;
      }
      const f = w.fox;
      const front = w.fire.frontX;
      hold(Number.isFinite(front) && front < f.x ? 'ArrowLeft' : 'ArrowRight');
      if (f.grounded && (f.inWater || Math.abs(f.vx) < 0.5) && ++hop % 20 === 0) {
        send('keydown', 'Space');
        send('keyup', 'Space');
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await until(page, () => !!window.__ember!.world.over, timeout, 'run over from heat');
}
