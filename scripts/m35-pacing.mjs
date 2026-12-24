// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.
// M3.5 item 5 (owner: "the fire is kinda choppy"): frame pacing + creeping-front capture.
// Usage: npm run build && npx vite preview --port 4322 --strictPort & node scripts/m35-pacing.mjs <outDir> [baseUrl]
// Env: RUNS=pace,front (default both), LABEL=after|before (log label), HEADED=1 (default) for real vsync pacing.
//  pace : High tier, a large fire on screen, rAF frame times at 1280×720 @1× and @2× DPR → p50/p95/p99/max,
//         plus the first 2 s after the first flame appears (shader-compile hitch check).
//  front: real clock, 240 rAF frames of the advancing front → leading-edge Δx per 1/60 s of world time,
//         and 6 frames saved as JPEGs for viewing.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m3.5/screens');
const base = process.argv[3] ?? 'http://localhost:4322/';
const runs = new Set((process.env.RUNS ?? 'pace,front').split(','));
const label = process.env.LABEL ?? 'after';
const headed = process.env.HEADED !== '0';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const log = [];
const errors = [];
const STAY = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 };
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN;
};
const stats = (a) => `n ${a.length} p50 ${pct(a, 0.5).toFixed(2)} p95 ${pct(a, 0.95).toFixed(2)} p99 ${pct(a, 0.99).toFixed(2)} max ${Math.max(...a).toFixed(2)} ms, >25 ms: ${a.filter((x) => x > 25).length}`;

