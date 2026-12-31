/**
 * M9.98 local captures (WP-0, WP-3, WP-7): the owner's side by side, the art director's close-ups and the frame
 * readings at a rock. Images and readings go to a gitignored folder (scripts/out/); never commit them.
 *
 * Serve a production build first (any free port; not 5180/5191/5199), for example:
 *   npx vite build --outDir scripts/out/m998/after-dist && npx vite preview --outDir scripts/out/m998/after-dist --port 4982 --strictPort
 *
 *   node scripts/m998-shots.mjs side  <base-url> <label>   # owner moments (i)-(iii) → scripts/out/m998-side-by-side/<label>/
 *   node scripts/m998-shots.mjs perf  <base-url> <label>   # overlay + timeRender readings, scenes (a) and (b), High/Medium/Low
 *   node scripts/m998-shots.mjs close <base-url> <label>   # art-direction close-ups at the rock, every tier, 1× and 2×, calm, fire and apron
 *   node scripts/m998-shots.mjs compare                     # M9.982: the authored close-ups beside the mockups → close/authored/compare-*.png (run before page)
 *   node scripts/m998-shots.mjs page                        # writes scripts/out/m998-side-by-side/index.html from before/, after/ and (M9.982) authored/
 *
 * Env: ROCKS (comma list of name:seed:nth, default R1:6:0; nth = the nth rock on that seed), ONLY (comma list of
 * shot-key substrings to take), TIERS / DPRS / MOMENTS (close: subsets, e.g. high / 1 / calm,fire), SIDE_OUT (side-by-side folder), NOTE (page: a line under the heading), COMMIT (label for a build not at HEAD).
 *
 * Moments are relative to the rock, so they line up between builds even if its x moves (both xs are recorded):
 *   (i) approach: the fox 40 m before x0 in a real autopilot run, camera settled;
 *   (ii) calm, sheltered: the line taken to x0 − 18 m ahead of the fire (teleported, as zz-t2-rock-shots did), then
 *        everyone sheltered and settled (+ 2.5 s), the front ≥ 30 m away;
 *   (iii) fire alongside: a real autopilot run until the front is within 10 m of x0 with animals sheltered.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const [mode, base, label] = process.argv.slice(2);
const SIDE = resolve(process.env.SIDE_OUT ?? 'scripts/out/m998-side-by-side');
const ROCKS = (process.env.ROCKS ?? 'R1:6:0').split(',').map((s) => {
  const [name, seed, nth] = s.split(':');
  return { name, seed: Number(seed), nth: Number(nth ?? 0) };
});
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const VIEW = { desktop: { width: 1280, height: 720 }, phone: { width: 844, height: 390 } };
/** close: the viewport (`desktop`, or `phone` for the short-viewport ×2.2 actor scale). */
const CLOSE_VIEW = process.env.VIEW ?? 'desktop';
// The phone is 390 × 844 held sideways: the game plays in landscape only (portrait shows "Turn your phone sideways").
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];

