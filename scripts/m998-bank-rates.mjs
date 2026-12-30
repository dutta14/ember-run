/**
 * Refuge bank rates per kind over a seeded autopilot batch (M9.98 decisions 8, 11 and 12; physics note §5).
 *
 *   node scripts/m998-bank-rates.mjs                      # seeds 1-200, gate on the band
 *   node scripts/m998-bank-rates.mjs --seeds 1-400 --no-gate --json scripts/out/rates.json
 *
 *   --seeds   numbers and inclusive ranges (default 1-200, the gate's fixed list)
 *   --crawl   seconds after the latest arrival that count a failure as "in the crawl window" (default: the rock's
 *             CRAWL_S when the build has one, else 2.0, the physics note's value)
 *   --jobs    worker threads (default: CPU count − 1)
 *   --json    also write the counts and rates as JSON to this file
 *   --no-gate print only; by default the script exits 1 when the rock is outside the band
 *
 * Each seed runs `EmberEnv` with the `autopilot()` policy in the default biome to episode end. Bank rate for kind k =
 * refuges of k that ended banked ÷ refuges of k a follower reached, counting only refuges the fox ran past.
 * Band (decision 11): r_rock in [0.65, 0.90] and r_rock − r_stream in [+15, +35] percentage points.
 * Also asserts PM criterion 15 (exit 1 otherwise): no canopy cell within CLEAR_M of a rock ever burns.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const KINDS = ['stream', 'rock', 'meadow'];
const BAND = { rockMin: 0.65, rockMax: 0.9, diffMin: 15, diffMax: 35 };

async function bundleAgents(root) {
  const { build } = await import('vite');
  const outDir = path.join(root, 'node_modules/.cache/m998-rates', String(process.pid));
  mkdirSync(outDir, { recursive: true });
  await build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: 'error',
    build: { ssr: path.join(root, 'src/agents/index.ts'), outDir, emptyOutDir: true, minify: false },
  });
  writeFileSync(path.join(outDir, 'package.json'), '{"type":"module"}');
  return outDir;
}

const pct = (x) => (x * 100).toFixed(1);
const rate = (k) => (k.reached > 0 ? k.banked / k.reached : NaN);
/** 95 % binomial half-width, in percentage points. */
const half = (p, n) => 196 * Math.sqrt((p * (1 - p)) / n);

async function main() {
  const { values: o } = parseArgs({
    options: {
      seeds: { type: 'string', default: '1-200' },
      crawl: { type: 'string' },
      jobs: { type: 'string', default: String(Math.max(1, availableParallelism() - 1)) },
      json: { type: 'string' },
      gate: { type: 'boolean', default: true },
    },
    allowNegative: true,
  });
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const outDir = await bundleAgents(root);
  const bundle = pathToFileURL(path.join(outDir, 'index.js')).href;
  try {
    const agents = await import(bundle);
    const seeds = agents.parseSeeds(o.seeds);
    const crawl = o.crawl === undefined ? (agents.rockCrawlS?.() ?? 2) : Number(o.crawl);
    const jobs = Math.max(1, Math.min(Number(o.jobs) || 1, seeds.length));
    const start = performance.now();
    const shards = Array.from({ length: jobs }, (_, j) => seeds.filter((_, i) => i % jobs === j));
    const results = await Promise.all(
      shards.map(
        (s) =>
          new Promise((resolve, reject) => {
            const w = new Worker(fileURLToPath(import.meta.url), { workerData: { bundle, seeds: s, crawl } });
            w.once('message', resolve);
            w.once('error', reject);
          }),
      ),
    );
    const runs = results.flat().sort((a, b) => a.seed - b.seed);
    const total = Object.fromEntries(KINDS.map((k) => [k, { reached: 0, banked: 0, failed: 0, failedInCrawl: 0 }]));
    for (const r of runs) for (const k of KINDS) for (const f of Object.keys(total[k])) total[k][f] += r.outcomes[k][f];

    const rows = KINDS.map((k) => {
      const t = total[k];
      const r = rate(t);
      return `${k.padEnd(7)} ${String(t.reached).padStart(7)} ${String(t.banked).padStart(7)} ${String(t.failed).padStart(7)} ${String(t.failedInCrawl).padStart(10)}  ${Number.isNaN(r) ? '   —' : pct(r).padStart(5) + ' %'}${t.reached > 0 ? `  ±${half(r, t.reached).toFixed(1)} pp` : ''}`;
    });
    const rRock = rate(total.rock);
    const rStream = rate(total.stream);
    const diff = (rRock - rStream) * 100;
    const diffHalf = 196 * Math.sqrt((rRock * (1 - rRock)) / total.rock.reached + (rStream * (1 - rStream)) / total.stream.reached);
    // PM criterion 15: no canopy cell within CLEAR_M of a rock ever burns (absent on c320d8f, which has no such env call).
    const clear = runs.every((r) => r.clear) ? runs.reduce((a, r) => ({ checked: a.checked + r.clear.checked, burnt: a.burnt + r.clear.burnt }), { checked: 0, burnt: 0 }) : null;
    const inBand = rRock >= BAND.rockMin && rRock <= BAND.rockMax && diff >= BAND.diffMin && diff <= BAND.diffMax;
    const commit = (await import('node:child_process')).execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

    console.log(`seeds ${o.seeds} (${seeds.length}), autopilot, crawl window ${crawl} s, build ${commit}`);
    console.log('kind    reached  banked  failed  inCrawl   rate');
    for (const line of rows) console.log(line);
    console.log(`r_rock − r_stream = ${diff >= 0 ? '+' : ''}${diff.toFixed(1)} pp (±${diffHalf.toFixed(1)}); band: rock 65–90 %, +15…+35 pp → ${inBand ? 'IN' : 'OUT'}`);
    if (clear) console.log(`rock clear-zone canopy cells burnt: ${clear.burnt} of ${clear.checked} checked → ${clear.burnt === 0 ? 'OK' : 'FAIL'}`);
    console.error(`${((performance.now() - start) / 1000).toFixed(1)} s on ${jobs} workers`);

    if (o.json) {
      mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true });
      const json = { build: commit, seeds: o.seeds, crawl, totals: total, rates: { stream: rStream, rock: rRock, meadow: rate(total.meadow) }, diffPp: diff, diffHalfPp: diffHalf, inBand, clear, runs };
      writeFileSync(o.json, `${JSON.stringify(json, null, 1)}\n`);
    }
    if (o.gate && !inBand) process.exitCode = 1;
    if (clear && clear.burnt > 0) process.exitCode = 1;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

async function work() {
  const agents = await import(workerData.bundle);
  const env = agents.GAMES.ember.createEnv();
  const policy = agents.GAMES.ember.policies.autopilot();
  const runs = [];
  for (const seed of workerData.seeds) {
    policy.reset(seed);
    let obs = env.reset(seed);
    for (let done = false; !done; ) ({ obs, done } = env.step(policy.act(obs)));
    runs.push({ seed, outcomes: env.refugeOutcomes(workerData.crawl), clear: env.rockClearCanopy?.() ?? null });
  }
  parentPort.postMessage(runs);
}

if (isMainThread) await main();
else await work();
