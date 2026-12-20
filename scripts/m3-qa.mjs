// M3 Feel QA: audio lifecycle, juice/backburn screenshots, offline audio levels, fps, leak check.
// Usage: npm run build && npx vite preview --port 4320 --strictPort & node scripts/m3-qa.mjs <outDir> [baseUrl]
// Env: RUNS=audio,juice,juice2d,offline,leak,errors2d (default all), SHOTS=comma list of shot names to keep.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'm3-screens');
const base = process.argv[3] ?? 'http://localhost:4320/';
const runs = new Set((process.env.RUNS ?? 'audio,juice,juice2d,offline,leak,errors2d').split(','));
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = { '3d': [], '2d': [] };
const log = [];
const fpsSamples = [];
const drawSamples = [];
const check = (name, ok, detail = '') => log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);

async function open(kind, viewport = { width: 1280, height: 720 }, extra = '', seed = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error') errors[kind].push(`[console] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors[kind].push(`[pageerror] ${e.message}`));
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=${kind}${extra}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  return page;
}

const audio = (page) => page.evaluate(() => window.__ember.audio());
const st = (page, refuge = 1) =>
  page.evaluate((id) => {
    const e = window.__ember;
    const w = e.world;
    const s = w.snapshot();
    const r = w.refuges[id];
    return { t: w.time, foxX: w.fox.x, vx: w.fox.vx, gap: s.fireGap, frontX: s.frontX, phase: e.phase, info: e.info(), cues: { ...e.cues }, refuge: r ? { state: r.state, x0: r.def.x0 } : null, over: !!w.over };
  }, refuge);

async function start(page, plan) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.evaluate((p) => window.__ember.autopilot(p), plan);
}

async function setHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