if (mode === 'page') {
  writePage();
  process.exit(0);
}
if (mode === 'compare') {
  await composeAuthored();
  process.exit(0);
}
if (!base || !label) {
  console.error('usage: node scripts/m998-shots.mjs side|perf|close <base-url> <label>  |  page');
  process.exit(2);
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

async function openGame({ seed, tier, view, dpr, settings = {} }) {
  const page = await browser.newPage({ viewport: VIEW[view], deviceScaleFactor: dpr, isMobile: view === 'phone', hasTouch: view === 'phone' });
  page.on('pageerror', (e) => errors.push(`[${seed} ${tier} ${view}] ${e.message}`));
  await page.addInitScript(
    ([q, s]) => localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: q, sound: false, vibration: false, ...s })),
    [tier, settings],
  );
  await page.goto(`${base}?seed=${seed}&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 60000 });
  // `ACTOR_SCALE` (dev server only: it imports the live config module) draws the actors at that base scale, e.g. 1 for
  // the knoll's `core_low`, which the game's own 1.9 / 2.2 never pick.
  if (process.env.ACTOR_SCALE)
    await page.evaluate(async ([s, mod]) => {
      const { RENDER3D } = await import(mod);
      RENDER3D.ACTOR_SCALE = s;
      RENDER3D.ACTOR_SCALE_SMALL = s;
      window.dispatchEvent(new Event('resize'));
    }, [Number(process.env.ACTOR_SCALE), '/src/config/look/camera.ts']);
  await page.evaluate(() => window.__ember.restart());
  await page.waitForTimeout(300);
  const commit = await page.evaluate(() => document.querySelector('meta[name="ember-build"]')?.getAttribute('content') ?? null);
  return { page, commit };
}

/** The nth rock on this seed: its def as the build knows it (before: boulders; after: shelter + mass). */
const findRock = (page, nth) =>
  page.evaluate((nth) => {
    const w = window.__ember.world;
    w.terrain.ensure(3000);
    w.refuges.sync(w.terrain);
    const d = w.terrain.refuges.filter((r) => r.kind === 'rock')[nth];
    if (!d) return null;
    return { id: d.id, x0: d.x0, x1: d.x1, shelter: d.shelter ?? null, mass: d.mass ? { height: d.mass.height, depth: d.mass.depth } : null, boulders: d.boulders?.length ?? null };
  }, nth);

const state = (page, id) =>
  page.evaluate((id) => {
    const w = window.__ember.world;
    const r = w.refuges.get(id);
    const mine = w.followers.rabbits.filter((a) => a.refugeId === id);
    return {
      t: +w.time.toFixed(2),
      foxX: +w.fox.x.toFixed(2),
      front: Number.isFinite(w.fire.frontX) ? +w.fire.frontX.toFixed(1) : null,
      refuge: r?.state ?? null,
      sheltered: mine.filter((a) => a.state === 'sheltered').map((a) => +a.x.toFixed(2)),
      line: w.followers.line.length,
      over: w.over ? true : false,
    };
  }, id);

/**
 * Autopilot to rock `id`, then wait (frames running) until its formation's kit is ready: the fast-forward draws no frames, so
 * without this it carries the rock into view before its kit parses and the shot shows decision 10's stand-in (the rock
 * keeps it while in view, decision 40). In play the rock is minutes away when the kits load (decision 60, decision 70).
 */
async function plan(page, id, name = '') {
  await page.evaluate((id) => window.__ember.autopilot({ refuge: id, backburnOffset: null, mode: 'stay', holdS: 120 }), id);
  // The rock's formation from its name (`pile-…`, `knoll-…`); other names wait for whichever kit the world asked for.
  const formation = /^(pile|knoll)/.exec(name)?.[1] ?? null;
  await page.waitForFunction((f) => {
    const k = window.__ember.diagnostics({ content: true })?.content?.rockKits;
    return f ? k?.[f] != null : k?.pile != null || k?.knoll != null;
  }, formation, { timeout: 120000, polling: 250 });
}

/**
 * Fast-forward with a predicate over (world, rock), then draw a few real frames (a paused fast-forward leaves the
 * camera where it was) and pause (Esc). The moment lands ≤ 0.1 s of sim after the predicate holds.
 */
async function ffUntil(page, rock, src, max = 300) {
  const r = await page.evaluate(
    ([rock, src, max]) => {
      const f = new Function('w', 'rock', `return (${src});`);
      return window.__ember.advance(max, { until: (w) => f(w, rock), settle: true });
    },
    [rock, src, max],
  );
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => res())))));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.pause') !== null, null, { timeout: 10000 }).catch(() => {});
  return r;
}

const sheltered = `w.followers.rabbits.some((a) => a.refugeId === rock.id && a.state === 'sheltered')`;
const settled = `w.followers.line.length === 0 && w.followers.rabbits.filter((a) => a.refugeId === rock.id).length > 0 && w.followers.rabbits.every((a) => a.refugeId !== rock.id || a.state === 'sheltered')`;

/** Calm staging: the line moved to x0 − 18 m, and the director held off (no rubber band or re-ignition) so the front stays far behind. */
async function teleportLine(page, rock) {
  await page.evaluate((x0) => {
    const w = window.__ember.world;
    w.director.rubberCooldown = 1e9;
    window.__ember.onStep((w) => (w.director.rubberCooldown = 1e9));
    const dx = x0 - 18 - w.fox.x;
    w.fox.x += dx;
    w.fox.y = w.terrain.heightAt(w.fox.x);
    for (const r of w.followers.rabbits) {
      if (r.state !== 'following') continue;
      r.x += dx;
      r.y = w.terrain.heightAt(r.x);
    }
  }, rock.x0);
}

async function shoot(page, path) {
  await page.addStyleTag({ content: '.pause,.app-debug{visibility:hidden !important}' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path });
}

const tierCases = [
  { tier: 'high', dpr: 1 },
  { tier: 'high', dpr: 2 },
  { tier: 'low', dpr: 1 },
];

async function side() {
  const dir = join(SIDE, label);
  mkdirSync(dir, { recursive: true });
  const metaPath = join(dir, 'meta.json');
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : { label, commit: gitHead(), shots: {} };
  const want = (k) => !ONLY || ONLY.some((o) => k.includes(o));
  for (const R of ROCKS) {
    for (const view of ['desktop', 'phone']) {
      for (const c of tierCases) {
        const tag = `${R.name}-${view}-${c.tier}-${c.dpr}x`;
        // (i) and (iii) in one real run.
        if (want(`i-${tag}`) || want(`iii-${tag}`)) {
          const { page } = await openGame({ seed: R.seed, ...c, view });
          const rock = await findRock(page, R.nth);
          await plan(page, rock.id, R.name);
          const a = await ffUntil(page, rock, `w.fox.x >= rock.x0 - 40`, 300);
          await shoot(page, join(dir, `i-${tag}.png`));
          meta.shots[`i-${tag}`] = { scene: '(i) approach', rock: R.name, seed: R.seed, ...c, view, def: rock, reason: a.reason, at: await state(page, rock.id) };
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          const b = await ffUntil(page, rock, `${sheltered} && w.fire.frontX >= rock.x0 - 10`, 400);
          await shoot(page, join(dir, `iii-${tag}.png`));
          meta.shots[`iii-${tag}`] = { scene: '(iii) fire alongside', rock: R.name, seed: R.seed, ...c, view, def: rock, reason: b.reason, at: await state(page, rock.id) };
          console.log(tag, JSON.stringify(meta.shots[`i-${tag}`].at), JSON.stringify(meta.shots[`iii-${tag}`].at));
          await page.close();
        }
        if (want(`ii-${tag}`)) {
          const { page } = await openGame({ seed: R.seed, ...c, view });
          const rock = await findRock(page, R.nth);
          await plan(page, rock.id, R.name);
          await ffUntil(page, rock, `w.followers.line.length >= 3 || w.fox.x >= rock.x0 - 60`, 300);
          await teleportLine(page, rock);
          if (process.env.DEBUG) console.log('teleported', JSON.stringify(await state(page, rock.id)));
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          await ffUntil(page, rock, settled, 60);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          const t = await page.evaluate(() => window.__ember.world.time);
          const r = await ffUntil(page, rock, `w.time >= ${t + 2.5}`, 5);
          await shoot(page, join(dir, `ii-${tag}.png`));
          meta.shots[`ii-${tag}`] = { scene: '(ii) calm, sheltered', rock: R.name, seed: R.seed, ...c, view, def: rock, reason: r.reason, at: await state(page, rock.id) };
          console.log(tag, 'ii', JSON.stringify(meta.shots[`ii-${tag}`].at));
          await page.close();
        }
        writeFileSync(metaPath, `${JSON.stringify(meta, null, 1)}\n`);
      }
    }
  }
}

/** The rock's screen box (CSS px): its span plus a few metres either side, from the trail to above the summit. */
async function rockClip(page, rock) {
  // The drawn rock is lifted with the actor scale (decision 66): up to 2.2 × its mass height.
  const h = Math.max(9, (rock.mass?.height ?? 3) * 1.7);
  const pts = await page.evaluate(
    ([x0, x1, h]) => {
      const w = window.__ember.world;
      const y = w.terrain.heightAt((x0 + x1) / 2);
      return window.__ember.projectToScreen([
        [x0 - 6, y - 1, 2],
        [x1 + 6, y - 1, 2],
        [x0 - 6, y + h + 1.5, -6],
        [x1 + 6, y + h + 1.5, -6],
      ]);
    },
    [rock.x0, rock.x1, h],
  );
  const vp = page.viewportSize();
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.max(0, Math.min(...xs));
  const y = Math.max(0, Math.min(...ys));
  return { x, y, width: Math.max(10, Math.min(vp.width, Math.max(...xs)) - x), height: Math.max(10, Math.min(vp.height, Math.max(...ys)) - y) };
}

/** Turf ΔE target (M9.982 decision 63, round 3): upper turf against the meadow, CIE76, every tier. */
const TURF_DE_MAX = 8;

/**
 * M9.982 decisions 65 and 69: the knoll's upper turf against the meadow, measured on the drawn frame. Turf: pixels
 * whose green leads blue by over 12 % of their sum and is at least 0.9 × red (yellow-green to green; grey stone and
 * blue fog fail), not in deep shade (channel sum ≥ 90), in the dome's upper band (70–100 % of 90 % of its drawn top, `kit.top`, the middle 60 % of its span:
 * above the mouth's stones). Meadow: the ground strip 3–8 m before the
 * rock, 0.5–3 m in front of the lane. Each side's mean colour to CIELAB (sRGB, D65), then CIE76. Null on a pile.
 */
async function turfDE(page, rock) {
  const facts = await page.evaluate(() => window.__ember.diagnostics({ content: true }).content?.rocks ?? []);
  const fact = facts.find((f) => f.id === rock.id);
  if (fact?.formation !== 'knoll' || !fact.kit) return null;
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ([png, rock, drawnTop]) => {
      const w = window.__ember.world;
      const gy = w.terrain.heightAt((rock.x0 + rock.x1) / 2);
      const top = (drawnTop - gy) * 0.9;
      const box = (pts) => {
        const s = window.__ember.projectToScreen(pts);
        const xs = s.map((p) => p.x);
        const ys = s.map((p) => p.y);
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      };
      const mid = (rock.x0 + rock.x1) / 2;
      const half = (rock.x1 - rock.x0) * 0.3;
      const face = box([[mid - half, gy + top * 0.7, 0], [mid + half, gy + top, 0]]);
      const ground = box([[rock.x0 - 8, gy, 3], [rock.x0 - 3, gy, 0.5]]);
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const k = img.width / window.innerWidth;
      const mean = ([x0, y0, x1, y1], turf) => {
        const [a, b] = [Math.max(0, Math.round(x0 * k)), Math.max(0, Math.round(y0 * k))];
        const d = g.getImageData(a, b, Math.max(1, Math.round((x1 - x0) * k)), Math.max(1, Math.round((y1 - y0) * k))).data;
        const sum = [0, 0, 0];
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const [r, gg, bb] = [d[i], d[i + 1], d[i + 2]];
          const t = r + gg + bb;
          if (t < 6 || (turf && (t < 90 || gg < 0.9 * r || (gg - bb) / t <= 0.12))) continue;
          sum[0] += r;
          sum[1] += gg;
          sum[2] += bb;
          n++;
        }
        return n ? { rgb: sum.map((v) => v / n), n } : null;
      };
      const lab = ([r, g2, b]) => {
        const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const [R, G, B] = [lin(r), lin(g2), lin(b)];
        const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
        const X = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
        const Y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
        const Z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
        return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
      };
      const t = mean(face, true);
      const m = mean(ground, false);
      if (!t || !m) return { de: null, turfPx: t?.n ?? 0, meadowPx: m?.n ?? 0 };
      const [L1, A1, B1] = lab(t.rgb);
      const [L2, A2, B2] = lab(m.rgb);
      return { de: +Math.hypot(L1 - L2, A1 - A2, B1 - B2).toFixed(1), turf: t.rgb.map(Math.round), meadow: m.rgb.map(Math.round), turfPx: t.n };
    },
    [png, rock, fact.kit.top],
  ).then((r) => ({ ...r, core: fact.kit.core, max: TURF_DE_MAX, ok: r.de !== null && r.de <= TURF_DE_MAX }));
}

/** Close-ups: (ii) calm, sheltered, (iii) fire alongside and the near apron alight, cropped to the rock, every tier at 1× and 2×. */
async function close() {
  const dir = join('scripts/out/m998/close', label);
  mkdirSync(dir, { recursive: true });
  const rows = {};
  const tiers = process.env.TIERS ? process.env.TIERS.split(',') : ['high', 'medium', 'low'];
  const dprs = process.env.DPRS ? process.env.DPRS.split(',').map(Number) : [1, 2];
  const want = (m) => !process.env.MOMENTS || process.env.MOMENTS.split(',').includes(m);
  for (const R of ROCKS)
  for (const tier of tiers) {
    for (const dpr of dprs) {
      const tag = `${R.name}-${tier}-${dpr}x${CLOSE_VIEW === 'desktop' ? '' : `-${CLOSE_VIEW}`}`;
      if (want('calm')) {
        const { page } = await openGame({ seed: R.seed, tier, dpr, view: CLOSE_VIEW });
        const rock = await findRock(page, R.nth);
        await plan(page, rock.id, R.name);
        await ffUntil(page, rock, `w.followers.line.length >= 3 || w.fox.x >= rock.x0 - 60`, 300);
        await teleportLine(page, rock);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        await ffUntil(page, rock, settled, 60);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const t = await page.evaluate(() => window.__ember.world.time);
        await ffUntil(page, rock, `w.time >= ${t + 2.5}`, 5);
        await page.addStyleTag({ content: '.pause,.app-debug{visibility:hidden !important}' });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(dir, `calm-${tag}.png`), clip: await rockClip(page, rock) });
        rows[`calm-${tag}`] = { at: await state(page, rock.id), core: await page.evaluate((id) => window.__ember.diagnostics({ content: true }).content?.rocks?.find((f) => f.id === id)?.kit?.core ?? null, rock.id), shelters: await page.evaluate(() => window.__ember.diagnostics({ shelter: true }).shelters ?? null), def: rock, turf: await turfDE(page, rock) };
        if (rows[`calm-${tag}`].turf) console.log(tag, 'turf', JSON.stringify(rows[`calm-${tag}`].turf));
        await page.close();
      }
      if (want('fire')) {
        const { page } = await openGame({ seed: R.seed, tier, dpr, view: CLOSE_VIEW });
        const rock = await findRock(page, R.nth);
        await plan(page, rock.id, R.name);
        await ffUntil(page, rock, `${sheltered} && w.fire.frontX >= rock.x0 - 4`, 400);
        await page.addStyleTag({ content: '.pause,.app-debug{visibility:hidden !important}' });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(dir, `fire-${tag}.png`), clip: await rockClip(page, rock) });
        rows[`fire-${tag}`] = { at: await state(page, rock.id), shelters: await page.evaluate(() => window.__ember.diagnostics({ shelter: true }).shelters ?? null), def: rock };
        await page.close();
      }
      if (want('apron')) {
        // The near apron fully alight (the front past x0): the low, broken flames over the thin fuel.
        const { page } = await openGame({ seed: R.seed, tier, dpr, view: CLOSE_VIEW });
        const rock = await findRock(page, R.nth);
        await plan(page, rock.id, R.name);
        await ffUntil(page, rock, `${sheltered} && w.fire.frontX >= rock.x0 + 3`, 400);
        await page.addStyleTag({ content: '.pause,.app-debug{visibility:hidden !important}' });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(dir, `apron-${tag}.png`), clip: await rockClip(page, rock) });
        rows[`apron-${tag}`] = { at: await state(page, rock.id), shelters: await page.evaluate(() => window.__ember.diagnostics({ shelter: true }).shelters ?? null), def: rock };
        await page.close();
      }
      console.log(tag, ...['calm', 'fire', 'apron'].map((m) => JSON.stringify(rows[`${m}-${tag}`]?.shelters ?? null)));
    }
  }
  writeFileSync(join(dir, 'meta.json'), `${JSON.stringify({ label, commit: gitHead(), rows }, null, 1)}\n`);
}

/**
 * Drawn sizes at the rock (decision 66): the fox's and each follower's screen height turned into metres at the trail
 * (px per metre measured at z = 0 by projecting a 1 m stick), on a desktop window 900 px tall and on the short phone.
 * The rock's heights come from its geometry (`rockMetrics`, the same build the game draws).
 */
async function scale() {
  const out = join('scripts/out/m998', 'scale');
  mkdirSync(out, { recursive: true });
  const rows = [];
  const views = { desk900: { width: 1440, height: 900 }, phone: VIEW.phone };
  for (const R of ROCKS)
    for (const [vname, vp] of Object.entries(views)) {
      VIEW[vname] = vp;
      const { page } = await openGame({ seed: R.seed, tier: 'high', dpr: 1, view: vname });
      const rock = await findRock(page, R.nth);
      await plan(page, rock.id, R.name);
      await ffUntil(page, rock, `w.followers.line.length >= 3 && w.fox.x >= rock.x0 - 40`, 300);
      const m = await page.evaluate(() => {
        const e = window.__ember;
        const w = e.world;
        const i = e.info();
        const y = w.terrain.heightAt(w.fox.x);
        const [a, b] = e.projectToScreen([
          [w.fox.x, y, 0],
          [w.fox.x, y + 1, 0],
        ]);
        const ppm = Math.abs(a.y - b.y);
        const kinds = w.followers.rabbits.filter((r) => r.state === 'following').map((r) => r.kind);
        const boxes = i.rabbitBoxes ?? [];
        const per = {};
        for (let k = 0; k < boxes.length / 3; k++) {
          const kind = kinds[k] ?? `#${k}`;
          const hM = Math.abs((boxes[k * 3 + 2] ?? 0) - (boxes[k * 3 + 1] ?? 0)) / ppm;
          per[kind] = Math.max(per[kind] ?? 0, hM);
        }
        return { ppm, foxM: i.foxPx / ppm, per, viewH: innerHeight };
      });
      rows.push({ rock: R.name, view: vname, ...m });
      console.log(R.name, vname, JSON.stringify(m));
      await page.close();
    }
  writeFileSync(join(out, `${label}.json`), `${JSON.stringify({ label, rows }, null, 1)}\n`);
}

