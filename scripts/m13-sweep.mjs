/**
 * Ember Run's difficulty sweep (M13 decision 6, PM criteria 32–36): measures where the build sits against the
 * provisional curve in docs/design/systems.md §3.11.
 *
 *   node scripts/m13-sweep.mjs                                   # seeds 1-200, every policy, then the summary
 *   node scripts/m13-sweep.mjs --seeds 1-1000 --policies autopilot,random,baseline --out scripts/out/m13-1000
 *   node scripts/m13-sweep.mjs --summary                         # merge the shards already in --out
 *
 *   --seeds     numbers and inclusive ranges (default 1-200)
 *   --policies  comma-separated (default: autopilot,baseline,random,cautious,greedy,fast)
 *   --workers   worker threads, a positive integer (default: CPU count − 1)
 *   --out       folder for shard-<i>.json, SUMMARY.json, report.md and report.html (default scripts/out/m13)
 *   --summary   only merge the shards in --out into SUMMARY.json, report.md and report.html
 *   --help      this text
 *
 * Each seed runs `EmberEnv` to heat death or the 54,000-step cap (15 min) under each policy, with the read-only
 * difficulty recorder observing every step. A sweep clears the folder's old shards, SUMMARY.json and reports, writes
 * one shard per worker (each naming every seed and policy the sweep asked for), then merges them. If a worker fails,
 * the others are stopped, the shards removed and nothing is summarised; the summary refuses a set missing any requested
 * run. Outputs hold no clock, host, duration or worker id: the same build gives byte-identical files whatever the
 * worker count. Timing goes to stderr. Exits 1 on a bad argument, a failed worker or shards the summary refuses, or
 * after writing when a seed threw. Preview: python3 -m http.server 8013 --directory scripts/out/m13, then http://localhost:8013/report.html.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const SHARD = /^shard-\d+\.json$/;
const OUTPUTS = ['SUMMARY.json', 'report.md', 'report.html'];
const HELP = readFileSync(fileURLToPath(import.meta.url), 'utf8')
  .split('*/')[0]
  .split('\n')
  .slice(1)
  .map((l) => l.replace(/^ \*( |$)/, ''))
  .join('\n')
  .trim();

async function bundleAgents(root) {
  const { build } = await import('vite');
  const outDir = path.join(root, 'node_modules/.cache/m13-sweep', String(process.pid));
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

const shardFiles = (out) =>
  readdirSync(out)
    .filter((f) => SHARD.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

/** Merges the shards in `out` and writes SUMMARY.json, then renders both reports from that JSON alone (criterion 38); a refused merge leaves no stale outputs. */
function summarise(agents, out) {
  mkdirSync(out, { recursive: true });
  for (const f of OUTPUTS) rmSync(path.join(out, f), { force: true });
  const shards = shardFiles(out).map((f) => JSON.parse(readFileSync(path.join(out, f), 'utf8')));
  const summary = agents.summarize(agents.mergeShards(shards));
  const json = `${JSON.stringify(summary, null, 1)}\n`;
  writeFileSync(path.join(out, 'SUMMARY.json'), json);
  const model = agents.reportModel(JSON.parse(json));
  writeFileSync(path.join(out, 'report.md'), agents.renderMarkdown(model));
  writeFileSync(path.join(out, 'report.html'), agents.renderHtml(model));
  return summary;
}

async function main() {
  let o;
  try {
    ({ values: o } = parseArgs({
      options: {
        seeds: { type: 'string', default: '1-200' },
        policies: { type: 'string' },
        workers: { type: 'string', default: String(Math.max(1, availableParallelism() - 1)) },
        out: { type: 'string', default: 'scripts/out/m13' },
        summary: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }));
  } catch (e) {
    console.error(`m13-sweep: ${e.message} (see --help)`);
    process.exitCode = 1;
    return;
  }
  if (o.help) {
    console.log(HELP);
    return;
  }
  if (!/^[1-9]\d*$/.test(o.workers)) {
    console.error(`m13-sweep: --workers must be a positive integer, got "${o.workers}" (see --help)`);
    process.exitCode = 1;
    return;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const out = path.resolve(o.out);
  const bundleDir = await bundleAgents(root);
  const bundle = pathToFileURL(path.join(bundleDir, 'index.js')).href;
  try {
    const agents = await import(bundle);
    if (!o.summary) {
      const seeds = agents.parseSeeds(o.seeds);
      const policies = o.policies ? o.policies.split(',').map((p) => p.trim()).filter(Boolean) : [...agents.SWEEP_POLICIES];
      const unknown = policies.filter((p) => !agents.SWEEP_POLICIES.includes(p));
      if (unknown.length > 0) throw new Error(`unknown policy ${unknown.join(', ')} (have: ${agents.SWEEP_POLICIES.join(', ')})`);
      const workers = Math.min(Number(o.workers), seeds.length);
      const build = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
      mkdirSync(out, { recursive: true });
      const clear = () => {
        for (const f of [...shardFiles(out), ...OUTPUTS]) rmSync(path.join(out, f), { force: true });
      };
      clear();
      const start = performance.now();
      const requested = { seeds, policies };
      const pool = [];
      try {
        await Promise.all(
          Array.from({ length: workers }, (_, j) => {
            const file = path.join(out, `shard-${j}.json`);
            const mine = seeds.filter((_, i) => i % workers === j);
            return new Promise((resolve, reject) => {
              const w = new Worker(fileURLToPath(import.meta.url), { workerData: { bundle, seeds: mine, policies, requested, build, file } });
              pool.push(w);
              w.once('message', resolve);
              w.once('error', (e) => reject(new Error(`worker ${j} failed: ${e instanceof Error ? e.message : String(e)}`)));
              w.once('exit', (code) => reject(new Error(`worker ${j} exited with code ${code} before writing its shard`)));
            });
          }),
        );
      } catch (e) {
        await Promise.all(pool.map((w) => w.terminate()));
        clear();
        throw e;
      }
      const runs = seeds.length * policies.length;
      console.error(`${runs} runs (${seeds.length} seeds × ${policies.length} policies) in ${((performance.now() - start) / 1000).toFixed(1)} s on ${workers} worker${workers === 1 ? '' : 's'}`);
    }
    const summary = summarise(agents, out);
    console.log(`build ${summary.build} · seeds ${summary.seeds.first}–${summary.seeds.last} (${summary.seeds.count}) · ${summary.policies.join(', ')} → ${path.relative(root, out) || '.'}/report.html`);
    if (summary.errors.length > 0) {
      console.error(`m13-sweep: ${summary.errors.length} run(s) threw: ${summary.errors.map((e) => `seed ${e.seed} ${e.policy}: ${e.error}`).join('; ')}`);
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(`m13-sweep: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  } finally {
    rmSync(bundleDir, { recursive: true, force: true });
  }
}

async function work() {
  const agents = await import(workerData.bundle);
  const { seeds, policies, requested, build, file } = workerData;
  const records = [];
  for (const seed of seeds) for (const policy of policies) records.push(agents.measureRun(seed, policy, build));
  const shard = { recordVersion: agents.DIFFICULTY.RECORD_VERSION, build, definitions: agents.definitionsHash(), requested, records };
  writeFileSync(file, `${JSON.stringify(shard)}\n`);
  parentPort.postMessage(records.length);
}

if (isMainThread) await main();
else await work();