// ── audio lifecycle + fps with audio on (3D) ──
if (runs.has('audio')) {
  const page = await open('3d');
  const a0 = await audio(page);
  check('no AudioContext before the first gesture', a0.contexts === 0 && a0.state === 'none', JSON.stringify(a0));
  await start(page, { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  await page.waitForTimeout(500);
  const a1 = await audio(page);
  check('one AudioContext after the first gesture, running', a1.contexts === 1 && a1.state === 'running', JSON.stringify(a1));
  // fps with audio on: sample for 15 s of play.
  const end = Date.now() + 15000;
  let maxVoices = 0;
  while (Date.now() < end) {
    const s = await st(page);
    const a = await audio(page);
    maxVoices = Math.max(maxVoices, a.voices);
    if (s.info && s.t > 3) {
      fpsSamples.push(s.info.fps);
      drawSamples.push(s.info.drawCalls);
    }
    await page.waitForTimeout(100);
  }
  log.push(`audio during play: peak voices ${maxVoices}`);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(150);
  const m1 = await audio(page);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(150);
  const m2 = await audio(page);
  check('M toggles sound off then on', m1.enabled === false && m2.enabled === true, `${m1.enabled} → ${m2.enabled}`);
  const before = await audio(page);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  const p1 = await audio(page);
  check('pause fades the game buses, context stays running for UI sounds', p1.busSfx < 0.05 && p1.busAmb < 0.05 && p1.state === 'running', `sfx ${before.busSfx.toFixed(2)}→${p1.busSfx.toFixed(3)} amb ${before.busAmb.toFixed(2)}→${p1.busAmb.toFixed(3)} state ${p1.state}`);
  const played0 = p1.played;
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.waitForTimeout(250);
  const p2 = await audio(page);
  check('UI clicks still sound in the pause menu', p2.played - played0 >= 2 && p2.busSfx < 0.05, `${p2.played - played0} UI sounds, sfx bus ${p2.busSfx.toFixed(3)}`);
  await setHidden(page, true);
  await page.waitForTimeout(400);
  const h1 = await audio(page);
  check('hiding the tab suspends the AudioContext', h1.state === 'suspended', h1.state);
  await setHidden(page, false);
  await page.waitForTimeout(400);
  const h2 = await audio(page);
  check('showing the tab again resumes it (still paused < 30 s)', h2.state === 'running', h2.state);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.waitForTimeout(800);
  const r1 = await audio(page);
  check('resume restores the game buses', r1.busSfx > 0.9 && r1.busAmb > 0.9, `sfx ${r1.busSfx.toFixed(2)} amb ${r1.busAmb.toFixed(2)}`);
  await page.close();
}

// ── 20 restarts: voices/nodes must not grow (3D) ──
if (runs.has('leak')) {
  const page = await open('3d');
  await start(page, { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
  await page.waitForTimeout(3000);
  const rows = [];
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.__ember.restart());
    await page.evaluate((p) => window.__ember.autopilot(p), { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
    await page.waitForTimeout(900);
    const a = await audio(page);
    const inf = await page.evaluate(() => window.__ember.info());
    rows.push({ voices: a.voices, nodes: a.nodes, contexts: a.contexts, geo: inf.geometries, tex: inf.textures });
  }
  await page.waitForTimeout(1500);
  const last = await audio(page);
  const first = rows[0];
  const maxNodes = Math.max(...rows.map((r) => r.nodes));
  const minNodes = Math.min(...rows.map((r) => r.nodes));
  log.push(`restarts voices: ${rows.map((r) => r.voices).join(' ')}`);
  log.push(`restarts nodes: ${rows.map((r) => r.nodes).join(' ')}; geo/tex ${first.geo}/${first.tex} → ${rows[19].geo}/${rows[19].tex}`);
  check('20 restarts: one context, nodes and voices bounded (no growth)', rows.every((r) => r.contexts === 1) && maxNodes - minNodes < 120 && last.voices <= 24 && rows[19].geo <= first.geo + 2, `nodes ${minNodes}–${maxNodes}, settled voices ${last.voices} nodes ${last.nodes}`);
  await page.close();
}

// ── offline render check: peak/RMS per key sound ──
if (runs.has('offline')) {
  const page = await open('3d');
  const sounds = [
    ['jump', {}],
    ['landHard', { i: 1, surface: 'grass' }],
    ['dash', {}],
    ['emberPick', {}],
    ['emberDrop', {}],
    ['join', { index: 3 }],
    ['banked', { protected: true }],
    ['firebreak', {}],
    ['fireStopped', {}],
    ['spotFire', { front: false }],
    ['closeCall', {}],
    ['heartbeat', {}],
    ['runOver', {}],
    ['uiClick', {}],
    ['bed:fire', {}],
  ];
  for (const [id, params] of sounds) {
    try {
      const r = await page.evaluate(([i, p]) => window.__ember.renderOffline(i, p, i === 'bed:fire' ? 3 : 2), [id, params]);
      const ok = r.peakDb < 0 && r.peakDb > -50;
      check(`offline ${id}`, ok, `peak ${r.peakDb.toFixed(1)} dBFS, RMS ${r.rmsDb.toFixed(1)} dBFS`);
    } catch (e) {
      check(`offline ${id}`, false, String(e).slice(0, 160));
    }
  }
  // M3.5 music bed: 30 s renders of the calm bed, the fire bed and the music (design §9, PM AC 43).
  try {
    const bed = {};
    for (const id of ['bed:calm', 'bed:fire', 'bed:music']) bed[id] = await page.evaluate((i) => window.__ember.renderOffline(i, {}, 30), id);
    const m = bed['bed:music'];
    const under = bed['bed:calm'].avgDb - m.avgDb;
    const line = (r) => `peak ${r.peakDb.toFixed(1)}, RMS100 ${r.rmsDb.toFixed(1)}, avg ${r.avgDb.toFixed(1)} dBFS`;
    log.push(`INFO offline bed:calm — ${line(bed['bed:calm'])}`);
    log.push(`INFO offline bed:fire — ${line(bed['bed:fire'])}`);
    check('offline bed:music not silent (no gap > 4 s more than 30 dB under its average)', m.avgDb > -85 && m.maxSilenceS <= 4, `${line(m)}, longest silence ${m.maxSilenceS.toFixed(2)} s`);
    check('offline bed:music no clip (peak ≤ −20 dBFS)', m.peakDb <= -20, `peak ${m.peakDb.toFixed(1)} dBFS`);
    check('offline bed:music ≈ 6 dB under the calm bed (4–9 dB)', under >= 4 && under <= 9, `${under.toFixed(1)} dB under`);
    check('offline bed:music ≥ 3 dB under the fire bed', bed['bed:fire'].avgDb - m.avgDb >= 3, `${(bed['bed:fire'].avgDb - m.avgDb).toFixed(1)} dB under`);
    check('offline bed:music no clicks', m.maxStepDb < -30, `max sample step ${m.maxStepDb.toFixed(1)} dB`);
  } catch (e) {
    check('offline bed:music', false, String(e).slice(0, 160));
  }
  await page.close();
}

// ── juice + backburn readability screenshots ──
async function juiceRun(kind, plan, seed, wanted, timeoutMs = 150000, viewport = { width: 1280, height: 720 }) {
  const page = await open(kind, viewport, '', seed);
  await start(page, plan);
  const seen = {};
  const done = new Set();
  const t0 = Date.now();
  let last = await st(page);
  while (Date.now() - t0 < timeoutMs && done.size < wanted.length) {
    const s = await st(page);
    if (s.info && s.t > 3 && kind === '3d') {
      fpsSamples.push(s.info.fps);
      drawSamples.push(s.info.drawCalls);
    }
    for (const w of wanted) {
      if (done.has(w.name)) continue;
      if (w.inject && seen[w.name] === undefined && s.t >= w.inject.at) {
        await page.evaluate((c) => window.__ember.cue(c), w.inject.cue);
        seen[w.name] = s.t;
      }
      const n = s.cues[w.cue] ?? 0;
      const prev = last.cues[w.cue] ?? 0;
      const textOk = !w.text || (seen[w.name] === undefined && (await page.getByText(w.text).count()) > 0);
      if ((w.text ? textOk : n > prev) && (!w.when || w.when(s))) {
        seen[w.name] = seen[w.name] ?? s.t;
      }
      if (seen[w.name] !== undefined && s.t >= seen[w.name] + (w.delay ?? 0)) {
        await page.screenshot({ path: join(out, `${kind}-${w.name}.png`) });
        log.push(`${kind} shot ${w.name}: t ${s.t.toFixed(1)} fox ${s.foxX.toFixed(0)} front ${s.frontX?.toFixed?.(0)} refuge ${JSON.stringify(s.refuge)} parts ${s.info?.particles}`);
        done.add(w.name);
      }
    }
    if (s.over) break;
    last = s;
    await page.waitForTimeout(25);
  }
  for (const w of wanted) if (!done.has(w.name)) log.push(`${kind} MISSING shot ${w.name} (cue ${w.cue} count ${last.cues[w.cue] ?? 0})`);
  log.push(`${kind} cue counts: ${JSON.stringify(last.cues)}`);
  await page.close();
}

if (runs.has('juice')) {
  // Stay in the water so the backburn, firebreak, gutter and escape happen on screen.
  await juiceRun('3d', { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 }, Number(process.env.SEED ?? 1), [
    { name: 'land', cue: 'land', when: (s) => s.t > 2, delay: 0.05 },
    // The autopilot is granted its ember (no pickup) and keeps clear of the front, so these two are injected.
    { name: 'ember-pickup', cue: 'emberPicked', delay: 0.05, inject: { at: 9, cue: { type: 'emberPicked', source: 'fire' } } },
    { name: 'follower-pop', cue: 'followerJoined', delay: 0.06 },
    { name: 'dash', cue: 'dash', delay: 0.06 },
    { name: 'near-miss', cue: 'nearMiss', delay: 0.15, inject: { at: 13, cue: { type: 'nearMiss', strength: 1 } } },
    { name: 'backburn-flames', cue: 'emberDropped', delay: 1.6 },
    { name: 'firebreak', cue: 'firebreak', delay: 1.2 },
    { name: 'fire-stopped', cue: 'fireStopped', delay: 1.6, when: (s) => (s.cues.firebreak ?? 0) > 0 },
    { name: 'banked', cue: 'refugeBanked', delay: 0.25 },
    { name: 'escape', cue: 'rabbitsEscaping', delay: 1.3 },
    { name: 'sparks-jumped', cue: 'sparksJumped', delay: 1.1, text: 'Sparks jumped the gap!' },
  ]);
  if (process.env.SEED2) {
    await juiceRun('3d', { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2 }, Number(process.env.SEED2), [{ name: 'sparks-jumped-b', cue: 'sparksJumped', delay: 1.1, text: 'Sparks jumped the gap!' }]);
  }
}

if (runs.has('juice2d')) {
  await juiceRun('2d', { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 }, 1, [
    { name: 'backburn-flames', cue: 'emberDropped', delay: 1.6 },
    { name: 'fire-stopped', cue: 'fireStopped', delay: 1.6, when: (s) => (s.cues.firebreak ?? 0) > 0 },
    { name: 'escape', cue: 'rabbitsEscaping', delay: 1.0 },
  ]);
}

if (runs.has('errors2d')) {
  const page = await open('2d');
  await start(page, { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2 });
  await page.waitForTimeout(12000);
  await page.close();
}

const valid = fpsSamples.filter((f) => f > 0).sort((a, b) => a - b);
const avg = valid.reduce((a, b) => a + b, 0) / Math.max(1, valid.length);
const draws = [...drawSamples].sort((a, b) => a - b);
check('0 console errors in 3D', errors['3d'].length === 0, errors['3d'].slice(0, 5).join(' | '));
check('0 console errors in 2D', errors['2d'].length === 0, errors['2d'].slice(0, 5).join(' | '));
console.log(log.join('\n'));
console.log(
  JSON.stringify(
    {
      fps: { avg: Math.round(avg), p5: valid[Math.floor(valid.length * 0.05)], min: valid[0], samples: valid.length },
      drawCalls: draws.length ? { median: draws[Math.floor(draws.length / 2)], max: draws[draws.length - 1] } : null,
    },
    null,
    2,
  ),
);
await browser.close();
