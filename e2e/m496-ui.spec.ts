import { expect, test, type Locator, type Page } from '@playwright/test';
import { ConsoleWatch, SHELTER_NO_BURN, fastForwardUntil, open, simAdvance, startRun, until, type OpenOptions } from './helpers';

/**
 * M4.96 work package E (UI): pm-spec criteria 37–50 (M96-11 to M96-14). UI, layout, focus and toast checks
 * run on the 2D view: the Solid DOM is the same over either renderer and a 2D frame is cheap on CI.
 * Touch checks use a touch-emulated phone in landscape (844×390): a coarse pointer in portrait shows the
 * rotate prompt. The 390×844 panel checks use a fine pointer, like the audit shots.
 */

const sheetPlay = (page: Page) => page.locator('#title-howto .title-flyout-play');
const open2d = (page: Page, opts: OpenOptions = {}): Promise<void> => open(page, { ...opts, query: 'renderer=2d' });

/** A returning player: How to play starts closed. */
async function seedReturning(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__e2e_progress')) {
      sessionStorage.setItem('__e2e_progress', '1');
      localStorage.setItem('emberrun.progress', JSON.stringify({ v: 1, bestScore: 4151, bestDistance: 900, objectives: {}, hintsSeen: [] }));
    }
  });
}

const settingsBtn = (page: Page): Locator => page.getByRole('button', { name: 'Settings', exact: true });
const titleCol = (page: Page): Locator => page.locator('.title-col');
const opacityOf = (l: Locator): Promise<number> => l.evaluate((el) => Number(getComputedStyle(el).opacity));
/** Alpha of an element's computed background colour (1 for an opaque rgb()). */
const bgAlpha = (l: Locator): Promise<number> =>
  l.evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    const parts = m?.[1]?.split(/[ ,/]+/).filter(Boolean) ?? [];
    return parts.length >= 4 ? Number(parts[3]) : 1;
  });

/** Scroll state of a panel and its cue. */
const cueState = (panel: Locator) =>
  panel.evaluate((el) => {
    const cue = el.querySelector<HTMLElement>(':scope > .scroll-cue');
    const cs = cue ? getComputedStyle(cue) : null;
    return {
      overflows: el.scrollHeight - el.clientHeight > 8,
      more: el.getAttribute('data-more'),
      cueOpacity: cs ? Number(cs.opacity) : -1,
      cueHidden: cue?.getAttribute('aria-hidden') ?? null,
      cuePointer: cs?.pointerEvents ?? null,
      cueFocusable: cue ? cue.tabIndex >= 0 : null,
    };
  });

/** Wait for the 150 ms cue fade (and any dialog entrance) to finish. */
const settle = (page: Page): Promise<unknown> =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));

async function expectCueWhileMore(page: Page, panel: Locator): Promise<void> {
  await settle(page);
  const s = await cueState(panel);
  expect(s.cueHidden, 'the cue is decorative').toBe('true');
  expect(s.cuePointer).toBe('none');
  expect(s.cueFocusable).toBe(false);
  expect(s.overflows, 'the panel overflows at this viewport (the audit shot was clipped)').toBe(true);
  expect(s.more).toBe('true');
  await expect.poll(async () => (await cueState(panel)).cueOpacity).toBe(1);
}

async function scrollToEnd(page: Page, panel: Locator, back: Locator): Promise<void> {
  await panel.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(panel).toHaveAttribute('data-more', 'false');
  await expect.poll(async () => (await cueState(panel)).cueOpacity).toBe(0);
  // Back is fully inside the panel's visible box and is what a click there hits.
  const [p, b] = await Promise.all([panel.boundingBox(), back.boundingBox()]);
  expect(p && b).toBeTruthy();
  expect(b!.y).toBeGreaterThanOrEqual(p!.y);
  expect(b!.y + b!.height).toBeLessThanOrEqual(p!.y + p!.height);
  expect(b!.height).toBeGreaterThanOrEqual(44);
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent?.trim() ?? '', [b!.x + b!.width / 2, b!.y + b!.height - 4] as const);
  expect(hit).toBe(await back.textContent().then((t) => t?.trim()));
}

