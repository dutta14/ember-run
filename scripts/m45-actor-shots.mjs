// M4.5 A1 actor look: close-ups and the perimeter probe (actor-fidelity-spec §2.5). Extends m37's flow.
// Usage: npx vite build --outDir node_modules/.dist-a1 && npx vite preview --outDir node_modules/.dist-a1 --port 4332 --strictPort &
//        HALO=0 PREFIX=A1-after node scripts/m45-actor-shots.mjs docs/milestones/m4.5/screens http://localhost:4332/
// Env: HALO=0|1, PREFIX, TIERS=high,medium,low, DPRS=1,2, SCENES=calm,fire,smoke, SHOTS=1 (save crops), SEED=4.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://localhost:4332/';
const halo = process.env.HALO ?? '0';
const prefix = process.env.PREFIX ?? `A1-halo${halo}`;
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
const dprs = (process.env.DPRS ?? '1,2').split(',').map(Number);
const scenes = new Set((process.env.SCENES ?? 'calm,fire,smoke').split(','));
const shots = process.env.SHOTS !== '0';
const seed = Number(process.env.SEED ?? 4);
const MIN_FPS = Number(process.env.MIN_FPS ?? 30);
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const log = [];
const errors = [];
const rows = [];

async function open(tier, dpr) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript((q) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, view: '3d', sound: false, vibration: false }));
  }, tier);
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d&halo=${halo}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  return page;
}

/** Recruit a line, then dress it: one deer, one carried owlet, the rest rabbits (as m4-t1). */
async function dress(page) {
  // Enter can be dropped while the title is still settling under load: retry until play starts.
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if (await page.evaluate(() => window.__ember.renderer.lastMode !== 'title')) break;
  }
  // The new title (U) can swallow Enter behind its flyout: start the run through the debug hook.
  if (await page.evaluate(() => window.__ember.renderer.lastMode === 'title')) {
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => window.__ember.autopilot({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 1 }));
  await page.waitForFunction(() => window.__ember.world.followers.line.length >= 3, null, { timeout: 60000 }).catch(() => {});
  return page.evaluate(() => {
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
    window.__ember.autopilot(null);
    return f.rabbits.filter((r) => Math.abs(r.x - w.fox.x) < 25).map((r) => `${r.kind}:${r.state}`);
  });
}

