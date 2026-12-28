import { expect, test, type Locator, type Page } from '@playwright/test';
import { ConsoleWatch, nextFrames, open, playPrompt, until, type OpenOptions } from './helpers';

/** The title screen's own prompt label (the How to play flyout has a second play button with the same label). */
const MAIN_PROMPT_LABEL = '.title-prompt:not(.title-flyout-play) .title-prompt-label';

/**
 * M3.6 minimal title: every [E2E] criterion in docs/milestones/m3.6/pm-spec.md.
 * Pass/fail comes from game state, DOM, focus and computed style.
 */

const PROGRESS_KEY = 'emberrun.progress';

/** A returning player (How to play starts closed) with a best score and some goals done. */
async function seedReturning(page: Page, objectives: Record<string, true> = { save3InRun: true, reach800: true }): Promise<void> {
  await page.addInitScript(
    ([key, objs]) => {
      if (!sessionStorage.getItem('__e2e_progress')) {
        sessionStorage.setItem('__e2e_progress', '1');
        localStorage.setItem(key, JSON.stringify({ v: 1, bestScore: 4151, bestDistance: 900, objectives: objs, hintsSeen: [] }));
      }
    },
    [PROGRESS_KEY, objectives] as const,
  );
}

const screenName = (page: Page): Promise<string | undefined> => page.evaluate(() => document.querySelector<HTMLElement>('.app')?.dataset.screen);
const runStarted = (page: Page): Promise<unknown> => until(page, () => document.querySelector<HTMLElement>('.app')?.dataset.screen === 'playing' && window.__ember!.world.time > 0.2, 30_000, 'the run to start');
const howTo = (page: Page) => page.getByRole('button', { name: 'How to play', exact: true });
const goals = (page: Page) => page.getByRole('button', { name: /^Goals, \d of \d done$/ });
/** aria-label, else the trimmed text, of the focused element. */
const focusedName = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '');
const settings = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true });

/**
 * The title is the same Solid DOM over either view, and an explicit `?renderer=2d` shows no notice, so the
 * title's layout, focus, keyboard and CSS checks use the 2D view: on CI's software WebGL a 3D frame costs
 * 1–3 s and every Playwright action waits on frames. Tests about the 3D view itself keep `open`.
 */
const open2d = (page: Page, opts: OpenOptions = {}): Promise<void> => open(page, { ...opts, query: 'renderer=2d' });

/** Wait for the title's one-shot entrance animations (not the looping pulse, flicker and motes) to end. */
const entranceDone = (page: Page): Promise<unknown> =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );

/**
 * `l`'s box in one snapshot taken once every finite animation on the page has finished (the title entrance, the
 * flyout-in scale, the sheet slide): a box read mid-animation includes a transient transform.
 */
const settledBox = (l: Locator): Promise<{ x: number; y: number; width: number; height: number; right: number; bottom: number }> =>
  l.evaluate(async (el) => {
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
    const b = el.getBoundingClientRect();
    return { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom };
  });

/** Nothing started: the game loop has drawn two more frames and the title is still up with the sim at 0. */
async function expectStillOnTitle(page: Page): Promise<void> {
  await nextFrames(page, 2);
  expect(await screenName(page)).toBe('title');
  expect(await page.evaluate(() => window.__ember!.world.time)).toBe(0);
}

