// M4.9 Track P (motion presentation): fox sprint / follower hop frame sequences, plume bend under a wind change,
// landing squash and afterglow close-ups.
// Usage: npx vite --port 4341 --strictPort --host 127.0.0.1 &
//        node scripts/m49-p-shots.mjs docs/milestones/m4.9/screens http://127.0.0.1:4341/ before [gait,hop,plume,land,glow]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.9/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4341/';
const tag = process.argv[4] ?? 'after';
const scenes = (process.argv[5] ?? 'gait,hop,plume,land,glow').split(',');
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

async function open(seed = 4, dpr = 2, clock = false) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  if (clock) await page.clock.install();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.world, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const flyout = page.locator('.title-flyout-play');
  if ((await flyout.count()) > 0) await flyout.click({ timeout: 3000 }).catch(() => page.keyboard.press('Enter'));
  else await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__ember.world.time > 0.2, null, { timeout: 10000 }).catch(() => console.log('run did not start'));
  return page;
}

/** A crop around the fox box: `wk` box-heights wide, `hk` high, offset `dx` box-heights. */
async function foxClip(page, wk, hk, dx = 0) {
  const info = await page.evaluate(() => window.__ember.info());
  const box = info?.foxBox;
  if (!box) return undefined;
  const h = Math.max(30, box[2] - box[1]);
  const cx = box[0] + dx * h;
  const cy = (box[1] + box[2]) / 2;
  return { x: Math.max(0, cx - (wk * h) / 2), y: Math.max(0, cy - (hk * h) / 2), width: wk * h, height: hk * h };
}

async function seq(page, name, n, gapMs, clipFn) {
  for (let i = 0; i < n; i++) {
    const clip = clipFn ? await clipFn() : undefined;
    await page.screenshot({ path: join(out, `p-${tag}-${name}-${i}.png`), clip });
    await page.waitForTimeout(gapMs);
  }
}

const speed = (page) => page.evaluate(() => window.__ember.world.fox.vx.toFixed(1));

for (const scene of scenes) {
  if (scene === 'gait') {
    const page = await open(4);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(2500);
    console.log('cruise vx', await speed(page));
    await seq(page, 'cruise', 6, 50, () => foxClip(page, 4, 2));
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(400);
    console.log('dash vx', await speed(page));
    await seq(page, 'dash', 6, 50, () => foxClip(page, 4, 2));
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('ArrowRight');
    await page.close();
  } else if (scene === 'hop') {
    const page = await open(4);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.__ember.world.followers.line.length >= 2, null, { timeout: 25000 }).catch(() => console.log('no line'));
    await page.evaluate(() => {
      const f = window.__ember.world.followers;
      const first = f.rabbits.find((r) => r.id === f.line[0]);
      if (first) first.kind = 'deer';
    });
    await page.waitForTimeout(1500);
    console.log('followers', await page.evaluate(() => window.__ember.world.followers.line.length));
    await seq(page, 'hop', 8, 40, () => foxClip(page, 9, 2.4, -3.5));
    await page.keyboard.up('ArrowRight');
    await page.close();
  } else if (scene === 'jump') {
    // Owner bug: a deer follower's legs mid-jump. All line members become deer; the fox jumps; once the deer
    // leaves the ground, 24 crops around it 40 ms apart on a paused page clock (dpr 2).
    const page = await open(4, 2, true);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.__ember.world.followers.line.length >= 1, null, { timeout: 25000 }).catch(() => console.log('no line'));
    await page.evaluate(() => {
      const f = window.__ember.world.followers;
      for (const r of f.rabbits) if (f.line.includes(r.id)) r.kind = 'deer';
    });
    await page.waitForTimeout(1200);
    // Deterministic frames: pause the page clock (rAF + performance.now) and step it.
    const airborne = () =>
      page.evaluate(() => {
        const w = window.__ember.world;
        const id = w.followers.line[0];
        const r = w.followers.rabbits.find((q) => q.id === id);
        return r ? r.y - w.terrain.heightAt(r.x) : -1;
      });
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 50);
    await page.keyboard.down('Space');
    await page.clock.runFor(250);
    await page.keyboard.up('Space');
    let ok = false;
    for (let k = 0; k < 120 && !ok; k++) {
      await page.clock.runFor(10);
      ok = (await airborne()) > 0.05;
    }
    console.log('deer airborne', ok);
    for (let i = 0; i < 24; i++) {
      const info = await page.evaluate(() => window.__ember.info());
      const bx = info?.rabbitBoxes ?? [];
      const cx = bx[0] ?? 640;
      const top = bx[1] ?? 300;
      const feet = bx[2] ?? 400;
      const h = Math.max(30, feet - top);
      const clip = { x: Math.max(0, cx - 2 * h), y: Math.max(0, top - 1.5 * h), width: 4 * h, height: 3.2 * h };
      await page.screenshot({ path: join(out, `p-${tag}-jump-${i}.png`), clip });
      console.log('jump frame', i, 'h', (await airborne()).toFixed(2));
      await page.clock.runFor(40);
    }
    await page.clock.resume();
    await page.keyboard.up('ArrowRight');
    await page.close();
  } else if (scene === 'plume') {
    const page = await open(1, 1);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(6000);
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(4000);
    await page.screenshot({ path: join(out, `p-${tag}-plume-steady.png`) });
    // Gust: the director wind jumps (harness only); the plume should bend from the bottom up, not re-lean rigidly.
    await page.evaluate(() => {
      Object.defineProperty(window.__ember.world.director, 'wind', { configurable: true, get: () => 6, set: () => {} });
    });
    for (const ms of [500, 1500, 3000]) {
      await page.waitForTimeout(ms === 500 ? 500 : ms === 1500 ? 1000 : 1500);
      await page.screenshot({ path: join(out, `p-${tag}-plume-gust-${ms}.png`) });
    }
    await page.evaluate(() => {
      Object.defineProperty(window.__ember.world.director, 'wind', { configurable: true, get: () => 0, set: () => {} });
    });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: join(out, `p-${tag}-plume-calm.png`) });
    await page.close();
  } else if (scene === 'land') {
    const page = await open(4);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1500);
    for (const [name, hold] of [
      ['tap', 60],
      ['held', 400],
    ]) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(hold);
      await page.keyboard.up('Space');
      await page.waitForFunction(() => !window.__ember.world.fox.grounded, null, { timeout: 2000 }).catch(() => {});
      await page.waitForFunction(() => window.__ember.world.fox.grounded, null, { timeout: 4000, polling: 'raf' }).catch(() => {});
      console.log(name, 'impact', await page.evaluate(() => window.__ember.world.fox.landImpact.toFixed(1)));
      await seq(page, `land-${name}`, 3, 30, () => foxClip(page, 3, 2));
      await page.waitForTimeout(600);
    }
    await page.keyboard.up('ArrowRight');
    await page.close();
  } else if (scene === 'glow') {
    const page = await open(1, 1);
    // Let the fire catch up so the freshly burnt crowns and trunks are in frame behind the fox.
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(4000);
    await page.keyboard.up('ArrowRight');
    for (const s of [6, 12]) {
      await page.waitForTimeout(s === 6 ? 6000 : 6000);
      console.log('glow gap', await page.evaluate(() => window.__ember.world.snapshot().fireGap?.toFixed?.(1)));
      await page.screenshot({ path: join(out, `p-${tag}-glow-${s}.png`) });
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(500);
      await page.keyboard.up('ArrowRight');
    }
    await page.close();
  }
}
await browser.close();
if (errors.length) console.log('errors:', errors.slice(0, 5));