async function measure(page, scene, tier, dpr) {
  // Under heavy load the controller can fall back to the 2D renderer: wait for 3D, else record the cell as skipped.
  const ok = await page.waitForFunction(() => typeof window.__ember.renderer?.actorProbe === 'function', null, { timeout: 15000 }).then(() => true, () => false);
  if (!ok) {
    const kind = await page.evaluate(() => window.__ember.renderer?.kind ?? 'none');
    log.push(`SKIP ${scene}:${tier}:${dpr} renderer=${kind}`);
    console.log(log.at(-1));
    return;
  }
  // Validity (art review 2 §2): only frames at ≥ 30 fps count. Give a slow host up to 8 s to recover.
  const fpsNow = () => page.evaluate(() => window.__ember.info()?.fps ?? 0);
  let fps = await fpsNow();
  for (let t = 0; t < 16 && fps < MIN_FPS; t++) {
    await page.waitForTimeout(500);
    fps = await fpsNow();
  }
  const res = await page.evaluate(() => window.__ember.renderer.actorProbe());
  const info = await page.evaluate(() => window.__ember.info());
  const fpsAfter = await fpsNow();
  if (Math.min(fps, fpsAfter) < MIN_FPS) {
    for (const a of res.actors) rows.push({ actor: a.who, scene, tier, dpr, invalid: true, fps: Math.min(fps, fpsAfter), ...a.result });
    log.push(`INVALID ${scene}:${tier}:${dpr} fps ${fps.toFixed(0)}/${fpsAfter.toFixed(0)} < ${MIN_FPS} (${res.actors.length} actors not counted)`);
    console.log(log.at(-1));
    if (!shots) return;
  } else {
    for (const a of res.actors) {
      const r = a.result;
      rows.push({ actor: a.who, scene, tier, dpr, fps: Math.min(fps, fpsAfter), ...r });
      log.push(`${r.pass ? 'PASS' : 'FAIL'} edge:${a.who}:${scene}:${tier}:${dpr} pass ${(r.p3 * 100).toFixed(0)}% median ${r.median.toFixed(2)} minRun ${r.minRun} worst ${r.worst.toFixed(2)} ΔE ${r.medDe.toFixed(2)} n ${r.n} fps ${Math.min(fps, fpsAfter).toFixed(0)}`);
      console.log(log.at(-1));
    }
  }
  if (!shots) return;
  const tag = `${prefix}-${scene}-${tier}-${dpr}x`;
  await page.screenshot({ path: join(out, `${tag}.png`) });
  const crop = async (name, cx, top, feet, wk) => {
    const h = Math.max(20, feet - top);
    if (cx < 0 || cx > 1280 || feet < 0 || top > 720) return;
    const pad = 0.7 * h;
    const x = Math.max(0, cx - wk * h - pad);
    const y = Math.max(0, top - pad);
    await page.screenshot({ path: join(out, `${tag}-${name}.png`), clip: { x, y, width: Math.min(1280 - x, 2 * (wk * h + pad)), height: Math.min(720 - y, h + 2 * pad) } });
  };
  if (info.foxBox) await crop('fox', ...info.foxBox, 1.3);
  const kinds = res.actors.filter((a) => a.who !== 'fox').map((a) => a.who);
  const seen = new Set();
  const b = info.rabbitBoxes ?? [];
  const names = await page.evaluate(() => window.__ember.renderer.actors.rabbitKinds.slice());
  for (let i = 0; i + 2 < b.length; i += 3) {
    const k = names[i / 3] ?? 'animal';
    if (seen.has(k)) continue;
    seen.add(k);
    await crop(k, b[i], b[i + 1], b[i + 2], k === 'deer' ? 1.2 : 1.0);
  }
  log.push(`  ${scene}:${tier}:${dpr} actors ${kinds.join(',')} draws ${info.drawCalls} fps ${info.fps?.toFixed?.(0)}`);
  console.log(log.at(-1));
}

const gapOf = (page) => page.evaluate(() => window.__ember.world.snapshot().fireGap);

for (const tier of tiers) {
  for (const dpr of dprs) {
    const page = await open(tier, dpr);
    log.push(`${tier} ${dpr}x dressed ${JSON.stringify(await dress(page))}`);
    await page.waitForTimeout(1200);
    if (scenes.has('calm')) await measure(page, 'calm', tier, dpr);
    if (scenes.has('smoke')) {
      await page.evaluate(() => {
        window.__a1pin = true;
        const pin = () => {
          if (!window.__a1pin) return;
          window.__ember.world.smoke.value = 1;
          requestAnimationFrame(pin);
        };
        pin();
      });
      await page.waitForTimeout(2500);
      await measure(page, 'smoke', tier, dpr);
      await page.evaluate(() => (window.__a1pin = false));
    }
    if (scenes.has('fire')) {
      const t0 = Date.now();
      let g = await gapOf(page);
      while (Date.now() - t0 < 90000 && (g === null || g > 8)) {
        await page.waitForTimeout(250);
        g = await gapOf(page);
      }
      log.push(`  fire gap ${g}`);
      await measure(page, 'fire', tier, dpr);
    }
    await page.close();
  }
}
await browser.close();
const valid = rows.filter((r) => !r.invalid);
const failed = valid.filter((r) => !r.pass).length;
log.push(`errors: ${errors.length ? errors.slice(0, 5).join(' | ') : 'none'}`);
log.push(`RESULT halo=${halo}: ${rows.length} actor cells, ${rows.length - valid.length} invalid (< ${MIN_FPS} fps), ${valid.length - failed}/${valid.length} valid passed`);
const text = log.join('\n');
console.log(text);
writeFileSync(join(out, `${prefix}-probe.txt`), `${text}\n`);
writeFileSync(join(out, `${prefix}-probe.json`), JSON.stringify(rows, null, 1));
if (failed) process.exitCode = 1;
