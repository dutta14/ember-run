// M3.7 world detail (Engineer B): before/after shots, per-tier fps + draw calls, restart memory check.
// Usage: npx vite build --outDir node_modules/.dist-b && npx vite preview --outDir node_modules/.dist-b --port 4326 --strictPort &
//        RUNS=world PREFIX=B-after node scripts/m37-world-shots.mjs docs/milestones/m3.7/screens http://localhost:4326/
// RUNS: world (calm, approaching, crown fire, firebreak, ground close-up), perf, leak.
// Env: PREFIX=after|before (file prefix), RUNS=calm(quick),shots,low,rm,aspect,fg,perf,leak (default all but calm), SEED=1, TIERS=high,medium,low.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m3.7/screens');
const base = process.argv[3] ?? 'http://localhost:4326/';
const prefix = process.env.PREFIX ?? 'after';
const runs = new Set((process.env.RUNS ?? 'shots,low,rm,aspect,fg,perf,leak').split(','));
const seed = Number(process.env.SEED ?? 1);
const tiers = (process.env.TIERS ?? 'high,medium,low').split(',');
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const errors = [];
const log = [];
const check = (name, ok, detail = '') => log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
/** Owner bug (M3.5): no foreground trunk may enter the central 64% of the screen (|NDC x| < 0.64). */
const FG_BAND = 0.64;
let fails = 0;
const fgOk = (info) => !info || info.fgInnerNdc === undefined || info.fgInnerNdc === null || info.fgInnerNdc >= FG_BAND;

async function open(settings, viewport = { width: 1280, height: 720 }, dpr = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.addInitScript((s) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: true, vibration: false, ...s }));
  }, settings);
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  return page;
}

const st = (page) =>
  page.evaluate(() => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    const fire = w.fire;
    // Burning crowns near the fox (crown-fire close-up trigger).
    let crowns = 0;
    for (let c = Math.floor(w.fox.x - 28); c <= Math.floor(w.fox.x + 6); c++) if (fire.cellState(c, 2) === 1) crowns++;
    return { t: w.time, foxX: w.fox.x, gap: s.fireGap, frontX: s.frontX, crowns, info: e.info(), cues: { ...e.cues }, over: !!w.over };
  });

// §G.3 contrast probe on the real frame: median WCAG luminance of the actor's own pixels (body) and the
// darkest 10% inside its box (outline) vs an annulus of background just outside the box.
async function contrastProbe(page, shot, info) {
  if (!info?.foxBox) return;
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  const res = await page.evaluate(async ({ png, fox, rabbits }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0);
    const k = img.width / window.innerWidth;
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const L = (i) => 0.2126 * lin(d[i] / 255) + 0.7152 * lin(d[i + 1] / 255) + 0.0722 * lin(d[i + 2] / 255);
    const med = (a, q = 0.5) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))] : NaN);
    const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const box = (cxp, top, feet, wK, isMe) => {
      const H = Math.max(4, feet - top);
      const x0 = Math.round((cxp - wK * H) * k), x1 = Math.round((cxp + wK * H) * k);
      const y0 = Math.round((top - 0.1 * H) * k), y1 = Math.round((feet + 0.05 * H) * k);
      const pad = Math.round(10 * k);
      // halo: warm-white, low-saturation pixels of the dual outline's outer ring (WCAG 1.4.11 boundary vs background).
      const me = [], all = [], bg = [], halo = [];
      for (let y = Math.max(0, y0 - pad); y < Math.min(cv.height, y1 + pad); y++)
        for (let x = Math.max(0, x0 - pad); x < Math.min(cv.width, x1 + pad); x++) {
          const i = (y * cv.width + x) * 4;
          const inside = x >= x0 && x < x1 && y >= y0 && y < y1;
          if (!inside) { bg.push(L(i)); continue; }
          all.push(L(i));
          // Tight halo signature first (ART.HALO 0xfff1dc), so the tan rabbit classifier can't swallow halo pixels.
          if (d[i] > 232 && d[i + 1] > 205 && d[i + 2] > 175 && d[i] - d[i + 2] < 75) halo.push(L(i));
          else if (isMe(d[i], d[i + 1], d[i + 2])) me.push(L(i));
        }
      if (me.length < 6) return null;
      const bgL = med(bg), body = med(me), outline = med(all, 0.03);
      const haloC = halo.length >= Math.max(8, 0.04 * me.length) ? cr(med(halo), bgL) : 0;
      return { body: cr(body, bgL), outline: cr(outline, bgL), halo: haloC, haloN: halo.length, bgL, n: me.length };
    };
    const out = { fox: box(fox[0], fox[1], fox[2], 1.2, (r, g, b) => r > 90 && r > g * 1.25 && r > b * 1.6), rabbits: [] };
    for (let i = 0; i + 2 < rabbits.length; i += 3) {
      const r = box(rabbits[i], rabbits[i + 1], rabbits[i + 2], 0.9, (r, g, b) => r > 140 && g > 120 && b > 90 && r - b < 90);
      if (r) out.rabbits.push(r);
    }
    return out;
  }, { png, fox: info.foxBox, rabbits: info.rabbitBoxes ?? [] });
  const fmt = (r) => `body ${r.body.toFixed(2)} outline ${r.outline.toFixed(2)} halo ${r.halo.toFixed(2)} [${r.haloN}px] (bg L ${r.bgL.toFixed(3)})`;
  const all = [];
  if (res.fox) all.push(['fox', res.fox]);
  res.rabbits.forEach((r, i) => all.push([`rabbit${i}`, r]));
  if (!all.length) log.push(`contrast ${shot}: no actor pixels found`);
  for (const [who, r] of all) {
    const best = Math.max(r.body, r.outline, r.halo);
    contrast.push({ shot, who, best });
    check(`contrast:${who}:${shot}`, best >= 3, fmt(r));
  }
}
const contrast = [];

