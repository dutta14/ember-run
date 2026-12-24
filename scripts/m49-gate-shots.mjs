// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.
// M4.9 motion gate: deterministic frame sequences on a paused page clock (load-proof), plus paw-slide and
// hop-cadence measurements read from the live rig. Adapted from scripts/m49-p-shots.mjs.
// Usage: node scripts/m49-gate-shots.mjs docs/milestones/m4.9/screens http://127.0.0.1:4337/ [jump,gait,hop,wade,land,plume,glow]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.9/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4337/';
const scenes = (process.argv[4] ?? 'jump,gait,hop,wade,land,plume,glow').split(',');
mkdirSync(out, { recursive: true });
const logPath = join(out, `gate-log-${scenes.join('_')}.txt`);
writeFileSync(logPath, '');
const log = (...a) => {
  const s = a.join(' ');
  console.log(s);
  appendFileSync(logPath, s + '\n');
};
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });

async function open(seed = 4, dpr = 2, clock = false) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  if (clock) await page.clock.install();
  page.on('pageerror', (e) => log('pageerror', e.message));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.world, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__ember.restart());
  await page.waitForFunction(() => window.__ember.world.time > 0.2, null, { timeout: 30000 }).catch(() => log('run did not start'));
  return page;
}
const shot = (page, name, clip) => page.screenshot({ path: join(out, `gate-${name}.png`), clip });
const pause = async (page) => {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
};
async function foxClip(page, wk, hk, dx = 0) {
  const box = (await page.evaluate(() => window.__ember.info()))?.foxBox;
  if (!box) return undefined;
  const h = Math.max(30, box[2] - box[1]);
  const cx = box[0] + dx * h;
  const cy = (box[1] + box[2]) / 2;
  return { x: Math.max(0, cx - (wk * h) / 2), y: Math.max(0, cy - (hk * h) / 2), width: Math.min(1280, wk * h), height: Math.min(720, hk * h) };
}
/** World-space paw tips (end of each shin bone) and sim state. */
const pawProbe = (page) =>
  page.evaluate(() => {
    const e = window.__ember;
    const a = e.renderer?.actors;
    const bones = a?.foxRig?.bones;
    const w = e.world;
    const lens = [0.17, 0.17, 0.19, 0.19];
    const paws = [];
    if (bones) {
      for (let i = 0; i < 4; i++) {
        const b = bones[9 + i];
        const v = b.position.clone().set(0, -lens[i], 0);
        b.localToWorld(v);
        paws.push([v.x, v.y, v.z]);
      }
    }
    return { t: w.time, x: w.fox.x, vx: w.fox.vx, grounded: w.fox.grounded, water: !!w.fox.inWater, gy: w.terrain.heightAt(w.fox.x), paws };
  });

/** Stance-slide stats: per paw, consecutive samples where the paw is low (within 2 cm of its min) — world-x drift. */
function slideStats(samples) {
  const res = [];
  for (let i = 0; i < 4; i++) {
    const ys = samples.map((s) => s.paws[i]?.[1]).filter((y) => y !== undefined);
    if (!ys.length) return 'no rig';
    const minY = Math.min(...ys);
    let maxDrift = 0;
    let runs = 0;
    let n = 0;
    const ds = [];
    for (let k = 1; k < samples.length; k++) {
      const a = samples[k - 1].paws[i];
      const b = samples[k].paws[i];
      if (a[1] < minY + 0.006 && b[1] < minY + 0.006 && samples[k].grounded && samples[k - 1].grounded) {
        const dt = samples[k].t - samples[k - 1].t;
        if (dt <= 0) continue;
        const drift = Math.abs(b[0] - a[0]) / dt; // m/s of paw world motion while planted
        maxDrift = Math.max(maxDrift, drift);
        ds.push(drift);
        n++;
      } else runs++;
    }
    ds.sort((p, q) => p - q);
    res.push(`paw${i} stancePairs ${n} medSlide ${(ds[Math.floor(ds.length / 2)] ?? 0).toFixed(3)} maxSlide ${maxDrift.toFixed(3)} m/s minY-ground ${(minY - samples[0].gy).toFixed(3)}`);
  }
  return res.join(' | ');
}

