// M8 asset previews (pm-spec 36, 37; decision 1): for each content entry, at each tier, 8 turntable crops (one load with
// `?count=8&turn=45`, every instance yawed 45° more than the last), a calm in-game shot at the start of the run and a
// fire-lit one once the front is within 15 m of the fox. Reads the game only through `window.__ember`.
// Fixtures are dev-only (never in a production build), so run it against the dev server:
//   npx vite --config e2e/vite.e2e.config.ts --port 4398 --strictPort --host 127.0.0.1 &
//   IDS=test-quadruped,test-crate node scripts/asset-shots.mjs docs/milestones/m8/screens http://127.0.0.1:4398/
// Env: IDS (comma list, default test-quadruped), TIERS (comma list of high,medium,low), SEED (default 1), DPR=1|2.
// Writes PNGs and a log to the output dir (a gitignored `screens/` locally, the runner's temp dir in CI); exit 1 if any
// entry fails to place.
import { chromium } from 'playwright';
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m8/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4398/';
const ids = (process.env.IDS || 'test-quadruped').split(',').filter(Boolean);
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
const seed = Number(process.env.SEED ?? 1);
const dpr = Number(process.env.DPR ?? 1);
const TURN = 45;
const ANGLES = 360 / TURN;
/** Where debugPlace stands instance `i` (keep in sync with actors.ts FOX_Z and debugPlace.ts LANE_BACK). */
const FOX_Z = 0.15;
const LANE_BACK = 0.9;
/** Run the fox this far in (autopilot) so the camera leads it and all 8 turntable instances are in frame. */
const AT = 25;
const RUN_ON = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 };
const W = 1280;
const H = 720;
/**
 * Refuge kits (M9.982 decision 61) shoot on a quarter-area canvas: eight 9 m rocks with 1024 px maps under software GL
 * on CI draw a frame in seconds, and a 1280×720 screenshot outran Playwright's 30 s default. Shots get SHOT_MS.
 */
const KIT_W = 640;
const KIT_H = 360;
const SHOT_MS = 120_000;

mkdirSync(out, { recursive: true });
const logf = join(out, 'asset-shots-log.txt');
const log = (s) => {
  console.log(s);
  appendFileSync(logf, `${s}\n`);
};

/** The entry's manifest JSON (`content/**\/<id>.json`, fixtures included), for its type and height. */
function entryOf(id) {
  const root = resolve('content');
  const hit = readdirSync(root, { recursive: true }).find((p) => p.split(/[\\/]/).pop() === `${id}.json`);
  return hit ? JSON.parse(readFileSync(join(root, hit), 'utf8')) : null;
}

/** Wait until the placement shows `id` at `tier` with every instance visible, or the loader reports an error. */
async function placed(page, id, tier) {
  await page.waitForFunction(
    ([i, t]) => {
      const c = window.__ember?.diagnostics()?.content;
      return (c?.errors.length ?? 0) > 0 || (c?.placed?.id === i && c.placed.tier === t && c.placed.instances.every((s) => s.visible));
    },
    [id, tier],
    { timeout: 120_000, polling: 100 },
  );
  return page.evaluate(() => window.__ember.diagnostics().content);
}

/** Screen boxes around each instance: its feet and a point `top` metres up, projected through the live camera. */
async function boxes(page, top, [W, H]) {
  const pts = await page.evaluate(
    ([top, z0, back]) => {
      const w = window.__ember.world;
      const inst = window.__ember.diagnostics().content.placed.instances;
      const pts = inst.flatMap((s, i) => {
        const y = w.terrain.heightAt(s.x);
        const z = z0 - (inst.length > 2 && i % 2 === 1 ? back : 0);
        return [[s.x, y, z], [s.x, y + top, z]];
      });
      return window.__ember.projectToScreen(pts) ?? [];
    },
    [top, FOX_Z, LANE_BACK],
  );
  const res = [];
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const [a, b] = [pts[i], pts[i + 1]];
    const h = Math.max(48, a.y - b.y);
    const x = Math.round(a.x - h * 0.75);
    const y = Math.round(b.y - h * 0.15);
    const box = { x: Math.max(0, x), y: Math.max(0, y), width: Math.round(h * 1.5), height: Math.round(h * 1.3) };
    box.width = Math.min(box.width, W - box.x);
    box.height = Math.min(box.height, H - box.y);
    res.push(a.depth <= 1 && box.width > 16 && box.height > 16 ? box : null);
  }
  return res;
}