async function start(page, plan) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  // plan null: the fox stands still at the start and the fire comes to it.
  if (plan) await page.evaluate((p) => window.__ember.autopilot(p), plan);
}

/** Drive one autopilot run and take each wanted shot when its trigger fires (+ delay in sim seconds). */
async function shotRun(tag, settings, plan, wanted, timeoutMs = 150000, viewport = undefined) {
  const page = await open(settings, viewport);
  if (tag === 'high' || tag === 'low') {
    // Calm title diorama (n = 0) before the run starts.
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `${prefix}-${tag === 'low' ? 'low-' : ''}title.jpg`), type: 'jpeg', quality: 84 });
  }
  await start(page, plan);
  const seen = {};
  const done = new Set();
  const t0 = Date.now();
  let last = await st(page);
  let fgMin = Infinity;
  while (Date.now() - t0 < timeoutMs && done.size < wanted.length) {
    const s = await st(page);
    if (prefix !== 'before' && s.info?.fgInnerNdc !== undefined) fgMin = Math.min(fgMin, s.info.fgInnerNdc ?? Infinity);
    for (const w of wanted) {
      if (done.has(w.name)) continue;
      const trig = w.cue ? (s.cues[w.cue] ?? 0) > (last.cues[w.cue] ?? 0) && (!w.when || w.when(s)) : w.when(s);
      if (trig && seen[w.name] === undefined) seen[w.name] = s.t;
      if (seen[w.name] !== undefined && s.t >= seen[w.name] + (w.delay ?? 0)) {
        await page.screenshot({ path: join(out, `${prefix}-${w.name}.jpg`), type: 'jpeg', quality: w.clip ? 90 : 84, ...(w.clip ? { clip: w.clip } : {}) });
        if (prefix !== 'before') await contrastProbe(page, `${tag}/${w.name}`, s.info);
        log.push(`${tag} shot ${w.name}: t ${s.t.toFixed(1)} fox ${s.foxX.toFixed(0)} front ${s.frontX?.toFixed?.(0)} gap ${s.gap?.toFixed?.(1)} crowns ${s.crowns} draws ${s.info?.drawCalls} fps ${s.info?.fps?.toFixed?.(0)}`);
        done.add(w.name);
      }
    }
    if (s.over) break;
    last = s;
    await page.waitForTimeout(25);
  }
  for (const w of wanted) if (!done.has(w.name)) log.push(`${tag} MISSING shot ${w.name}`);
  if (prefix !== 'before') check(`${tag}: no foreground trunk in the central 64% in any sampled frame`, fgMin >= FG_BAND, `min inner edge |NDC| ${fgMin.toFixed(3)}`);
  log.push(`${tag} cues: ${JSON.stringify(last.cues)}`);
  await page.close();
}

const STAY = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 };
const RUN_ON = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 };

