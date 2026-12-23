// M4.94 calm-scene fidelity: wide calm views and close crops on High/Medium/Low, for before/after review.
// Usage: npx vite build --outDir node_modules/.dist-m494 && npx vite preview --outDir node_modules/.dist-m494 --port 4394 --strictPort --host 127.0.0.1 &
//        PREFIX=before DPR=2 TIERS=high node scripts/m494-shots.mjs docs/milestones/m4.94/screens http://127.0.0.1:4394/
// Env: DPR=1|2|mobile, TIERS (comma list of high,medium,low), SEEDS (comma list), AT (metres into the run), PREFIX.
import { chromium } from 'playwright';
import { mkdirSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.94/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4394/';
const size = process.env.DPR ?? '2';
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
const seeds = (process.env.SEEDS ?? '1').split(',').map(Number);
const at = Number(process.env.AT ?? 389);
const PREFIX = process.env.PREFIX ?? 'shot';
const SIZE = { 1: { w: 1280, h: 720, dpr: 1 }, 2: { w: 1280, h: 720, dpr: 2 }, mobile: { w: 390, h: 844, dpr: 2 } }[size];
const tag = size === 'mobile' ? 'm390' : `${size}x`;
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const logf = join(out, `${PREFIX}-log-${tag}.txt`);
const log = (s) => {
  console.log(s);
  appendFileSync(logf, `${s}\n`);
};

for (const tier of tiers) {
  for (const seed of seeds) {
    const page = await browser.newPage({ viewport: { width: SIZE.w, height: SIZE.h }, deviceScaleFactor: SIZE.dpr });
    page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && log(`[console] ${m.text()}`));
    await page.addInitScript((q) => {
      localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, view: '3d', sound: false, vibration: false }));
    }, tier);
    await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(400);
    await page.evaluate((x) => window.__ember.advance(120, { until: (w) => w.fox.x >= x, pause: true }), at);
    await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug{visibility:hidden !important}' });
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const w = window.__ember.world;
      return { x: w.fox.x.toFixed(0), t: w.time.toFixed(1), front: w.fire.frontX?.toFixed?.(0) ?? null };
    });
    const name = `${PREFIX}-${tier}-s${seed}-${tag}`;
    await page.screenshot({ path: join(out, `${name}-wide.png`) });
    await page.screenshot({ path: join(out, `${name}-sky.png`), clip: { x: 0, y: 0, width: SIZE.w, height: Math.round(SIZE.h * 0.45) } });
    await page.screenshot({ path: join(out, `${name}-crest.png`), clip: { x: Math.round(SIZE.w * 0.15), y: Math.round(SIZE.h * 0.05), width: Math.round(SIZE.w * 0.3), height: Math.round(SIZE.h * 0.25) } });
    log(`${name}: ${JSON.stringify(info)}`);
    await page.close();
  }
}
await browser.close();