/** The M9.8 overlay's text, once it has a full window (120 drawn frames at 60 Hz ≈ 2 s; read 2.2 s after resuming). */
const overlay = (page) => page.evaluate(() => [...document.querySelectorAll('.app-budget')].map((e) => e.textContent).join('\n'));

async function perf() {
  const out = join('scripts/out/m998', 'perf');
  mkdirSync(out, { recursive: true });
  const R = ROCKS[0];
  const rows = [];
  for (const tier of ['high', 'medium', 'low']) {
    for (const scene of ['a', 'b']) {
      const { page } = await openGame({ seed: R.seed, tier, view: 'desktop', dpr: 2 });
      const rock = await findRock(page, R.nth);
      if (scene === 'a') {
        // Calm: the line staged 55 m before x0 with the director held off (as in moment (ii)); the fox runs on (it
        // never stands still), so the 120-frame window (≈ 2 s at 8.5 m/s) has the rock 55 → 38 m ahead.
        await plan(page, rock.id, R.name);
        await ffUntil(page, rock, `w.followers.line.length >= 3 || w.fox.x >= rock.x0 - 80`, 300);
        await page.evaluate((x0) => {
          const w = window.__ember.world;
          w.director.rubberCooldown = 1e9;
          window.__ember.onStep((w) => (w.director.rubberCooldown = 1e9));
          w.fox.x = x0 - 55;
          w.fox.vx = 0;
          w.fox.y = w.terrain.heightAt(w.fox.x);
          for (const r of w.followers.rabbits) if (r.state === 'following') (r.x = w.fox.x - 2), (r.y = w.terrain.heightAt(r.x));
        }, rock.x0);
      } else {
        await plan(page, rock.id, R.name);
        await ffUntil(page, rock, `${sheltered} && w.fire.frontX >= rock.x0 - 10`, 400);
      }
      const at0 = await state(page, rock.id);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(2200);
      const ov = await overlay(page);
      const mid = await state(page, rock.id);
      const t = await page.evaluate(async () => window.__ember.timeRender({ seconds: 2 }));
      const at = await state(page, rock.id);
      const row = { tier, scene, seed: R.seed, rock, at0, mid, at, overlay: ov, timeRender: { p50: t.p50Ms, p95: t.p95Ms, mean: t.meanMs, frames: t.frames, draws: t.drawCalls, tris: t.triangles, gpu: t.gpuSynced, tierSeen: t.tier } };
      rows.push(row);
      console.log(`${label} ${tier} (${scene}) start ${JSON.stringify(at0)}\n  at overlay read ${JSON.stringify(mid)}\n  end foxX ${at.foxX} front ${at.front} sheltered ${at.sheltered.length}\n${ov}\n  timeRender p50 ${t.p50Ms.toFixed(2)} p95 ${t.p95Ms.toFixed(2)} draws ${t.drawCalls} tris ${t.triangles}`);
      await page.close();
    }
  }
  const ua = await (async () => {
    const p = await browser.newPage();
    const s = await p.evaluate(() => navigator.userAgent);
    await p.close();
    return s;
  })();
  const machine = `${execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim()}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB; ${ua}; headless Chromium ${browser.version()}, ANGLE Metal; 1280×720 @ DPR 2`;
  writeFileSync(join(out, `${label}.json`), `${JSON.stringify({ label, commit: gitHead(), machine, rows }, null, 1)}\n`);
  console.log(machine);
}

