// M9.5 headless sim cost probe (PM criterion 44): median ms per 1,000 live `World.step` ticks on late-game seeds.
// Usage: node scripts/m95-sim-perf.mjs [--base <git ref>] [--rounds N] [--seeds 11,42,3] [--steps 6000]
// Builds the sim (World + debug Autopilot) from the working tree, and with --base also from `git archive <ref> src`,
// into node_modules/.cache/m95-sim-perf. Each sample is its own node process: it plays the seed once with a chained
// autopilot (untimed) recording every input and ember grant, then replays them timing `w.step` alone, stopping at
// `w.over` so post-run no-op steps never count. Variants alternate order each round (ABBA…); numbers compare
// before/after on one machine only.
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPS = 15;

if (process.argv[2] === '--child') {
  const [, , , bundle, seedArg, stepsArg] = process.argv;
  const { World, Autopilot, NO_INPUT } = await import(pathToFileURL(bundle).href);
  const seed = Number(seedArg);
  const maxSteps = Number(stepsArg);

  // The L1 driver (src/game/lateGame.parity.test.ts): autopilot chained over each refuge ahead, backburning every
  // other one, turning back for a calling owlet.
  const w = new World({ seed });
  const inputs = [];
  const grants = new Set();
  const grant = w.grantEmber.bind(w);
  w.grantEmber = () => {
    grants.add(w.steps);
    grant();
  };
  let plans = 0;
  const plan = (refuge) => new Autopilot({ refuge, backburnOffset: plans++ % 2 === 0 ? 12 : null, mode: 'runOn', holdS: 2 });
  let ap = plan([...w.refuges][0]?.def.id ?? 0);
  const back = { ...NO_INPUT, left: true };
  let owlet = null;
  while (w.steps < maxSteps && !w.over) {
    let input = ap.next(w);
    if (owlet !== null) {
      const id = owlet;
      const a = w.followers.rabbits.find((r) => r.id === id);
      if (!a || a.state !== 'idle') owlet = null;
      else if (w.fox.x > a.x) input = back;
    }
    inputs.push({ ...input });
    w.step(input);
    for (const e of w.drainEvents()) if (e.type === 'owletCalling' && ap.phase !== 'sheltering') owlet = e.id;
    if (ap.phase === 'leaving') {
      const fx = w.fox.x;
      const next = [...w.refuges].find((r) => r.def.x0 > fx + 20 && r.def.kind !== 'meadow');
      if (next) ap = plan(next.def.id);
    }
  }
  const live = w.steps;
  const endX = w.fox.x;

  const replay = () => {
    const r = new World({ seed });
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < inputs.length && !r.over; i++) {
      if (grants.has(i)) r.grantEmber();
      r.step(inputs[i]);
      r.drainEvents();
    }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    if (r.steps !== live || r.fox.x !== endX) throw new Error(`replay diverged at seed ${seed}`);
    return ms;
  };
  replay();
  const times = Array.from({ length: REPS }, replay).sort((a, b) => a - b);
  process.stdout.write(JSON.stringify({ steps: live, msPer1k: ((times[REPS >> 1] ?? 0) / live) * 1000 }));
  process.exit(0);
}

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const baseRef = opt('base', null);
const ROUNDS = Number(opt('rounds', 4));
const SEEDS = opt('seeds', '11,42,3').split(',').map(Number);
const STEPS = Number(opt('steps', 6000));

const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cache = join(repo, 'node_modules/.cache/m95-sim-perf');
const { build } = await import('vite');

async function bundle(label, root) {
  const out = join(cache, label);
  rmSync(out, { recursive: true, force: true });
  const entry = join(cache, `${label}-entry.ts`);
  writeFileSync(
    entry,
    [`export { World } from '${root}/src/sim/world';`, `export { Autopilot } from '${root}/src/game/autopilot';`, `export { NO_INPUT } from '${root}/src/sim/types';`].join('\n'),
  );
  await build({ configFile: false, root, publicDir: false, logLevel: 'error', build: { ssr: entry, outDir: out, emptyOutDir: true, minify: true } });
  return join(out, `${label}-entry.js`);
}

mkdirSync(cache, { recursive: true });
writeFileSync(join(cache, 'package.json'), '{ "type": "module" }\n');
const variants = [];
if (baseRef) {
  const sha = execFileSync('git', ['rev-parse', '--short', baseRef], { cwd: repo, encoding: 'utf8' }).trim();
  const src = join(cache, `src-${sha}`);
  rmSync(src, { recursive: true, force: true });
  mkdirSync(src, { recursive: true });
  execSync(`git archive ${sha} src | tar -x -C "${src}"`, { cwd: repo });
  variants.push({ label: `base ${sha}`, file: await bundle('base', src) });
}
variants.push({ label: 'current', file: await bundle('current', repo) });

const samples = new Map(variants.map((v) => [v.label, new Map(SEEDS.map((s) => [s, []]))]));
const steps = new Map();
for (let round = 0; round < ROUNDS; round++) {
  const order = round % 2 === 0 ? variants : [...variants].reverse();
  for (const seed of SEEDS)
    for (const v of order) {
      const res = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--child', v.file, String(seed), String(STEPS)], { encoding: 'utf8' }));
      samples.get(v.label)?.get(seed)?.push(res.msPer1k);
      steps.set(seed, res.steps);
    }
  process.stderr.write(`round ${round + 1}/${ROUNDS}\n`);
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
console.log(`ms per 1,000 live World.step ticks (median of ${ROUNDS} alternating rounds, each the median of ${REPS} replays)`);
console.log(['seed', 'live steps', ...variants.map((v) => v.label)].join('\t'));
const overall = new Map(variants.map((v) => [v.label, []]));
for (const seed of SEEDS) {
  const row = [String(seed), String(steps.get(seed))];
  for (const v of variants) {
    const m = median(samples.get(v.label)?.get(seed) ?? []);
    overall.get(v.label)?.push(m);
    row.push(m.toFixed(1));
  }
  console.log(row.join('\t'));
}
const totals = variants.map((v) => median(overall.get(v.label) ?? []));
console.log(['median', '', ...totals.map((t) => t.toFixed(1))].join('\t'));
if (totals.length === 2) console.log(`current vs base: ${(((totals[1] - totals[0]) / totals[0]) * 100).toFixed(1)}%`);
