// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.
// M4.5 track W fix 2 scratch: same seed, same sim frame (the sim freezes at an exact world.time) before/after.
// Usage: PREFIX=before node scripts/w-fix2-shots.mjs docs/milestones/m4.5/screens http://127.0.0.1:4334/
// Env: SHOTS=calm:6,fire:24  (name:sim-seconds)  SEED=1  RAYS=0 (force the ray pass off)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4.5/screens');
const base = process.argv[3] ?? 'http://127.0.0.1:4334/';
const prefix = process.env.PREFIX ?? 'after';
const tag = process.env.TAG ?? 'W-fix2';
const seed = Number(process.env.SEED ?? 1);
const shots = (process.env.SHOTS ?? 'calm:6,fire:24').split(',').map((s) => s.split(':'));
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const errors = [];

for (const [name, tStr] of shots) {
  const T = Number(tStr);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((RM) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: RM, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  }, process.env.RM !== '0');
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important} .hud, [class*="toast"], [class*="Toast"], [class*="hud"]{visibility:hidden !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  // Freeze the sim at exactly T (fixed-step + autopilot + seed = deterministic frame).
  await page.evaluate((T) => {
    const w = window.__ember.world;
    const step = w.step.bind(w);
    w.step = (inp) => { if (w.time < T) step(inp); };
    window.__ember.autopilot({ refuge: 0, backburnOffset: 7, mode: 'stay', holdS: 120 });
  }, T);
  for (let i = 0; i < 4 && (await page.evaluate(() => window.__ember.world.time)) === 0; i++) {
    await page.keyboard.press('Escape');
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
  }
  await page.evaluate((T) => {
    const w = window.__ember.world;
    const step = w.step;
    // Re-wrap after restart (the run may have rebuilt the world).
    if (!step.toString().includes('w.time < T')) {
      const s = step.bind(w);
      w.step = (inp) => { if (w.time < T) s(inp); };
    }
  }, T);
  await page.waitForFunction((T) => window.__ember.world.time >= T - 1e-6, T, { timeout: 600000, polling: 250 });
  if (process.env.RAYS === '0') await page.evaluate(() => { const p = window.__ember.renderer.post; p.setRays = () => {}; p.rays.enabled = false; });
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => ({ t: window.__ember.world.time, x: window.__ember.world.fox.x, box: window.__ember.info()?.foxBox ?? null }));
  console.log(name, JSON.stringify(s));
  await page.screenshot({ path: join(out, `${tag}-${prefix}${process.env.RM === '0' ? '-rm0' : ''}-${name}-1x.png`), scale: 'css' });
  // 2× crops: left of the fox (ash / fire bed) and the foreground below-right (grass).
  const cx = s.box ? s.box[0] : 640;
  await page.screenshot({ path: join(out, `${tag}-${prefix}${process.env.RM === '0' ? '-rm0' : ''}-${name}-left-2x.png`), clip: { x: Math.max(0, cx - 560), y: 360, width: 640, height: 360 } });
  await page.screenshot({ path: join(out, `${tag}-${prefix}${process.env.RM === '0' ? '-rm0' : ''}-${name}-right-2x.png`), clip: { x: Math.min(640, Math.max(0, cx - 80)), y: 360, width: 640, height: 360 } });
  await page.close();
}
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