const story = (p) => [
  { name: `${p}calm-forest`, when: (s) => s.t >= 2.5 },
  // Near-ground close-up: the lower-middle band around the fox (ground shader, grass, props).
  { name: `${p}ground-closeup`, when: (s) => s.t >= 2.6, clip: { x: 320, y: 400, width: 640, height: 320 } },
  { name: `${p}backburn`, cue: 'emberDropped', delay: 1.6 },
  { name: `${p}firebreak`, cue: 'firebreak', delay: 1.2 },
  { name: `${p}fire-stopped`, cue: 'fireStopped', delay: 1.6, when: (s) => (s.cues.firebreak ?? 0) > 0 },
  { name: `${p}crown-fire`, when: (s) => s.crowns >= 4 && s.gap !== null && s.gap < 14 },
  { name: `${p}escape`, cue: 'rabbitsEscaping', delay: 1.3 },
];

const approach = (p) => [{ name: `${p}fire-approaching`, when: (s) => s.t > 3 && s.gap !== null && s.gap < 9 }];

if (runs.has('tree') || runs.has('calm')) {
  // Near-tree close-up (owner "this tree looks weird" report): the title diorama's nearest spruce/birch at 2× DPR.
  const page = await open({ quality: 'high' }, { width: 1280, height: 720 }, 2);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `${prefix}-tree-closeup.jpg`), type: 'jpeg', quality: 88, clip: { x: 820, y: 130, width: 460, height: 420 } });
  await page.close();
}
if (runs.has('world')) {
  // Near-ground close-up: the lower-middle of the calm title diorama at 2x DPR (ground shader, grass, props).
  await shotRun('high', { quality: 'high' }, STAY, story('').filter((w) => /calm|ground|firebreak|crown/.test(w.name)));
  await shotRun('high-idle', { quality: 'high' }, null, approach(''));
}
if (runs.has('calm')) await shotRun('high', { quality: 'high' }, STAY, story('').filter((w) => /calm/.test(w.name)));
if (runs.has('shots')) await shotRun('high', { quality: 'high' }, STAY, story(''));
if (runs.has('shots')) await shotRun('high-idle', { quality: 'high' }, null, approach(''));
if (runs.has('low')) await shotRun('low-idle', { quality: 'low' }, null, approach('low-'));
if (runs.has('low')) await shotRun('low', { quality: 'low' }, STAY, story('low-').filter((w) => /calm|firebreak|stopped/.test(w.name)));
if (runs.has('rm')) await shotRun('rm', { quality: 'high', reducedMotion: true, reducedFlash: true }, STAY, story('rm-').filter((w) => /firebreak/.test(w.name)));
if (runs.has('aspect')) await shotRun('portrait', { quality: 'high' }, STAY, story('portrait-').filter((w) => /calm|firebreak|crown/.test(w.name)), 150000, { width: 430, height: 860 });
if (runs.has('aspect')) await shotRun('ultrawide', { quality: 'high' }, STAY, story('ultrawide-').filter((w) => /calm|firebreak|crown/.test(w.name)), 150000, { width: 2560, height: 720 });
if (runs.has('rm')) await shotRun('rm-idle', { quality: 'high', reducedMotion: true, reducedFlash: true }, null, approach('rm-'));

