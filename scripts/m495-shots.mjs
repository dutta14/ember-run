// M4.95 trees up close: wide views plus close crops of the nearest pine, fir and aspen in the gameplay row, for before/after review.
// Usage: npx vite build --outDir node_modules/.dist-m495 --emptyOutDir && npx vite preview --outDir node_modules/.dist-m495 --port 4395 --strictPort --host 127.0.0.1 &
//        PREFIX=before DPR=2 TIERS=high SEEDS=1,5,7 AT=35,60,389 node scripts/m495-shots.mjs docs/milestones/m4.95/screens http://127.0.0.1:4395/
// Env: DPR=1|2|mobile, TIERS (comma list of high,medium,low), SEEDS (comma list), AT (comma list of metres into the run), PREFIX.
// Species are recomputed here from the render-side hash (treeKit pickSpecies + the aspen refuge rule); keep in sync with treeKit.ts/trees.ts.
import { chromium } from 'playwright';
import { mkdirSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.95/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4395/';
const size = process.env.DPR ?? '2';
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
const seeds = (process.env.SEEDS ?? '1').split(',').map(Number);
const ats = (process.env.AT ?? '60').split(',').map(Number);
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
    for (const at of ats) {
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
      await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug,.hud{visibility:hidden !important}' });
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const h01 = (a, b) => {
          let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
          h = Math.imul(h ^ (h >>> 13), 1274126177);
          h ^= h >>> 16;
          return (h >>> 0) / 4294967296;
        };
        const species = (t, col, x) => {
          const j = h01(col * 31, 4099);
          const sp = j < 0.55 ? 'pine' : j < 0.85 ? 'fir' : 'aspen';
          if (sp !== 'aspen') return sp;
          for (const rf of t.refuges) if (x > rf.x0 - 8 && x < rf.x1 + 9) return 'fir';
          return sp;
        };
        const w = window.__ember.world;
        const W = innerWidth;
        // Each tree's foot and top, projected in one batch through the live camera (M5 `projectToScreen`).
        const pts = [];
        for (const tr of w.terrain.trees) {
          const y0 = w.terrain.heightAt(tr.x) - 0.1;
          const z = -(0.2 * tr.height + 0.3);
          pts.push([tr.x, y0, z], [tr.x, y0 + tr.height, z]);
        }
        const scr = window.__ember.projectToScreen(pts) ?? [];
        const best = {};
        for (const [k, tr] of w.terrain.trees.entries()) {
          const sp = species(w.terrain, tr.col, tr.x);
          const a = scr[2 * k];
          const b = scr[2 * k + 1];
          if (!a || !b || a.depth > 1 || a.x < 40 || a.x > W - 40) continue;
          // Prefer the calm side: trees just ahead of the fox.
          const d = Math.abs(tr.x - (w.fox.x + 4)) + (tr.x < w.fox.x - 2 ? 50 : 0);
          if (!best[sp] || d < best[sp].d) best[sp] = { d, x: a.x, top: b.y, bot: a.y, col: tr.col };
        }
        return { x: w.fox.x.toFixed(0), front: w.fire.frontX?.toFixed?.(0) ?? null, best };
      });
      const name = `${PREFIX}-${tier}-s${seed}-${at}m-${tag}`;
      await page.screenshot({ path: join(out, `${name}-wide.png`) });
      for (const [sp, b] of Object.entries(r.best)) {
        const hgt = Math.max(60, b.bot - b.top);
        const y = Math.max(0, Math.round(b.top - 0.08 * hgt));
        const h = Math.min(SIZE.h - y, Math.round(hgt * 1.16));
        const wd = Math.round(Math.min(SIZE.w, hgt * 0.75));
        const x = Math.max(0, Math.min(SIZE.w - wd, Math.round(b.x - wd / 2)));
        if (h > 20) await page.screenshot({ path: join(out, `${name}-${sp}.png`), clip: { x, y, width: wd, height: h } });
      }
      log(`${name}: ${JSON.stringify({ x: r.x, front: r.front, trees: Object.fromEntries(Object.entries(r.best).map(([k, v]) => [k, v.col])) })}`);
      await page.close();
    }
  }
}
await browser.close();
