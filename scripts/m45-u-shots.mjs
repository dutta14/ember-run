// M4.5 track U (UI and motion) fidelity-gate shots: title (+ How to play flyout), HUD calm and fire,
// refuge marker, pause, settings, run-over at 1×, 2× and 390 px mobile.
// Usage: npx vite build --outDir node_modules/.dist-u && npx vite preview --outDir node_modules/.dist-u --port 4336 --strictPort &
//        PREFIX=before node scripts/m45-u-shots.mjs docs/milestones/m4.5/screens http://localhost:4336/
// Env: PREFIX=before|after, SIZES=1x,2x,mobile, RUNS=title,run,over, SEED=1.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://localhost:4336/';
const prefix = process.env.PREFIX ?? 'after';
const seed = Number(process.env.SEED ?? 1);
const sizes = (process.env.SIZES ?? '1x,2x,mobile').split(',');
const runs = new Set((process.env.RUNS ?? 'title,run,over').split(','));
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const SIZE = {
  '1x': { viewport: { width: 1280, height: 720 }, dpr: 1 },
  '2x': { viewport: { width: 1280, height: 720 }, dpr: 2 },
  mobile: { viewport: { width: 390, height: 844 }, dpr: 2 },
};
const errors = [];

async function open(size, settings = {}) {
  const { viewport, dpr } = SIZE[size];
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => errors.push(`[${size}] ${e.message}`));
  await page.addInitScript((s) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false, ...s }));
  }, settings);
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(900);
  return page;
}
const shot = (page, id, name, size) => page.screenshot({ path: join(out, `U-${id}-${prefix}-${name}-${size}.png`) });
const simT = (page) => page.evaluate(() => window.__ember.world.time);
async function until(page, fn, arg, timeoutMs = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await page.evaluate(fn, arg)) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

for (const size of sizes) {
  if (runs.has('title')) {
    const page = await open(size);
    await page.waitForTimeout(1500);
    const open0 = await page.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout'));
    if (open0) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
    await shot(page, 'U6', 'title', size);
    await page.getByRole('button', { name: 'How to play', exact: true }).first().click();
    await page.waitForTimeout(600);
    await shot(page, 'U6', 'title-howto', size);
    await page.close();
  }
  if (runs.has('run')) {
    const page = await open(size);
    await page.waitForTimeout(1500);
    if (await page.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout'))) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 1 }));
    await until(page, () => window.__ember.world.time > 5);
    await shot(page, 'U1', 'hud-calm', size);
    await until(page, () => document.querySelectorAll('.hud-toast, .hud-hint').length >= 2, null, 30000);
    await shot(page, 'U2', 'toasts', size);
    const sheltered = await until(page, () => [...window.__ember.world.refuges].some((r) => r.state === 'sheltering'), null, 60000);
    if (sheltered) {
      await page.waitForTimeout(1500);
      await shot(page, 'U5', 'marker', size);
    }
    const banked = await until(page, () => [...window.__ember.world.refuges].some((r) => r.state === 'banked'), null, 30000);
    if (banked) {
      await page.waitForTimeout(250);
      await shot(page, 'U5', 'banked', size);
    }
    // Fire background behind the HUD: wait until the fire is close.
    await until(page, () => (window.__ember.world.snapshot().fireGap ?? 999) < 14, null, 60000);
    await shot(page, 'U3', 'hud-fire', size);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await shot(page, 'U7', 'pause', size);
    await page.getByRole('button', { name: /settings/i }).first().click();
    await page.waitForTimeout(500);
    await shot(page, 'U7', 'settings', size);
    await page.close();
    console.log(`${size}: run t ${await simT(page).catch(() => '?')}`);
  }
  if (runs.has('over')) {
    const page = await open(size);
    await page.waitForTimeout(1500);
    if (await page.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout'))) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Enter');
    // Stand still: the fire catches the fox.
    const over = await until(page, () => !!document.querySelector('.runover, [class*="run-over"], [class*="runover"]'), null, 120000);
    await page.waitForTimeout(1200);
    if (over) await shot(page, 'U7', 'runover', size);
    else console.log(`${size}: no run-over`);
    await page.close();
  }
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no page errors');
