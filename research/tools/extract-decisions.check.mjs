// Run with: node --test 'research/tools/*.check.mjs'
// Named *.check.mjs so the game's Vitest suite (which collects *.test.*) never picks it up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitRow, parseDecisions, extractAll, sample, lostPilotIds } from './extract-decisions.mjs';

test('splitRow keeps escaped pipes and pipes inside code spans in one cell', () => {
  assert.deepEqual(splitRow('| 1 | use `a | b` here | x \\| y |'), ['1', 'use `a | b` here', 'x | y']);
});

test('parseDecisions maps table columns by header name, whatever the column order', () => {
  const md = [
    '## Track A',
    '| # | Decision | Why | By |',
    '|---|---|---|---|',
    '| 1 | Do X | Because | Owner |',
    '| 2 | Do Y | Since | Engineer |',
  ].join('\n');
  const units = parseDecisions(md, 'm9');
  assert.equal(units.length, 2);
  assert.deepEqual(
    { ...units[0] },
    { milestone: 'm9', section: 'Track A', format: 'table', line: 4, localId: '1', decision: 'Do X', why: 'Because', attributionRaw: 'Owner' },
  );
});

test('parseDecisions reads options, type and "Raised by" columns', () => {
  const md = ['| # | Type | Decision | Options considered | Why | Raised by |', '| --- | --- | --- | --- | --- | --- |', '| 3 | Product | Z | A; B | W | PM |'].join(
    '\n',
  );
  const [unit] = parseDecisions(md, 'm1');
  assert.equal(unit.typeRaw, 'Product');
  assert.equal(unit.options, 'A; B');
  assert.equal(unit.attributionRaw, 'PM');
});

test('parseDecisions ignores tables without a Decision column', () => {
  const md = ['| Metric | Before | After |', '|---|---|---|', '| lines | 1 | 2 |'].join('\n');
  assert.deepEqual(parseDecisions(md, 'm8'), []);
});

test('parseDecisions reads numbered bold list items with their indented sub-bullets', () => {
  const md = ['## Engineer B: world detail', '', '1. **Props are one draw.** One mesh.', '   - Placement is pure.', '2. **Ground detail lives in the shader.** No geometry.', '', 'Not part of it.'].join(
    '\n',
  );
  const units = parseDecisions(md, 'm3.7');
  assert.equal(units.length, 2);
  assert.equal(units[0].decision, 'Props are one draw.');
  assert.equal(units[0].why, 'One mesh.\n- Placement is pure.');
  assert.equal(units[0].section, 'Engineer B: world detail');
  assert.equal(units[1].localId, '2');
});

test('sample is reproducible for a seed and differs across seeds', () => {
  const ids = Array.from({ length: 100 }, (_, i) => `m${i}`);
  assert.deepEqual(sample(ids, 10, 7), sample(ids, 10, 7));
  assert.notDeepEqual(sample(ids, 10, 7), sample(ids, 10, 8));
  assert.equal(new Set(sample(ids, 10, 7)).size, 10);
});

test('extractAll finds decisions in every milestone that has a decisions.md, in milestone order', () => {
  const docs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
  const units = extractAll(docs);
  const milestones = [...new Set(units.map((u) => u.milestone))];
  assert.ok(milestones.indexOf('m4.9') < milestones.indexOf('m4.92') || !milestones.includes('m4.92'));
  assert.ok(milestones.indexOf('m3.7') < milestones.indexOf('m4'));
  for (const m of ['m1', 'm3.7', 'm4', 'm4.9', 'm8']) assert.ok(units.some((u) => u.milestone === m), `no units for ${m}`);
  assert.equal(new Set(units.map((u) => u.id)).size, units.length);
});

test('parseDecisions maps an ID column and keeps a Ref column separate from attribution', () => {
  const md = ['| ID | Decision | Why | Ref |', '|---|---|---|---|', '| U-1 | Do X | Because | spec §2 |'].join('\n');
  const [unit] = parseDecisions(md, 'm4.5');
  assert.equal(unit.localId, 'U-1');
  assert.equal(unit.ref, 'spec §2');
  assert.equal(unit.attributionRaw, undefined);
});

test('parseDecisions keeps a headerless row after prose, using the previous decision header, flagged as orphan', () => {
  const md = ['| # | Decision | Why |', '|---|---|---|', '| W-1 | A | B |', '', 'A note.', '| U-13 | C | D |'].join('\n');
  const units = parseDecisions(md, 'm4.5');
  assert.equal(units.length, 2);
  assert.equal(units[1].format, 'table-orphan');
  assert.equal(units[1].localId, 'U-13');
  assert.equal(units[1].decision, 'C');
});

