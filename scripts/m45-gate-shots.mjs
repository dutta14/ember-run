// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.
// M4.5 fidelity gate (art review) on the COMBINED build: every scene and actor close-up, 1×/2× (+390 px UI).
// Usage: npx vite build --outDir node_modules/.dist-gate && npx vite preview --outDir node_modules/.dist-gate --port 4337 --strictPort --host 127.0.0.1 &
//        DPR=1 RUNS=title,forest,crown,rock,smoke,over,actors node scripts/m45-gate-shots.mjs docs/milestones/m4.5/screens http://127.0.0.1:4337/
// Env: DPR=1|2|mobile, RUNS (comma list; also 'pause'), HALO=0|1 (actors run; default both), PREFIX (default 'gate').
import { chromium } from 'playwright';
import { mkdirSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4337/';
const size = process.env.DPR ?? '1';
const runs = new Set((process.env.RUNS ?? 'title,forest,crown,rock,smoke,over,actors').split(','));
const halos = (process.env.HALO ?? '0,1').split(',');
const SIZE = { 1: { w: 1280, h: 720, dpr: 1 }, 2: { w: 1280, h: 720, dpr: 2 }, mobile: { w: 390, h: 844, dpr: 2 } }[size];
const tag = size === 'mobile' ? 'm390' : `${size}x`;
const PREFIX = process.env.PREFIX ?? 'gate';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const logf = join(out, `${PREFIX}-log-${tag}.txt`);
const log = (s) => {
  console.log(s);
  appendFileSync(logf, `${s}\n`);
};

async function open({ seed = 1, halo = null } = {}) {
  const page = await browser.newPage({ viewport: { width: SIZE.w, height: SIZE.h }, deviceScaleFactor: SIZE.dpr });
  page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && log(`[console] ${m.text()}`));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  const h = halo === null ? '' : `&halo=${halo}`;
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d${h}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  return page;
}
const start = async (page) => {
  // First visit opens How-to-play; restart() starts a run directly.
  await page.evaluate(() => window.__ember.restart());
  await page.waitForTimeout(400);
};
const shot = async (page, name, clip) => {
  await page.screenshot({ path: join(out, `${PREFIX}-${name}-${tag}.png`), ...(clip ? { clip } : {}) });
};
const st = (page) =>
  page.evaluate(() => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    let crowns = 0;
    for (let c = Math.floor(w.fox.x - 28); c <= Math.floor(w.fox.x + 6); c++) if (w.fire.cellState(c, 2) === 1) crowns++;
    const info = e.info();
    return { t: w.time, x: w.fox.x, inWater: !!w.fox.inWater, gap: s.fireGap, crowns, cues: { ...e.cues }, over: !!w.over, box: info?.foxBox ?? null, refuges: [...w.refuges].map((r) => `${r.def?.kind}:${r.state}`).join(',') };
  });
async function until(page, pred, ms = 150000) {
  const t0 = Date.now();
  let s = await st(page);
  while (Date.now() - t0 < ms) {
    if (pred(s)) return s;
    await page.waitForTimeout(150);
    s = await st(page);
  }
  log(`  timeout waiting (${JSON.stringify(s)})`);
  return null;
}
const desc = (s) => `t ${s.t.toFixed(1)} x ${s.x.toFixed(0)} gap ${s.gap?.toFixed?.(1)} crowns ${s.crowns} water ${s.inWater} ${s.refuges}`;
/** A 2× zoom crop (half-frame) centred on css px (cx, cy). */
const zoom = (cx, cy, w = 640, h = 360) => {
  const W = SIZE.w;
  const H = SIZE.h;
  w = Math.min(w, W);
  h = Math.min(h, H);
  return { x: Math.max(0, Math.min(W - w, Math.round(cx - w / 2))), y: Math.max(0, Math.min(H - h, Math.round(cy - h / 2))), width: w, height: h };
};
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    log(`[${name}] ERROR ${e.message}`);
  }
}