function gitHead() {
  if (process.env.COMMIT) return process.env.COMMIT;
  return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
}

function writePage() {
  const read = (l) => {
    const p = join(SIDE, l, 'meta.json');
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
  };
  const before = read('before');
  const after = read('after');
  if (!before || !after) throw new Error(`need ${SIDE}/before/meta.json and after/meta.json`);
  // M9.982: the authored kits, a third column where the shot exists.
  const authored = read('authored');
  const has = (l, k) => existsSync(join(SIDE, l, `${k}.png`));
  const order = ['i', 'ii', 'iii'];
  const keys = Object.keys(after.shots)
    .filter((k) => before.shots[k] && existsSync(join(SIDE, 'before', `${k}.png`)) && existsSync(join(SIDE, 'after', `${k}.png`)))
    .sort((a, b) => {
      const [sa, ...ra] = a.split('-');
      const [sb, ...rb] = b.split('-');
      return ra.join('-').localeCompare(rb.join('-')) || order.indexOf(sa) - order.indexOf(sb);
    });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fig = (l, m, k) => `<figure><img src="${l}/${k}.png" alt="${esc(`${m.scene}, ${m.tier} ${m.dpr}×, ${m.view}, ${l}`)}" loading="lazy"><figcaption>${esc(`${l} · ${{ before, after, authored }[l].commit}`)}</figcaption></figure>`;
  const sections = keys.map((k) => {
    const m = after.shots[k];
    const h = `${m.scene} · ${m.rock} (seed ${m.seed}) · ${m.tier} ${m.dpr}× · ${m.view}`;
    return `<section class="${m.view}"><h2>${esc(h)}</h2><div class="pair">${fig('before', before.shots[k], k)}${fig('after', m, k)}${authored?.shots[k] && has('authored', k) ? fig('authored', authored.shots[k], k) : ''}</div></section>`;
  });
  // The close-ups beside the owner's mockups (scripts/out/m998/close/form/compare-*.png), copied under the served root.
  const FORM = 'scripts/out/m998/close/form';
  const compares = existsSync(FORM) ? readdirSync(FORM).filter((f) => f.startsWith('compare-') && f.endsWith('.png')).sort() : [];
  // M9.982: compare/ is the authored set (current); M9.98's procedural set moves to compare-procedural/.
  for (const d of ['compare', 'compare-authored', 'compare-procedural']) rmSync(join(SIDE, d), { recursive: true, force: true });
  if (compares.length) mkdirSync(join(SIDE, 'compare-procedural'), { recursive: true });
  for (const f of compares) copyFileSync(join(FORM, f), join(SIDE, 'compare-procedural', f));
  // M9.982: the authored close-ups beside the same mockups (scripts/out/m998/close/authored/compare-*.png).
  const AUTH = 'scripts/out/m998/close/authored';
  const authCompares = existsSync(AUTH) ? readdirSync(AUTH).filter((f) => f.startsWith('compare-') && f.endsWith('.png')).sort() : [];
  if (authCompares.length) mkdirSync(join(SIDE, 'compare'), { recursive: true });
  for (const f of authCompares) copyFileSync(join(AUTH, f), join(SIDE, 'compare', f));
  const block = (title, dir, list) => {
    const lead = list.filter((f) => /-calm-high-1x\.png$/.test(f));
    return list.length
      ? `<section><h2>${esc(title)}</h2>${lead.map((f) => `<figure><img src="${dir}/${f}" alt="${esc(f)}" loading="lazy"><figcaption>${esc(f)}</figcaption></figure>`).join('')}<p>All ${list.length}: ${list.map((f) => `<a href="${dir}/${f}">${esc(f.replace(/^compare-|\.png$/g, ''))}</a>`).join(' · ')}</p></section>`
      : '';
  };
  const compareHtml =
    block('Authored (M9.982) in game beside the mockups (A pile, D knoll)', 'compare', authCompares) +
    block('Procedural (M9.98) in game beside the mockups (A pile, D knoll)', 'compare-procedural', compares);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rock refuge: before, after${authored ? ', authored' : ''}</title>
<style>
body{margin:0;padding:24px;background:#111;color:#ddd;font:14px/1.4 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 16px}h2{font-size:14px;font-weight:600;margin:28px 0 8px}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:12px;align-items:start}
figure{margin:0}img{width:100%;height:auto;display:block;border:1px solid #333}
figcaption{font:12px ui-monospace,monospace;color:#999;padding-top:4px}
a{color:#8cc}
</style></head><body>
<h1>Rock refuge · before (${esc(before.commit)}) · after (${esc(after.commit)})${authored ? ` · authored (${esc(authored.commit)})` : ''}</h1>
${process.env.NOTE ? `<p>${esc(process.env.NOTE)}</p>` : ''}
${compareHtml}
${sections.join('\n')}
</body></html>
`;
  writeFileSync(join(SIDE, 'index.html'), html);
  console.log(`${keys.length} pairs → ${join(SIDE, 'index.html')}`);
}

/**
 * M9.982: each authored close-up (close/authored, close/authored-phone, or COMPARE_SRC / COMPARE_PHONE) beside its formation's mockup, 720 px tall,
 * into close/authored/compare-*.png, which `page` copies to the side-by-side's compare/ (M9.98's procedural set going to compare-procedural/). Old composites are
 * removed first, so a re-capture never leaves a stale one behind.
 */
async function composeAuthored() {
  const OUT = 'scripts/out/m998/close/authored';
  // COMPARE_SRC / COMPARE_PHONE: the close-up sets to compose (default the WP-3 sets); COMPARE_ROCKS: each formation's
  // rock name in them (`knoll=knoll-tall,pile=pile-tall`; default R1 / P1).
  const SRC = process.env.COMPARE_SRC ?? OUT;
  const PHONE = process.env.COMPARE_PHONE ?? 'scripts/out/m998/close/authored-phone';
  const names = Object.fromEntries((process.env.COMPARE_ROCKS ?? 'knoll=R1,pile=P1').split(',').map((p) => p.split('=')));
  const MOCK = join(SIDE, 'formations');
  for (const f of readdirSync(OUT).filter((f) => f.startsWith('compare-'))) rmSync(join(OUT, f));
  const url = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
  const b = await chromium.launch();
  const page = await b.newPage();
  let n = 0;
  for (const [name, rock, mock] of [['knoll', names.knoll, 'D-cave-hillside.png'], ['pile', names.pile, 'A-boulder-pile.png']])
    for (const tier of ['high', 'medium', 'low'])
      for (const moment of ['calm', 'fire', 'apron'])
        for (const suf of ['1x', '2x', '1x-phone']) {
          const src = join(suf.endsWith('phone') ? PHONE : SRC, `${moment}-${rock}-${tier}-${suf}.png`);
          if (!existsSync(src)) continue;
          const commit = JSON.parse(readFileSync(join(dirname(src), 'meta.json'), 'utf8')).commit ?? '';
          const data = await page.evaluate(
            async ([a, m, head, mockLabel]) => {
              const load = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = u; });
              const [ia, im] = await Promise.all([load(a), load(m)]);
              const h = 720, top = 36, gap = 16;
              const wa = Math.round((ia.width * h) / ia.height), wm = Math.round((im.width * h) / im.height);
              const c = document.createElement('canvas');
              c.width = wa + gap + wm; c.height = h + top;
              const g = c.getContext('2d');
              g.fillStyle = '#141414'; g.fillRect(0, 0, c.width, c.height);
              g.drawImage(ia, 0, top, wa, h); g.drawImage(im, wa + gap, top, wm, h);
              g.fillStyle = '#e6e6e6'; g.font = '16px sans-serif';
              g.fillText(head, 8, 24); g.fillText(mockLabel, wa + gap + 8, 24);
              return c.toDataURL('image/png').split(',')[1];
            },
            [url(src), url(join(MOCK, mock)), `in game, authored kit (${commit}): ${name} ${rock} ${moment} ${tier} ${suf}`, `mockup: ${mock}`],
          );
          writeFileSync(join(OUT, `compare-${name}-${moment}-${tier}-${suf}.png`), Buffer.from(data, 'base64'));
          n++;
        }
  await b.close();
  console.log(`${n} composites → ${OUT}/compare-*.png`);
}

try {
  if (mode === 'side') await side();
  else if (mode === 'perf') await perf();
  else if (mode === 'close') await close();
  else if (mode === 'scale') await scale();
  else throw new Error(`unknown mode ${mode}`);
} finally {
  await browser.close();
  if (errors.length) console.log(errors.join('\n'));
}