test('parseDecisions does not treat metric-table rows after a decision table as orphans', () => {
  const md = ['| # | Decision | Why |', '|---|---|---|', '| 1 | A | B |', '', '| Metric | Before |', '|---|---|', '| fps | 60 |'].join('\n');
  assert.equal(parseDecisions(md, 'm4.9').length, 1);
});

test('parseDecisions reads bold bullets, numbered per section, and ignores plain bullets', () => {
  const md = ['## Motion (Track P)', '- **Fox stride.** Cadence from speed.', '  - detail', '- Verified with captures.', '## Fire', '- **Plume.** Wind history.'].join('\n');
  const units = parseDecisions(md, 'm4.9');
  assert.deepEqual(
    units.map((u) => [u.section, u.localId, u.decision, u.why]),
    [
      ['Motion (Track P)', 'b1', 'Fox stride.', 'Cadence from speed.\n- detail'],
      ['Fire', 'b1', 'Plume.', 'Wind history.'],
    ],
  );
});

test('parseDecisions keeps a Value column, and any unrecognised column under extra', () => {
  const md = ['| # | Decision | Value | Why | Owner note |', '|---|---|---|---|---|', '| M-2 | Accel | 95% in 0.71 s | Feel | ok |'].join('\n');
  const [unit] = parseDecisions(md, 'm4.9');
  assert.equal(unit.value, '95% in 0.71 s');
  assert.deepEqual(unit.extra, { 'Owner note': 'ok' });
});

test('an orphan row takes the most recent decision header with the same column count (the m4.5 U-13 case)', () => {
  const md = [
    '| # | Decision | Options considered | Why | Raised by |',
    '|---|---|---|---|---|',
    '| U-1 | A | B | C | QA |',
    '| # | Decision | Why | Raised by |',
    '|---|---|---|---|',
    '| W-1 | D | E | Art |',
    '',
    'Prose.',
    '| U-13 | Fix focus | Remove hiding | One CTA | Tracks A/W/T |',
  ].join('\n');
  const orphan = parseDecisions(md, 'm4.5').at(-1);
  assert.equal(orphan.format, 'table-orphan');
  assert.equal(orphan.options, 'Remove hiding');
  assert.equal(orphan.why, 'One CTA');
  assert.equal(orphan.attributionRaw, 'Tracks A/W/T');
});

test('a row with more cells than its header keeps its raw line and is flagged, not mapped by position (the m3 #7 case)', () => {
  const md = ['| # | Decision | Why |', '|---|---|---|', '| 7 | Apex hang (|vy| < 1.5) | Feel |'].join('\n');
  const [unit] = parseDecisions(md, 'm3');
  assert.equal(unit.cellMismatch, true);
  assert.equal(unit.raw, '| 7 | Apex hang (|vy| < 1.5) | Feel |');
  assert.equal(unit.decision, undefined);
});

test('a header separated from its separator by a blank line is still a header, and separators are never units', () => {
  const md = [
    '| # | Decision | Why |',
    '|---|---|---|',
    '| 1 | A | B |',
    '',
    '| ID | Decision | Options considered | Why | Ref |',
    '',
    '|---|---|---|---|---|',
    '| X-1 | C | D | E | F |',
  ].join('\n');
  const units = parseDecisions(md, 'm9');
  assert.equal(units.length, 2);
  assert.deepEqual([units[1].localId, units[1].options, units[1].why, units[1].ref], ['X-1', 'D', 'E', 'F']);
});

test('a frozen pilot sample survives a grown pool and names any unit that stops resolving (RD12)', () => {
  const pilot = { ids: ['m1#1', 'm8#2'] };
  assert.deepEqual(lostPilotIds(pilot, [{ id: 'm1#1' }, { id: 'm8#2' }, { id: 'm9.6#1' }]), []);
  assert.deepEqual(lostPilotIds(pilot, [{ id: 'm1#1' }]), ['m8#2']);
});

test('the committed pilot sample still resolves against the current extraction', async () => {
  const { readFileSync } = await import('node:fs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const pilot = JSON.parse(readFileSync(join(root, 'research', 'data', 'pilot-sample.json'), 'utf8'));
  assert.equal(pilot.ids.length, 30);
  assert.deepEqual(lostPilotIds(pilot, extractAll(join(root, 'docs'))), []);
});
