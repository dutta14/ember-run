// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.
// M4.5 track W (ground and water) scratch: before/after close-ups + High 1× perf.
// Usage: npx vite build --outDir node_modules/.dist-w && npx vite preview --outDir node_modules/.dist-w --port 4334 --strictPort &
//        PREFIX=before node scripts/w-shots.mjs docs/milestones/m4.5/screens http://localhost:4334/
// Env: RUNS=calm,fire,ash,perf  SEED=1
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://localhost:4334/';
const prefix = process.env.PREFIX ?? 'after';
const runs = new Set((process.env.RUNS ?? 'calm,fire,ash,perf').split(','));
const seed = Number(process.env.SEED ?? 1);
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const errors = [];

async function open(dpr = 2) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  // A first-visit "How to play" panel may take the first Enter; press again until the run starts.
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__ember.world.time)) === 0; i++) {
    await page.keyboard.press('Escape');
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
  }
  return page;
}

/** Full frame at 1× (css scale) and a 2× crop centred on (cx, cy) css px. */
async function shoot(page, id, name, cx, cy) {
  await page.screenshot({ path: join(out, `W-${id}-${prefix}-${name}-1x.png`), scale: 'css' });
  const x = Math.max(0, Math.min(1280 - 640, Math.round(cx - 320)));
  const y = Math.max(0, Math.min(720 - 360, Math.round(cy - 180)));
  await page.screenshot({ path: join(out, `W-${id}-${prefix}-${name}-2x.png`), clip: { x, y, width: 640, height: 360 } });
}

const fox = (page) => page.evaluate(() => {
  const e = window.__ember;
  const w = e.world;
  const s = w.snapshot();
  return { t: w.time, x: w.fox.x, inWater: !!w.fox.inWater, gap: s.fireGap, box: e.info()?.foxBox ?? null, draws: e.info()?.drawCalls };
});

async function waitFor(page, pred, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await fox(page);
    if (pred(s)) return s;
    await page.waitForTimeout(200);
  }
  return fox(page);
}

if (runs.has('calm')) {
  const page = await open();
  // Title-to-run calm: ground, grass, rocks near the start, before the fire arrives.
  await page.waitForTimeout(2500);
  let s = await fox(page);
  await shoot(page, 'W10', 'calm-ground', 640, 560);
  await shoot(page, 'W6', 'grass', s.box ? s.box[0] : 640, s.box ? s.box[2] : 500);
  await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 60 }));
  await page.waitForTimeout(3000);
  await shoot(page, 'W7', 'rocks', 640, 520);
  // Teleport next to the first stream while the fire is still far behind (a calm stream).
  await page.evaluate(() => {
    const w = window.__ember.world;
    const r = w.terrain.refuges[0];
    w.fox.x = r.x0 - 5;
    w.fox.y = w.terrain.heightAt(w.fox.x);
  });
  s = await waitFor(page, (q) => q.inWater);
  await page.waitForTimeout(2500);
  s = await fox(page);
  console.log('calm stream', JSON.stringify(s));
  await shoot(page, 'W1', 'stream-calm', s.box ? s.box[0] : 640, s.box ? s.box[2] : 500);
  await shoot(page, 'W8', 'calm-ray', 640, 300);
  await page.close();
}

if (runs.has('fire')) {
  const page = await open();
  await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 120 }));
  let s = await waitFor(page, (q) => q.inWater);
  s = await waitFor(page, (q) => q.gap !== null && q.gap < 6, 120000);
  await page.waitForTimeout(1500);
  s = await fox(page);
  console.log('fire stream', JSON.stringify(s));
  await shoot(page, 'W1', 'stream-fire', s.box ? s.box[0] : 640, s.box ? s.box[2] : 500);
  await page.close();
}

if (runs.has('ash')) {
  const page = await open();
  await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: 7, mode: 'stay', holdS: 120 }));
  let s = await waitFor(page, (q) => q.inWater);
  await page.waitForTimeout(9000);
  s = await fox(page);
  console.log('ash', JSON.stringify(s));
  await shoot(page, 'W8', 'ash', s.box ? s.box[0] - 260 : 400, s.box ? s.box[2] : 500);
  if (process.env.PROBE) {
    // Streak source probe: ray pass state, then the same frame with the ray pass forced off.
    const r = await page.evaluate(() => {
      const p = window.__ember.renderer.post;
      return { on: p.rays.enabled, horizon: p.rays.horizon, src: [p.rays.src.x, p.rays.src.y] };
    });
    console.log('rays', JSON.stringify(r));
    await page.evaluate(() => {
      const p = window.__ember.renderer.post;
      p.setRays = () => {};
      p.rays.enabled = false;
    });
    await page.waitForTimeout(300);
    await shoot(page, 'W8', 'ash-norays', s.box ? s.box[0] - 260 : 400, s.box ? s.box[2] : 500);
  }
  s = await waitFor(page, (q) => q.gap !== null && q.gap < 8, 120000);
  await page.waitForTimeout(800);
  await shoot(page, 'W8', 'ash-fire', s.box ? s.box[0] - 260 : 400, s.box ? s.box[2] : 500);
  // Fire-lit stream whose refuge held (the backburn): water must keep its teal depth colour.
  await shoot(page, 'W1', 'stream-fire-held', s.box ? s.box[0] : 640, s.box ? s.box[2] : 500);
  await page.close();
}

if (runs.has('perf')) {
  const page = await open(1);
  await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 30 }));
  await page.waitForTimeout(4000);
  const r = await page.evaluate(() => new Promise((res) => {
    const ts = [];
    let last = performance.now();
    const step = (now) => {
      ts.push(now - last);
      last = now;
      if (ts.length < 600) requestAnimationFrame(step);
      else {
        ts.sort((a, b) => a - b);
        res({ p50: ts[300], p95: ts[570], draws: window.__ember.info()?.drawCalls });
      }
    };
    requestAnimationFrame(step);
  }));
  console.log('perf High 1x', JSON.stringify(r));
  await page.close();
}

console.log(errors.length ? `errors:\n${errors.slice(0, 10).join('\n')}` : 'no errors');
await browser.close();
