import { expect, test, type Page } from '@playwright/test';
import {
  ConsoleWatch,
  STAY,
  announcements,
  frameTimeline,
  nextFrames,
  open,
  recordAnnouncements,
  recordToasts,
  risingEdges,
  simAdvance,
  startRecorder,
  startRun,
  timeline,
  toastRemounts,
  toasts,
  until,
  walkIntoFire,
  type FrameRow,
  type TimelineRow,
} from './helpers';

/** One drawn frame of the Firebreak label, read with the Three renderer's own animation clock. */
interface LabelRow {
  /** Sim time (s). */
  t: number;
  /** The renderer's animation clock (s) and the clock reading when the label was triggered (-1 = not yet). */
  clock: number;
  fbT0: number;
  /** The label element is shown, and its opacity. */
  on: boolean;
  a: number;
}

/**
 * Record the Firebreak label every rAF against the renderer's animation clock (`clock`/`fbT0` are private fields
 * of ThreeRenderer, read through `__ember.renderer`, E2E only). The label's fade runs on that clock, so its age is
 * `clock - fbT0` exactly, however far the sim jumps per frame on CI.
 */
async function recordLabel(page: Page): Promise<void> {
  await page.evaluate(() => {
    const out: LabelRow[] = [];
    (window as unknown as { __fbRows: LabelRow[] }).__fbRows = out;
    const loop = (): void => {
      const e = window.__ember;
      const r = e?.renderer as { clock?: number; fbT0?: number } | null | undefined;
      const el = document.querySelector<HTMLElement>('.er3d-firebreak');
      const on = !!el && el.style.display !== 'none';
      if (e && r && typeof r.clock === 'number' && typeof r.fbT0 === 'number') {
        out.push({ t: e.world.time, clock: r.clock, fbT0: r.fbT0, on, a: on ? Number(el!.style.opacity || 1) : 0 });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/**
 * One deterministic seed-1 run drives every M3 story beat: the autopilot drops a backburn 12 m
 * before stream 1, shelters three rabbits and stays in the water until the refuge banks.
 * The beats are recorded as they happen (timeline, toasts, aria-live), then the fox walks back
 * into the fire so the run-over screen can be checked. Each test below asserts one outcome.
 */
test.describe.serial('M3 story beats on a backburned refuge (seed 1)', () => {
  let page: Page;
  let watch: ConsoleWatch;
  let rows: TimelineRow[] = [];
  let frames: FrameRow[] = [];
  let said: string[] = [];
  let shown: string[] = [];
  let remounted: string[] = [];
  let cues: Record<string, number> = {};
  let label: LabelRow[] = [];
  /** Rabbits saved (banked) by the time of the snapshot: the refuge banks once, so this is that bank's count. */
  let banked = 0;

  test.beforeAll(async ({ browser }) => {
    // Sim keeps real time: up to 150 s to bank, the escape, then up to 90 s walking into the fire.
    test.setTimeout(330_000);
    const use = test.info().project.use;
    page = await browser.newPage({ baseURL: use.baseURL, viewport: use.viewport ?? null });
    watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToasts(page);
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, STAY);
    await startRecorder(page);
    await recordLabel(page);
    await until(page, () => (window.__ember!.cues.refugeBanked ?? 0) > 0, 150_000, 'the refuge to bank');
    // Let the escape (ESCAPE_S 3.5 s) and the 8 s Firebreak pill play out.
    await until(page, () => !window.__ember!.world.followers.rabbits.some((r) => r.state === 'escaping' || r.state === 'banked'), 30_000, 'the escape to finish');
    // Then 3 more sim seconds and two drawn frames, so the recorders log the label going away.
    await simAdvance(page, 3);
    await nextFrames(page, 2);
    // The announcer releases one message per frame (≥ 1.5 s apart) and sets its text a frame later; give the
    // fire-stopped one time to come through at CI frame rates. Not an assertion: the test below reports it.
    await until(page, () => ((window as unknown as { __announced: string[] }).__announced ?? []).some((s) => /The fire stopped at your firebreak\.$/.test(s)), 30_000, 'the fire-stopped announcement').catch(() => undefined);
    rows = await timeline(page);
    label = await page.evaluate(() => (window as unknown as { __fbRows?: LabelRow[] }).__fbRows ?? []);
    frames = await frameTimeline(page);
    said = await announcements(page);
    shown = await toasts(page);
    remounted = await toastRemounts(page);
    cues = await page.evaluate(() => ({ ...window.__ember!.cues }) as Record<string, number>);
    banked = await page.evaluate(() => window.__ember!.world.score.saved);
    await walkIntoFire(page);
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test('the backburn shows the Firebreak label over the gap exactly once', () => {
    expect(cues.firebreak).toBe(1);
    // Rendered: one row per drawn frame (CI draws a frame every 1–3 s, with the sim catching up in between).
    expect(risingEdges(frames, (r) => r.fb)).toBe(1);
    const on = frames.filter((r) => r.fb);
    expect(on.length, 'the label was drawn').toBeGreaterThan(0);
    // Its fade runs on the renderer's animation clock: in over 0.4 s, full until 7 s, out by 8 s. Each drawn frame
    // is checked at its age on that clock (CI draws a frame every 1–3 s, so there may be only a few).
    const shownRows = label.filter((r) => r.on);
    const trace = shownRows.map((r) => `${r.t.toFixed(2)}/${(r.clock - r.fbT0).toFixed(2)}/${r.a}`).join(' ');
    expect(shownRows.length, 'the clock recorder saw the label').toBeGreaterThan(0);
    for (const r of shownRows) {
      const age = r.clock - r.fbT0;
      expect(r.fbT0, trace).toBeGreaterThanOrEqual(0);
      const want = age < 0.4 ? age / 0.4 : age < 7 ? 1 : 1 - (age - 7);
      expect(Math.abs(r.a - want), `it fades in to full opacity, then out at 7–8 s: ${trace}`).toBeLessThanOrEqual(0.002);
    }
    // World-anchored and alive for 8 s of its clock. In this run the fox runs on when the refuge banks, so the gap
    // scrolls out of view (and the label is culled) about 4.5 s in.
    expect(shownRows[shownRows.length - 1]!.clock - shownRows[0]!.fbT0, trace).toBeLessThan(8);
    const first = on[0]!;
    // Shown for more than 3 s: with frames this coarse, only the bracket from the last frame before it to the first
    // frame after it (sim time, which the scroll-out runs on) is known to contain the visible span.
    const i0 = frames.indexOf(first);
    const i1 = frames.indexOf(on[on.length - 1]!);
    const before = frames[i0 - 1] ?? first;
    const after = frames[i1 + 1] ?? on[on.length - 1]!;
    expect(after.t - before.t, trace).toBeGreaterThan(3);
  });

  test('the fire stopping at the firebreak is announced through the polite live region once', () => {
    const stopped = said.filter((s) => /The fire stopped at your firebreak\.$/.test(s));
    expect(stopped, said.join(' | ')).toHaveLength(1);
    expect(shown.filter((s) => /The fire stopped at your firebreak$/.test(s))).toHaveLength(1);
  });

  test('banked rabbits escape downstream: they are seen escaping, then removed', () => {
    expect(cues.rabbitsEscaping).toBeGreaterThanOrEqual(1);
    const firstEsc = rows.findIndex((r) => r.esc !== '');
    expect(firstEsc, 'an escaping phase is visible in state').toBeGreaterThan(-1);
    const ids = rows[firstEsc]!.esc.split(',');
    // Every rabbit the refuge banked escapes together (seed 1 banks 4 followers: 3 rabbits and a deer).
    expect(cues.refugeBanked, 'the refuge banked once').toBe(1);
    expect(banked, 'rabbits were banked').toBeGreaterThan(0);
    expect(ids.length, 'the escaping group is every banked rabbit').toBe(banked);
    const before = rows[firstEsc]!.rabbits;
    const gone = rows.slice(firstEsc).find((r) => r.esc === '');
    expect(gone, 'the escaping rabbits are later removed').toBeTruthy();
    expect(gone!.rabbits).toBeLessThanOrEqual(before - ids.length + 1); // a new idle rabbit may spawn meanwhile
    const lasted = gone!.t - rows[firstEsc]!.t;
    expect(lasted).toBeGreaterThan(2.5);
    expect(lasted).toBeLessThan(4.5);
  });

  test('the HUD reads "Fire stopped N m behind" while the front is held at the firebreak', () => {
    const held = frames.filter((r) => /^Fire stopped \d+ m behind$/.test(r.hudFire));
    expect(held.length, [...new Set(frames.map((r) => r.hudFire))].join(' | ')).toBeGreaterThan(0);
  });

  test('the run-over screen credits the backburn under "Saved by your backburn"', async () => {
    const stat = page.locator('.runover-stat').filter({ hasText: 'Saved by your backburn' });
    await expect(stat).toBeVisible();
    await expect(stat.locator('dd > span[aria-hidden="true"]')).toHaveText('1'); // count-up settles on 1
    await expect(stat.locator('dd > .sr-only')).toHaveText('1');
    expect(await page.evaluate(() => window.__ember!.world.over!.refugesProtected)).toBe(1);
  });

  test('a toast already on screen is not re-mounted (and re-animated) when another toast arrives or expires', () => {
    // BUG-1 regression (fixed): toasts are reconciled by id, so merges and expiries don't re-mount the others.
    expect(remounted, 'toasts re-inserted while already on screen').toEqual([]);
  });

  test('the whole run logs no console errors', () => {
    watch.expectClean();
  });
});

test.describe('M3 sparks callout (seed 3, fox standing still)', () => {
  test('"Sparks jumped the gap!" is shown and announced once when a spot fire lands near the fox', async ({ page }) => {
    // Sim keeps real time: up to 120 s for the callout, up to 90 s paused for the announcement, then up to 45 s of sim.
    test.setTimeout(330_000);
    const watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToasts(page);
    await open(page, { seed: 3 });
    await startRun(page, null);
    // The announcer releases one queued message per frame, ≥ 1.5 s apart and highest priority first. At CI frame
    // rates the sparks line (priority 6) can wait behind hints and other beats until the fox dies and the queue is
    // cleared, so pause on the first sim step after the toast: the sim stops, the announcer keeps draining.
    await page.evaluate(() => {
      const e = window.__ember!;
      e.onStep(() => {
        if (!((window as unknown as { __toasts?: string[] }).__toasts ?? []).includes('Sparks jumped the gap!')) return;
        e.onStep(null);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      });
    });
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    try {
      await expect(resume, 'paused after the sparks callout').toBeVisible({ timeout: 120_000 });
    } finally {
      await page.evaluate(() => window.__ember!.onStep(null)).catch(() => undefined);
    }
    expect(await toasts(page), 'the sparks toast').toContain('Sparks jumped the gap!');
    await until(page, () => ((window as unknown as { __announced: string[] }).__announced ?? []).includes('Sparks jumped the gap. The fire is behind you again.'), 90_000, 'the sparks announcement').catch(async (err: Error) => {
      const d = await page.evaluate(() => ({
        q: window.__ember!.announceQueue(),
        now: performance.now(),
        said: (window as unknown as { __announced: string[] }).__announced,
        region: document.querySelector('[role="status"][aria-live]')?.textContent ?? null,
        screen: document.querySelector<HTMLElement>('.app')?.dataset.screen ?? null,
      }));
      throw new Error(`${err.message}\n${JSON.stringify(d)}`);
    });
    // Keep running so a repeat (or a re-announcement) would be caught.
    await resume.click();
    await until(page, () => window.__ember!.world.over != null || window.__ember!.world.time > 45, 60_000, 'more run time');
    const shown = await toasts(page);
    const said = await announcements(page);
    expect(await page.evaluate(() => window.__ember!.cues.sparksJumped ?? 0)).toBeGreaterThanOrEqual(1);
    expect(shown.filter((s) => s === 'Sparks jumped the gap!'), shown.join(' | ')).toHaveLength(1);
    expect(said.filter((s) => s === 'Sparks jumped the gap. The fire is behind you again.'), said.join(' | ')).toHaveLength(1);
    watch.expectClean();
  });
});

test.describe('M3 audio lifecycle', () => {
  test('no AudioContext exists before a gesture, and exactly one, running, after Play and restarts', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page);
    await page.mouse.move(300, 300);
    await page.waitForTimeout(1000);
    const a0 = await page.evaluate(() => window.__ember!.audio()!);
    expect(a0.contexts).toBe(0);
    expect(a0.state).toBe('none');
    expect(watch.warnings.filter((w) => /AudioContext was not allowed/i.test(w))).toHaveLength(0);

    await startRun(page);
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.state)).toBe('running');
    expect(await page.evaluate(() => window.__ember!.audio()!.contexts)).toBe(1);

    for (let i = 0; i < 3; i++) await page.evaluate(() => window.__ember!.restart());
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart', exact: true }).click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__ember!.audio()!.contexts)).toBe(1);
    watch.expectClean();
  });

  test('pause fades the game buses and keeps the context running for UI sounds; resume restores them', async ({ page }) => {
    await open(page);
    await startRun(page);
    await until(page, () => window.__ember!.world.time > 1.2, 30_000, 'some play');
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busSfx)).toBeLessThan(0.05);
    const p = await page.evaluate(() => window.__ember!.audio()!);
    expect(p.busAmb).toBeLessThan(0.05);
    expect(p.state).toBe('running');
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__ember!.audio()!.busSfx)).toBeGreaterThan(0.9);
    expect(await page.evaluate(() => window.__ember!.audio()!.busAmb)).toBeGreaterThan(0.9);
  });
});
