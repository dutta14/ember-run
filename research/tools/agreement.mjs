#!/usr/bin/env node
// Cohen's kappa and prevalence-adjusted kappa (PABAK) per dimension between two coders' JSONL files (codebook, Procedure 3).
// Usage: node research/tools/agreement.mjs <coderA.jsonl> <coderB.jsonl>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Category counts per dimension, for PABAK: Part A (A1–A6 and flags, `level` from v1.3) and Part B (B1–B5). */
export const CATEGORIES = {
  origin: 11, trigger: 9, kind: 7, authority: 4, level: 4, multi: 2, supersedes: 2,
  found_by: 10, area: 10, severity: 4, escaped: 7, fixed: 4,
};

/** Observed agreement, Cohen's kappa and PABAK for two equal-length label lists with `k` possible categories. */
export function agreement(a, b, k) {
  if (a.length !== b.length || a.length === 0) throw new Error('label lists must be the same, non-zero length');
  const n = a.length;
  const po = a.filter((x, i) => x === b[i]).length / n;
  const count = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
  const ca = count(a);
  const cb = count(b);
  let pe = 0;
  for (const [c, na] of ca) pe += (na * (cb.get(c) ?? 0)) / (n * n);
  const kappa = pe === 1 ? 1 : (po - pe) / (1 - pe);
  const pabak = (k * po - 1) / (k - 1);
  return { n, po, kappa, pabak };
}

/** Per-dimension agreement for two coders' records, matched by id, over every known dimension both files carry.
 * Abstentions are reported, then excluded. */
export function compare(recsA, recsB) {
  const byId = new Map(recsB.map((r) => [r.id, r]));
  const pairs = recsA.map((r) => [r, byId.get(r.id)]);
  if (pairs.some(([, r]) => !r) || recsA.length !== recsB.length) throw new Error('the two files must code the same ids');
  const out = {};
  const dims = Object.keys(CATEGORIES).filter((d) => pairs.every(([x, y]) => d in x && d in y));
  for (const d of dims) {
    const all = agreement(pairs.map(([x]) => x[d]), pairs.map(([, y]) => y[d]), CATEGORIES[d]);
    const kept = pairs.filter(([x, y]) => x[d] !== 'abstain' && y[d] !== 'abstain');
    const abstained = pairs.length - kept.length;
    out[d] = { ...all, abstained, ...(abstained ? { excludingAbstain: agreement(kept.map(([x]) => x[d]), kept.map(([, y]) => y[d]), CATEGORIES[d]) } : {}) };
  }
  return out;
}

const read = (p) => readFileSync(p, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2);
  if (!a || !b) throw new Error('usage: agreement.mjs <coderA.jsonl> <coderB.jsonl>');
  console.log(JSON.stringify(compare(read(a), read(b)), null, 2));
}
