// M4.5 track T (trees, sky, fire): full-frame scene captures for the fidelity gate; crops are cut afterwards.
// Usage: npx vite build --outDir node_modules/.dist-t && npx vite preview --outDir node_modules/.dist-t --port 4335 --strictPort &
//        PREFIX=before DPR=1 node scripts/m45-t-shots.mjs docs/milestones/m4.5/screens/raw http://localhost:4335/
// Env: PREFIX (file prefix), DPR (1|2), SCENES=calm,approach,crown,burnt (default all), QUALITY=high, RM=1 (reduced motion + flash), PERF=1.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens/raw');
const base = process.argv[3] ?? 'http://localhost:4335/';
const prefix = process.env.PREFIX ?? 'after';
const dpr = Number(process.env.DPR ?? 1);
const scenes = new Set((process.env.SCENES ?? 'calm,approach,crown,burnt').split(','));
const quality = process.env.QUALITY ?? 'high';
const rm = process.env.RM === '1';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const log = [];

async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') log.push(`[console] ${m.text()}`);
  });
  await page.addInitScript((s) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: s.rm, reducedFlash: s.rm, quality: s.quality, view: '3d', sound: false, vibration: false }));
  }, { rm, quality });
  await page.goto(`${base}?seed=1&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  return page;
}

const st = (page) =>
  page.evaluate(() => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    let crowns = 0;
    for (let c = Math.floor(w.fox.x - 28); c <= Math.floor(w.fox.x + 6); c++) if (w.fire.cellState(c, 2) === 1) crowns++;
    return { t: w.time, foxX: w.fox.x, gap: s.fireGap, crowns, info: e.info(), cues: { ...e.cues }, over: !!w.over };
  });

async function run(plan, wanted, timeoutMs = 120000) {
  const page = await open();
  // The first-run "How to play" panel can swallow the first Enter: retry until the sim runs.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if ((await page.evaluate(() => window.__ember.world.time)) > 0) break;
    await page.mouse.click(400, 600);
  }
  if (plan) await page.evaluate((p) => window.__ember.autopilot(p), plan);
  const seen = {};
  const done = new Set();
  const t0 = Date.now();
  let last = await st(page);
  const ft = [];
  while (Date.now() - t0 < timeoutMs && done.size < wanted.length) {
    const s = await st(page);
    if (s.info?.fps) ft.push(1000 / s.info.fps);
    for (const w of wanted) {
      if (done.has(w.name)) continue;
      const trig = w.cue ? (s.cues[w.cue] ?? 0) > (last.cues[w.cue] ?? 0) : w.when(s);
      if (trig && seen[w.name] === undefined) seen[w.name] = s.t;
      if (seen[w.name] !== undefined && s.t >= seen[w.name] + (w.delay ?? 0)) {
        await page.screenshot({ path: join(out, `${prefix}-${w.name}-${dpr}x.png`), type: 'png' });
        log.push(`${w.name}: t ${s.t.toFixed(1)} fox ${s.foxX.toFixed(0)} gap ${s.gap?.toFixed?.(1)} crowns ${s.crowns} draws ${s.info?.drawCalls} fps ${s.info?.fps?.toFixed?.(0)}`);
        done.add(w.name);
      }
    }
    if (s.over) break;
    last = s;
    await page.waitForTimeout(25);
  }
  for (const w of wanted) if (!done.has(w.name)) log.push(`MISSING ${w.name}`);
  await page.close();
  return ft;
}

const STAY = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 };
if (scenes.has('calm')) await run(STAY, [{ name: 'calm', when: (s) => s.t >= 2.5 }]);
if (scenes.has('approach')) await run(null, [{ name: 'approach', when: (s) => s.t > 3 && s.gap !== null && s.gap < 9 }, { name: 'overrun', when: (s) => s.t > 3 && s.gap !== null && s.gap < 2, delay: 1.5 }]);
if (scenes.has('crown')) await run(STAY, [{ name: 'crown', when: (s) => s.crowns >= 4 && s.gap !== null && s.gap < 14 }, { name: 'stopped', cue: 'fireStopped', delay: 4 }, { name: 'burnt', cue: 'fireStopped', delay: 12 }]);
if (process.env.PERF === '1') {
  // High 1× frame times from the debug fps over a STAY run (calm → crown fire → stop).
  const page = await open();
  await page.keyboard.press('Enter');
  await page.evaluate((p) => window.__ember.autopilot(p), STAY);
  const samples = await page.evaluate(
    () =>
      new Promise((res) => {
        const ft = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now) => {
          ft.push(now - last);
          last = now;
          if (now - t0 < 40000) requestAnimationFrame(tick);
          else res(ft);
        };
        requestAnimationFrame(tick);
      }),
  );
  const info = await page.evaluate(() => window.__ember.info());
  samples.sort((a, b) => a - b);
  const p = (q) => samples[Math.floor(q * (samples.length - 1))];
  log.push(`perf ${quality} ${dpr}x: frames ${samples.length} p50 ${p(0.5).toFixed(1)} p95 ${p(0.95).toFixed(1)} p99 ${p(0.99).toFixed(1)} ms; draws ${info?.drawCalls}`);
  await page.close();
}
await browser.close();
writeFileSync(join(out, `${prefix}-${dpr}x-log.txt`), log.join('\n') + '\n');
console.log(log.join('\n'));
