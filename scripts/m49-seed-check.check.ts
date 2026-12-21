/**
 * M4.9 seed check (Track F): survival time (primary) and distance distribution over N seeds, hands-off. NOT part of CI: the
 * `.check.ts` name is outside Vitest's default include, so `npx vitest run` never picks it up.
 *
 *   npx vitest run -c scripts/m49-seed-check.config.ts                       # seeds 1..200, one process
 *   SEED_FROM=1 SEED_TO=50 npx vitest run -c scripts/m49-seed-check.config.ts  # one shard → scripts/out/
 *   SUMMARY=1 npx vitest run -c scripts/m49-seed-check.config.ts             # merge every shard in scripts/out/
 *
 * SEED_MODE=handsoff (default, NO_INPUT) or SEED_MODE=right (holds right). A run ends on death, at MAX_T s or at MAX_M m.
 * "Near gust" = death within GUST_WINDOW_S of a gust's onset (`windShift` gust), or while a gust is active.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RIGHT } from '../src/sim/testHelpers';
import { NO_INPUT } from '../src/sim/types';
import { World } from '../src/sim/world';

const MAX_T = 400;
const MAX_M = 5000;
const GUST_WINDOW_S = 3;
const OUT = join(__dirname, 'out');

interface SeedResult {
  seed: number;
  distance: number;
  time: number;
  died: boolean;
  /** Seconds from the latest gust onset to death (null if no gust before death). */
  sinceGust: number | null;
  inGust: boolean;
}

function runSeed(seed: number, mode: string): SeedResult {
  const w = new World({ seed });
  let gustAt: number | null = null;
  let gustActive = false;
  const input = mode === 'right' ? RIGHT : NO_INPUT;
  while (!w.over && w.time < MAX_T && w.score.distance < MAX_M) {
    w.step(input);
    for (const e of w.drainEvents()) {
      if (e.type === 'windShift' && e.kind === 'gust') {
        gustAt = w.time;
        gustActive = true;
      } else if (e.type === 'windSettled') gustActive = false;
    }
  }
  const died = w.over !== null;
  return { seed, distance: w.score.distance, time: w.time, died, sinceGust: died && gustAt !== null ? w.time - gustAt : null, inGust: died && gustActive };
}

const pct = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))] ?? NaN;

function summarise(rs: SeedResult[]): string {
  const d = rs.map((r) => r.distance).sort((a, b) => a - b);
  const t = rs.map((r) => r.time).sort((a, b) => a - b);
  const deaths = rs.filter((r) => r.died);
  const nearGust = deaths.filter((r) => r.sinceGust !== null && r.sinceGust <= GUST_WINDOW_S).length;
  const inGust = deaths.filter((r) => r.inGust).length;
  const bins = [0, 250, 500, 750, 1000, 1500, 2000, 3000, Infinity];
  const hist = bins.slice(0, -1).map((lo, i) => `${lo}–${bins[i + 1]}: ${d.filter((x) => x >= lo && x < (bins[i + 1] ?? Infinity)).length}`);
  return [
    `seeds ${rs.length}, deaths ${deaths.length}`,
    `time (primary) median ${pct(t, 0.5).toFixed(1)} s, p10 ${pct(t, 0.1).toFixed(1)} s, p90 ${pct(t, 0.9).toFixed(1)} s`,
    `distance median ${pct(d, 0.5).toFixed(0)} m, p10 ${pct(d, 0.1).toFixed(0)} m, p90 ${pct(d, 0.9).toFixed(0)} m, mean ${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(0)} m`,
    `deaths ≤${GUST_WINDOW_S} s after a gust onset: ${nearGust}; deaths during a gust: ${inGust}`,
    `histogram: ${hist.join(', ')}`,
  ].join('\n');
}

describe('M4.9 seed check', () => {
  it('reports the survival distribution', () => {
    mkdirSync(OUT, { recursive: true });
    const mode = process.env.SEED_MODE ?? 'handsoff';
    if (process.env.SUMMARY) {
      const rs = readdirSync(OUT)
        .filter((f) => f.startsWith(`${mode}-`) && f.endsWith('.json'))
        .flatMap((f) => JSON.parse(readFileSync(join(OUT, f), 'utf8')) as SeedResult[])
        .sort((a, b) => a.seed - b.seed);
      console.log(`[${mode}]\n${summarise(rs)}`);
      return;
    }
    const from = Number(process.env.SEED_FROM ?? 1);
    const to = Number(process.env.SEED_TO ?? 200);
    const rs: SeedResult[] = [];
    for (let s = from; s <= to; s++) rs.push(runSeed(s, mode));
    writeFileSync(join(OUT, `${mode}-${from}-${to}.json`), JSON.stringify(rs));
    console.log(`[${mode} ${from}..${to}]\n${summarise(rs)}`);
  }, 3_600_000);
});
