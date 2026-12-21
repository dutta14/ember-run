// M4 T3 wind and smoke: screenshots of a wind warning, a gust and thick smoke (3D High, plus the 2D veil).
// Usage: npx vite build --outDir node_modules/.dist-t3 && npx vite preview --outDir node_modules/.dist-t3 --port 4329 --strictPort &
//        node scripts/m4-weather-shots.mjs docs/milestones/m4/screens http://localhost:4329/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4/screens');
const base = process.argv[3] ?? 'http://localhost:4329/';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

async function open(renderer) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=7&debug=1&renderer=${renderer}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window.__ember?.world.time ?? 0) > 0, null, { timeout: 10000 });
  // Run right so the fire is behind and the scene has moved on from the start.
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(6000);
  return page;
}

const state = (page) => page.evaluate(() => {
  const w = window.__ember.world;
  const s = w.snapshot();
  return { t: w.time.toFixed(1), x: w.fox.x.toFixed(0), wind: s.wind.toFixed(2), smoke: s.smoke.toFixed(2), trend: s.windTrend, info: window.__ember.info() };
});

const p3 = await open('3d');
await p3.evaluate(() => {
  const w = window.__ember.world.weather;
  w.untilNext = 0.1;
});
await p3.waitForFunction(() => window.__ember.world.weather.shift?.phase === 'warning');
// KIND=gust|lull forces the shift kind (debug only) so both can be captured on one seed.
if (process.env.KIND) await p3.evaluate((k) => { window.__ember.world.weather.shift.kind = k; }, process.env.KIND);
const kind = await p3.evaluate(() => window.__ember.world.weather.shift.kind);
await p3.waitForTimeout(3300);
console.log('warning', kind, await state(p3));
await p3.screenshot({ path: join(out, `t3-warning-${kind}.png`) });
await p3.waitForFunction(() => window.__ember.world.weather.shift?.phase === 'active');
await p3.waitForTimeout(3000);
console.log('active', kind, await state(p3));
await p3.screenshot({ path: join(out, `t3-active-${kind}.png`) });
// Thick smoke: pin the sim smoke at 1 every frame.
await p3.evaluate(() => {
  const pin = () => {
    window.__ember.world.smoke.value = 1;
    requestAnimationFrame(pin);
  };
  pin();
});
await p3.waitForTimeout(2500);
console.log('smoke', await state(p3));
await p3.screenshot({ path: join(out, 't3-smoke-3d.png') });
const p2 = await open('2d');
await p2.evaluate(() => {
  const pin = () => {
    window.__ember.world.smoke.value = 1;
    requestAnimationFrame(pin);
  };
  pin();
});
await p2.waitForTimeout(2500);
await p2.screenshot({ path: join(out, 't3-smoke-2d.png') });
console.log('errors', errors);
await browser.close();
