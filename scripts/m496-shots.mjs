// M4.96 fidelity audit: wide + close scenes, actors, UI and motion at High/Medium/Low, desktop and phone.
// Usage (build from a clean worktree, then preview):
//   npx vite build --outDir node_modules/.dist-m496 && npx vite preview --outDir node_modules/.dist-m496 --port 4397 --strictPort --host 127.0.0.1 &
//   DPR=2 TIERS=high,medium,low RUNS=wide,scenes,actors node scripts/m496-shots.mjs docs/milestones/m4.96/screens http://127.0.0.1:4397/
// Env: DPR=1|2|mobile, TIERS, RUNS (wide,scenes,meadow,actors,ui,motion), PREFIX (default 'a').
// World frames: fast-forward with advance(), let the camera settle in real frames, then pause (pause card hidden).
import { chromium } from 'playwright';
import { mkdirSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.96/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4397/';
const size = process.env.DPR ?? '2';
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
const runs = new Set((process.env.RUNS ?? 'wide,scenes,meadow,actors,ui,motion').split(','));
const PREFIX = process.env.PREFIX ?? 'a';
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
const HIDE = '.pause,.hud-toasts,.app-debug{visibility:hidden !important}';

async function open(tier, seed, { start = true, touch = false } = {}) {
  // A touch phone in portrait shows the rotate prompt, so touch pages are landscape (844×390).
  const viewport = touch ? { width: SIZE.h, height: SIZE.w } : { width: SIZE.w, height: SIZE.h };
  const page = await browser.newPage({ viewport, deviceScaleFactor: SIZE.dpr, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && log(`[console] ${m.text()}`));
  await page.addInitScript((q) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, view: '3d', sound: false, vibration: false }));
  }, tier);
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 60000 });
  if (start) {
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(400);
  }
  return page;
}
const shot = (page, name, clip) => page.screenshot({ path: join(out, `${PREFIX}-${name}-${tag}.png`), ...(clip ? { clip } : {}) });
const zoom = (cx, cy, w = 560, h = 315) => {
  w = Math.min(w, SIZE.w);
  h = Math.min(h, SIZE.h);
  return { x: Math.max(0, Math.min(SIZE.w - w, Math.round(cx - w / 2))), y: Math.max(0, Math.min(SIZE.h - h, Math.round(cy - h / 2))), width: w, height: h };
};
const state = (page) =>
  page.evaluate(() => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    const info = e.info();
    return {
      t: +w.time.toFixed(1),
      x: +w.fox.x.toFixed(1),
      gap: s.fireGap === null ? null : +s.fireGap.toFixed(1),
      over: !!w.over,
      water: !!w.fox.inWater,
      box: info?.foxBox ?? null,
      draws: info?.drawCalls,
      refuges: [...w.refuges].map((r) => `${r.def?.kind}:${r.state}`).join(','),
      cues: { ...e.cues },
    };
  });
/**
 * Fast-forward to `until` (a world predicate source string), then let ~1.2 s run in real frames so the
 * camera (frozen while `advance` skips drawing, and while paused) catches up, then pause; returns the state.
 */
async function goTo(page, untilSrc, maxS = 200, settleMs = 1200) {
  const r = await page.evaluate(
    ([src, m]) => {
      const fn = new Function('w', `return (${src});`);
      return window.__ember.advance(m, { until: fn });
    },
    [untilSrc, maxS],
  );
  await page.evaluate(() => {
    const w = window.__ember.world;
    window.__ember.renderer.rig.snap(w.fox.x, w.terrain);
  });
  await page.waitForTimeout(settleMs);
  await page.keyboard.press('Escape');
  await page.addStyleTag({ content: HIDE });
  await page.waitForTimeout(700);
  const s = await state(page);
  return { r, s };
}
/** Resume from pause (the pause card's primary button). */
const resume = (page) => page.evaluate(() => document.querySelector('.pause .btn--primary')?.click());
/** Resume, play `ms` of real frames, pause again. */
async function play(page, ms) {
  await resume(page);
  await page.waitForTimeout(ms);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
}
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    log(`[${name}] ERROR ${e.message}`);
  }
}

// Wide calm and fire-lit frames at fixed distances (owner leads: seed 2 ~200 m, seed 3 ~150 m, seed 1 369 m).
const WIDE = [
  { seed: 1, at: 60, id: 'calm60' },
  { seed: 1, at: 389, id: 'mid389' },
  { seed: 2, at: 120, id: 'calm120' },
  { seed: 2, at: 200, id: 'mid200' },
  { seed: 3, at: 150, id: 'mid150' },
];