test.describe('M3.6 title: layout and content (desktop)', () => {
  test('shows only the logo, wordmark, tagline, prompt, link row and best score, with the old title removed', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await seedReturning(page);
    await open(page);
    const col = page.locator('.title-col');
    await expect(page.getByRole('heading', { level: 1, name: 'Ember Run' })).toBeVisible();
    await expect(page.getByText('Outrun the fire. Bring them home.')).toBeVisible();
    await expect(playPrompt(page)).toHaveText('Press Enter to play');
    await expect(page.locator('.title-links > li')).toHaveCount(3);
    await expect(page.locator('.title-best')).toHaveText('Best: 4,151');
    // Nothing else visible in the column: every visible direct child is one of the six parts, plus the decorative
    // rule and the M4.5 ember motes (U-6/U-10, aria-hidden).
    const visible = await col.evaluate((c) =>
      Array.from(c.children)
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => el.className.split(' ')[0]),
    );
    expect(visible).toEqual(['title-motes', 'ember-logo', 'title-name', 'title-rule', 'title-tagline', 'title-prompt', 'title-links', 'title-best']);
    await expect(page.locator('#title-howto')).toBeHidden();
    await expect(page.locator('#title-goals')).toBeHidden();
    // AC 3: the M1 title pieces are gone.
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0);
    await expect(page.locator('.title-controls, .title-objectives, .title-howto-toggle, .title-side')).toHaveCount(0);
    // AC 7: the idle 3D scene is live behind the title.
    const info = await page.evaluate(() => window.__ember!.info());
    expect(info?.kind).toBe('3d');
    watch.expectClean();
  });

  test('the ember logo is a hidden, unfocusable inline SVG between 32 and 48 px', async ({ page }) => {
    await open2d(page);
    const logo = page.locator('.title-logo');
    await expect(logo).toHaveAttribute('aria-hidden', 'true');
    await expect(logo.locator('svg')).toHaveAttribute('focusable', 'false');
    const box = await settledBox(logo);
    expect(box.width).toBeGreaterThanOrEqual(32);
    expect(box.width).toBeLessThanOrEqual(48);
    expect(box.height).toBe(box.width);
    expect(await logo.evaluate((el) => el.tabIndex)).toBe(-1);
  });

  test('the SVG favicon is linked and served', async ({ page }) => {
    await open2d(page, { waitReady: false });
    // settled: the favicon link is static markup in index.html; nothing at runtime changes it.
    const href = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href');
    expect(href).toBeTruthy();
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('<svg');
  });

  test('the wordmark keeps its text for assistive tech and paints an ember-to-ash gradient', async ({ page }) => {
    await open2d(page);
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(h1).toHaveText('Ember Run');
    const style = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { image: cs.backgroundImage, clip: cs.backgroundClip || cs.getPropertyValue('-webkit-background-clip'), color: cs.color };
    });
    expect(style.image).toMatch(/linear-gradient/);
    expect(style.clip).toBe('text');
    expect(style.color).toBe('rgba(0, 0, 0, 0)');
    await expect(page.locator('.title-rule')).toHaveAttribute('aria-hidden', 'true');
  });
});

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`the wordmark is horizontally centred at ${vp.width}×${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await seedReturning(page);
    await open2d(page);
    const box = await settledBox(page.locator('.title-name'));
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThanOrEqual(4);
  });
}

test.describe('M3.6 title: play prompt', () => {
  test('the prompt has focus and Enter starts a run', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await expect(playPrompt(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await runStarted(page);
    await expect(page.locator('.hud')).toBeVisible();
  });

  test('Enter with focus on the page body starts a run', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Enter');
    await runStarted(page);
  });

  test('Space also starts a run but is never advertised', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    // innerText skips the closed flyout: Space is only named inside How to play's controls list.
    // Anchor first: a negative matcher passes on the first sample without the text, possibly before the copy renders.
    await expect(page.locator('.title-col')).toContainText('Press Enter to play', { useInnerText: true });
    await expect(page.locator('.title-col')).not.toContainText(/space/i, { useInnerText: true });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Space');
    await runStarted(page);
  });

  test('a mouse click on the prompt starts a run', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await playPrompt(page).click();
    await runStarted(page);
  });

  for (const name of ['How to play', 'Settings'] as const) {
    test(`Enter on a focused ${name} link activates the link and does not start a run`, async ({ page }) => {
      await seedReturning(page);
      await open2d(page);
      const link = page.getByRole('button', { name, exact: true });
      await link.focus();
      await page.keyboard.press('Enter');
      if (name === 'How to play') await expect(page.locator('#title-howto')).toBeVisible();
      else await expect(page.getByRole('dialog')).toBeVisible();
      await expectStillOnTitle(page);
    });
  }

  test('Enter on a focused Goals link opens Goals and does not start a run', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await goals(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#title-goals')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.locator('#title-goals')).toBeHidden();
    expect(await screenName(page)).toBe('title');
  });

  test('while the view loads the prompt is busy, links are disabled and extra presses never restart the run', async ({ page }) => {
    await seedReturning(page);
    await open(page, { waitReady: false });
    const prompt = playPrompt(page);
    await prompt.click();
    const busy = page.getByRole('button', { name: 'Drawing the forest…' });
    // One synchronous read of the pending state: the view can finish loading between separate awaits, which would
    // leave a later assertion waiting on a prompt that has already flipped back.
    const pending = await page.evaluate(() => {
      const p = document.querySelector('.title-prompt:not(.title-flyout-play)');
      if (p?.getAttribute('aria-busy') !== 'true') return null;
      const label = p.querySelector('.title-prompt-label');
      return {
        label: label?.textContent?.trim() ?? '',
        howToDisabled: document.querySelector('.title-link[aria-controls="title-howto"]')?.getAttribute('aria-disabled') ?? null,
        anim: label ? getComputedStyle(label).animationName : '',
      };
    });
    if (pending) {
      expect(pending).toEqual({ label: 'Drawing the forest…', howToDisabled: 'true', anim: 'none' });
      await page.keyboard.press('Enter');
      await busy.click({ timeout: 2_000 }).catch(() => undefined);
    } else {
      test.info().annotations.push({ type: 'note', description: 'the view was ready before the click: no pending state to observe' });
    }
    await runStarted(page);
    // A second play() would have swapped in a fresh world (steps restart from 0).
    const w0 = await page.evaluate(() => {
      (window as unknown as { __w0: unknown }).__w0 = window.__ember!.world;
      return window.__ember!.world.steps;
    });
    // Let the sim run on for 30 steps (a fixed 500 ms may not draw a frame on CI), or stop early if the world was swapped.
    await page.waitForFunction(
      (s0) => (window as unknown as { __w0: unknown }).__w0 !== window.__ember!.world || window.__ember!.world.steps > s0 + 30,
      w0,
      { timeout: 30_000, polling: 50 },
    );
    const same = await page.evaluate(() => (window as unknown as { __w0: unknown }).__w0 === window.__ember!.world);
    expect(same).toBe(true);
    expect(await page.evaluate(() => window.__ember!.world.steps)).toBeGreaterThan(w0);
  });

  test('the prompt pulses with normal motion', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const anim = await page.locator(MAIN_PROMPT_LABEL).evaluate((el) => getComputedStyle(el).animationName);
    expect(anim).toBe('title-pulse');
  });

  test('reduced motion stops the prompt pulse and the logo flicker', async ({ page }) => {
    await seedReturning(page);
    await open2d(page, { settings: { reducedMotion: true } });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const s = await page.evaluate(() => {
      const label = getComputedStyle(document.querySelector('.title-prompt:not(.title-flyout-play) .title-prompt-label')!);
      const glow = getComputedStyle(document.querySelector('.title-logo')!, '::before');
      const core = getComputedStyle(document.querySelector('.title-logo .ember-core')!);
      return { label: label.animationName, opacity: label.opacity, glow: glow.animationName, core: core.animationName };
    });
    // M4.96 design-spec (M96-13): static at full strength, so the prompt holds ≥ 4.5:1 contrast.
    expect(s).toEqual({ label: 'none', opacity: '1', glow: 'none', core: 'none' });
  });

  test('the OS reduced-motion preference also stops the pulse', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedReturning(page);
    await open2d(page, { settings: { reducedMotion: null } });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const anim = await page.locator(MAIN_PROMPT_LABEL).evaluate((el) => getComputedStyle(el).animationName);
    expect(anim).toBe('none');
  });
});

test.describe('M3.6 title: flyouts', () => {
  test('How to play opens a flyout with the steps and the keyboard controls; Esc closes it and returns focus', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    const link = howTo(page);
    await expect(link).toHaveAttribute('aria-expanded', 'false');
    await expect(link).toHaveAttribute('aria-controls', 'title-howto');
    await link.click();
    await expect(link).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator('#title-howto');
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('heading', { level: 2, name: 'How to play' })).toBeVisible();
    await expect(panel.locator('ol > li')).toHaveCount(4);
    await expect(panel.getByRole('heading', { level: 3, name: 'Controls' })).toBeVisible();
    await expect(panel.locator('.title-controls-list kbd').first()).toBeVisible();
    await expect(panel).toContainText('Shift dash');
    await expect(panel.locator('p.sr-only')).toContainText('Right arrow to push');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute('aria-expanded', 'false');
  });

  // M4.5 U-10: with How to play open, the duplicate title prompt is hidden and the panel's footer prompt
  // (M3.6 decision 14) carries the call to action, so it takes focus on a first launch.
  test('on first launch How to play is already open, the title prompt is hidden, the panel prompt has focus and Enter plays', async ({ page }) => {
    await open2d(page);
    const panel = page.locator('#title-howto');
    await expect(panel).toBeVisible();
    await expect(page.locator('.title-col > .title-prompt')).toBeHidden();
    const panelPlay = panel.getByRole('button', { name: /^Press Enter to play\s*, closes How to play$/ });
    await expect(panelPlay).toBeFocused();
    await page.keyboard.press('Enter');
    await runStarted(page);
  });

  test('Goals shows n/3 progress and opens a flyout with the objectives', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    const link = goals(page);
    await expect(link).toHaveText(/Goals\s*2\/3/);
    await expect(link).toHaveAccessibleName('Goals, 2 of 3 done');
    await expect(link).toHaveAttribute('aria-controls', 'title-goals');
    await link.click();
    const panel = page.locator('#title-goals');
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('heading', { level: 2, name: 'Level 1' })).toBeVisible();
    await expect(panel.locator('.obj-item')).toHaveCount(3);
    // The popover stays inside the viewport (clamped near the right edge). Measured once flyout-in has finished and
    // the web font is in: the 0.98 entrance scale shrinks the box and could hide a clamp bug. Polled, as a font swap
    // re-lays the panel.
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(async () => {
        const b = await settledBox(panel);
        return { x: b.x >= 15, right: b.right <= 1280 - 15, box: `${b.x}..${b.right}` };
      }, { message: 'the Goals popover is clamped 15 px inside the viewport' })
      .toMatchObject({ x: true, right: true });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(link).toBeFocused();
  });

  test('Settings opens the dialog, Enter never starts a run behind it, and closing returns focus to Settings', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await settings(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expectStillOnTitle(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(settings(page)).toBeFocused();
  });

  test('Tab goes prompt → How to play, and Enter opens it so Tab continues through its close and play buttons to Settings', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await expect(playPrompt(page)).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await focusedName(page)).toBe('How to play');
    await page.keyboard.press('Enter');
    await expect(page.locator('#title-howto')).toBeVisible();
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      order.push(await focusedName(page));
    }
    expect(order).toEqual(['Close how to play', 'Press Enter to play, closes How to play', 'Settings']);
  });

  test('on first launch Tab goes from the How to play prompt → Settings → Goals → its flyout', async ({ page }) => {
    await open2d(page); // first launch: How to play is open and its footer prompt has focus (M4.5 U-10)
    await expect(page.locator('#title-howto .title-flyout-play')).toBeFocused();
    const order: string[] = [];
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('Tab');
      order.push(await focusedName(page));
    }
    expect(order).toEqual(['Settings', 'Goals, 0 of 3 done']);
    await page.keyboard.press('Enter');
    await expect(page.locator('#title-goals')).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await focusedName(page)).toBe('Close goals');
  });
});

/** Orchestrator review: popovers are collision-aware (below, else above, else centred) and never clipped. */
for (const vp of [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 430, height: 860 },
  { width: 844, height: 390 },
]) {
  test.describe(`M3.6 title: flyouts inside the viewport at ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const [name, id] of [['How to play', 'title-howto'], ['Goals', 'title-goals']] as const) {
      test(`the ${name} flyout is fully inside the viewport with all its content visible without scrolling`, async ({ page }) => {
        await seedReturning(page);
        await open2d(page);
        await (name === 'Goals' ? goals(page) : howTo(page)).click();
        const panel = page.locator(`#${id}`);
        await expect(panel).toBeVisible();
        // Manrope swaps in from Google Fonts (the Linux fallback is wider) and re-lays the panel: wait for it first,
        // outside the poll, so a slow font load doesn't eat the poll's timeout.
        await page.evaluate(() => document.fonts.ready);
        // Placement and fit in one snapshot, measured only once the entrance (flyout-in's translate and 0.98 scale,
        // or the sheet slide) has finished, so no sample is a transient box. Each poll reports what is off; ''
        // means the panel is inside the viewport and does not scroll.
        await expect
          .poll(
            () =>
              panel.evaluate(async (el, v) => {
                await Promise.all(
                  document
                    .getAnimations()
                    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
                    .map((a) => a.finished.catch(() => undefined)),
                );
                const b = el.getBoundingClientRect();
                const fit = { over: el.scrollHeight - el.clientHeight, scroll: el.scrollHeight, client: el.clientHeight, manrope: document.fonts.check('500 15px Manrope') };
                const inside = b.left >= 0 && b.top >= 0 && b.right <= v.width + 0.5 && b.bottom <= v.height + 0.5;
                return [inside ? '' : `outside: ${b.left},${b.top} ${b.width}×${b.height}`, fit.over <= 1 ? '' : `scrolls: ${JSON.stringify(fit)}`]
                  .filter(Boolean)
                  .join('; ');
              }, vp),
            { message: `#${id} lies inside ${vp.width}×${vp.height} with all its content shown without scrolling` },
          )
          .toBe('');
        if (name === 'How to play') {
          await expect(panel.locator('ol > li').last()).toBeInViewport({ ratio: 1 });
          await expect(panel.locator('.title-controls-list li').last()).toBeInViewport({ ratio: 1 });
        }
      });
    }
  });
}

