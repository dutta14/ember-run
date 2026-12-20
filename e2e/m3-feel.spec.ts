import { expect, test, type Page } from '@playwright/test';
import {
  ConsoleWatch,
  STAY,
  announcements,
  open,
  recordAnnouncements,
  recordToasts,
  risingEdges,
  startRecorder,
  startRun,
  timeline,
  toastRemounts,
  toasts,
  until,
  walkIntoFire,
  type TimelineRow,
} from './helpers';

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
  let said: string[] = [];
  let shown: string[] = [];
  let remounted: string[] = [];
  let cues: Record<string, number> = {};

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(200_000);
    const use = test.info().project.use;
    page = await browser.newPage({ baseURL: use.baseURL, viewport: use.viewport ?? null });
    watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToasts(page);
    await open(page, { settings: { quality: 'high' } });
    await startRun(page, STAY);
    await startRecorder(page);
    await until(page, () => (window.__ember!.cues.refugeBanked ?? 0) > 0, 150_000, 'the refuge to bank');
    // Let the escape (ESCAPE_S 3.5 s) and the 8 s Firebreak pill play out.
    await until(page, () => !window.__ember!.world.followers.rabbits.some((r) => r.state === 'escaping' || r.state === 'banked'), 20_000, 'the escape to finish');
    await page.waitForTimeout(3000);
    rows = await timeline(page);
    said = await announcements(page);
    shown = await toasts(page);
    remounted = await toastRemounts(page);
    cues = await page.evaluate(() => ({ ...window.__ember!.cues }) as Record<string, number>);
    await walkIntoFire(page);
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test('the backburn shows the Firebreak label over the gap exactly once', () => {
    expect(cues.firebreak).toBe(1);
    expect(risingEdges(rows, (r) => r.fb)).toBe(1);
    const on = rows.filter((r) => r.fb);
    const trace = on.map((r) => `${r.t.toFixed(2)}/${r.fbA}`).join(' ');
    expect(Math.max(...on.map((r) => r.fbA)), `it fades in to full opacity: ${trace}`).toBe(1);
    // World-anchored and alive for 8 s. In this run the fox runs on when the refuge banks, so the gap
    // scrolls out of view (and the label is culled) about 4.5 s in. It never outlives 8 s.
    const visibleFor = on[on.length - 1]!.wall - on[0]!.wall;
    expect(visibleFor, trace).toBeGreaterThan(3);
    expect(visibleFor, trace).toBeLessThan(8.6);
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
    expect(ids.length).toBe(3);
    const before = rows[firstEsc]!.rabbits;
    const gone = rows.slice(firstEsc).find((r) => r.esc === '');
    expect(gone, 'the escaping rabbits are later removed').toBeTruthy();
    expect(gone!.rabbits).toBeLessThanOrEqual(before - ids.length + 1); // a new idle rabbit may spawn meanwhile
    const lasted = gone!.t - rows[firstEsc]!.t;
    expect(lasted).toBeGreaterThan(2.5);
    expect(lasted).toBeLessThan(4.5);
  });

  test('the HUD reads "Fire stopped N m behind" while the front is held at the firebreak', () => {
    const held = rows.filter((r) => /^Fire stopped \d+ m behind$/.test(r.hudFire));
    expect(held.length, [...new Set(rows.map((r) => r.hudFire))].join(' | ')).toBeGreaterThan(0);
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
    test.setTimeout(150_000);
    const watch = new ConsoleWatch(page);
    await recordAnnouncements(page);
    await recordToasts(page);
    await open(page, { seed: 3 });
    await startRun(page, null);
    await until(page, () => ((window as unknown as { __toasts: string[] }).__toasts ?? []).includes('Sparks jumped the gap!'), 120_000, 'the sparks callout');
    // Keep running so a repeat (or a re-announcement) would be caught.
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
    await page.waitForTimeout(1200);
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
