import { expect, test, type Page } from '@playwright/test';
import {
  ConsoleWatch,
  STAY,
  announcements,
  fastForward,
  fastForwardUntil,
  nextFrames,
  open,
  recordAnnouncements,
  recordLeavers,
  risingEdges,
  simAdvance,
  startRecorder,
  startRun,
  toasts,
  until,
  type FrameRow,
  type LeaverRow,
  type TimelineRow,
} from './helpers';

/** One drawn frame of the Firebreak label, aged on the Three renderer's own animation clock. */
interface LabelRow {
  /** Sim time (s). */
  t: number;
  /** Seconds since the label triggered on the renderer's animation clock (`labels.firebreakAgeS`); null = not yet. */
  age: number | null;
  /** The label element is shown, and its opacity. */
  on: boolean;
  a: number;
}

/**
 * Record the Firebreak label every rAF with its age on the renderer's animation clock (`labels.firebreakAgeS` from
 * the typed `__ember.diagnostics()`). The label's fade runs on that clock, so the age is exact however far the sim
 * jumps per frame on CI. The opacity is read from the label element itself (what the player sees).
 */
async function recordLabel(page: Page): Promise<void> {
  await page.evaluate(() => {
    const out: LabelRow[] = [];
    (window as unknown as { __fbRows: LabelRow[] }).__fbRows = out;
    const loop = (): void => {
      const e = window.__ember;
      const d = e?.diagnostics();
      const el = document.querySelector<HTMLElement>('.er3d-firebreak');
      const on = !!el && el.style.display !== 'none';
      if (e && d?.kind === '3d') out.push({ t: e.world.time, age: d.labels.firebreakAgeS, on, a: on ? Number(el!.style.opacity || 1) : 0 });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/**
 * helpers.recordToasts, also scanned after every sim step. Its MutationObserver only runs between tasks, so during
 * a fast-forward (one synchronous call) it would see just the final DOM; the stack updates its DOM synchronously,
 * so a scan from the step tap sees every toast and re-mount as it happens. Wraps `__ember.onStep` so the scan runs
 * whatever else is tapping the step (the recorder, walking into the fire). Call before `open`; read with the same
 * `toasts` reader (`__toastRemounts` is read in the story snapshot).
 */
async function recordToastsEveryStep(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __toasts: string[]; __toastRemounts: string[]; __scanToasts: () => void };
    w.__toasts = [];
    w.__toastRemounts = [];
    const seen = new WeakSet<Node>();
    let before = new Set<string>();
    w.__scanToasts = () => {
      const now = new Set<string>();
      document.querySelectorAll('.hud-toast').forEach((el) => {
        const text = el.textContent?.trim() ?? '';
        // The stack's row key: a new node for a key already on screen is a re-mount.
        const key = (el as HTMLElement).dataset.key ?? text;
        now.add(key);
        if (seen.has(el)) return;
        seen.add(el);
        (before.has(key) ? w.__toastRemounts : w.__toasts).push(text);
      });
      before = now;
    };
    new MutationObserver(() => w.__scanToasts()).observe(document, { childList: true, subtree: true, characterData: true });
  });
}

/** After `open`: route every step tap through the toast scan (see `recordToastsEveryStep`). */
async function scanToastsEveryStep(page: Page): Promise<void> {
  await page.evaluate(() => {
    const e = window.__ember!;
    const scan = (window as unknown as { __scanToasts: () => void }).__scanToasts;
    const set = e.onStep.bind(e);
    e.onStep = (fn) =>
      set((w) => {
        fn?.(w);
        scan();
      });
    e.onStep(null);
  });
}

/**
 * helpers.walkIntoFire, fast-forwarded: the same per-step steering toward the fire front (hopping out of water),
 * run without drawing until the heat ends the run (at most 90 s of sim).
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
    e.onStep((w) => {
      if (w.over) {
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
  await fastForwardUntil(page, (w) => !!w.over, { max: 90, label: 'run over from heat' });
}

/** Resolves once the live region has been quiet for 300 ms: the announcer's 50 ms clear-and-set timers are done. */
const announcerSettled = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        // settled: a quiet-period detector, not a sleep: every live-region mutation restarts the 300 ms window.
        let t = setTimeout(done, 300);
        const mo = new MutationObserver(() => {
          clearTimeout(t);
          // settled: restarts the 300 ms quiet window on each live-region mutation (see above).
          t = setTimeout(done, 300);
        });
        function done(): void {
          mo.disconnect();
          resolve();
        }
        document.querySelectorAll('[aria-live]').forEach((el) => mo.observe(el, { childList: true, characterData: true, subtree: true }));
      }),
  );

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
  let leavers: LeaverRow[] = [];

  test.beforeAll(async ({ browser }) => {
    // Real frames only around the drawn beats (the Firebreak label, the held front and the bank); the rest is
    // fast-forwarded. Low quality: the label, HUD and recorders are the same on every tier, with ~3× the frames.
    test.setTimeout(240_000);
    const use = test.info().project.use;
    page = await browser.newPage({ baseURL: use.baseURL, viewport: use.viewport ?? null, deviceScaleFactor: use.deviceScaleFactor });
    watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToastsEveryStep(page);
    await open(page);
    await scanToastsEveryStep(page);
    await startRun(page, STAY);
    await startRecorder(page);
    await recordLabel(page);
    // To ≈ 3 s (25 m at ~8.4 m/s) before the autopilot drops the backburn, so the label's whole fade-in is drawn.
    await fastForwardUntil(page, (w, a) => {
      const r = w.refuges.get(a.id);
      return !!r && w.fox.x >= r.def.x0 - a.off - 25;
    }, { max: 60, pause: true, label: 'just before the backburn', args: { id: STAY.refuge, off: STAY.backburnOffset ?? 0 } });
    // Read while paused on that step: playing on, one CI frame (up to ~3 s of sim) could already land the backburn.
    expect(await page.evaluate(() => window.__ember!.cues.firebreak ?? 0), 'the backburn is still ahead').toBe(0);
    // Escape resumes from the pause menu (a click waits on several slow frames).
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeHidden();
    await until(page, () => (window.__ember!.cues.firebreak ?? 0) > 0, 60_000, 'the backburn');
    // A few seconds of drawn frames with the label up (fade-in and full opacity).
    await simAdvance(page, 4);
    // Seed 1 STAY: the fire stops at the firebreak at ≈ 49.3 s. Draw from a few seconds before it (if the label's
    // frames haven't already got there), through the bank.
    await fastForwardUntil(page, (w) => w.time >= 45, { max: 60, label: 'just before the fire stops' });
    // M9.99: the leavers on every drawn frame from here (passive; m999-exit samples them densely).
    await recordLeavers(page);
    await until(page, () => (window.__ember!.cues.refugeBanked ?? 0) > 0, 90_000, 'the refuge to bank');
    // Let the escape (ESCAPE_S 3.5 s) and the 8 s Firebreak pill play out.
    await until(page, () => !window.__ember!.world.followers.rabbits.some((r) => r.state === 'escaping' || r.state === 'banked'), 30_000, 'the escape to finish');
    // Then 3 more sim seconds and two drawn frames, so the recorders log the label going away.
    await simAdvance(page, 3);
    await nextFrames(page, 2);
    // The announcer releases one message per frame (≥ 1.5 s apart) and sets its text a frame later; give the
    // fire-stopped one time to come through at CI frame rates. Not an assertion: the test below reports it.
    await until(page, () => ((window as unknown as { __announced: string[] }).__announced ?? []).some((s) => /The fire stopped at your firebreak\.$/.test(s)), 30_000, 'the fire-stopped announcement').catch(() => undefined);
    // Every record in one page snapshot: the run plays on between reads, so separate reads could pair a cue count
    // or the saved total with histories from a different moment.
    ({ rows, label, frames, said, shown, remounted, cues, banked, leavers } = await page.evaluate(() => {
      const g = window as unknown as {
        __tl?: TimelineRow[];
        __fbRows?: LabelRow[];
        __tlf?: FrameRow[];
        __announced?: string[];
        __toasts?: string[];
        __toastRemounts?: string[];
        __leaverRows?: LeaverRow[];
      };
      return {
        rows: g.__tl ?? [],
        label: g.__fbRows ?? [],
        frames: g.__tlf ?? [],
        said: g.__announced ?? [],
        shown: g.__toasts ?? [],
        remounted: g.__toastRemounts ?? [],
        cues: { ...window.__ember!.cues } as Record<string, number>,
        banked: window.__ember!.world.score.saved,
        leavers: g.__leaverRows ?? [],
      };
    }));
    await walkIntoFireFast(page);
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
    const trace = shownRows.map((r) => `${r.t.toFixed(2)}/${r.age?.toFixed(2) ?? 'null'}/${r.a}`).join(' ');
    expect(shownRows.length, 'the clock recorder saw the label').toBeGreaterThan(0);
    for (const r of shownRows) {
      expect(r.age, trace).not.toBeNull();
      const age = r.age!;
      expect(age, trace).toBeGreaterThanOrEqual(0);
      const want = age < 0.4 ? age / 0.4 : age < 7 ? 1 : 1 - (age - 7);
      expect(Math.abs(r.a - want), `it fades in to full opacity, then out at 7–8 s: ${trace}`).toBeLessThanOrEqual(0.002);
    }
    // World-anchored and alive for 8 s of its clock. In this run the fox runs on when the refuge banks, so the gap
    // scrolls out of view (and the label is culled) about 4.5 s in.
    expect(shownRows[shownRows.length - 1]!.age!, trace).toBeLessThan(8);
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

  // D17 (M9.99): stale since the swim downstream was removed, rewritten rather than weakened. The sim assertions hold
  // unchanged (the sim is unchanged); the drawn ones read the leavers recorded on every drawn frame.
  test('banked animals climb out and walk off over the burnt ground', () => {
    expect(cues.rabbitsEscaping).toBeGreaterThanOrEqual(1);
    const firstEsc = rows.findIndex((r) => r.esc !== '');
    expect(firstEsc, 'an escaping phase is visible in state').toBeGreaterThan(-1);
    const ids = rows[firstEsc]!.esc.split(',');
    // Every animal the refuge banked escapes together (seed 1 banks 4 followers: 3 rabbits and a deer).
    expect(cues.refugeBanked, 'the refuge banked once').toBe(1);
    expect(banked, 'rabbits were banked').toBeGreaterThan(0);
    expect(ids.length, 'the escaping group is every banked rabbit').toBe(banked);
    const before = rows[firstEsc]!.rabbits;
    const gone = rows.slice(firstEsc).find((r) => r.esc === '');
    expect(gone, 'the escaping rabbits are later removed').toBeTruthy();
    expect(gone!.rabbits).toBeLessThanOrEqual(before - ids.length + 1); // a new idle rabbit may spawn meanwhile
    const escAt = rows[firstEsc]!.t;
    const lasted = gone!.t - escAt;
    expect(lasted).toBeGreaterThan(2.5);
    expect(lasted).toBeLessThan(4.5);
    // Drawn: leavers were seen; none in the water once out of the climb; each walks off with z never rising; none left
    // by 9 s after escape start (the recorder runs on to ≥ 6.5 s after it; a CI frame can carry up to 4 s of sim).
    const trace = leavers.map((r) => `${r.t.toFixed(2)}:${r.leavers.map((l) => `${l.id}/${l.phase}/${l.z.toFixed(2)}`).join(',')}`).join(' ');
    expect(leavers.some((r) => r.leavers.length > 0), `leavers drawn: ${trace}`).toBe(true);
    const lastZ = new Map<number, number>();
    for (const r of leavers) {
      for (const l of r.leavers) {
        if (l.phase !== 'climbOut') expect(l.inWater, `out of the water: ${trace}`).toBe(false);
        if (l.phase !== 'walkOff') continue;
        expect(l.onBurnt || l.fallback, `on burnt ground: ${trace}`).toBe(true);
        expect(l.z, `z never rises: ${trace}`).toBeLessThanOrEqual((lastZ.get(l.id) ?? Infinity) + 1e-6);
        lastZ.set(l.id, l.z);
      }
    }
    const late = leavers.filter((r) => r.t >= escAt + 9);
    for (const r of late) expect(r.leavers, `gone by 9 s: ${trace}`).toEqual([]);
    expect(leavers.at(-1)?.leavers, `none left at the snapshot: ${trace}`).toEqual([]);
  });

  test('the HUD reads "Fire stopped N m behind" while the front is held at the firebreak', () => {
    const held = frames.filter((r) => /^Fire stopped \d+ m behind$/.test(r.hudFire));
    expect(held.length, [...new Set(frames.map((r) => r.hudFire))].join(' | ')).toBeGreaterThan(0);
  });

  test('the run-over screen credits the backburn under "Backburns held"', async () => {
    const stat = page.locator('.runover-stat').filter({ hasText: 'Backburns held' });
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
    // The sim is fast-forwarded; only the paused announcement wait runs in real time. Nothing drawn is under test,
    // so the helpers' default Low (cheapest frames).
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToastsEveryStep(page);
    await open(page, { seed: 3 });
    await scanToastsEveryStep(page);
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
      // Stops early when the tap pauses the game.
      await fastForward(page, 120);
      await expect(resume, 'paused after the sparks callout').toBeVisible();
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
    await fastForwardUntil(page, (w) => w.over != null || w.time > 45, { max: 60, label: 'more run time' });
    // Messages released during the fast-forward are still on the announcer's clear-and-set timers.
    await announcerSettled(page);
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
    // A few game frames after the (non-gesture) mouse move.
    await nextFrames(page, 3);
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
    await page.waitForFunction(() => window.__ember!.world.steps > 0, null, { timeout: 30_000 });
    await nextFrames(page, 2);
    expect(await page.evaluate(() => window.__ember!.audio()!.contexts)).toBe(1);
    watch.expectClean();
  });

  test('pause fades the game buses and keeps the context running for UI sounds; resume restores them', async ({ page }) => {
    await open(page);
    await startRun(page);
    await fastForward(page, 1.2);
    await page.keyboard.press('Escape');
    // Both buses in one snapshot per poll: the fades run on the audio clock, so a separate later read of the
    // ambience bus could catch it mid-fade.
    const buses = (): Promise<{ sfx: number; amb: number; state: string }> =>
      page.evaluate(() => {
        const a = window.__ember!.audio()!;
        return { sfx: a.busSfx, amb: a.busAmb, state: a.state };
      });
    const loudest = async (): Promise<number> => {
      const b = await buses();
      return Math.max(b.sfx, b.amb);
    };
    const quietest = async (): Promise<number> => {
      const b = await buses();
      return Math.min(b.sfx, b.amb);
    };
    await expect.poll(loudest, { message: 'the effects and ambience buses fade out' }).toBeLessThan(0.05);
    expect((await buses()).state, 'the context keeps running for UI sounds').toBe('running');
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect.poll(quietest, { message: 'the effects and ambience buses come back' }).toBeGreaterThan(0.9);
  });
});
