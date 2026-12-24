// M4.95 frame-time probe: per-frame render cost (CPU submit + GPU, synced by a 1-px readPixels) on a held frame.
// Usage (same preview server as m495-shots.mjs):
//   PREFIX=before node scripts/m495-perf.mjs docs/milestones/m4.95/screens http://127.0.0.1:4395/
// Env: SECS (default 10), CASES (comma list of tier:size, size = 1|2|mobile; default high:1,high:2,medium:1,low:mobile),
//      SCENES (comma list of name:seed:metres; default calm:3:35,fire:3:60), PREFIX.
// The game is paused at the scene so every sample renders the same frame; numbers compare before/after on one machine only.
import { chromium } from 'playwright';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.95/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4395/';
const SECS = Number(process.env.SECS ?? 10);
const PREFIX = process.env.PREFIX ?? 'perf';
const cases = (process.env.CASES ?? 'high:1,high:2,medium:1,low:mobile').split(',').map((c) => c.split(':'));
const scenes = (process.env.SCENES ?? 'calm:3:35,fire:3:60').split(',').map((s) => {
  const [name, seed, at] = s.split(':');
  return { name, seed: Number(seed), at: Number(at) };
});
const SIZES = { 1: { w: 1280, h: 720, dpr: 1 }, 2: { w: 1280, h: 720, dpr: 2 }, mobile: { w: 390, h: 844, dpr: 2 } };
mkdirSync(out, { recursive: true });
const logf = join(out, `${PREFIX}-perf.txt`);
const log = (s) => {
  console.log(s);
  appendFileSync(logf, `${s}\n`);
};
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...glArgs] });

for (const [tier, sz] of cases) {
  const S = SIZES[sz];
  for (const sc of scenes) {
    const page = await browser.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.dpr });
    page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
    await page.addInitScript((q) => {
      localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, view: '3d', sound: false, vibration: false }));
    }, tier);
    await page.goto(`${base}?seed=${sc.seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(400);
    await page.evaluate((x) => window.__ember.advance(120, { until: (w) => w.fox.x >= x, pause: true }), sc.at);
    await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug{visibility:hidden !important}' });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async (secs) => {
      const rd = window.__ember.renderer;
      const gl = rd.gl.getContext();
      const px = new Uint8Array(4);
      const times = [];
      const orig = rd.render.bind(rd);
      rd.render = (...a) => {
        const t0 = performance.now();
        orig(...a);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        times.push(performance.now() - t0);
      };
      await new Promise((res) => setTimeout(res, secs * 1000));
      rd.render = orig;
      times.splice(0, Math.min(10, times.length >> 3));
      times.sort((a, b) => a - b);
      const mean = times.reduce((s, v) => s + v, 0) / Math.max(1, times.length);
      const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
      const i = window.__ember.info();
      return { n: times.length, mean, p95, draws: i.drawCalls, tris: i.triangles };
    }, SECS);
    log(`${PREFIX} ${tier} ${sz} ${sc.name}: mean ${r.mean.toFixed(2)} ms, p95 ${r.p95.toFixed(2)} ms, n ${r.n}, draws ${r.draws}, tris ${r.tris}`);
    await page.close();
  }
}
await browser.close();
