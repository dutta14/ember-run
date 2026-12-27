#!/usr/bin/env node
// Draws the A6 and owner-unit pilot (codebook v1.3, RD13–RD15): 15 milestone decision units not in the v1.1 pilot, by
// simple random sampling, and 15 owner-level units that aren't retired, stratified by source in proportion to each
// source's size (largest shortfall, at least one each), so every source the codebook must handle is in the pilot (RD15).
// Drawn once and frozen like the first pilot (RD12): an existing sample is kept, and the tool fails if an id stops resolving.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sample } from './extract-decisions.mjs';

export const A6_SEED = 20261227;
const PER_POOL = 15;

/** How many of `size` each stratum gets: proportional, largest shortfall against the fair share, at least one per stratum. */
export function allocate(counts, size) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const keys = Object.keys(counts).sort();
  const share = Object.fromEntries(keys.map((k) => [k, (counts[k] * size) / total]));
  const out = Object.fromEntries(keys.map((k) => [k, Math.max(1, Math.floor(share[k]))]));
  // Leftover places go to the largest shortfall against the fair share, so a stratum lifted to its minimum doesn't win twice.
  const byShortfall = [...keys].sort((a, b) => share[b] - out[b] - (share[a] - out[a]) || a.localeCompare(b));
  for (let i = 0; Object.values(out).reduce((a, b) => a + b, 0) < size; i++) out[byShortfall[i % keys.length]]++;
  return out;
}

/** The draw: `PER_POOL` milestone ids (simple random), then `PER_POOL` owner ids stratified by `source`. */
export function drawA6(milestoneIds, ownerUnits, excludeIds, seed = A6_SEED) {
  const excluded = new Set(excludeIds);
  const bySource = {};
  for (const u of ownerUnits) (bySource[u.source] ??= []).push(u.id);
  const counts = Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, v.length]));
  const quota = allocate(counts, PER_POOL);
  const owner = Object.keys(quota).flatMap((k) => sample(bySource[k], quota[k], seed));
  return [...sample(milestoneIds.filter((id) => !excluded.has(id)), PER_POOL, seed), ...owner.sort()];
}

const readJsonl = (p) => readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

function main() {
  const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const milestone = readJsonl(join(data, 'decisions.raw.jsonl')).map((u) => u.id);
  const ownerUnits = readJsonl(join(data, 'owner-decisions.raw.jsonl')).filter((u) => !u.retired);
  const owner = ownerUnits.map((u) => u.id);
  const out = join(data, 'pilot-a6-sample.json');
  if (existsSync(out)) {
    const frozen = JSON.parse(readFileSync(out, 'utf8'));
    const known = new Set([...milestone, ...owner]);
    const lost = frozen.ids.filter((id) => !known.has(id));
    if (lost.length) throw new Error(`Frozen A6 pilot ids no longer resolve: ${lost.join(', ')}`);
    console.log(`A6 pilot kept (${frozen.ids.length} ids, frozen)`);
    return;
  }
  const v11 = JSON.parse(readFileSync(join(data, 'pilot-sample.json'), 'utf8')).ids;
  const ids = drawA6(milestone, ownerUnits, v11);
  writeFileSync(out, JSON.stringify({ seed: A6_SEED, size: ids.length, perPool: PER_POOL, ownerStrata: 'source, proportional (RD15)', pools: { milestone: milestone.length - v11.length, owner: owner.length }, ids }, null, 2) + '\n');
  console.log(`A6 pilot drawn: ${ids.length} ids`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