for (const scene of scenes) {
  try {
    if (scene === 'jump') {
      // Owner bug: deer follower legs mid-jump. All line members become deer; fox jumps; 24 crops 40 ms apart.
      const page = await open(4, 2, true);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 1, null, { timeout: 60000 }).catch(() => log('no line'));
      await page.evaluate(() => {
        const f = window.__ember.world.followers;
        for (const r of f.rabbits) if (f.line.includes(r.id)) r.kind = 'deer';
      });
      await page.waitForTimeout(1500);
      const airborne = () =>
        page.evaluate(() => {
          const w = window.__ember.world;
          const r = w.followers.rabbits.find((q) => q.id === w.followers.line[0]);
          return r ? r.y - w.terrain.heightAt(r.x) : -1;
        });
      for (const [tag, hold] of [
        ['held', 250],
        ['tap', 60],
      ]) {
        await pause(page);
        // Pre-roll: 4 frames before take-off so the blend-in is visible.
        await page.keyboard.down('Space');
        await page.clock.runFor(hold);
        await page.keyboard.up('Space');
        let ok = false;
        let k = 0;
        for (; k < 150 && !ok; k++) {
          await page.clock.runFor(10);
          ok = (await airborne()) > 0.02;
        }
        log(`deer-${tag} airborne ${ok} after ${k * 10} ms`);
        for (let i = 0; i < 24; i++) {
          const info = await page.evaluate(() => window.__ember.info());
          const bx = info?.rabbitBoxes ?? [];
          const cx = bx[0] ?? 640;
          const top = bx[1] ?? 300;
          const feet = bx[2] ?? 400;
          const h = Math.max(30, feet - top);
          const clip = { x: Math.max(0, cx - 2 * h), y: Math.max(0, top - 1.5 * h), width: 4 * h, height: 3.2 * h };
          await shot(page, `deer-jump-${tag}-${String(i).padStart(2, '0')}`, clip);
          if (tag === 'held' && (i === 2 || i === 9 || i === 16)) await shot(page, `deer-jump-${tag}-full-${i}`);
          log(`deer-${tag} frame ${i} h ${(await airborne()).toFixed(2)}`);
          await page.clock.runFor(40);
        }
        await page.clock.resume();
        await page.waitForTimeout(2500);
      }
      await page.keyboard.up('ArrowRight');
      await page.close();
    } else if (scene === 'gait') {
      for (const tag of ['cruise', 'push', 'dash']) {
        const page = await open(4, 2, true);
        if (tag !== 'cruise') await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(2500);
        if (tag === 'dash') {
          await page.keyboard.press('ShiftLeft');
          await page.waitForTimeout(60);
        }
        await pause(page);
        const samples = [];
        for (let i = 0; i < 48; i++) {
          samples.push(await pawProbe(page));
          if (i % 3 === 0) await shot(page, `fox-${tag}-${String(i / 3).padStart(2, '0')}`, await foxClip(page, 3, 1.6));
          await page.clock.runFor(16);
        }
        await shot(page, `fox-${tag}-full`);
        const v = samples.map((q) => q.vx);
        log(`fox-${tag} vx ${Math.min(...v).toFixed(2)}..${Math.max(...v).toFixed(2)} grounded ${samples.filter((q) => q.grounded).length}/48`);
        log(`fox-${tag} ${slideStats(samples)}`);
        await page.keyboard.up('ArrowRight');
        await page.close();
      }
    } else if (scene === 'hop') {
      const page = await open(4, 2, true);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 2, null, { timeout: 60000 }).catch(() => log('no line of 2'));
      await page.waitForTimeout(1500);
      for (const kind of ['rabbit', 'deer']) {
        if (kind === 'deer')
          await page.evaluate(() => {
            const f = window.__ember.world.followers;
            for (const r of f.rabbits) if (f.line.includes(r.id)) r.kind = 'deer';
          });
        await page.waitForTimeout(1200);
        await pause(page);
        const tops = [];
        for (let i = 0; i < 64; i++) {
          const d = await page.evaluate(() => {
            const w = window.__ember.world;
            const r = w.followers.rabbits.find((q) => q.id === w.followers.line[0]);
            return { t: w.time, b: window.__ember.info()?.rabbitBoxes ?? [], vx: r?.vx ?? 0, fb: window.__ember.info()?.foxBox };
          });
          tops.push(d);
          if (i % 3 === 0 && i < 36) await shot(page, `${kind}-gait-${String(i / 3).padStart(2, '0')}`, await foxClip(page, 10, 2.6, -3.5));
          await page.clock.runFor(16);
        }
        // Hop cadence: count local minima of the first follower's top (screen y) relative to its feet baseline.
        const ys = tops.map((d) => d.b[1] - (d.fb ? d.fb[2] : 0));
        let peaks = 0;
        for (let i = 1; i < ys.length - 1; i++) if (ys[i] < ys[i - 1] && ys[i] <= ys[i + 1]) peaks++;
        const dur = tops[tops.length - 1].t - tops[0].t;
        log(`${kind} follower vx ${tops[0].vx.toFixed(2)} screen-top minima ${peaks} over ${dur.toFixed(2)} s → ${(peaks / dur).toFixed(2)} Hz`);
        await page.clock.resume();
      }
      await page.keyboard.up('ArrowRight');
      await page.close();
    } else if (scene === 'wade') {
      const page = await open(1, 2, true);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => window.__ember.world.fox.x > 120, null, { timeout: 90000 }).catch(() => log('not at 120'));
      await page.keyboard.up('ArrowRight');
      await page.waitForFunction(() => window.__ember.world.fox.x > 160, null, { timeout: 90000, polling: 50 }).catch(() => log('not at 160'));
      await pause(page);
      for (let k = 0; k < 200; k++) {
        if (await page.evaluate(() => window.__ember.world.fox.inWater)) break;
        await page.clock.runFor(16);
      }
      await page.clock.runFor(200);
      const samples = [];
      for (let i = 0; i < 40; i++) {
        samples.push(await pawProbe(page));
        await shot(page, `wade-${String(i).padStart(2, '0')}`, await foxClip(page, 12, 4, -3));
        if (i === 6) await shot(page, 'wade-full');
        await page.clock.runFor(40);
      }
      const v = samples.map((q) => q.vx);
      log(`wade vx ${v.map((x) => x.toFixed(1)).join(' ')}`);
      log(`wade inWater ${samples.map((q) => (q.water ? 'W' : '.')).join('')}`);
      await page.clock.resume();
      await page.close();
    } else if (scene === 'land') {
      const page = await open(4, 2, true);
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(2000);
      for (const [name, hold] of [
        ['tap', 60],
        ['held', 400],
      ]) {
        await pause(page);
        await page.keyboard.down('Space');
        await page.clock.runFor(hold);
        await page.keyboard.up('Space');
        let up = false;
        for (let k = 0; k < 200; k++) {
          await page.clock.runFor(16);
          const g = await page.evaluate(() => window.__ember.world.fox.grounded);
          if (!g) up = true;
          if (up && g) break;
        }
        log(`land-${name} impact ${await page.evaluate(() => window.__ember.world.fox.landImpact?.toFixed?.(1))}`);
        for (let i = 0; i < 8; i++) {
          await shot(page, `fox-land-${name}-${i}`, await foxClip(page, 4, 2.2));
          await page.clock.runFor(40);
        }
        await page.clock.resume();
        await page.waitForTimeout(1500);
      }
      await page.keyboard.up('ArrowRight');
      await page.close();
    } else if (scene === 'plume') {
      const page = await open(1, 1);
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(6000);
      await page.keyboard.up('ArrowRight');
      await page.waitForTimeout(4000);
      await shot(page, 'plume-steady');
      await page.evaluate(() => {
        Object.defineProperty(window.__ember.world.director, 'wind', { configurable: true, get: () => 6, set: () => {} });
      });
      for (const ms of [500, 1500, 3000]) {
        await page.waitForTimeout(ms === 500 ? 500 : ms === 1500 ? 1000 : 1500);
        await shot(page, `plume-gust-${ms}`);
      }
      await page.evaluate(() => {
        Object.defineProperty(window.__ember.world.director, 'wind', { configurable: true, get: () => 0, set: () => {} });
      });
      await page.waitForTimeout(6000);
      await shot(page, 'plume-calm');
      await page.close();
    } else if (scene === 'glow') {
      // Shelter in stream 0 (seed 1) and let the front pass: burnt crowns/trunks stay in frame around the fox.
      const page = await open(1, 1);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 200 }));
      await page.waitForFunction(() => { const g = window.__ember.world.snapshot().fireGap; return g !== null && g < 4; }, null, { timeout: 180000, polling: 250 }).catch(() => log('front never passed'));
      const t0 = await page.evaluate(() => window.__ember.world.time);
      for (const s of [2, 6, 12, 20, 32]) {
        await page.waitForFunction((t) => window.__ember.world.time >= t, t0 + s, { timeout: 120000, polling: 100 }).catch(() => {});
        log(`glow +${s}s t ${await page.evaluate(() => window.__ember.world.time.toFixed(1))} gap ${await page.evaluate(() => window.__ember.world.snapshot().fireGap?.toFixed?.(1))} over ${await page.evaluate(() => window.__ember.world.over)}`);
        await shot(page, `glow-${s}`);
      }
      await page.close();
    }
  } catch (e) {
    log(`[${scene}] ERROR ${e.message}`);
  }
}
await browser.close();
log('done');
