// M2 visual check: scripted play via the ?debug=1 autopilot hook in the 3D (or 2D) view.
// Usage: npm run build && npx vite preview --port 4318 --strictPort & node scripts/m2-shots.mjs <outDir> [3d|2d] [baseUrl]
// Env: RUNS=title,A,B,C,D,perf,throttle,memory (default all), SHOT_PREFIX.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'm2-screens');
const kind = process.argv[3] ?? '3d';
const base = process.argv[4] ?? 'http://localhost:4318/';
const runs = new Set((process.env.RUNS ?? 'title,A,B,C,D,perf,throttle,memory').split(','));
mkdirSync(out, { recursive: true });
const glArgs = (process.env.SMOKE_GL_ARGS ?? (process.platform === 'darwin' ? '--use-angle=metal' : '')).split(' ').filter(Boolean);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', ...glArgs] });
const errors = [];
const fpsSamples = [];
const drawSamples = [];
const log = [];
const threeRequests = [];
const prefix = `${process.env.SHOT_PREFIX ?? ''}${kind}-`;

async function open(viewport, extra = '') {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('request', (r) => {
    if (/ThreeRenderer|three/i.test(r.url())) threeRequests.push(r.url());
  });
  await page.goto(`${base}?seed=1&debug=1&renderer=${kind}${extra}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 15000 });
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
      over: !!w.over,
    };
  }, refuge);

async function until(page, refuge, pred, timeoutMs = 120000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const s = await state(page, refuge);
    if (s.info && s.t > 3) {
      fpsSamples.push(s.info.fps);
      if (s.info.drawCalls !== undefined) drawSamples.push(s.info.drawCalls);
    }
    if (pred(s)) return s;
    if (Date.now() > end) throw new Error(`timeout waiting; last ${JSON.stringify(s)}`);
    await page.waitForTimeout(40);
  }
}

async function shot(page, name, s) {
  await page.screenshot({ path: join(out, `${prefix}${name}.png`) });
  const i = s.info ?? {};
  log.push(`${name}: t ${s.t.toFixed(1)} fox ${s.foxX.toFixed(0)} gap ${s.gap.toFixed(1)} zoom ${i.zoom?.toFixed(2)} inset ${i.inset} parts ${i.particles} tier ${i.tier} draws ${i.drawCalls} tris ${i.triangles} lights ${i.lights} foxPx ${i.foxPx} fps ${i.fps} refuge ${JSON.stringify(s.refuge)}`);
}

async function start(page, plan) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.evaluate((p) => window.__ember.autopilot(p), plan);
}

if (runs.has('title')) {
  for (const vp of [{ width: 1280, height: 720 }, { width: 844, height: 390 }]) {
    const page = await open(vp);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(out, `${prefix}00-title-${vp.width}.png`) });
    await page.close();
  }
}

// Run A (1280×720): backburn before refuge 1, shelter, run on; the refuge banks off screen (PiP).
if (runs.has('A')) {
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.t > 1.6);
  await shot(page, '02-fire-close', s);
  s = await until(page, R, (x) => x.gap > 40 && x.t > 8);
  await shot(page, '01-calm-running', s);
  s = await until(page, R, (x) => x.phase === 'sheltering');
  const t0 = s.t;
  s = await until(page, R, (x) => x.t > t0 + 0.3);
  await shot(page, '03a-rabbits-hop-in', s);
  s = await until(page, R, (x) => x.t > t0 + 2.2);
  await shot(page, '03b-rabbits-huddle', s);
  s = await until(page, R, (x) => x.info.inset === R && x.refuge.state === 'sheltering');
  const ti = s.t;
  s = await until(page, R, (x) => x.t > ti + 0.6);
  await shot(page, '04a-inset-fire-approach', s);
  s = await until(page, R, (x) => x.refuge.state === 'sheltering' && x.frontX > x.refuge.x0 - 9);
  await shot(page, '04b-inset-fire-at-gap', s);
  s = await until(page, R, (x) => x.refuge.state === 'banked');
  const tb = s.t;
  s = await until(page, R, (x) => x.t > tb + 0.4);
  await shot(page, '05a-inset-banked', s);
  await page.close();
}

// Run B (1280×720): stay in the water so the payoff happens on screen.
if (runs.has('B')) {
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: 12, mode: 'stay', holdS: 1 });
  let s = await until(page, R, (x) => x.phase === 'sheltering' && x.frontX > x.refuge.x0 - 12);
  await shot(page, '05b-onscreen-fire-reaches-gap', s);
  s = await until(page, R, (x) => x.refuge.state === 'banked');
  const tb = s.t;
  s = await until(page, R, (x) => x.t > tb + 0.4);
  await shot(page, '05c-onscreen-banked', s);
  await page.close();
}

// Run C (1280×720): no backburn → the fire runs close behind mid-run; the refuge fails off screen.
if (runs.has('C')) {
  const page = await open({ width: 1280, height: 720 });
  const R = 1;
  await start(page, { refuge: R, backburnOffset: null, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.t > 20 && x.gap < 24 && x.gap > 8);
  await shot(page, '02b-fire-close-midrun', s);
  s = await until(page, R, (x) => x.refuge.state === 'failed');
  const tf = s.t;
  s = await until(page, R, (x) => x.t > tf + 0.5);
  await shot(page, '06-inset-failed', s);
  await page.close();
}

// Run D (844×390 phone landscape, touch layout): calm, hop-in, inset.
if (runs.has('D')) {
  const page = await open({ width: 844, height: 390 });
  const R = 1;
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })));
  await start(page, { refuge: R, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  let s = await until(page, R, (x) => x.gap > 40 && x.t > 8);
  await shot(page, '07a-phone-calm', s);
  s = await until(page, R, (x) => x.t > 20 && x.gap < 30);
  await shot(page, '07d-phone-fire', s);
  s = await until(page, R, (x) => x.phase === 'sheltering');
  const t0 = s.t;
  s = await until(page, R, (x) => x.t > t0 + 0.35);
  await shot(page, '07b-phone-hop-in', s);
  s = await until(page, R, (x) => x.info.inset === R);
  const ti = s.t;
  s = await until(page, R, (x) => x.t > ti + 0.8);
  await shot(page, '07c-phone-inset', s);
  await page.close();
}

// CPU throttled 4×: Auto must step down without errors.
if (runs.has('throttle') && kind === '3d') {
  const page = await open({ width: 1280, height: 720 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE_RATE ?? 4) });
  await start(page, { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  const tiers = [];
  const end = Date.now() + 40000;
  while (Date.now() < end) {
    const i = await page.evaluate(() => window.__ember.info());
    if (i && tiers[tiers.length - 1] !== i.tier) tiers.push(i.tier);
    await page.waitForTimeout(500);
  }
  const fin = await page.evaluate(() => window.__ember.info());
  log.push(`throttle ${process.env.THROTTLE_RATE ?? 4}x: tiers ${tiers.join(' → ')}; final kind ${fin?.kind} fps ${fin?.fps}`);
  await page.close();
}

// 20 restarts: GPU memory (geometries / textures) must not grow.
if (runs.has('memory') && kind === '3d') {
  const page = await open({ width: 1280, height: 720 });
  await start(page, { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  await page.waitForTimeout(3000);
  const mem = [];
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.__ember.restart());
    await page.evaluate((p) => window.__ember.autopilot(p), { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
    await page.waitForTimeout(700);
    const inf = await page.evaluate(() => window.__ember.info());
    mem.push(`${inf.geometries}/${inf.textures}`);
  }
  log.push(`memory geometries/textures over 20 restarts: ${mem.join(' ')}`);
  await page.close();
}

const valid = fpsSamples.filter((f) => f > 0);
const avg = valid.reduce((a, b) => a + b, 0) / Math.max(1, valid.length);
const sorted = [...valid].sort((a, b) => a - b);
const draws = [...drawSamples].sort((a, b) => a - b);
console.log(log.join('\n'));
console.log(
  JSON.stringify(
    {
      errors,
      threeRequests: threeRequests.length,
      fps: { avg: Math.round(avg), p5: sorted[Math.floor(sorted.length * 0.05)], min: sorted[0], samples: valid.length },
      drawCalls: draws.length ? { median: draws[Math.floor(draws.length / 2)], max: draws[draws.length - 1] } : null,
    },
    null,
    2,
  ),
);
await browser.close();
