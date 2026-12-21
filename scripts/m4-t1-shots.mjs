// M4 T1 visual check: a deer in the line, a carried owlet and a calling owlet (3D and 2D).
// Usage: npx vite build --outDir node_modules/.dist-t1 && npx vite preview --outDir node_modules/.dist-t1 --port 4327 --strictPort &
//        node scripts/m4-t1-shots.mjs docs/milestones/m4/screens http://localhost:4327/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4/screens');
const base = process.argv[3] ?? 'http://localhost:4327/';
// `close`: a 3× deer-next-to-fox close-up (the first follower in line becomes a deer); crop it afterwards.
const close = process.argv[4] === 'close';
// `trail`: trample a strip around the fox and put a calling owlet 11 m back (edge marker).
const trail = process.argv[4] === 'trail';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

for (const view of ['3d', '2d']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: close ? 3 : 1 });
  page.on('pageerror', (e) => errors.push(`[${view}] ${e.message}`));
  await page.addInitScript((v) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: v, sound: false, vibration: false }));
  }, view);
  await page.goto(`${base}?seed=4&debug=1&renderer=${view}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.world, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
  await page.waitForFunction(() => window.__ember.world.followers.line.length >= 3, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  // Dress the scene through the live sim state: two following animals become deer, one rides as an owlet,
  // and an idle one just behind the fox becomes a calling owlet.
  const dressed = await page.evaluate(({ close, trail }) => {
    const w = window.__ember.world;
    const f = w.followers;
    const near = f.rabbits.filter((r) => Math.abs(r.x - w.fox.x) < 25 && r.state !== 'banked');
    const following = near.filter((r) => r.state === 'following');
    const first = f.rabbits.find((r) => r.id === f.line[0]);
    if (close && first) first.kind = 'deer';
    for (const r of following.slice(0, 1)) r.kind = 'deer';
    const rider = following[1] ?? near.find((r) => r.state === 'idle');
    if (rider) {
      rider.kind = 'owlet';
      f.line = f.line.filter((id) => id !== rider.id);
      rider.state = 'carried';
      f.carried.push(rider.id);
    }
    const idle = f.rabbits.find((r) => r.state === 'idle' && r.x > w.fox.x && r.x < w.fox.x + 14);
    if (idle) idle.kind = 'owlet';
    if (trail) {
      // Run the scene ahead of the fire so the caller isn't fetched at once and the strip is on unburnt ground.
      for (const r of f.rabbits) if (Math.abs(r.x - w.fox.x) < 25) r.x += 30;
      w.fox.x += 30;
      for (let c = Math.floor(w.fox.x) - 10; c <= Math.floor(w.fox.x) + 14; c++) w.fire.trampled[c - w.fire.minCol] = 1;
      const caller = f.rabbits.find((r) => r.state === 'idle' && r !== idle) ?? f.rabbits.find((r) => r.state === 'following' && r.kind === 'rabbit');
      if (caller) {
        f.line = f.line.filter((id) => id !== caller.id);
        caller.state = 'idle';
        caller.kind = 'owlet';
        caller.x = w.fox.x - 11;
      }
    }
    return { foxX: w.fox.x, front: w.fire.frontX, trampled: w.fire.isTrampled(Math.floor(w.fox.x)), callers: f.rabbits.filter((r) => r.kind === 'owlet' && r.state === 'idle').map((r) => r.x - w.fox.x), kinds: f.rabbits.filter((r) => Math.abs(r.x - w.fox.x) < 25).map((r) => `${r.kind}:${r.state}`) };
  }, { close, trail });
  console.log(view, JSON.stringify(dressed));
  await page.waitForTimeout(700);
  if (trail) console.log('trampled now', await page.evaluate(() => { const w = window.__ember.world; let n = 0; for (let c = Math.floor(w.fox.x) - 30; c < w.fox.x + 30; c++) if (w.fire.isTrampled(c)) n++; return [n, w.fox.x, w.fire.minCol, w.fire.trampled.length]; }));
  await page.screenshot({ path: join(out, close ? `t1-deer-close-${view}.png` : trail ? `t1-trail-${view}.png` : `t1-followers-${view}.png`) });
  await page.close();
}
await browser.close();
if (errors.length) console.log(errors.join('\n'));
