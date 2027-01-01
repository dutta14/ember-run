#!/usr/bin/env node
// Re-points owner-level `duplicate` codes under codebook v1.5's R-v (RD20): a mechanical, logged step by the Principal
// Researcher, with no coder. It reads the v1.4 adjudicated codes (latest record per id), joins every unit to the ones its
// `duplicate` code cites, and picks one canonical unit per set: earliest date, then source (design decision > kickoff
// question > milestone row > design-log entry > owner rule > ROADMAP row), then file line. The canonical unit carries `no`;
// every other owner-level unit in the set carries the canonical id. Retired units are never canonical and never cited.
// A `multi` unit cited by two or more units is a hub (R-q): the units citing it may record different decisions inside it,
// so they are not joined to each other through it; each forms its own set with the hub.
// It never judges sameness: a set only ever holds units the v1.4 codes already joined.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const SOURCE_RANK = { 'design-table': 0, 'kickoff-question': 1, milestone: 2, 'decision-log': 3, 'owner-rule': 4, roadmap: 5 };
const ISO = /\b(20\d\d-\d\d-\d\d)\b/;
const DECIDED = /Decided (20\d\d-\d\d-\d\d)/;

const readJsonl = (p) => readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

/** Latest adjudicated record per id: the full pass first, then closeouts in milestone order as committed. */
export function latestCodes(files) {
  const out = new Map();
  for (const rows of files) for (const r of rows) out.set(r.id, r);
  return out;
}

/** Sets of units joined by `duplicate` codes; a multi hub cited by 2+ units doesn't join its citers. */
export function buildSets(pointers, isMultiHub) {
  const parent = new Map();
  const find = (x) => { if (!parent.has(x)) parent.set(x, x); const p = parent.get(x); if (p === x) return x; const r = find(p); parent.set(x, r); return r; };
  const hubPairs = [];
  for (const [from, to] of pointers) {
    if (isMultiHub(to) && pointers.get(to) !== from) hubPairs.push([from, to]);
    else parent.set(find(from), find(to));
  }
  const groups = new Map();
  for (const x of parent.keys()) (groups.get(find(x)) ?? groups.set(find(x), []).get(find(x))).push(x);
  const sets = [...groups.values()];
  for (const [from, hub] of hubPairs) {
    const own = sets.find((s) => s.includes(from));
    if (own) { if (!own.includes(hub)) own.push(hub); } else sets.push([from, hub]);
  }
  return sets;
}

