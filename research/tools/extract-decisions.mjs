#!/usr/bin/env node
// Extracts every decision unit from docs/milestones/*/decisions.md into research/data/.
// Deterministic and judgment-free: it records what the text says; coding happens later (docs/research/codebook.md).
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEADER_KEYS = {
  '#': 'localId',
  id: 'localId',
  ref: 'ref',
  type: 'typeRaw',
  decision: 'decision',
  'options considered': 'options',
  options: 'options',
  why: 'why',
  source: 'attributionRaw',
  by: 'attributionRaw',
  'raised by': 'attributionRaw',
};

/** Splits a markdown table row into cells, honouring `\|` escapes and pipes inside code spans. */
export function splitRow(line) {
  const cells = [];
  let cell = '';
  let inCode = false;
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && body[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (ch === '`') {
      inCode = !inCode;
      cell += ch;
    } else if (ch === '|' && !inCode) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

const isTableLine = (line) => line.trim().startsWith('|');
const isSeparator = (line) => /^\s*\|?\s*:?-{3,}/.test(line) && /^[\s|:-]+$/.test(line);
const LIST_ITEM = /^(\d+)\.\s+\*\*(.+?)\*\*\s*(.*)$/;
const BOLD_BULLET = /^-\s+\*\*(.+?)\*\*\s*(.*)$/;

function rowUnit(cells, keys, base) {
  const unit = { ...base };
  keys.forEach((key, k) => {
    if (key) unit[key] = cells[k] ?? '';
  });
  return unit;
}

function continuation(lines, from) {
  const rest = [];
  let j = from;
  for (; j < lines.length && /^\s+\S/.test(lines[j]); j++) rest.push(lines[j].trim());
  return { rest, next: j };
}

/**
 * Parses one decisions.md into decision units. Formats: tables with a "Decision" header column; numbered bold list items
 * (`1. **Title.** text`); bold bullets (`- **Title.** text`); and orphan table rows with no header of their own, which take
 * the file's previous decision-table header and are flagged `table-orphan`.
 */
export function parseDecisions(markdown, milestone) {
  const lines = markdown.split('\n');
  const units = [];
  let section = '';
  let lastKeys = null;
  let bullet = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const heading = /^#{2,6}\s+(.*)$/.exec(line);
    if (heading) {
      section = heading[1].trim();
      bullet = 0;
      continue;
    }
    if (isTableLine(line) && i + 1 < lines.length && isSeparator(lines[i + 1])) {
      const keys = splitRow(line).map((h) => HEADER_KEYS[h.toLowerCase().replace(/\*/g, '').trim()] ?? null);
      let j = i + 2;
      if (keys.includes('decision')) {
        lastKeys = keys;
        for (; j < lines.length && isTableLine(lines[j]); j++) {
          units.push(rowUnit(splitRow(lines[j]), keys, { milestone, section, format: 'table', line: j + 1 }));
        }
      } else {
        while (j < lines.length && isTableLine(lines[j])) j++;
      }
      i = j - 1;
      continue;
    }
    if (isTableLine(line) && lastKeys) {
      units.push(rowUnit(splitRow(line), lastKeys, { milestone, section, format: 'table-orphan', line: i + 1 }));
      continue;
    }
    const bold = BOLD_BULLET.exec(line);
    if (bold) {
      const { rest, next } = continuation(lines, i + 1);
      bullet++;
      units.push({
        milestone,
        section,
        format: 'bullet',
        line: i + 1,
        localId: `b${bullet}`,
        decision: bold[1].trim(),
        why: [bold[2], ...rest].join('\n').trim(),
      });
      i = next - 1;
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      const { rest: more, next: j } = continuation(lines, i + 1);
      const rest = [item[3], ...more];
      units.push({
        milestone,
        section,
        format: 'list',
        line: i + 1,
        localId: item[1],
        decision: item[2].trim(),
        why: rest.join('\n').trim(),
      });
      i = j - 1;
    }
  }
  return units;
}

const milestoneOrder = (id) => Number.parseFloat(id.replace(/^m/, ''));

/** Reads every milestone's decisions.md under docsDir, in milestone order, and assigns stable unit IDs. */
export function extractAll(docsDir) {
  const root = join(docsDir, 'milestones');
  const milestones = readdirSync(root)
    .filter((m) => existsSync(join(root, m, 'decisions.md')))
    .sort((a, b) => milestoneOrder(a) - milestoneOrder(b));
  return milestones.flatMap((m) =>
    parseDecisions(readFileSync(join(root, m, 'decisions.md'), 'utf8'), m).map((u, n) => ({ id: `${m}#${n + 1}`, ...u })),
  );
}

/** Seeded sample without replacement (mulberry32), so the pilot draw is reproducible. */
export function sample(ids, size, seed) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size).sort();
}

export const PILOT_SEED = 20261226;
export const PILOT_SIZE = 30;

function main() {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const units = extractAll(join(repo, 'docs'));
  const out = join(repo, 'research', 'data');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'decisions.raw.jsonl'), units.map((u) => JSON.stringify(u)).join('\n') + '\n');
  const pilot = sample(
    units.map((u) => u.id),
    PILOT_SIZE,
    PILOT_SEED,
  );
  writeFileSync(join(out, 'pilot-sample.json'), JSON.stringify({ seed: PILOT_SEED, size: PILOT_SIZE, ids: pilot }, null, 2) + '\n');
  const byMilestone = {};
  for (const u of units) {
    byMilestone[u.milestone] ??= { units: 0, table: 0, 'table-orphan': 0, list: 0, bullet: 0, attributed: 0 };
    const row = byMilestone[u.milestone];
    row.units++;
    row[u.format]++;
    if (u.attributionRaw) row.attributed++;
  }
  console.log(JSON.stringify({ total: units.length, byMilestone }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
