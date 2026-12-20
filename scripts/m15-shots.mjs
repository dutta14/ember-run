// M1.5 visual check: scripted play via the ?debug=1 autopilot hook, screenshots of each visibility goal.
// Usage: npm run build && npx vite preview --port 4317 --strictPort & node scripts/m15-shots.mjs <outDir> [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'm15-screens');
const base = process.argv[3] ?? 'http://localhost:4317/';
mkdirSync(out, { recursive: true });
const glArgs = (process.env.SMOKE_GL_ARGS ?? (process.platform === 'darwin' ? '--use-angle=metal' : '')).split(' ').filter(Boolean);
const browser = await chromium.launch({ args: glArgs });
const errors = [];
const fpsSamples = [];
const log = [];

async function open(viewport, query = '?seed=1&debug=1') {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(base + query, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForTimeout(800);
  return page;
}

const state = (page, refuge) =>
  page.evaluate((id) => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    const r = w.refuges[id];
    return {
      t: w.time,
      foxX: w.fox.x,
      gap: s.fireGap,
      frontX: s.frontX,
      phase: e.phase,
      info: e.info(),
      refuge: r ? { state: r.state, count: r.count, x0: r.def.x0, exposure: r.exposure } : null,
      committed: w.followers.rabbits.filter((b) => b.state === 'committed').length,
      over: w.over,
    };
  }, refuge);

async function until(page, refuge, pred, timeoutMs = 90000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const s = await state(page, refuge);
    if (s.info && s.t > 3) fpsSamples.push(s.info.fps);
    if (pred(s)) return s;
    if (Date.now() > end) throw new Error(`timeout waiting; last ${JSON.stringify(s)}`);
    await page.waitForTimeout(60);
  }
}

async function shot(page, name, s) {
  await page.screenshot({ path: join(out, `${name}.png`) });
  log.push(`${name}: t ${s.t.toFixed(1)} fox ${s.foxX.toFixed(0)} gap ${s.gap.toFixed(1)} zoom ${s.info?.zoom.toFixed(2)} inset ${s.info?.inset} particles ${s.info?.particles} fps ${s.info?.fps} refuge ${JSON.stringify(s.refuge)}`);
}

async function start(page, plan) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.evaluate((p) => window.__ember.autopilot(p), plan);
}

const prefix = process.env.SHOT_PREFIX ?? '';

// Run A (1280×720): backburn before refuge 1, shelter, run on; the refuge banks off screen (PiP).
{
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.t > 1.6);
  await shot(page, `${prefix}02-fire-close`, s);
  s = await until(page, R, (x) => x.gap > 52 && x.info.zoom > 1.4 && x.t > 8);
  await shot(page, `${prefix}01-calm-running`, s);
  s = await until(page, R, (x) => x.phase === 'sheltering');
  const t0 = s.t;
  s = await until(page, R, (x) => x.t > t0 + 0.35);
  await shot(page, `${prefix}03a-rabbits-hop-in`, s);
  s = await until(page, R, (x) => x.t > t0 + 2.2);
  await shot(page, `${prefix}03b-rabbits-huddle`, s);
  s = await until(page, R, (x) => x.info.inset === R && x.refuge.state === 'sheltering');
  const ti = s.t;
  s = await until(page, R, (x) => x.t > ti + 0.6);
  await shot(page, `${prefix}04a-inset-fire-approach`, s);
  s = await until(page, R, (x) => x.refuge.state === 'sheltering' && x.frontX > x.refuge.x0 - 9);
  await shot(page, `${prefix}04b-inset-fire-at-gap`, s);
  s = await until(page, R, (x) => x.refuge.state === 'banked');
  const tb = s.t;
  s = await until(page, R, (x) => x.t > tb + 0.7);
  await shot(page, `${prefix}05a-inset-banked`, s);
  await page.close();
}

// Run B (1280×720): stay in the water so the payoff happens on screen.
{
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: 12, mode: 'stay', holdS: 1 });
  let s = await until(page, R, (x) => x.phase === 'sheltering' && x.frontX > x.refuge.x0 - 12);
  await shot(page, `${prefix}05b-onscreen-fire-reaches-gap`, s);
  s = await until(page, R, (x) => x.refuge.state === 'banked');
  const tb = s.t;
  s = await until(page, R, (x) => x.t > tb + 0.6);
  await shot(page, `${prefix}05c-onscreen-banked`, s);
  await page.close();
}

// Run C (1280×720): no backburn → the refuge fails off screen (PiP shows the scatter).
{
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: null, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.t > 25 && x.gap < 40 && x.gap > 18 && x.info.zoom < 1.3);
  await shot(page, `${prefix}02b-fire-close-midrun`, s);
  s = await until(page, R, (x) => x.refuge.state === 'failed');
  const tf = s.t;
  s = await until(page, R, (x) => x.t > tf + 0.5);
  await shot(page, `${prefix}06-inset-failed`, s);
  await page.close();
}

// Run D (844×390 phone landscape, touch layout): calm, hop-in, inset.
{
  const page = await open({ width: 844, height: 390 });
  const R = 1;
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })));
  await start(page, { refuge: R, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.gap > 52 && x.info.zoom > 1.15 && x.t > 8);
  await shot(page, `${prefix}07a-phone-calm`, s);
  s = await until(page, R, (x) => x.phase === 'sheltering');
  const t0 = s.t;
  s = await until(page, R, (x) => x.t > t0 + 1.8);
  await shot(page, `${prefix}07b-phone-huddle`, s);
  s = await until(page, R, (x) => x.info.inset === R);
  const ti = s.t;
  s = await until(page, R, (x) => x.t > ti + 0.8);
  await shot(page, `${prefix}07c-phone-inset`, s);
  await page.close();
}

const valid = fpsSamples.filter((f) => f > 0);
const avg = valid.reduce((a, b) => a + b, 0) / Math.max(1, valid.length);
console.log(log.join('\n'));
const sorted = [...valid].sort((a, b) => a - b);
const p5 = sorted[Math.floor(sorted.length * 0.05)];
console.log(JSON.stringify({ errors, fps: { avg: Math.round(avg), p5, min: sorted[0], samples: valid.length } }, null, 2));
await browser.close();
