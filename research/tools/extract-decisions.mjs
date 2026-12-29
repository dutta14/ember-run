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
  value: 'value',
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
const normalize = (header) => header.toLowerCase().replace(/\*/g, '').trim();
const isDecisionHeader = (headers) => headers.some((h) => normalize(h) === 'decision');

/**
 * Maps a row onto its header. Unrecognised columns are kept under `extra`, so no cell is ever lost. A row with more cells
 * than its header (an unescaped `|` in the text) can't be mapped safely: it keeps the raw line and is flagged `cellMismatch`.
 */
function rowUnit(cells, headers, base, rawLine) {
  if (cells.length > headers.length) return { ...base, localId: cells[0], cellMismatch: true, raw: rawLine.trim() };
  const unit = { ...base };
  headers.forEach((header, k) => {
    const key = HEADER_KEYS[normalize(header)];
    const value = cells[k] ?? '';
    if (key) unit[key] = value;
    else (unit.extra ??= {})[header] = value;
  });
  return unit;
}

function continuation(lines, from) {
  const rest = [];
  let j = from;
  for (; j < lines.length && /^\s+\S/.test(lines[j]); j++) rest.push(lines[j].trim());
  return { rest, next: j };
}

function nextNonBlank(lines, from) {
  let k = from;
  while (k < lines.length && lines[k].trim() === '') k++;
  return k;
}

/**
 * Parses one decisions.md into decision units. Formats: tables with a "Decision" header column (a blank line may sit
 * between the header and its separator); numbered bold list items (`1. **Title.** text`); bold bullets (`- **Title.** text`);
 * and orphan rows with no header of their own after prose, mapped to the most recent decision header in the file with the
 * same column count and flagged `table-orphan` (or kept raw with `cellMismatch` if no header fits). Separator lines are
 * never units.
 */
export function parseDecisions(markdown, milestone) {
  const lines = markdown.split('\n');
  const units = [];
  const decisionHeaders = [];
  let section = '';
  let bullet = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const heading = /^#{2,6}\s+(.*)$/.exec(line);
    if (heading) {
      section = heading[1].trim();
      bullet = 0;
      continue;
    }
    if (isTableLine(line)) {
      if (isSeparator(line)) continue;
      const cells = splitRow(line);
      const sep = nextNonBlank(lines, i + 1);
      if (sep < lines.length && isSeparator(lines[sep])) {
        let j = sep + 1;
        if (isDecisionHeader(cells)) {
          decisionHeaders.push(cells);
          for (; j < lines.length && isTableLine(lines[j]); j++) {
            if (isSeparator(lines[j])) continue;
            units.push(rowUnit(splitRow(lines[j]), cells, { milestone, section, format: 'table', line: j + 1 }, lines[j]));
          }
        } else {
          while (j < lines.length && isTableLine(lines[j])) j++;
        }
        i = j - 1;
        continue;
      }
      if (isDecisionHeader(cells)) {
        decisionHeaders.push(cells);
        continue;
      }
      if (decisionHeaders.length > 0) {
        const fit = [...decisionHeaders].reverse().find((h) => h.length === cells.length);
        const base = { milestone, section, format: 'table-orphan', line: i + 1 };
        units.push(fit ? rowUnit(cells, fit, base, line) : { ...base, localId: cells[0], cellMismatch: true, raw: line.trim() });
      }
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
  return milestoneDirs(docsDir, 'decisions.md', (a, b) => milestoneOrder(a) - milestoneOrder(b)).flatMap(({ id: m, dir }) =>
    parseDecisions(readFileSync(join(dir, 'decisions.md'), 'utf8'), m).map((u, n) => ({ id: `${m}#${n + 1}`, ...u })),
  );
}

/** Milestone roots under docs/: game milestones first, then studio rows (S0, S1, …; STUDIO_ROADMAP.md). */
const MILESTONE_ROOTS = ['milestones', 'studio-milestones'];

/**
 * Every milestone folder holding `file`, game milestones first (sorted by `order`), then studio rows
 * (sorted numerically). `rel` is the folder's repo-relative path, for unit `file` fields.
 */
export function milestoneDirs(docsDir, file, order = (a, b) => a.localeCompare(b, 'en', { numeric: true })) {
  return MILESTONE_ROOTS.flatMap((r, i) => {
    const root = join(docsDir, r);
    if (!existsSync(root)) return [];
    return readdirSync(root)
      .filter((m) => existsSync(join(root, m, file)))
      .sort(i === 0 ? order : (a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .map((id) => ({ id, dir: join(root, id), rel: `docs/${r}/${id}` }));
  });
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

/** Ids in a frozen pilot sample that no longer resolve to an extracted unit (RD12); empty when the sample still holds. */
export function lostPilotIds(pilot, units) {
  const known = new Set(units.map((u) => u.id));
  return pilot.ids.filter((id) => !known.has(id));
}

export const PILOT_SEED = 20261226;
export const PILOT_SIZE = 30;

function main() {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const units = extractAll(join(repo, 'docs'));
  const out = join(repo, 'research', 'data');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'decisions.raw.jsonl'), units.map((u) => JSON.stringify(u)).join('\n') + '\n');
  // The pilot is drawn once and then frozen (RD12): later milestones grow the pool, and redrawing would silently swap
  // the sample. A kept sample must still resolve to extracted units.
  const pilotPath = join(out, 'pilot-sample.json');
  if (existsSync(pilotPath)) {
    const lost = lostPilotIds(JSON.parse(readFileSync(pilotPath, 'utf8')), units);
    if (lost.length) throw new Error(`pilot-sample.json names units no longer extracted: ${lost.join(', ')}`);
  } else {
    const pilot = sample(
      units.map((u) => u.id),
      PILOT_SIZE,
      PILOT_SEED,
    );
    writeFileSync(pilotPath, JSON.stringify({ seed: PILOT_SEED, size: PILOT_SIZE, ids: pilot }, null, 2) + '\n');
  }
  const byMilestone = {};
  for (const u of units) {
    byMilestone[u.milestone] ??= { units: 0, table: 0, 'table-orphan': 0, list: 0, bullet: 0, attributed: 0, cellMismatch: 0 };
    const row = byMilestone[u.milestone];
    row.units++;
    row[u.format]++;
    if (u.attributionRaw) row.attributed++;
    if (u.cellMismatch) row.cellMismatch++;
  }
  console.log(JSON.stringify({ total: units.length, byMilestone }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