if (runs.has('title'))
  await step('title', async () => {
    const page = await open();
    await page.waitForTimeout(1500);
    if (await page.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout'))) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
    await shot(page, 'title');
    await page.getByRole('button', { name: 'How to play', exact: true }).first().click();
    await page.waitForTimeout(700);
    await shot(page, 'title-howto');
    await page.close();
  });

// Calm forest, calm stream, fire approaching, stream with fire nearby (seed 1, shelter in stream 0).
if (runs.has('forest'))
  await step('forest', async () => {
    const page = await open();
    await start(page);
    await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 120 }));
    let s = await until(page, (q) => q.t >= 3);
    if (s) {
      await shot(page, 'calm-forest');
      await shot(page, 'calm-forest-zoom', zoom(SIZE.w / 2, SIZE.h * 0.72));
      log(`calm-forest ${desc(s)}`);
    }
    s = await until(page, (q) => q.inWater);
    await page.waitForTimeout(1500);
    s = await st(page);
    await shot(page, 'stream-calm');
    if (s.box) await shot(page, 'stream-calm-zoom', zoom(s.box[0], s.box[2]));
    log(`stream-calm ${desc(s)}`);
    s = await until(page, (q) => q.gap !== null && q.gap < 12);
    if (s) {
      await shot(page, 'fire-approach');
      log(`fire-approach ${desc(s)}`);
    }
    s = await until(page, (q) => q.gap !== null && q.gap < 5);
    if (s) {
      await page.waitForTimeout(800);
      s = await st(page);
      await shot(page, 'stream-fire');
      if (s.box) await shot(page, 'stream-fire-zoom', zoom(s.box[0], s.box[2]));
      await shot(page, 'fire-ground-zoom', zoom(SIZE.w * 0.3, SIZE.h * 0.62));
      log(`stream-fire ${desc(s)}`);
    }
    await page.close();
  });

// Crown fire, firebreak / ash, burnt meadow (seed 1, backburn 12 m before stream 1).
if (runs.has('crown'))
  await step('crown', async () => {
    const page = await open();
    await start(page);
    await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 }));
    let s = await until(page, (q) => q.cues.firebreak > 0 || q.t > 40, 200000);
    if (s) {
      await page.waitForTimeout(1500);
      s = await st(page);
      await shot(page, 'firebreak-fresh');
      log(`firebreak-fresh ${desc(s)}`);
    }
    s = await until(page, (q) => q.over || (q.crowns >= 3 && q.gap !== null && q.gap < 16), 200000);
    if (s) {
      await shot(page, 'crown-fire');
      await shot(page, 'crown-fire-zoom', zoom(SIZE.w * 0.35, SIZE.h * 0.4));
      log(`crown-fire ${desc(s)}`);
    }
    s = await until(page, (q) => q.over || (q.cues.fireStopped ?? 0) > 0, 200000);
    if (s) {
      await page.waitForTimeout(4000);
      s = await st(page);
      await shot(page, 'firebreak-stopped');
      await shot(page, 'firebreak-stopped-zoom', zoom(SIZE.w * 0.4, SIZE.h * 0.7));
      log(`firebreak-stopped ${desc(s)}`);
      await page.waitForTimeout(8000);
      s = await st(page);
      await shot(page, 'burnt');
      await shot(page, 'burnt-zoom', zoom(SIZE.w * 0.4, SIZE.h * 0.6));
      log(`burnt ${desc(s)}`);
    }
    await page.close();
  });

// Rock refuge, calm then fire (seed 6 has a rock).
if (runs.has('rock'))
  await step('rock', async () => {
    const page = await open({ seed: 6 });
    await start(page);
    const rock = await page.evaluate(() => {
      const w = window.__ember.world;
      w.terrain.ensure(1400);
      const r = w.terrain.refuges.find((d) => d.kind === 'rock');
      return r ? { id: r.id, x0: r.x0 } : null;
    });
    log(`rock ${JSON.stringify(rock)}`);
    if (!rock) return;
    await page.evaluate((id) => window.__ember.autopilot({ refuge: id, backburnOffset: null, mode: 'stay', holdS: 120 }), rock.id);
    let s = await until(page, (q) => q.x > rock.x0 - 10, 200000);
    if (s) {
      await page.waitForTimeout(2500);
      s = await st(page);
      await shot(page, 'rock-calm');
      if (s.box) await shot(page, 'rock-calm-zoom', zoom(s.box[0], s.box[2] - 40));
      log(`rock-calm ${desc(s)}`);
    }
    s = await until(page, (q) => q.gap !== null && q.gap < 7, 200000);
    if (s) {
      await shot(page, 'rock-fire');
      if (s.box) await shot(page, 'rock-fire-zoom', zoom(s.box[0], s.box[2] - 40));
      log(`rock-fire ${desc(s)}`);
    }
    await page.close();
  });

// Smoke: pin the smoke density at 1 (as A1's probe does).
if (runs.has('smoke'))
  await step('smoke', async () => {
    const page = await open();
    await start(page);
    await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 120 }));
    let s = await until(page, (q) => q.t >= 6);
    await page.evaluate(() => {
      const pin = () => {
        window.__ember.world.smoke.value = 1;
        requestAnimationFrame(pin);
      };
      pin();
    });
    await page.waitForTimeout(3000);
    s = await st(page);
    await shot(page, 'smoke');
    if (s.box) await shot(page, 'smoke-zoom', zoom(s.box[0], s.box[2]));
    log(`smoke ${desc(s)}`);
    await page.close();
  });