/** R-v order: earliest date (unknown last), then source rank, then line, then id. Retired units sort after every live one. */
export function pickCanonical(members, info) {
  const key = (id) => { const u = info(id); return [u.retired ? 1 : 0, u.date ?? '9999-99-99', SOURCE_RANK[u.source] ?? 9, Number(u.line) || 0, id]; };
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
  return [...members].sort(cmp)[0];
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const data = join(root, 'research', 'data');
  const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim(); } catch { return ''; } };
  const firstCommitDate = (path, s) => { const out = git('log', '--reverse', '--format=%as', ...(s ? ['-S', s] : ['--diff-filter=A']), '--', path); return out.split('\n')[0] || null; };

  const files = readdirSync(data).filter((f) => /^decisions\.adjudicated\.v1\.4-.*\.jsonl$/.test(f));
  // Latest record wins: files in the order they were first committed (the full pass, then each closeout).
  const addedAt = (f) => Number(git('log', '--reverse', '--diff-filter=A', '--format=%at', '--', join('research', 'data', f)).split('\n')[0] || Infinity);
  const order = new Map(files.map((f) => [f, addedAt(f)]));
  files.sort((a, b) => order.get(a) - order.get(b) || a.localeCompare(b));
  const codes = latestCodes(files.map((f) => readJsonl(join(data, f))));
  const owner = new Map(readJsonl(join(data, 'owner-decisions.raw.jsonl')).map((u) => [u.id, u]));
  const ms = new Map(readJsonl(join(data, 'decisions.raw.jsonl')).map((u) => [u.id, u]));

  const msDate = new Map();
  const milestoneDate = (m) => {
    if (msDate.has(m)) return msDate.get(m);
    const dir = existsSync(join(root, 'docs', 'milestones', m)) ? join('docs', 'milestones', m) : join('docs', 'studio-milestones', m);
    let d = null;
    const readme = join(root, dir, 'README.md');
    if (existsSync(readme)) { const row = readFileSync(readme, 'utf8').split('\n').find((l) => /^\| Dates \|/.test(l)); d = row?.match(ISO)?.[1] ?? null; }
    d ??= firstCommitDate(join(dir, 'decisions.md')) ?? firstCommitDate(dir);
    msDate.set(m, d);
    return d;
  };
  const info = (id) => {
    if (owner.has(id)) {
      const u = owner.get(id);
      const text = [u.decision, u.answer, u.resolution, u.scope, u.text].filter(Boolean).join(' ');
      // A "Decided <date>" stamp beats any other date in the text, which may be a later amendment ("Superseded by D17 (…)").
      let date = u.date ?? text.match(DECIDED)?.[1] ?? null, how = u.date ? 'date field' : date ? 'Decided date in text' : null;
      if (!date && u.source === 'kickoff-question') { date = milestoneDate(u.milestone); how = 'milestone date'; }
      if (!date && u.source === 'design-table') { date = firstCommitDate(u.file, `| ${u.localId} |`); how = 'first commit with the row id'; }
      if (!date && text.match(ISO)) { date = text.match(ISO)[1]; how = 'first date in text'; }
      if (!date && u.source === 'roadmap' && u.title) { date = firstCommitDate(u.file, u.title); how = 'first commit with the row title'; }
      return { source: u.source, line: u.line, date, how, retired: !!u.retired };
    }
    const u = ms.get(id);
    return { source: 'milestone', line: u?.line, date: u ? milestoneDate(u.milestone) : null, how: 'milestone date', retired: false, missing: !u };
  };

  const pointers = new Map();
  for (const [id, r] of codes) if (id.startsWith('owner:') && r.duplicate && !['no', 'n/a', 'abstain'].includes(r.duplicate)) pointers.set(id, r.duplicate);
  const citedBy = new Map();
  for (const t of pointers.values()) citedBy.set(t, (citedBy.get(t) ?? 0) + 1);
  const isMultiHub = (id) => codes.get(id)?.multi === 'yes' && (citedBy.get(id) ?? 0) >= 2;

  const sets = buildSets(pointers, isMultiHub).map((m) => m.sort());
  sets.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const setRows = [], unitRows = [], log = [];
  const inSet = new Map();
  sets.forEach((members, i) => {
    const setId = `dup-${String(i + 1).padStart(3, '0')}`;
    // A set whose members are all retired has no canonical unit (R-v: a retired unit is never canonical or cited).
    const canonical = members.every((m) => info(m).retired) ? null : pickCanonical(members, info);
    const hub = members.find(isMultiHub) ?? null;
    setRows.push({ set: setId, canonical, members, hub, codebook: 'v1.5', rule: 'R-v',
      dates: Object.fromEntries(members.map((m) => [m, { date: info(m).date, source: info(m).source, how: info(m).how }])) });
    for (const m of members) if (m.startsWith('owner:')) (inSet.get(m) ?? inSet.set(m, []).get(m)).push({ setId, canonical });
  });
  for (const [id, r] of [...codes].filter(([id]) => id.startsWith('owner:')).sort()) {
    // A hub sits in several sets; its row carries the set its own v1.4 code put it in (else the first).
    const all = inSet.get(id) ?? [];
    const own = all.find((x) => setRows.find((r) => r.set === x.setId).members.includes(r.duplicate));
    const mine = own ? [own, ...all.filter((x) => x !== own)] : all;
    const next = mine.length === 0 ? (r.duplicate === 'abstain' ? 'abstain' : 'no') : mine[0].canonical === id || mine[0].canonical === null ? 'no' : mine[0].canonical;
    unitRows.push({ id, codebook: 'v1.5', method: 'R-v mechanical re-pointing (RD20)', duplicate: next, set: mine[0]?.setId ?? null });
    if (next !== r.duplicate) log.push({ id, dimension: 'duplicate', v14: r.duplicate, v15: next, set: mine[0]?.setId ?? null,
      reason: mine.length === 0 ? 'cited unit not coded or retired' : mine[0].canonical === null ? 'every member of its set is retired (R-v)' : next === 'no' ? 'canonical unit of its set (R-v)' : 'points to the set\'s canonical unit (R-v)' });
  }
  const w = (f, rows) => writeFileSync(join(data, f), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  w('duplicate-sets.v1.5-repoint.jsonl', setRows);
  w('decisions.duplicate.v1.5-repoint.jsonl', unitRows);
  w('repoint-log.v1.5-repoint.jsonl', log);
  const undated = setRows.flatMap((s) => Object.entries(s.dates).filter(([, d]) => !d.date).map(([m]) => m));
  console.log(`sets ${setRows.length} (hubs ${setRows.filter((s) => s.hub).length}), owner units ${unitRows.length}, changed ${log.length}, undated members ${undated.length}${undated.length ? ': ' + undated.join(', ') : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