/** Owner bug check: sample trunk positions over 60 s of play at several camera states. */
if (runs.has('fg') && prefix !== 'before') {
  const states = [
    { name: 'desktop stay', vp: { width: 1280, height: 720 }, plan: STAY },
    { name: 'desktop run-on', vp: { width: 1280, height: 720 }, plan: RUN_ON },
    { name: 'desktop idle (held camera, fire arrives)', vp: { width: 1280, height: 720 }, plan: null },
    { name: 'ultra-wide 32:9 run-on', vp: { width: 2560, height: 720 }, plan: RUN_ON },
    { name: 'ultra-wide 21:9 idle', vp: { width: 1720, height: 720 }, plan: null },
    { name: 'portrait 430x860 stay', vp: { width: 430, height: 860 }, plan: STAY },
    { name: 'portrait 430x860 idle', vp: { width: 430, height: 860 }, plan: null },
    { name: 'near-square 900x880 run-on', vp: { width: 900, height: 880 }, plan: RUN_ON },
    { name: 'phone landscape run-on', vp: { width: 844, height: 390 }, plan: RUN_ON },
  ];
  for (const cs of states) {
    const page = await open({ quality: 'high' }, cs.vp);
    // Title diorama camera first.
    let min = Infinity;
    let samples = 0;
    let trunkFrames = 0;
    let worst = null;
    let floating = 0;
    const sample = async (phase) => {
      const s = await st(page);
      const v = s.info?.fgInnerNdc;
      samples++;
      if ((s.info?.fgFloating ?? 0) > 0) floating++;
      if (v !== undefined && v !== null && Number.isFinite(v)) trunkFrames++;
      if (v !== undefined && v !== null && v < min) {
        min = v;
        worst = { phase, t: s.t };
      }
      if ((!fgOk(s.info) || (s.info?.fgFloating ?? 0) > 0) && fails < 6) {
        fails++;
        await page.screenshot({ path: join(out, `${prefix}-FG-FAIL-${fails}.jpg`), type: 'jpeg', quality: 80 });
      }
      return s;
    };
    for (let i = 0; i < 20; i++) {
      await sample('title');
      await page.waitForTimeout(50);
    }
    await start(page, cs.plan);
    const end = Date.now() + 60000;
    while (Date.now() < end) {
      const s = await sample('play');
      if (s.over) {
        // Keep the camera states coming: restart and continue for the full 60 s.
        await page.evaluate(() => window.__ember.restart());
        if (cs.plan) await page.evaluate((p) => window.__ember.autopilot(p), cs.plan);
      }
      await page.waitForTimeout(40);
    }
    check(`fg trunks, ${cs.name}: no floating or cut ends`, floating === 0, `${floating} frames with an end inside the frame`);
    if (cs.vp.width / cs.vp.height < 1) check(`fg trunks, ${cs.name}: none drawn in a portrait frame`, trunkFrames === 0, `${trunkFrames} frames with a trunk`);
    check(`fg trunks, ${cs.name}: none inside the central 64% over 60 s`, min >= FG_BAND, `${samples} samples, ${trunkFrames} with a trunk on screen, min inner edge |NDC| ${Number.isFinite(min) ? min.toFixed(3) : 'n/a'}${worst ? ` (${worst.phase} t ${worst.t.toFixed(1)})` : ''}`);
    await page.close();
  }
}

const pct = (arr, p) => {
  const a = [...arr].sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN;
};

if (runs.has('perf')) {
  for (const tier of tiers) {
    const page = await open({ quality: tier });
    await start(page, RUN_ON);
    const fps = [];
    const draws = [];
    const end = Date.now() + 30000;
    let tierSeen = tier;
    while (Date.now() < end) {
      const s = await st(page);
      if (s.info && s.t > 3) {
        fps.push(s.info.fps);
        draws.push(s.info.drawCalls);
        tierSeen = s.info.tier;
      }
      if (s.over) break;
      await page.waitForTimeout(100);
    }
    // Frame-time percentile straight from rAF (the loop's fps is a smoothed average).
    const ft = await page.evaluate(
      () =>
        new Promise((res) => {
          const t = [];
          let p = performance.now();
          const f = (n) => {
            t.push(n - p);
            p = n;
            if (t.length < 300) requestAnimationFrame(f);
            else res(t.slice(1));
          };
          requestAnimationFrame(f);
        }),
    );
    const fps5 = 1000 / pct(ft, 0.95);
    const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
    log.push(`perf ${tier}: fps avg ${avg.toFixed(1)} p5 ${pct(fps, 0.05).toFixed(1)} (rAF p5 ${fps5.toFixed(1)}), draws median ${pct(draws, 0.5)} max ${Math.max(...draws)}, tier at end ${tierSeen}, samples ${fps.length}`);
    await page.close();
  }
}

if (runs.has('leak')) {
  for (const tier of tiers) {
    const page = await open({ quality: tier });
    await start(page, RUN_ON);
    await page.waitForTimeout(3000);
    const rows = [];
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => window.__ember.restart());
      await page.evaluate((p) => window.__ember.autopilot(p), RUN_ON);
      await page.waitForTimeout(900);
      const inf = await page.evaluate(() => window.__ember.info());
      rows.push({ geo: inf.geometries, tex: inf.textures });
    }
    const first = rows[0];
    const lastR = rows[19];
    check(`${tier}: 20 restarts, geometry/texture counts flat`, lastR.geo <= first.geo + 2 && lastR.tex <= first.tex, `geo ${rows.map((r) => r.geo).join(' ')}; tex ${first.tex} → ${lastR.tex}`);
    await page.close();
  }
}

await browser.close();
log.push(`errors: ${errors.length ? errors.slice(0, 10).join(' | ') : 'none'}`);
const failed = log.filter((l) => l.startsWith('FAIL')).length;
log.push(failed ? `RESULT: ${failed} check(s) FAILED` : 'RESULT: all checks passed');
const text = log.join('\n');
console.log(text);
writeFileSync(join(out, `${prefix}-log.txt`), `${text}\n`);
if (failed) process.exitCode = 1;