test.describe('M4.96 Settings from the title (desktop)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('dims the inert title column behind an opaque panel and restores it on Esc with focus back on Settings', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await seedReturning(page);
    await open2d(page);
    await settingsBtn(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect.poll(() => opacityOf(titleCol(page))).toBeLessThanOrEqual(0.15);
    expect(await titleCol(page).evaluate((el) => (el as HTMLElement).inert || el.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(await bgAlpha(dialog.locator('.pause-panel'))).toBeGreaterThanOrEqual(0.97);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => opacityOf(titleCol(page))).toBe(1);
    await expect(settingsBtn(page)).toBeFocused();
    watch.expectClean();
  });

  test('restores the title instantly under reduced motion', async ({ page }) => {
    await seedReturning(page);
    await open2d(page, { settings: { reducedMotion: true } });
    await settingsBtn(page).click();
    expect(await titleCol(page).evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s/);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    expect(await opacityOf(titleCol(page))).toBe(1);
  });

  test('keeps the keyboard controls and "Press Enter to play" on a fine pointer', async ({ page }) => {
    await open2d(page);
    await expect(page.locator('#title-howto .title-controls-list kbd').first()).toBeAttached();
    // First launch: How to play is open and the title prompt is hidden (M4.5 U-10), so the sheet's Play button is the prompt.
    await expect(sheetPlay(page)).toHaveAccessibleName(/^Press Enter to play/);
    await expect(sheetPlay(page).locator('.title-prompt-label')).toHaveText('Press Enter to play');
  });
});

test.describe('M4.96 phone portrait panels (390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('title Settings: dimmed title, cue while there is more below, and a clickable Back at the bottom', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await seedReturning(page);
    await open2d(page);
    await settingsBtn(page).click();
    const panel = page.locator('.pause--title .pause-panel');
    await expect(panel).toBeVisible();
    await expect.poll(() => opacityOf(titleCol(page))).toBeLessThanOrEqual(0.15);
    expect(await bgAlpha(panel)).toBeGreaterThanOrEqual(0.97);
    await expectCueWhileMore(page, panel);
    const back = panel.getByRole('button', { name: 'Back', exact: true });
    await scrollToEnd(page, panel, back);
    // Scrolling up shows the cue again.
    await panel.evaluate((el) => el.scrollTo({ top: 0 }));
    await expect(panel).toHaveAttribute('data-more', 'true');
    await back.scrollIntoViewIfNeeded();
    await back.click();
    await expect(panel).toBeHidden();
    await expect.poll(() => opacityOf(titleCol(page))).toBe(1);
    watch.expectClean();
  });

  test('pause → Settings shows the scroll cue on an opaque panel', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await startRun(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const panel = page.locator('.pause-panel');
    await expect(panel).toHaveAttribute('data-view', 'settings');
    expect(await bgAlpha(panel)).toBeGreaterThanOrEqual(0.97);
    await expectCueWhileMore(page, panel);
    await scrollToEnd(page, panel, panel.getByRole('button', { name: 'Back', exact: true }));
  });

});

