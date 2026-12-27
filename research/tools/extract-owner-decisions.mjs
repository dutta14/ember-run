#!/usr/bin/env node
// Extracts owner-level decisions recorded outside milestone decisions.md files (RD13) into research/data/owner-decisions.raw.jsonl.
// Mechanical like extract-decisions.mjs: each source has a fixed match rule, recorded on every unit; coding happens later.
// Sources: design/decisions.md (decision table and log), kickoff question tables in milestone architecture.md files,
// dated owner rules in AGENTS.md and docs/README.md, and owner-requested ROADMAP rows.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitRow } from './extract-decisions.mjs';

const OWNER = /\bowner\b/i;
const DATED_OWNER = /\(owner(?: rule)?,? (\d{4}-\d{2}-\d{2})\)/i;

/** Rows of the design decision table (`| D<n> | Question | … |`). */
export function designTable(md) {
  const units = [];
  md.split('\n').forEach((line, i) => {
    const m = /^\|\s*(D\d+)\s*\|/.exec(line);
    if (!m) return;
    const [id, question, decision] = splitRow(line);
    units.push({ source: 'design-table', localId: id, line: i + 1, question, decision, rule: 'row id D<n>' });
  });
  return units;
}

/** Decision-log bullets whose bold lead or first words name the owner, with their dated parent bullet. */
export function decisionLog(md) {
  const units = [];
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^## .*Decision log/i.test(l));
  if (start < 0) return units;
  let date = '';
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^## /.test(line)) break;
    const top = /^- \*\*(\d{4}-\d{2}-\d{2})[^*]*\*\*:?\s*(.*)$/.exec(line);
    if (top) date = top[1];
    const bullet = /^(\s*)- (.*)$/.exec(line);
    if (!bullet) continue;
    const text = bullet[2];
    const lead = (/^\*\*([^*]+)\*\*/.exec(text)?.[1] ?? text.slice(0, 40)).trim();
    if (!OWNER.test(lead)) continue;
    units.push({ source: 'decision-log', line: i + 1, date, text, rule: 'log bullet whose bold lead or first 40 characters name the owner' });
  }
  return units;
}

/** Kickoff question tables in one architecture.md: rows under a heading or header naming questions, with the resolution note above the table. */
export function kickoffQuestions(md, milestone) {
  const units = [];
  const lines = md.split('\n');
  let heading = '';
  let resolution = '';
  let header = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{2,4} /.test(line)) {
      heading = line.replace(/^#+ /, '');
      resolution = '';
      header = null;
      continue;
    }
    if (/^>|^\*\*Resolved/i.test(line) && /resolved|owner/i.test(line)) resolution = line.replace(/^>\s*/, '');
    if (!line.startsWith('|')) {
      if (line.trim() !== '') header = header && null;
      continue;
    }
    const cells = splitRow(line);
    if (/^-+$/.test(cells[0].replace(/:/g, ''))) continue;
    if (cells[0] === '#' || cells[0] === 'ID') {
      const h = cells.map((c) => c.toLowerCase());
      const isQuestions = h.some((c) => /question|conflict/.test(c)) && h.some((c) => /recommendation|answer/.test(c));
      header = isQuestions ? h : null;
      continue;
    }
    if (!header) continue;
    const q = header.findIndex((c) => /question|conflict/.test(c));
    const a = header.findIndex((c) => /recommendation|answer/.test(c));
    units.push({
      source: 'kickoff-question',
      milestone,
      line: i + 1,
      localId: cells[0],
      heading,
      question: cells[q] ?? '',
      answer: cells[a] ?? '',
      resolution,
      rule: 'row of a "#|Question or Conflict|Recommendation or Answer" table in architecture.md',
    });
  }
  return units;
}

/** Lines or headings that carry a dated owner attribution: "(owner rule, YYYY-MM-DD)" or "(owner, YYYY-MM-DD)". */
export function datedOwnerRules(md, file) {
  const units = [];
  md.split('\n').forEach((line, i) => {
    const m = DATED_OWNER.exec(line);
    if (!m) return;
    units.push({ source: 'owner-rule', file, line: i + 1, date: m[1], text: line.trim(), rule: 'line with "(owner[ rule], YYYY-MM-DD)"' });
  });
  return units;
}