for (const tier of tiers) {
  if (runs.has('wide'))
    for (const c of WIDE)
      await step(`wide ${tier} ${c.id}`, async () => {
        const page = await open(tier, c.seed);
        if (process.env.STALE) {
          await page.evaluate((x) => window.__ember.advance(120, { until: (w) => w.fox.x >= x, pause: true }), c.at - 10);
          await page.addStyleTag({ content: HIDE });
          await page.waitForTimeout(1200);
          await shot(page, `stale-${tier}-s${c.seed}-${c.id}`);
          log(`stale ${c.id}: ${JSON.stringify(await state(page))}`);
          await resume(page);
        }
        const { r, s } = await goTo(page, `w.fox.x >= ${c.at - 8}`);
        const name = `wide-${tier}-s${c.seed}-${c.id}`;
        await shot(page, name);
        if (s.box) await shot(page, `${name}-fox`, zoom(s.box[0], (s.box[1] + s.box[2]) / 2, 420, 236));
        log(`${name}: ${r.reason} ${JSON.stringify(s)}`);
        await page.close();
      });

  if (runs.has('scenes')) {
    // Seed 1: stream 0 calm, then the fire arriving at the stream.
    await step(`stream ${tier}`, async () => {
      const page = await open(tier, 1);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 120 }));
      let { s } = await goTo(page, 'w.fox.inWater && w.time > 1');
      await play(page, 1500);
      s = await state(page);
      await shot(page, `stream-calm-${tier}`);
      if (s.box) await shot(page, `stream-calm-${tier}-zoom`, zoom(s.box[0], s.box[2]));
      log(`stream-calm ${tier} ${JSON.stringify(s)}`);
      await resume(page);
      ({ s } = await goTo(page, '(w.snapshot().fireGap ?? 99) < 4'));
      await shot(page, `stream-fire-${tier}`);
      if (s.box) await shot(page, `stream-fire-${tier}-zoom`, zoom(s.box[0], s.box[2]));
      await shot(page, `fire-close-${tier}`, zoom(SIZE.w * 0.3, SIZE.h * 0.55));
      log(`stream-fire ${tier} ${JSON.stringify(s)}`);
      await page.close();
    });
    // Seed 1 backburn before stream 1: firebreak, crown fire, fire stopped, burnt.
    await step(`crown ${tier}`, async () => {
      const page = await open(tier, 1);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 }));
      let { s } = await goTo(page, `(window.__ember.cues.firebreak ?? 0) > 0`);
      await play(page, 2000);
      await shot(page, `firebreak-${tier}`);
      log(`firebreak ${tier} ${JSON.stringify(await state(page))}`);
      await resume(page);
      ({ s } = await goTo(page, `(()=>{const g=w.snapshot().fireGap;return g!==null&&g<16;})()`));
      await shot(page, `crown-fire-${tier}`);
      await shot(page, `crown-fire-${tier}-zoom`, zoom(SIZE.w * 0.3, SIZE.h * 0.45));
      log(`crown-fire ${tier} ${JSON.stringify(s)}`);
      await resume(page);
      ({ s } = await goTo(page, `(window.__ember.cues.fireStopped ?? 0) > 0 || w.over`));
      await play(page, 3000);
      s = await state(page);
      await shot(page, `fire-stopped-${tier}`);
      await shot(page, `fire-stopped-${tier}-zoom`, zoom(SIZE.w * 0.35, SIZE.h * 0.65));
      log(`fire-stopped ${tier} ${JSON.stringify(s)}`);
      await resume(page);
      await play(page, 12000);
      s = await state(page);
      await shot(page, `burnt-${tier}`);
      await shot(page, `burnt-${tier}-zoom`, zoom(SIZE.w * 0.35, SIZE.h * 0.65));
      log(`burnt ${tier} ${JSON.stringify(s)}`);
      await page.close();
    });
    // Seed 6: rock outcrop refuge, calm then fire.
    await step(`rock ${tier}`, async () => {
      const page = await open(tier, 6);
      const rock = await page.evaluate(() => {
        const w = window.__ember.world;
        w.terrain.ensure(1400);
        const r = w.terrain.refuges.find((d) => d.kind === 'rock');
        return r ? { id: r.id, x0: r.x0 } : null;
      });
      if (!rock) return log('no rock');
      await page.evaluate((id) => window.__ember.autopilot({ refuge: id, backburnOffset: null, mode: 'stay', holdS: 120 }), rock.id);
      let { s } = await goTo(page, `w.fox.x > ${rock.x0 + 1} && w.fox.grounded`);
      await play(page, 2000);
      s = await state(page);
      await shot(page, `rock-calm-${tier}`);
      if (s.box) await shot(page, `rock-calm-${tier}-zoom`, zoom(s.box[0], s.box[2] - 30));
      log(`rock-calm ${tier} ${JSON.stringify(s)}`);
      await resume(page);
      ({ s } = await goTo(page, '(w.snapshot().fireGap ?? 99) < 6'));
      await shot(page, `rock-fire-${tier}`);
      if (s.box) await shot(page, `rock-fire-${tier}-zoom`, zoom(s.box[0], s.box[2] - 30));
      log(`rock-fire ${tier} ${JSON.stringify(s)}`);
      await page.close();
    });
  }

  // Burnt-meadow refuge (the e2e m4-refuges recipe): seed 3, backburn 30 m before stream 1, then brake back onto
  // the burnt span from a per-step hook until the meadow qualifies.
  if (runs.has('meadow'))
    await step(`meadow ${tier}`, async () => {
      const page = await open(tier, 3);
      await page.evaluate(() => {
        const e = window.__ember;
        const rec = { takenAt: -1, hover: 0, braking: false, qualifiedAt: -1 };
        window.__meadow = rec;
        const key = (type) => void window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
        e.onStep((w) => {
          if (w.over) return void e.onStep(null);
          if (rec.takenAt < 0) {
            if (w.embers.backburns.length === 0) return;
            e.autopilot(null);
            rec.takenAt = w.time;
            rec.hover = w.fox.x + 6;
          }
          const m = w.refuges.all().find((r) => r.def.kind === 'meadow');
          if (m) {
            rec.hover = (m.def.x0 + m.def.x1) / 2;
            if (rec.qualifiedAt < 0) rec.qualifiedAt = w.time;
          }
          const brake = w.fox.x > rec.hover;
          if (brake !== rec.braking) key(brake ? 'keydown' : 'keyup');
          rec.braking = brake;
        });
        e.autopilot({ refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 });
      });
      const { r, s } = await goTo(page, `(window.__meadow.qualifiedAt >= 0 && w.time >= window.__meadow.qualifiedAt + 1) || w.over`, 120, 1500);
      log(`meadow ${tier} s3: ${r.reason} ${JSON.stringify(s)}`);
      await shot(page, `meadow-${tier}`);
      if (s.box) await shot(page, `meadow-${tier}-zoom`, zoom(s.box[0], s.box[2]));
      await page.close();
    });

  // Actors: deer, carried owlet, calling owlet, rabbits, parent owl swoop; calm and fire.
  if (runs.has('actors'))
    await step(`actors ${tier}`, async () => {
      const page = await open(tier, 4);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
      await goTo(page, 'w.followers.line.length >= 5', 200);
      const dress = () =>
        page.evaluate(() => {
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
            caller.x = w.fox.x + 3.2;
            caller.y = w.terrain.heightAt(caller.x);
          }
          const fetched = following[3];
          if (fetched) {
            fetched.kind = 'owlet';
            f.line = f.line.filter((id) => id !== fetched.id);
            fetched.state = 'fetched';
            fetched.x = w.fox.x + 6;
            fetched.y = w.terrain.heightAt(fetched.x);
            fetched.stateT = w.time - 0.9;
          }
          return f.rabbits.filter((r) => Math.abs(r.x - w.fox.x) < 25).map((r) => `${r.kind}:${r.state}`);
        });
      const crops = async (scene) => {
        await page.waitForTimeout(1200);
        const info = await page.evaluate(() => window.__ember.info());
        const names = await page.evaluate(() => window.__ember.renderer.actors.rabbitKinds.slice());
        const pfx = `actor-${tier}-${scene}`;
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
          if (seen[k] > 3) continue;
          await crop(`${k}${seen[k]}`, b[i], b[i + 1], b[i + 2], k === 'deer' ? 1.3 : 1.2);
        }
        log(`${pfx} kinds ${names.join(',')} draws ${info.drawCalls}`);
      };
      log(`actors ${tier} dressed ${JSON.stringify(await dress())}`);
      await crops('calm');
      // Parent owl, mid-swoop and later.
      await page.evaluate(() => {
        const w = window.__ember.world;
        const o = w.followers.rabbits.find((r) => r.state === 'fetched');
        if (o) o.stateT = w.time - 1.6;
      });
      await page.waitForTimeout(800);
      const p = await page.evaluate(() => window.__ember.world.fox.x);
      await shot(page, `actor-${tier}-owl`, zoom(SIZE.w * 0.62, SIZE.h * 0.45));
      log(`owl ${tier} fox ${p}`);
      await resume(page);
      await page.evaluate(() => window.__ember.autopilot(null));
      await goTo(page, '(w.snapshot().fireGap ?? 99) < 9 || w.over', 200);
      await dress();
      await crops('fire');
      await page.close();
    });

  if (runs.has('motion'))
    await step(`motion ${tier}`, async () => {
      const page = await open(tier, 1);
      await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 120 }));
      await page.evaluate(() => window.__ember.advance(3, {}));
      await page.evaluate(() => {
      const w = window.__ember.world;
      window.__ember.renderer.rig?.snap(w.fox.x, w.terrain);
    });
    await page.waitForTimeout(1200);
      await page.addStyleTag({ content: '.hud-toasts,.app-debug{visibility:hidden !important}' });
      for (let i = 0; i < 4; i++) {
        await shot(page, `motion-calm-${tier}-${i}`);
        await page.waitForTimeout(140);
      }
      await page.evaluate(() => window.__ember.advance(200, { until: (w) => (w.snapshot().fireGap ?? 99) < 7 }));
      await page.evaluate(() => {
      const w = window.__ember.world;
      window.__ember.renderer.rig?.snap(w.fox.x, w.terrain);
    });
    await page.waitForTimeout(1200);
      for (let i = 0; i < 6; i++) {
        await shot(page, `motion-fire-${tier}-${i}`);
        await page.waitForTimeout(160);
      }
      log(`motion ${tier} ${JSON.stringify(await state(page))}`);
      await page.close();
    });
}