test.describe('M4.96 touch phone (landscape 844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('lists the touch controls and says "Tap to play" from first load, before any input', async ({ page }) => {
    await open2d(page);
    const list = page.locator('#title-howto .title-controls-list');
    await expect(list).toContainText('Tap to jump');
    await expect(list.locator('kbd')).toHaveCount(0);
    // First launch: How to play is open and the title prompt is hidden (M4.5 U-10), so the sheet's Play button is the prompt.
    await expect(sheetPlay(page)).toHaveAccessibleName(/^Tap to play/);
    await expect(sheetPlay(page).locator('.title-prompt-label')).toHaveText('Tap to play');
  });

  test('first launch focuses the sheet\'s play button without a focus ring', async ({ page }) => {
    await open2d(page);
    const play = page.locator('.title-flyout-play');
    await expect(play).toBeFocused();
    expect(await play.evaluate((el) => el.matches(':focus-visible'))).toBe(false);
  });

  test('the How to play heading has no ring when opened by tap, and a ring when opened by keyboard', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    const howTo = page.getByRole('button', { name: 'How to play', exact: true });
    const heading = page.locator('#title-howto-heading');
    await howTo.tap();
    await expect(heading).toBeFocused();
    expect(await heading.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
    await page.keyboard.press('Escape');
    await expect(howTo).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading).toBeFocused();
    expect(await heading.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
  });
});

for (const vp of [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test.describe(`M4.96 run-over grid (${vp.name})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('every stat label is on one line and values in a row share a top edge', async ({ page }) => {
      await open2d(page);
      await startRun(page);
      await page.evaluate(() => {
        const e = window.__ember!;
        const send = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
        send('keydown', 'ArrowLeft');
        e.onStep((w) => {
          if (!w.over) return;
          send('keyup', 'ArrowLeft');
          e.onStep(null);
        });
      });
      await fastForwardUntil(page, (w) => !!w.over, { max: 90, label: 'run over' });
      const stats = page.locator('.runover-stat:not(.runover-stat--score)');
      await expect(stats.first()).toBeVisible();
      await expect(page.locator('.runover-stat dt', { hasText: 'Backburns held' })).toBeVisible();
      const rows = await stats.evaluateAll((els) =>
        els.map((el) => {
          const dt = el.querySelector('dt')!;
          const dd = el.querySelector('dd')!;
          const lh = parseFloat(getComputedStyle(dt).lineHeight) || parseFloat(getComputedStyle(dt).fontSize) * 1.3;
          return { label: dt.textContent ?? '', lines: Math.round(dt.getBoundingClientRect().height / lh), ddTop: dd.getBoundingClientRect().top, top: el.getBoundingClientRect().top };
        }),
      );
      for (const r of rows) expect(r.lines, r.label).toBe(1);
      for (let i = 0; i + 1 < rows.length; i += 2) {
        const [a, b] = [rows[i]!, rows[i + 1]!];
        expect(Math.abs(a.ddTop - b.ddTop), `${a.label} | ${b.label}`).toBeLessThanOrEqual(1);
      }
    });
  });
}

test.describe('M4.96 one Soaked toast', () => {
  test('never shows two Soaked rows while the fox shelters in a stream', async ({ page }) => {
    // Sample the toast stack on every drawn frame (rAF), in real time: fast-forward skips drawn frames.
    await page.addInitScript(() => {
      const w = window as unknown as { __soakedMax: number; __soakedFrames: number };
      w.__soakedMax = 0;
      w.__soakedFrames = 0;
      const tick = (): void => {
        const n = Array.from(document.querySelectorAll('.hud-toast')).filter((el) => /^Soaked\./.test(el.textContent?.trim() ?? '')).length;
        w.__soakedMax = Math.max(w.__soakedMax, n);
        if (n > 0) w.__soakedFrames++;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await open2d(page);
    await startRun(page, SHELTER_NO_BURN);
    // Fast-forward to the first stream, then watch the shelter (soak, hop, re-soak) in real frames.
    await fastForwardUntil(page, (w) => w.fox.x > w.refuges.all()[0]!.def.x0 - 30, { max: 90, label: 'the first stream ahead' });
    await until(page, () => (window as unknown as { __soakedFrames: number }).__soakedFrames > 0 || null, 60_000, 'a Soaked toast');
    await simAdvance(page, 6);
    const max = await page.evaluate(() => (window as unknown as { __soakedMax: number }).__soakedMax);
    expect(max, 'Soaked rows on screen at once').toBe(1);
  });
});