// HUD with fire + run-over: stand still.
if (runs.has('over'))
  await step('over', async () => {
    const page = await open();
    await start(page);
    let s = await until(page, (q) => q.t > 4);
    await shot(page, 'hud-calm');
    s = await until(page, (q) => q.over || (q.gap !== null && q.gap < 6), 200000);
    if (s && !s.over) {
      await shot(page, 'hud-fire');
      log(`hud-fire ${desc(s)}`);
    }
    s = await until(page, (q) => q.over, 200000);
    await page.waitForTimeout(2000);
    await shot(page, 'runover');
    log(`runover ${s ? desc(s) : 'not reached'}`);
    await page.close();
  });

// Pause menu and settings (in a calm run).
if (runs.has('pause'))
  await step('pause', async () => {
    const page = await open();
    await start(page);
    await until(page, (q) => q.t > 3);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await shot(page, 'pause');
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.waitForTimeout(700);
    await shot(page, 'settings');
    await page.close();
  });

/** Dress a line (deer, carried owlet, rabbits) + a calling owlet just ahead of the fox; crop every actor. */
if (runs.has('actors'))
  for (const halo of halos)
    await step(`actors-halo${halo}`, async () => {
      const page = await open({ seed: 4, halo });
      await start(page);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 4, null, { timeout: 150000 }).catch(() => {});
      const dressed = await page.evaluate(() => {
        const w = window.__ember.world;
        const f = w.followers;
        const following = f.rabbits.filter((r) => r.state === 'following');
        if (following[0]) following[0].kind = 'deer';
        const rider = following[1];
        if (rider) {
          rider.kind = 'owlet';
          f.line = f.line.filter((id) => id !== rider.id);
          rider.state = 'carried';
          f.carried.push(rider.id);
        }
        const caller = following[2];
        if (caller) {
          caller.kind = 'owlet';
          f.line = f.line.filter((id) => id !== caller.id);
          caller.state = 'idle';
          caller.x = w.fox.x + 3.5;
          caller.y = w.terrain.heightAt(caller.x);
        }
        window.__ember.autopilot(null);
        return f.rabbits.filter((r) => Math.abs(r.x - w.fox.x) < 25).map((r) => `${r.kind}:${r.state}`);
      });
      log(`halo${halo} dressed ${JSON.stringify(dressed)}`);
      const crops = async (scene) => {
        const info = await page.evaluate(() => window.__ember.info());
        const names = await page.evaluate(() => window.__ember.renderer.actors.rabbitKinds.slice());
        const pfx = `actor-halo${halo}-${scene}`;
        await shot(page, pfx);
        const crop = async (name, cx, top, feet, wk) => {
          const h = Math.max(24, feet - top);
          if (cx < 0 || cx > SIZE.w || feet < 0 || top > SIZE.h) return;
          const pad = 0.8 * h;
          const x = Math.max(0, cx - wk * h - pad);
          const y = Math.max(0, top - pad);
          await shot(page, `${pfx}-${name}`, { x, y, width: Math.min(SIZE.w - x, 2 * (wk * h + pad)), height: Math.min(SIZE.h - y, h + 2 * pad) });
        };
        if (info.foxBox) await crop('fox', ...info.foxBox, 1.4);
        const b = info.rabbitBoxes ?? [];
        const seen = {};
        for (let i = 0; i + 2 < b.length; i += 3) {
          const k = names[i / 3] ?? 'animal';
          seen[k] = (seen[k] ?? 0) + 1;
          if (seen[k] > 2) continue;
          await crop(`${k}${seen[k]}`, b[i], b[i + 1], b[i + 2], k === 'deer' ? 1.3 : 1.1);
        }
        log(`${pfx} kinds ${names.join(',')} draws ${info.drawCalls}`);
      };
      await page.waitForTimeout(1500);
      await crops('calm');
      await page.evaluate(() => {
        window.__pin = true;
        const pin = () => {
          if (!window.__pin) return;
          window.__ember.world.smoke.value = 1;
          requestAnimationFrame(pin);
        };
        pin();
      });
      await page.waitForTimeout(2500);
      await crops('smoke');
      await page.evaluate(() => (window.__pin = false));
      const s = await until(page, (q) => q.gap !== null && q.gap < 8, 150000);
      if (s) await crops('fire');
      await page.close();
    });

await browser.close();
log('done');