if (runs.has('ui'))
  await step('ui', async () => {
    const tier = tiers[0];
    if (size === 'mobile') {
      // M4.96 criterion 48: a touch phone (landscape) lists touch controls from first load; a tap opens How to play.
      const tp = await open(tier, 1, { start: false, touch: true });
      await tp.addStyleTag({ content: '.app-debug{display:none !important}' });
      await tp.waitForTimeout(1500);
      await tp.screenshot({ path: join(out, `${PREFIX}-ui-title-touch-m844.png`) });
      if (!(await tp.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout')))) {
        await tp.getByRole('button', { name: 'How to play', exact: true }).first().tap();
        await tp.waitForTimeout(700);
      }
      await tp.screenshot({ path: join(out, `${PREFIX}-ui-howto-touch-m844.png`) });
      await tp.close();
    }
    const page = await open(tier, 1, { start: false });
    const press = (l) => l.click();
    await page.addStyleTag({ content: '.app-debug{display:none !important}' });
    await page.waitForTimeout(1500);
    await shot(page, 'ui-title-first');
    if (await page.evaluate(() => document.querySelector('main.title')?.getAttribute('data-flyout'))) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
    await shot(page, 'ui-title');
    await press(page.getByRole('button', { name: 'How to play', exact: true }).first());
    await page.waitForTimeout(700);
    await shot(page, 'ui-howto');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await press(page.getByRole('button', { name: /^Goals/ }).first());
    await page.waitForTimeout(700);
    await shot(page, 'ui-goals');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await press(page.getByRole('button', { name: 'Settings', exact: true }).first());
    await page.waitForTimeout(700);
    await shot(page, 'ui-settings');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__ember.restart());
    await page.evaluate(() => window.__ember.autopilot({ refuge: 0, backburnOffset: null, mode: 'stay', holdS: 1 }));
    await page.evaluate(() => window.__ember.advance(6, {}));
    await page.evaluate(() => {
      const w = window.__ember.world;
      window.__ember.renderer.rig?.snap(w.fox.x, w.terrain);
    });
    await page.waitForTimeout(1200);
    await page.waitForTimeout(1500);
    await shot(page, 'ui-hud-calm');
    await page.evaluate(() => window.__ember.advance(200, { until: (w) => (w.snapshot().fireGap ?? 99) < 12 }));
    await page.evaluate(() => {
      const w = window.__ember.world;
      window.__ember.renderer.rig?.snap(w.fox.x, w.terrain);
    });
    await page.waitForTimeout(1200);
    await page.waitForTimeout(1200);
    await shot(page, 'ui-hud-fire');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    await shot(page, 'ui-pause');
    await press(page.getByRole('button', { name: 'Settings', exact: true }).first());
    await page.waitForTimeout(700);
    await shot(page, 'ui-pause-settings');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__ember.autopilot(null));
    await page.evaluate(() => window.__ember.advance(300, {}));
    await page.waitForTimeout(2500);
    await shot(page, 'ui-runover');
    log(`ui ${JSON.stringify(await state(page))}`);
    await page.close();
  });

await browser.close();
log('done');
