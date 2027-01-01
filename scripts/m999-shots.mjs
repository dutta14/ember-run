/**
 * M9.99 WP-6 prep: before/after captures of each refuge kind's exit in the game (stream seed 1, rock seed 6, meadow
 * seed 3; the e2e's plans), and the page that lays them beside the studio close-ups. Images go to the gitignored
 * scripts/out/m999/; never commit them.
 *
 * Serve production builds first (not 5180/5191/5199), for example:
 *   npx vite build --outDir scripts/out/m999/after-dist && npx vite preview --outDir scripts/out/m999/after-dist --port 4999 --strictPort
 *
 *   node scripts/m999-shots.mjs game <base-url> <label>   # → scripts/out/m999/game/<label>/<kind>-t<s>.png and meta.json
 *   node scripts/m999-shots.mjs page                       # → scripts/out/m999/index.html (game before/after + studio/)
 *
 * Each run fast-forwards to the step the sim escapes the first animal at that kind (pausing there), then steps on paused
 * (1/30 s, one drawn frame each) to each of `TIMES` (sim seconds after escape start). At the rock the fox runs on
 * (staying, it is run over), so at the escape it is moved back to 3 m before the mouth and stopped, as the perf scene does.
 * Env: KINDS (comma list), TIMES (default 0.4,1.2,2.4,4,6), TIER (default high), DPR (default 2).
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve('scripts/out/m999');
const [mode, base, label] = process.argv.slice(2);
const list = (k, d) => (process.env[k] ?? d).split(',').filter(Boolean);
const KINDS = list('KINDS', 'stream,rock,meadow');
const TIMES = list('TIMES', '0.4,1.2,2.4,4,6').map(Number);
const TIER = process.env.TIER ?? 'high';
const DPR = Number(process.env.DPR ?? 2);
const SEED = { stream: 1, rock: 6, meadow: 3 };

if (mode === 'page') {
  writePage();
  process.exit(0);
}
if (mode !== 'game' || !base || !label) {
  console.error('usage: node scripts/m999-shots.mjs game <base-url> <label>  |  page');
  process.exit(2);
}

const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const dir = join(OUT, 'game', label);
mkdirSync(dir, { recursive: true });
const meta = { label, tier: TIER, dpr: DPR, shots: {} };
const errors = [];

const frames = (page, n = 3) => page.evaluate((n) => new Promise((res) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : res()); f(n); }), n);
for (const kind of KINDS) {
  const seed = SEED[kind];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR });
  page.on('pageerror', (e) => errors.push(`[${kind}] ${e.message}`));
  await page.addInitScript((q) => localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, sound: false, vibration: false })), TIER);
  await page.goto(`${base}?seed=${seed}&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 60000 });
  await page.evaluate(() => window.__ember.restart());
  await page.waitForTimeout(300);
  const refuge = await page.evaluate((kind) => {
    const e = window.__ember;
    const w = e.world;
    w.terrain.ensure(1200);
    w.refuges.sync(w.terrain);
    if (kind === 'stream') {
      e.autopilot({ refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 });
      return 1;
    }
    if (kind === 'rock') {
      const id = w.refuges.all().find((r) => r.def.kind === 'rock')?.def.id ?? null;
      e.autopilot({ refuge: id ?? 0, backburnOffset: null, mode: 'runOn', holdS: 1 });
      return id;
    }
    // The meadow: m4-refuges' seed-3 takeover (hover over the meadow once the backburn is down).
    let hover = Number.NaN;
    let braking = false;
    e.onStep((w) => {
      if (Number.isNaN(hover)) {
        if (w.embers.backburns.length === 0) return;
        e.autopilot(null);
        hover = w.fox.x + 6;
      }
      const m = w.refuges.all().find((r) => r.def.kind === 'meadow');
      if (m) hover = (m.def.x0 + m.def.x1) / 2;
      const brake = !w.over && w.fox.x > hover;
      if (brake !== braking) window.dispatchEvent(new KeyboardEvent(brake ? 'keydown' : 'keyup', { code: 'ArrowLeft' }));
      braking = brake;
    });
    e.autopilot({ refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 });
    return null;
  }, kind);
  const has = `w.followers.rabbits.some((r) => (STATES).includes(r.state) && w.refuges.get(r.refugeId)?.def.kind === '${kind}')`;
  const ff = (src, pause) => page.evaluate(([src, pause]) => window.__ember.advance(150, { until: new Function('w', `return (${src});`), settle: true, pause }), [src, pause]);
  // The whole line in at this kind (at the rock, the planned one: seed 6's line shelters at an earlier rock on the way),
  // then 3 s more, drawn, so the crawl or hop in is done: a leaver starts from where its animal was last drawn sheltered.
  const at0 = refuge == null ? 'true' : `r.refugeId === ${refuge}`;
  const a = await ff(`w.followers.line.length === 0 && ${has.replace('STATES', "['sheltered','banked']").replace('(r) => (', `(r) => ${at0} && (`)}`, false);
  if (a?.reason !== 'until') throw new Error(`${label} ${kind}: no shelter (${JSON.stringify(a)})`);
  // Drawn, a quarter second at a time: a fast-forward draws nothing, so an animal's hop in starts from where it was last
  // drawn (far back down the trail) and needs drawn frames to reach its perch before it leaves.
  const esc = has.replace('STATES', "['escaping']");
  let b = null;
  for (let i = 0; i < 12 && b?.reason !== 'until'; i++) {
    b = await page.evaluate(([src]) => {
      [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click();
      return window.__ember.advance(0.25, { until: new Function('w', `return (${src});`), settle: true, pause: true });
    }, [esc]);
    await frames(page, 2);
  }
  if (b?.reason !== 'until') {
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click());
    b = await ff(esc, true);
  }
  if (b?.reason !== 'until') throw new Error(`${label} ${kind}: no escape (${JSON.stringify(b)})`);
  await frames(page);
  const at = await page.evaluate((kind) => {
    const e = window.__ember;
    const w = e.world;
    const r = w.followers.rabbits.find((r) => r.state === 'escaping' && w.refuges.get(r.refugeId)?.def.kind === kind);
    const d = r ? w.refuges.get(r.refugeId)?.def : null;
    if (kind === 'rock' && d) {
      e.autopilot(null);
      w.fox.x = d.x0 - 3;
      w.fox.vx = 0;
      w.fox.y = w.terrain.heightAt(w.fox.x);
    }
    return { t0: w.time, refuge: d ? { id: d.id, kind: d.kind, x0: d.x0, x1: d.x1 } : null, escaping: w.followers.rabbits.filter((r) => r.state === 'escaping').length, foxX: w.fox.x };
  }, kind);
  if (kind === 'rock')
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click();
      return window.__ember.advance(0.02, { settle: true, pause: true });
    });
  meta.shots[kind] = { seed, refuge, ffShelter: a?.reason ?? null, ffEscape: b?.reason ?? null, ...at, times: {} };
  await page.addStyleTag({ content: '.pause{visibility:hidden !important}' });
  for (const t of TIMES) {
    // Sim time in small paused steps, each drawn, so the leavers (drawn-frame actors) see the whole walk.
    for (;;) {
      const left = await page.evaluate((end) => end - window.__ember.world.time, at.t0 + t);
      if (left <= 0.01 || (await page.evaluate(() => !!window.__ember.world.over))) break; // under a sim step, or run over
      // `advance` refuses while paused: resume (the Resume button) and step on in the same task, so no real frame plays.
      await page.evaluate((s) => {
        [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click();
        return window.__ember.advance(s, { pause: true });
      }, Math.min(1 / 30, left));
      await frames(page, 1);
    }
    await frames(page, 2);
    const file = `${kind}-t${t.toFixed(1)}.png`;
    await page.screenshot({ path: join(dir, file) });
    const got = await page.evaluate((t0) => {
      const e = window.__ember;
      const w = e.world;
      const d = e.diagnostics({ leavers: true });
      return { t: +(w.time - t0).toFixed(2), foxX: +w.fox.x.toFixed(1), leavers: d?.leavers ? d.leavers.map((l) => `${l.species}:${l.refuge}#${l.id}:${l.phase}@${l.x.toFixed(1)},${l.z.toFixed(2)} a${l.alpha.toFixed(2)}`) : null };
    }, at.t0);
    meta.shots[kind].times[file] = got;
    console.log(`${label} ${kind} ${file}`, JSON.stringify(got));
  }
  await page.close();
}
writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
if (errors.length) console.log(`page errors:\n${errors.join('\n')}`);
await browser.close();

function writePage() {
  const game = join(OUT, 'game');
  const read = (l) => (existsSync(join(game, l, 'meta.json')) ? JSON.parse(readFileSync(join(game, l, 'meta.json'), 'utf8')) : null);
  const before = read('before');
  const after = read('after');
  const studio = existsSync(join(OUT, 'studio')) ? readdirSync(join(OUT, 'studio')).filter((f) => f.endsWith('.png')).sort() : [];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let html = `<!doctype html><meta charset="utf-8"><title>M9.99 before / after</title>
<style>body{font:14px system-ui;margin:24px;background:#111;color:#ddd}img{width:100%;display:block}table{border-collapse:collapse;width:100%}td,th{padding:4px;vertical-align:top}h2{margin-top:32px}.g{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.g div{font-size:11px}code{color:#9cf}</style>
<h1>M9.99: saved animals leave over the burnt ground</h1>
<p>Before: <code>69df406</code> (D6's swim). After: <code>game/m9.99</code>. Game shots: production builds, ${esc(after?.tier ?? 'high')}, 1280×720 at DPR ${esc(after?.dpr ?? 2)}; times are sim seconds after the sim's escape start. Studio close-ups: the studio's own stage, side-on and three-quarter.</p>`;
  for (const kind of KINDS) {
    const files = Object.keys(after?.shots[kind]?.times ?? before?.shots[kind]?.times ?? {});
    html += `<h2>${esc(kind)} (seed ${SEED[kind]})</h2><table><tr><th>t</th><th>before</th><th>after</th></tr>`;
    for (const f of files) {
      const note = (m) => esc(JSON.stringify(m?.shots[kind]?.times[f] ?? ''));
      html += `<tr><td>${esc(f)}</td><td><img src="game/before/${f}"><small>${note(before)}</small></td><td><img src="game/after/${f}"><small>${note(after)}</small></td></tr>`;
    }
    html += '</table>';
  }
  const groups = new Map();
  for (const f of studio) {
    const k = f.replace(/-t\d+\.png$/, '');
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  html += '<h2>Studio close-ups</h2>';
  for (const [k, fs] of groups) html += `<h3>${esc(k)}</h3><div class="g">${fs.map((f) => `<div><img src="studio/${f}">${esc(f)}</div>`).join('')}</div>`;
  writeFileSync(join(OUT, 'index.html'), html);
  console.log(`wrote ${join(OUT, 'index.html')}`);
}