async function open(browser, viewport, dpr, clock = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
  });
  if (clock) await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
    // rAF frame-time recorder with the fire size at each frame.
    const rec = { t: [], burning: [], gap: [], cpu: [] };
    let wrapped = false;
    let cpu = 0;
    window.__pace = rec;
    let prev = -1;
    const f = (n) => {
      const e = window.__ember;
      const r = e?.renderer;
      if (r && !wrapped) {
        wrapped = true;
        const orig = r.render.bind(r);
        r.render = (...a) => {
          const s = performance.now();
          orig(...a);
          cpu = performance.now() - s;
        };
      }
      if (prev >= 0 && e?.world) {
        rec.cpu.push(cpu);
        rec.t.push(n - prev);
        rec.burning.push(e.world.fire.burningCount);
        const fx = e.world.fire.burningCount > 0 ? e.world.fire.frontX + 1 : null;
        rec.gap.push(fx === null ? 999 : e.world.fox.x - fx);
      }
      prev = n;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await page.goto(`${base}?seed=1&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 30000 });
  return { ctx, page };
}

if (runs.has('pace')) {
  const browser = await chromium.launch({ headless: !headed, args: [...glArgs] });
  for (const dpr of [1, 2]) {
    const { ctx, page } = await open(browser, { width: 1280, height: 720 }, dpr);
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.evaluate((p) => window.__ember.autopilot(p), STAY);
    // Run until a large fire is on screen and has been for a while (or 70 s).
    const t0 = Date.now();
    while (Date.now() - t0 < 70000) {
      const s = await page.evaluate(() => ({ over: !!window.__ember.world.over, n: window.__pace.t.length }));
      if (s.over) break;
      await page.waitForTimeout(500);
    }
    const rec = await page.evaluate(() => window.__pace);
    const bigI = rec.t.map((_, i) => i).filter((i) => (rec.burning[i] ?? 0) >= 25 && (rec.gap[i] ?? 999) < 25);
    const big = bigI.map((i) => rec.t[i]);
    const bigCpu = bigI.map((i) => rec.cpu[i]);
    const first = rec.burning.findIndex((b) => b > 0);
    const firstWin = [];
    if (first >= 0) {
      let acc = 0;
      for (let i = first; i < rec.t.length && acc < 2000; i++) {
        firstWin.push(rec.t[i]);
        acc += rec.t[i];
      }
    }
    const info = await page.evaluate(() => window.__ember.info());
    log.push(`[${label}] pace @${dpr}x large fire on screen: ${stats(big)} (tier ${info?.tier}, draws ${info?.drawCalls})`);
    log.push(`[${label}] pace @${dpr}x large fire, CPU in renderer.render: ${stats(bigCpu)}`);
    log.push(`[${label}] pace @${dpr}x first 2 s of fire: ${stats(firstWin)}`);
    log.push(`[${label}] pace @${dpr}x whole run: ${stats(rec.t)}`);
    await ctx.close();
  }
  await browser.close();
}

if (runs.has('front')) {
  // Real clock (Playwright's fake clock doesn't pace the rAF loop reliably). An in-page rAF recorder logs the
  // rendered leading edge and world time each frame; Δx is normalised to one 1/60 s of world time.
  const browser = await chromium.launch({ headless: !headed, args: ['--enable-unsafe-swiftshader', ...glArgs] });
  const { ctx, page } = await open(browser, { width: 1280, height: 720 }, 1);
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.evaluate((p) => window.__ember.autopilot(p), STAY);
  // Wait until the main front is spreading near the fox (sim front advanced ≥ 2 cells in 0.5 s).
  let ready = false;
  let prevFront = -Infinity;
  for (let i = 0; i < 180 && !ready; i++) {
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => {
      const w = window.__ember.world;
      const lead = window.__ember.info()?.fireLeadX;
      return { front: w.fire.frontX, ok: w.fire.burningCount > 20 && lead != null && Math.abs(w.fox.x - lead) < 25 && w.time > 8 };
    });
    ready = st.ok && st.front - prevFront >= 2;
    prevFront = st.front;
  }
  await page.evaluate(() => {
    const rec = [];
    window.__front = rec;
    const f = () => {
      const e = window.__ember;
      rec.push({ lead: e.info()?.fireLeadX ?? null, sim: e.world.fire.frontX + 1, t: e.world.time });
      if (rec.length < 240) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  for (let i = 0; i < 6; i++) await page.screenshot({ path: join(out, `${label}-front-seq-${i}.jpg`), type: 'jpeg', quality: 84 });
  await page.waitForFunction(() => window.__front.length >= 240, null, { timeout: 60000 });
  const samples = await page.evaluate(() => window.__front);
  const norm = [];
  let worldDts = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    const dt = b.t - a.t;
    if (a.lead === null || b.lead === null || !(dt > 0)) continue;
    worldDts.push(dt);
    norm.push(((b.lead - a.lead) / dt) / 60);
  }
  const first = samples.find((s) => s.lead !== null);
  const last = [...samples].reverse().find((s) => s.lead !== null);
  const span = Math.max(1e-6, last.t - first.t);
  const speed = (last.sim - first.sim) / span;
  const vSpeed = (last.lead - first.lead) / span;
  const maxDx = norm.length ? Math.max(...norm) : NaN;
  log.push(`[${label}] front: ${samples.length} rAF frames over ${span.toFixed(2)} s world, sim spread ${speed.toFixed(2)} m/s, visual ${vSpeed.toFixed(2)} m/s`);
  log.push(`[${label}] front: max Δx per 1/60 s ${maxDx.toFixed(3)} m, p95 ${pct(norm, 0.95).toFixed(3)} m, min ${Math.min(...norm).toFixed(3)} m (n ${norm.length}, world dt p50 ${pct(worldDts, 0.5).toFixed(3)} s)`);
  log.push(`[${label}] front lead x: ${samples.map((s) => (s.lead === null ? 'null' : s.lead.toFixed(2))).join(' ')}`);
  log.push(`[${label}] front sim x : ${samples.map((s) => s.sim.toFixed(0)).join(' ')}`);
  await ctx.close();
  await browser.close();
}

log.push(`errors: ${errors.length ? errors.join(' | ') : 'none'}`);
const text = log.join('\n');
console.log(text);
writeFileSync(join(out, `${label}-pacing-log.txt`), `${text}\n`);