/** ROADMAP rows whose scope names an owner request ("Owner-requested", "Owner, <date>", "(owner, <date>)"), and phase intros that open "Owner, <date>:". */
export function roadmapOwnerRows(md) {
  const units = [];
  md.split('\n').forEach((line, i) => {
    const intro = /^Owner, (\d{4}-\d{2}-\d{2})/.exec(line);
    if (intro) {
      units.push({ source: 'roadmap', localId: 'phase-intro', line: i + 1, date: intro[1], scope: line.trim(), rule: 'ROADMAP paragraph opening "Owner, <date>"' });
      return;
    }
    const m = /^\|\s*\*\*(M[\d.]+)\*\*/.exec(line);
    if (!m) return;
    const cells = splitRow(line);
    const scope = cells[3] ?? '';
    if (!/owner-requested|\bowner\b[^|]{0,3}\d{4}-\d{2}-\d{2}|\(owner, \d{4}/i.test(scope) && !/^Owner\b/.test(scope)) return;
    units.push({ source: 'roadmap', localId: m[1], line: i + 1, title: cells[1], scope, rule: 'ROADMAP row whose scope says Owner-requested, Owner <date> or (owner, <date>)' });
  });
  return units;
}

/**
 * A unit's id survives edits elsewhere in its file (RD14): the row's own id where the source has one
 * (`D12`, `m6.K1`, `M4.9`), otherwise a hash of its normalised text, so a reworded rule becomes a new unit.
 */
export function unitId(u) {
  const own = u.source === 'design-table' ? u.localId
    : u.source === 'kickoff-question' ? `${u.milestone}.${u.localId}`
    : u.source === 'roadmap' && u.localId !== 'phase-intro' ? u.localId
    : null;
  if (own) return `owner:${u.source}:${own}`;
  const text = (u.text ?? u.scope ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return `owner:${u.source}:${createHash('sha1').update(`${u.file}\n${text}`).digest('hex').slice(0, 10)}`;
}

/** Units in `previous` that this extraction no longer finds stay, marked retired, so coded labels never lose their unit. */
export function mergeRetired(current, previous) {
  const found = new Set(current.map((u) => u.id));
  const retired = previous.filter((u) => !found.has(u.id)).map((u) => ({ ...u, retired: true }));
  return [...current.map(({ retired: _r, ...u }) => u), ...retired];
}

/** Every owner-level unit, in source order, with ids from `unitId`. */
export function extractOwner(repo) {
  const docs = join(repo, 'docs');
  const read = (p) => readFileSync(p, 'utf8');
  const design = read(join(docs, 'design', 'decisions.md'));
  const groups = [
    designTable(design).map((u) => ({ ...u, file: 'docs/design/decisions.md' })),
    decisionLog(design).map((u) => ({ ...u, file: 'docs/design/decisions.md' })),
    readdirSync(join(docs, 'milestones'))
      .filter((m) => existsSync(join(docs, 'milestones', m, 'architecture.md')))
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .flatMap((m) => kickoffQuestions(read(join(docs, 'milestones', m, 'architecture.md')), m).map((u) => ({ ...u, file: `docs/milestones/${m}/architecture.md` }))),
    [...datedOwnerRules(read(join(repo, 'AGENTS.md')), 'AGENTS.md'), ...datedOwnerRules(read(join(docs, 'README.md')), 'docs/README.md')],
    roadmapOwnerRows(read(join(docs, 'ROADMAP.md'))).map((u) => ({ ...u, file: 'docs/ROADMAP.md' })),
  ];
  return groups.flat().map((u) => ({ id: unitId(u), ...u }));
}

function main() {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const out = join(repo, 'research', 'data', 'owner-decisions.raw.jsonl');
  const previous = existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const units = mergeRetired(extractOwner(repo), previous);
  writeFileSync(out, units.map((u) => JSON.stringify(u)).join('\n') + '\n');
  const bySource = {};
  for (const u of units) if (!u.retired) bySource[u.source] = (bySource[u.source] ?? 0) + 1;
  console.log(JSON.stringify({ total: units.filter((u) => !u.retired).length, retired: units.filter((u) => u.retired).length, bySource }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
