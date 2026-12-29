// M9.975 P10 visual check: the scroll cue in every panel that uses it (pause menu, pause Settings, title Settings,
// How to play and Goals sheets), at 390 px portrait and phone landscape, reduced motion off and on. Each panel is shot
// at the top (cue showing) and scrolled to the end (cue gone, last row clear). Screens are local only (gitignored).
// Usage: npx vite build --outDir node_modules/.dist-p10 && npx vite preview --outDir node_modules/.dist-p10 --port 4410 --strictPort --host 127.0.0.1 &
//        node scripts/m9975-p10-shots.mjs docs/milestones/m9.975/screens http://127.0.0.1:4410/ [prefix]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m9.975/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4410/';
const prefix = process.argv[4] ?? 'p10';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];
const report = [];

const LAYOUTS = [
  { tag: 'portrait', viewport: { width: 390, height: 844 }, touch: false },
  { tag: 'landscape', viewport: { width: 844, height: 390 }, touch: true },
];

async function open(layout, reducedMotion) {
  const page = await browser.newPage({ viewport: layout.viewport, deviceScaleFactor: 2, ...(layout.touch ? { hasTouch: true, isMobile: true } : {}) });
  page.on('pageerror', (e) => errors.push(`[${layout.tag}] ${e.message}`));
  await page.addInitScript((rm) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: rm, reducedFlash: false, quality: 'low', sound: false, vibration: false }));
  }, reducedMotion);
  await page.goto(`${base}?seed=4&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
  // The debug readouts (needed for the hook) would sit over the panels.
  await page.addStyleTag({ content: 'pre, .app-debug { visibility: hidden !important; }' });
  return page;
}

/** Shoot the visible scroll box at its top and at its end, and record whether the cue shows and the last row clears it. */
async function both(page, box, name) {
  const loc = page.locator(box).first();
  await loc.evaluate((el) => (el.scrollTop = 0));
  await page.waitForTimeout(250);
  const top = await loc.evaluate((el) => el.dataset.more);
  await page.screenshot({ path: join(out, `${prefix}-${name}-top.png`) });
  await loc.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.waitForTimeout(250);
  const end = await loc.evaluate((el) => {
    const cue = el.querySelector(':scope > .scroll-cue');
    const kids = Array.from(el.children).filter((c) => c !== cue && getComputedStyle(c).display !== 'none');
    const last = kids[kids.length - 1];
    const lastBottom = last ? last.getBoundingClientRect().bottom : 0;
    const cueTop = cue ? cue.getBoundingClientRect().top : Infinity;
    return { more: el.dataset.more, clear: lastBottom <= cueTop + 0.5, gap: Math.round(cueTop - lastBottom) };
  });
  await page.screenshot({ path: join(out, `${prefix}-${name}-end.png`) });
  report.push(`${name}: top data-more=${top}; end data-more=${end.more}, last row clear of cue=${end.clear} (${end.gap}px)`);
}

for (const layout of LAYOUTS) {
  for (const rm of [false, true]) {
    const tag = `${layout.tag}-rm${rm ? 'on' : 'off'}`;
    let page = await open(layout, rm);
    // Title flyouts (sheets on a phone).
    for (const [label, cls] of [
      ['How to play', '.title-flyout--howto'],
      ['Goals', '.title-flyout--goals'],
    ]) {
      // A first visit opens How to play by itself.
      if (!(await page.locator(`${cls}:not([hidden])`).count())) {
        await page.getByRole('button', { name: label, exact: false }).first().click();
        await page.waitForTimeout(400);
      }
      {
        if (await page.locator(`${cls}:not([hidden])`).count()) await both(page, `${cls}:not([hidden])`, `${tag}-${label.replace(/\s+/g, '').toLowerCase()}`);
        await page.locator(`${cls} .title-flyout-close`).click();
        await page.waitForTimeout(300);
      }
    }
    // Title Settings.
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.waitForTimeout(400);
    await both(page, '.pause-panel', `${tag}-title-settings`);
    await page.close();

    // In-run pause menu and its Settings.
    page = await open(layout, rm);
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await both(page, '.pause-panel', `${tag}-pause`);
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.waitForTimeout(400);
    await both(page, '.pause-panel', `${tag}-pause-settings`);
    await page.close();
  }
}

await browser.close();
console.log(report.join('\n'));
if (errors.length) {
  console.log(`page errors:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