test.describe('M3.6 title: phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('flyouts are bottom sheets flush with the viewport bottom; a backdrop tap closes without starting', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await howTo(page).click();
    const panel = page.locator('#title-howto');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-layout', 'sheet');
    // Poll: the 300 ms sheet-in can run long when the GPU-heavy scene stalls frames.
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!;
        return Math.abs(box.y + box.height - 844);
      }, { message: "the sheet's bottom edge sits on the viewport bottom" })
      .toBeLessThanOrEqual(1);
    await expect(page.getByRole('heading', { level: 2, name: 'How to play' })).toBeFocused();
    await expect(panel).toContainText('Shift dash');
    // Tap the backdrop above the sheet, over the (covered) title column.
    const { y: top } = await settledBox(panel);
    await page.mouse.click(195, Math.min(top - 40, 200));
    await expect(panel).toBeHidden();
    await expectStillOnTitle(page);
    // Esc also closes the sheet.
    await goals(page).click();
    await expect(page.locator('#title-goals')).toHaveAttribute('data-layout', 'sheet');
    await page.keyboard.press('Escape');
    await expect(page.locator('#title-goals')).toBeHidden();
    await expect(goals(page)).toBeFocused();
  });
});

test.describe('M3.6 title: smallest phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('no horizontal scroll, a one-line wordmark and 44 px targets at 320×568', async ({ page }) => {
    await seedReturning(page);
    await open2d(page);
    await entranceDone(page);
    const m = await page.evaluate(() => {
      const t = document.querySelector<HTMLElement>('.title')!;
      const h1 = document.querySelector<HTMLElement>('.title-name')!;
      const fs = parseFloat(getComputedStyle(h1).fontSize);
      // The title prompt and links (the How to play footer prompt is also a .title-prompt, but its flyout is closed).
      const targets = Array.from(document.querySelectorAll<HTMLElement>('.title-col > .title-prompt, .title-link')).map((b) => {
        const r = b.getBoundingClientRect();
        return { w: r.width, h: r.height };
      });
      return {
        docScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        titleScroll: t.scrollWidth <= t.clientWidth,
        lines: h1.getBoundingClientRect().height / fs,
        h1Right: h1.getBoundingClientRect().right,
        targets,
      };
    });
    expect(m.docScroll).toBe(true);
    expect(m.titleScroll).toBe(true);
    expect(m.lines).toBeLessThan(1.5);
    expect(m.h1Right).toBeLessThanOrEqual(320);
    for (const t of m.targets) {
      expect(t.w).toBeGreaterThanOrEqual(44);
      expect(t.h).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('M3.6 title: touch (phone landscape)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('after a touch the prompt says "Tap to play", the flyout shows touch controls, and a tap starts a run', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await seedReturning(page);
    await open2d(page);
    await page.touchscreen.tap(20, 20);
    const prompt = page.getByRole('button', { name: 'Tap to play', exact: true });
    await expect(prompt).toBeVisible();
    await howTo(page).tap();
    const panel = page.locator('#title-howto');
    await expect(panel).toHaveAttribute('data-layout', 'sheet');
    await expect(panel).toContainText('Tap to jump');
    await expect(panel.locator('p.sr-only')).toContainText('Tap anywhere to jump');
    await page.getByRole('button', { name: 'Close how to play' }).tap();
    await expect(panel).toBeHidden();
    await prompt.tap();
    await runStarted(page);
    watch.expectClean();
  });
});
