#!/usr/bin/env node
// Extracts R2 defect-ledger rows (codebook Part B units) from milestone records into research/data/defects.raw.jsonl.
// Mechanical: a table is an R2 ledger when its header is exactly one of the R2 layouts; every row becomes one unit.
// From M9.8 the light template adds a Description column before Fix commit (M9.8 decision 7).
// Ids are `<milestone>:r2#<n>` by row order in the file. Milestone docs are frozen once merged, so order is stable;
// the row's own number is kept as `localId` and flagged when the ledger reuses it.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitRow, milestoneDirs } from './extract-decisions.mjs';

const rootRank = (d) => (d.rel.startsWith('docs/milestones/') ? 0 : 1);

const LAYOUTS = [
  { header: ['#', 'Milestone', 'Finder', 'Stage found', 'Severity', 'Area', 'Escaped-to', 'Fix commit'], fields: ['localId', 'milestoneRaw', 'finder', 'stageFound', 'severity', 'area', 'escapedTo', 'fixCommit'] },
  {
    header: ['#', 'Milestone', 'Finder', 'Stage found', 'Severity', 'Area', 'Escaped-to', 'Description', 'Fix commit'],
    fields: ['localId', 'milestoneRaw', 'finder', 'stageFound', 'severity', 'area', 'escapedTo', 'description', 'fixCommit'],
  },
];

/** Every R2 ledger row in one markdown file. */
export function ledgerRows(md) {
  const rows = [];
  let layout = null;
  md.split('\n').forEach((line, i) => {
    if (!line.startsWith('|')) {
      layout = null;
      return;
    }
    const cells = splitRow(line);
    const head = LAYOUTS.find((l) => cells.length === l.header.length && cells.every((c, k) => c === l.header[k]));
    if (head) {
      layout = head;
      return;
    }
    if (!layout || /^[-\s|]+$/.test(line)) return;
    const unit = { line: i + 1 };
    layout.fields.forEach((f, k) => (unit[f] = cells[k] ?? ''));
    if (cells.length !== layout.header.length) unit.cellMismatch = true;
    rows.push(unit);
  });
  const seen = new Map();
  for (const r of rows) seen.set(r.localId, (seen.get(r.localId) ?? 0) + 1);
  for (const r of rows) if (seen.get(r.localId) > 1) r.localIdReused = true;
  return rows;
}

/** Every R2 row in docs/{milestones,studio-milestones}/<id>/{qa-report.md, README.md}, in milestone order. */
export function extractDefects(repo) {
  const docs = join(repo, 'docs');
  const dirs = new Map([...milestoneDirs(docs, 'qa-report.md'), ...milestoneDirs(docs, 'README.md')].map((d) => [d.rel, d]));
  return [...dirs.values()]
    .sort((a, b) => rootRank(a) - rootRank(b) || a.id.localeCompare(b.id, 'en', { numeric: true }))
    .flatMap(({ id: m, dir, rel }) =>
      ['qa-report.md', 'README.md']
        .filter((f) => existsSync(join(dir, f)))
        .flatMap((f) => ledgerRows(readFileSync(join(dir, f), 'utf8')).map((r) => ({ ...r, milestone: m, file: `${rel}/${f}` }))),
    )
    .map((r, _i, all) => ({ id: `${r.milestone}:r2#${all.filter((x) => x.milestone === r.milestone).indexOf(r) + 1}`, ...r }));
}

function main() {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const units = extractDefects(repo);
  writeFileSync(join(repo, 'research', 'data', 'defects.raw.jsonl'), units.map((u) => JSON.stringify(u)).join('\n') + '\n');
  const byMilestone = {};
  for (const u of units) byMilestone[u.milestone] = (byMilestone[u.milestone] ?? 0) + 1;
  console.log(JSON.stringify({ total: units.length, byMilestone, reused: units.filter((u) => u.localIdReused).map((u) => u.id) }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
