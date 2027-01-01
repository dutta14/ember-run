/**
 * Play a batch of seeded runs under one policy and write one JSON row per run (M9.95).
 *
 *   node scripts/agents/run.mjs --game forager --policy greedy --seeds 1-1000 --out rows.jsonl
 *   node scripts/agents/run.mjs --game forager --external "python3 scripts/agents/sample_agent.py" --seeds 1-20
 *
 *   --game      forager | ember (required)
 *   --policy    in-process policy: forager autopilot | random | greedy; ember autopilot | random | baseline | cautious | greedy | fast (or use --external)
 *   --seeds     numbers and inclusive ranges, such as 1-1000,2000 (default 1-100; at most 1,000,000 seeds)
 *   --max-steps end a run after this many 1/60 s steps (default: forager 7200, 2 min; ember 18000, 5 min)
 *   --build     commit to record in every row (default: git rev-parse --short HEAD)
 *   --out       output file (default: standard output)
 *   --external  command for an agent that speaks the protocol, split on spaces and run without a shell
 *   --timeout   seconds to wait for each of the agent's messages, and for it to exit at the end (default 10)
 *
 * Rows hold no clock times, so the same arguments give the same bytes; the wall time goes to standard error. A
 * failed batch writes no rows and exits 1. The contract and protocol: docs/milestones/m9.95/architecture.md.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadAgents } from './bundle.mjs';
import { openAgent } from './link.ts';

function positive(name, text) {
  const n = Number(text);
  if (!(n > 0)) throw new Error(`--${name} must be a positive number, got "${text}"`);
  return n;
}

/** `choices[value]`, or an error that lists the choices. */
function oneOf(name, value, choices) {
  if (!Object.hasOwn(choices, value ?? '')) throw new Error(`--${name} must be one of ${Object.keys(choices).join(', ')}, got "${value ?? ''}"`);
  return choices[value];
}

async function main() {
  const { values: o } = parseArgs({
    options: {
      game: { type: 'string' },
      policy: { type: 'string' },
      seeds: { type: 'string', default: '1-100' },
      'max-steps': { type: 'string' },
      build: { type: 'string' },
      out: { type: 'string' },
      external: { type: 'string' },
      timeout: { type: 'string', default: '10' },
    },
  });
  if ((o.policy === undefined) === (o.external === undefined)) throw new Error('give either --policy or --external');
  const timeoutS = positive('timeout', o.timeout);
  const maxSteps = o['max-steps'] === undefined ? undefined : positive('max-steps', o['max-steps']);
  if (maxSteps !== undefined && !Number.isInteger(maxSteps)) throw new Error('--max-steps must be a whole number');
  const agents = await loadAgents();
  const { createEnv, policies } = oneOf('game', o.game, agents.GAMES);
  const seeds = agents.parseSeeds(o.seeds);
  const opts = { build: o.build ?? execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() };
  const env = createEnv(maxSteps);

  const start = performance.now();
  let rows;
  if (o.external === undefined) {
    rows = agents.runBatch(env, oneOf('policy', o.policy, policies)(), seeds, opts);
  } else {
    const agent = openAgent(o.external, timeoutS);
    try {
      rows = await agents.runExternalBatch(env, agent.link, seeds, opts);
      // An extra line can surface only once the last run is over; its rows can't be trusted either.
      const last = rows.at(-1);
      await agent.finish().catch((e) => {
        throw new Error(`after seed ${last.seed}, step ${last.steps}: ${e.message}`);
      });
    } catch (e) {
      agent.kill();
      throw e;
    }
  }
  const seconds = (performance.now() - start) / 1000;

  const text = rows.map((row) => `${JSON.stringify(row)}\n`).join('');
  if (o.out === undefined) process.stdout.write(text);
  else writeFileSync(o.out, text);
  console.error(`${rows.length} runs, ${rows.reduce((n, r) => n + r.steps, 0)} steps in ${seconds.toFixed(1)} s`);
}

main().catch((e) => {
  console.error(`agents: ${e.message}`);
  process.exitCode = 1;
});
