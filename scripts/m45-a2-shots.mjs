// M4.5 A2 fidelity gate: fox, rabbit and deer close-ups (calm, fire, swimming) at 1× and 2× plus crops.
// Usage: npx vite build --outDir node_modules/.dist-a2 && npx vite preview --outDir node_modules/.dist-a2 --port 4333 --strictPort &
//        node scripts/m45-a2-shots.mjs docs/milestones/m4.5/screens http://localhost:4333/ after [calm,fire,swim]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://localhost:4333/';
const tag = process.argv[4] ?? 'after';
const scenes = (process.argv[5] ?? 'calm,fire,swim').split(',');
const dprs = (process.env.DPRS ?? '1,2').split(',').map(Number);
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

async function open(dpr, seed = 4) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.world, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  // The first visit opens "How to play" over the title; its play button starts the run (Enter alone doesn't reach it).
  const flyout = page.locator('.title-flyout-play');
  if ((await flyout.count()) > 0) await flyout.click({ timeout: 3000 }).catch(() => page.keyboard.press('Enter'));
  else await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__ember.world.time > 0.2, null, { timeout: 10000 }).catch(() => console.log('run did not start'));
  return page;
}

/** Dress the line: the first follower a deer, the second rides as an owlet, an idle animal ahead calls as an owlet. */
const dress = (page) =>
  page.evaluate(() => {
    const w = window.__ember.world;
    const f = w.followers;
    const first = f.rabbits.find((r) => r.id === f.line[0]);
    if (first) first.kind = 'deer';
    const rider = f.rabbits.find((r) => r.id === f.line[1]);
    if (rider && f.line.length >= 3) {
      rider.kind = 'owlet';
      f.line = f.line.filter((id) => id !== rider.id);
      rider.state = 'carried';
      f.carried.push(rider.id);
    }
    const caller = f.rabbits.find((r) => r.state === 'idle' && r.x > w.fox.x + 2 && r.x < w.fox.x + 9);
    if (caller) caller.kind = 'owlet';
  });

async function crop(page, file, k) {
  const info = await page.evaluate(() => window.__ember.info());
  const box = info?.foxBox;
  if (!box) return;
  const h = Math.max(30, box[2] - box[1]);
  // ~3× crop: the fox plus the two followers behind it.
  const w = h * 9 * k;
  const hh = h * 3.4 * k;
  const x = Math.max(0, Math.min(1280 - w, box[0] - w * 0.78));
  const y = Math.max(0, Math.min(720 - hh, box[2] - hh * 0.78));
  await page.screenshot({ path: file, clip: { x, y, width: w, height: hh } });
}

async function shoot(page, scene, dpr) {
  const stem = join(out, `A2-${tag}-${scene}-${dpr}x`);
  await page.screenshot({ path: `${stem}.png` });
  await crop(page, `${stem}-crop.png`, 1);
}

for (const dpr of dprs) {
  for (const scene of scenes) {
    const page = await open(dpr);
    if (scene === 'calm') {
      await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 3, null, { timeout: 60000 }).catch(() => {});
      await dress(page);
      await page.waitForTimeout(1200);
      await shoot(page, scene, dpr);
    } else if (scene === 'fire') {
      // Stand still at the start with a line and let the front come close (n ≥ 0.8).
      await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 3, null, { timeout: 60000 }).catch(() => {});
      await dress(page);
      await page.evaluate(() => window.__ember.autopilot(null));
      await page.waitForFunction(() => { const w = window.__ember.world; return w.fire.frontX !== null && w.fox.x - w.fire.frontX < 9; }, null, { timeout: 60000 }).catch(() => {});
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(500);
      await shoot(page, scene, dpr);
      await page.keyboard.up('ArrowRight');
    } else if (scene === 'swim') {
      // Seed 1 reaches a stream at ~180 m: run on with a line and shoot once the fox is mid-stream.
      await page.close();
      const sp = await open(dpr, 1);
      await sp.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 }));
      const ok = await sp.waitForFunction(() => { const w = window.__ember.world; return w.fox.inWater; }, null, { timeout: 120000, polling: 16 }).then(() => true).catch(() => false);
      if (!ok) console.log('no stream reached');
      await sp.waitForTimeout(1500);
      await shoot(sp, scene, dpr);
      await sp.close();
      continue;
      await shoot(page, scene, dpr);
    }
    await page.close();
  }
}
await browser.close();
if (errors.length) console.log(errors.join('\n'));
