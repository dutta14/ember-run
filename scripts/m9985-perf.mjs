/**
 * M9.985 WP-6: the frame budget at the run's maximum followers, every tier (pm-spec 56–58). Readings go to the
 * gitignored scripts/out/m9985/perf/; never commit them.
 *
 * Serve production builds first (not 5180/5191/5199), for example:
 *   npx vite build --outDir scripts/out/m9985/after-dist && npx vite preview --outDir scripts/out/m9985/after-dist --port 4985 --strictPort
 *
 *   node scripts/m9985-perf.mjs <base-url> <label>
 *
 * The scene: seed SEED (default 3), an autopilot run to the first rock until the line is full (6, `FOLLOWER.MAX_LINE`),
 * fast-forwarded with no drawing; with RIDER=1 an owlet then rides the fox and a parent fetches another; the line is gathered behind
 * the fox so every follower is on screen, play resumes for 2.2 s, and the overlay and `timeRender` (2 s) are read.
 * Env: SEED, TIERS (default high,medium,low), ROUNDS (default 2; the best p95 of the rounds is kept), RIDER, SHOT (a
 * screenshot per tier beside the readings).
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';

const [base, label] = process.argv.slice(2);
if (!base || !label) {
  console.error('usage: node scripts/m9985-perf.mjs <base-url> <label>');
  process.exit(2);
}
const SEED = Number(process.env.SEED ?? 3);
const TIERS = (process.env.TIERS ?? 'high,medium,low').split(',');
const ROUNDS = Number(process.env.ROUNDS ?? 2);
const RIDER = process.env.RIDER === '1';
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });

async function measure(tier) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await page.addInitScript((q) => localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, sound: false, vibration: false })), tier);
  await page.goto(`${base}?seed=${SEED}&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 60000 });
  await page.evaluate(() => window.__ember.restart());
  await page.waitForTimeout(300);
  const rock = await page.evaluate(() => {
    const w = window.__ember.world;
    w.terrain.ensure(3000);
    w.refuges.sync(w.terrain);
    return w.terrain.refuges.find((r) => r.kind === 'rock')?.id ?? null;
  });
  await page.evaluate((id) => window.__ember.autopilot({ refuge: id, backburnOffset: null, mode: 'stay', holdS: 120 }), rock);
  await page.evaluate(() =>
    window.__ember.advance(300, {
      until: (w) => w.followers.line.length >= 6,
      settle: true,
    }),
  );
  const scene = await page.evaluate((rider) => {
    const w = window.__ember.world;
    w.director.rubberCooldown = 1e9;
    window.__ember.onStep((w) => (w.director.rubberCooldown = 1e9));
    // RIDER=1 (pm-spec 56's load): an owlet riding the fox and a second one fetched by its parent (the swoop) beside
    // it, added as the owlet scheduler would (`addAnimal`'s shape); the autopilot rarely meets one before the line fills.
    if (rider) {
      const add = (x, state) => {
        const y = w.terrain.heightAt(x);
        const a = { id: w.followers.nextId++, kind: 'owlet', x, y, prevX: x, prevY: y, vx: 0, state, delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: w.time };
        w.followers.rabbits.push(a);
        return a;
      };
      w.followers.carried.push(add(w.fox.x, 'carried').id);
      add(w.fox.x + 4, 'fetched');
    }
    let k = 0;
    for (const id of w.followers.line) {
      const r = w.followers.rabbits.find((a) => a.id === id);
      if (!r) continue;
      r.x = w.fox.x - 1.5 - 1.2 * k++;
      r.y = w.terrain.heightAt(r.x);
    }
    const kinds = (ids) => ids.map((id) => w.followers.rabbits.find((a) => a.id === id)?.kind ?? '?');
    return { t: +w.time.toFixed(1), foxX: +w.fox.x.toFixed(1), line: kinds(w.followers.line), carried: kinds(w.followers.carried) };
  }, RIDER);
  await page.waitForTimeout(2200);
  const overlay = await page.evaluate(() => document.querySelector('.app-budget')?.textContent ?? '');
  const t = await page.evaluate(async () => window.__ember.timeRender({ seconds: 2 }));
  if (process.env.SHOT) await page.screenshot({ path: join('scripts/out/m9985/perf', `${label}-${tier}.png`) });
  await page.close();
  return { tier, scene, overlay, p50: t.p50Ms, p95: t.p95Ms, draws: t.drawCalls, tris: t.triangles, frames: t.frames };
}

mkdirSync('scripts/out/m9985/perf', { recursive: true });
const rows = [];
for (const tier of TIERS) {
  let best = null;
  for (let i = 0; i < ROUNDS; i++) {
    const r = await measure(tier);
    if (!best || r.p95 < best.p95) best = r;
  }
  rows.push(best);
  console.log(`${label} ${tier}: p50 ${best.p50.toFixed(2)} p95 ${best.p95.toFixed(2)} draws ${best.draws} tris ${best.tris} line ${best.scene.line.join(',')} carried ${best.scene.carried.join(',')} t ${best.scene.t}`);
}
const machine = `${execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim()}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB; headless Chromium ${browser.version()}, ANGLE Metal; 1280×720 @ DPR 2`;
writeFileSync(join('scripts/out/m9985/perf', `${label}.json`), `${JSON.stringify({ label, seed: SEED, machine, rows }, null, 1)}\n`);
console.log(machine);
await browser.close();