/** `n` drawn frames, so the scene and the rgb probe (every 10 frames) settle. */
const frames = (page, n = 12) =>
  page.evaluate(
    (n) =>
      new Promise((res) => {
        let k = 0;
        const f = () => (++k >= n ? res() : requestAnimationFrame(f));
        requestAnimationFrame(f);
      }),
    n,
  );

async function shoot(browser, id, tier) {
  const entry = entryOf(id);
  if (!entry || entry.type === 'audio') {
    log(`${id}: ${entry ? 'audio has no preview' : 'no content entry'}; skipped`);
    return !!entry;
  }
  const size = entry.sizeClass === 'refuge' ? [KIT_W, KIT_H] : [W, H];
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr });
  page.setDefaultTimeout(SHOT_MS);
  page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && log(`[console] ${m.text()}`));
  await page.addInitScript((q) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, sound: false, vibration: false }));
  }, tier);
  await page.goto(`${base}?seed=${seed}&debug=1&asset=${encodeURIComponent(id)}&count=${ANGLES}&turn=${TURN}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 120_000 });
  await page.evaluate(() => window.__ember.restart());
  await page.evaluate(([plan, at]) => {
    window.__ember.autopilot(plan);
    return window.__ember.advance(60, { until: (w) => w.fox.x >= at, pause: true });
  }, [RUN_ON, AT]);
  await page.addStyleTag({ content: '.pause,.hud-toasts,.app-debug,.hud{visibility:hidden !important}' });
  let c = await placed(page, id, tier);
  await frames(page);
  c = await page.evaluate(() => window.__ember.diagnostics().content);
  const name = `${id}-${tier}`;
  if (c.errors.length > 0 || !c.placed) {
    log(`${name}: FAILED ${JSON.stringify(c.errors)}`);
    await page.close();
    return false;
  }
  const top = (entry.heightM ?? 0.77) * 1.6;
  await page.screenshot({ path: join(out, `${name}-calm.png`) });
  const crops = await boxes(page, top, size);
  for (const [i, box] of crops.entries()) if (box) await page.screenshot({ path: join(out, `${name}-turn-${String(i * TURN).padStart(3, '0')}.png`), clip: box });
  log(`${name}: ${c.placed.kind}, ${c.placed.triangles} tris, ${c.placed.bones} bones, calm rgb ${c.placed.rgb.join(',')}, turntable ${crops.filter(Boolean).length}/${ANGLES}`);
  // Autopilot off and resumed, fast-forward until the fire front is within 15 m, then play on for real frames so the
  // camera catches up and the fire light reaches the instances.
  await page.evaluate(() => window.__ember.autopilot(null));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pause', { state: 'detached', timeout: 30_000 });
  const r = await page.evaluate(() =>
    window.__ember.advance(180, { until: (w) => w.fire.burningCount > 0 && Math.abs(w.fox.x - w.fire.frontX) < 15 }),
  );
  if (r.reason !== 'until') log(`${name}: the fire never came within 15 m (${r.reason}); the fire shot shows where it stopped`);
  await frames(page, 30);
  await page.screenshot({ path: join(out, `${name}-fire.png`) });
  c = await page.evaluate(() => window.__ember.diagnostics().content);
  log(`${name}: fire rgb ${c.placed?.rgb.join(',')}, missingFrames ${c.placed?.missingFrames}`);
  await page.close();
  return true;
}

const glArgs = process.env.ANGLE ? [`--use-angle=${process.env.ANGLE}`] : process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
let ok = true;
for (const id of ids) for (const tier of tiers) ok = (await shoot(browser, id, tier)) && ok;
await browser.close();
process.exitCode = ok ? 0 : 1;
