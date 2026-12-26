// M4.95 frame-time probe: per-frame render cost (CPU submit + GPU, synced by the timeRender GPU fence) on a held frame.
// Usage (same preview server as m495-shots.mjs):
//   PREFIX=before node scripts/m495-perf.mjs docs/milestones/m4.95/screens http://127.0.0.1:4395/
// Env: SECS (default 10), CASES (comma list of tier:size, size = 1|2|mobile; default high:1,high:2,medium:1,low:mobile),
//      SCENES (comma list of name:seed:metres; default calm:3:35,fire:3:60), PREFIX,
//      QUERIES (|-separated label:query variants measured back to back per scene, e.g.
//        'none:|15:asset=test-quadruped&count=15'; default one variant with no extra query),
//      PAIRS (alternating rounds of every variant, default 1),
//      MAXLOAD (macOS: before each sample wait until the 1-minute load average is below this; gives up and exits 2
//        after WAITMIN minutes, default 30). `?asset=` fixtures exist only on the dev server (M8 decision 22): point
//        the base URL at the e2e dev config (port 4398) for those.
//      FRAME=1: run on for a second before pausing so the camera has framed the fox (a paused advance leaves the
//        camera where it was, which in the fire scene is far behind the fox and the placed row; M8 criterion 48).
// The game is paused at the scene so every sample renders the same frame; numbers compare before/after on one machine only.
import { chromium } from 'playwright';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.95/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4395/';
const SECS = Number(process.env.SECS ?? 10);
const PREFIX = process.env.PREFIX ?? 'perf';
const cases = (process.env.CASES ?? 'high:1,high:2,medium:1,low:mobile').split(',').map((c) => c.split(':'));
const scenes = (process.env.SCENES ?? 'calm:3:35,fire:3:60').split(',').map((s) => {
  const [name, seed, at] = s.split(':');
  return { name, seed: Number(seed), at: Number(at) };
});
const variants = (process.env.QUERIES ?? ':').split('|').map((v) => {
  const i = v.indexOf(':');
  return { label: v.slice(0, i), query: v.slice(i + 1) };
});
const PAIRS = Number(process.env.PAIRS ?? 1);
const MAXLOAD = process.env.MAXLOAD ? Number(process.env.MAXLOAD) : null;
const WAITMIN = Number(process.env.WAITMIN ?? 30);
const FRAME = process.env.FRAME === '1';
const SIZES = { 1: { w: 1280, h: 720, dpr: 1 }, 2: { w: 1280, h: 720, dpr: 2 }, mobile: { w: 390, h: 844, dpr: 2 } };
mkdirSync(out, { recursive: true });
const logf = join(out, `${PREFIX}-perf.txt`);
const log = (s) => {
  console.log(s);
  appendFileSync(logf, `${s}\n`);
};
const load1 = () => Number(execFileSync('sysctl', ['-n', 'vm.loadavg'], { encoding: 'utf8' }).trim().replace(/[{}]/g, '').trim().split(/\s+/)[0]);
const waitStart = Date.now();
async function quietMachine() {
  if (MAXLOAD === null) return null;
  for (;;) {
    const l = load1();
    if (l < MAXLOAD) return l;
    if (Date.now() - waitStart > WAITMIN * 60_000) {
      log(`${PREFIX}: pending, the 1-minute load stayed at or above ${MAXLOAD} for ${WAITMIN} min (last ${l})`);
      process.exit(2);
    }
    await new Promise((r) => setTimeout(r, 30_000));
  }
}
async function sample(tier, S, sc, v) {
  const page = await browser.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.dpr });
  try {
    page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
    await page.addInitScript((q) => {
      localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, view: '3d', sound: false, vibration: false }));
    }, tier);
    await page.goto(`${base}?seed=${sc.seed}&debug=1&renderer=3d${v.query ? `&${v.query}` : ''}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(400);
    await page.evaluate(([x, hold]) => window.__ember.advance(120, { until: (w) => w.fox.x >= x, pause: hold }), [sc.at, !FRAME]);
    if (v.query.includes('asset=')) await page.waitForFunction(() => window.__ember.diagnostics()?.content?.placed != null, null, { timeout: 60000 });
    if (FRAME) {
      await page.waitForTimeout(1000);
      await page.evaluate(() => window.__ember.advance(1, { until: () => true, pause: true }));
    }
    const on = v.query.includes('asset=')
      ? await page.evaluate((w) => {
          const xs = window.__ember.diagnostics()?.content?.placed?.instances.map((i) => [i.x, 0.4, 0]) ?? [];
          const s = window.__ember.projectToScreen(xs) ?? [];
          return `${s.filter((p) => p.x > 0 && p.x < w).length}/${xs.length}`;
        }, S.w)
      : null;
    await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug{visibility:hidden !important}' });
    await page.waitForTimeout(1500);
    // The loop's own render calls, timed with a GPU fence after each draw (M5 `timeRender`; was a wrapper around
    // the private renderer). Same warm-up drop and p95 as before.
    const r = await page.evaluate(async (secs) => {
      const t = await window.__ember.timeRender({ seconds: secs });
      return { n: t.frames, mean: t.meanMs, p50: t.p50Ms, p95: t.p95Ms, draws: t.drawCalls, tris: t.triangles };
    }, SECS);
    return { ...r, on };
  } finally {
    await page.close();
  }
}

const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...glArgs] });

for (let round = 0; round < PAIRS; round++) for (const [tier, sz] of cases) {
  const S = SIZES[sz];
  for (const sc of scenes) for (const v of round % 2 ? [...variants].reverse() : variants) {
    const load = await quietMachine();
    // A failed load or a sample with nothing drawn (seen once per ~20 samples) is taken again, up to 3 tries.
    for (let attempt = 1; ; attempt++) {
      const r = await sample(tier, S, sc, v).catch((e) => ({ error: String(e).split('\n')[0] }));
      const tag = [PREFIX, tier, sz, sc.name, v.label, PAIRS > 1 ? `r${round}` : '', load === null ? '' : `load ${load.toFixed(1)}`, r.on ? `on-screen ${r.on}` : ''].filter(Boolean).join(' ');
      const bad = r.error ?? (r.draws === 0 ? 'nothing drawn' : null);
      if (bad && attempt < 3) {
        log(`${tag}: retry (${bad})`);
        continue;
      }
      log(bad ? `${tag}: failed (${bad})` : `${tag}: mean ${r.mean.toFixed(2)} ms, p50 ${r.p50.toFixed(2)} ms, p95 ${r.p95.toFixed(2)} ms, n ${r.n}, draws ${r.draws}, tris ${r.tris}`);
      break;
    }
  }
}
await browser.close();
