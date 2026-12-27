import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { designTable, decisionLog, kickoffQuestions, datedOwnerRules, roadmapOwnerRows, extractOwner, unitId, mergeRetired } from './extract-owner-decisions.mjs';

test('designTable takes every D<n> row with its question and decision', () => {
  const u = designTable('| ID | Question | Recommendation |\n| --- | --- | --- |\n| D12 | People? | **Decided (owner):** traces only |');
  assert.deepEqual([u.length, u[0].localId, u[0].question], [1, 'D12', 'People?']);
});

test('decisionLog keeps only bullets whose lead names the owner, dated by their parent bullet', () => {
  const md = ['## 8. Decision log', '- **2026-12-19:**', '  - M1 built.', '  - **Owner** asked for music.', '- **2026-12-26 (research lane), owner:** a lane.', '## 9. Next'].join('\n');
  const u = decisionLog(md);
  assert.deepEqual(u.map((x) => x.date), ['2026-12-19', '2026-12-26']);
});

test('kickoffQuestions reads question and conflict tables with their resolution note, and skips decision tables', () => {
  const md = [
    '## 8. Open questions for the owner',
    '> **Resolved 2026-12-25** by the owner: all as recommended.',
    '',
    '| # | Question | Recommendation |',
    '| --- | --- | --- |',
    '| Q1 | Move the clock? | **Yes** |',
    '## Architect decisions (resolve the open questions)',
    '| # | Decision | Why |',
    '|---|---|---|',
    '| A1 | Something | Because |',
  ].join('\n');
  const u = kickoffQuestions(md, 'm6');
  assert.equal(u.length, 1);
  assert.deepEqual([u[0].localId, u[0].answer, /Resolved/.test(u[0].resolution)], ['Q1', '**Yes**', true]);
});

test('datedOwnerRules matches "(owner rule, date)" and "(owner, date)" only', () => {
  const u = datedOwnerRules('## E2E (owner rule, 2026-12-20)\nA rule (owner, 2026-12-26).\nOwner said so.', 'AGENTS.md');
  assert.deepEqual(u.map((x) => x.date), ['2026-12-20', '2026-12-26']);
});

test('roadmapOwnerRows takes owner-requested rows and "Owner, <date>" phase intros, not other rows', () => {
  const md = ['Owner, 2026-12-23: polish first.', '| **M4.9** ✅ | Ember feel | Game | Owner-requested before M17. Pickup | Test |', '| **M5** | Diagnostics | Game | Typed snapshot | Test |'].join('\n');
  assert.deepEqual(roadmapOwnerRows(md).map((x) => x.localId), ['phase-intro', 'M4.9']);
});

test('the repo extraction finds every source and gives unique ids', () => {
  const units = extractOwner(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const sources = new Set(units.map((u) => u.source));
  assert.deepEqual([...sources].sort(), ['decision-log', 'design-table', 'kickoff-question', 'owner-rule', 'roadmap']);
  assert.equal(new Set(units.map((u) => u.id)).size, units.length);
});

test('unitId keeps row ids where the source has them and hashes free text, so edits elsewhere never renumber', () => {
  const rule = { source: 'owner-rule', file: 'AGENTS.md', line: 21, text: 'A rule (owner, 2026-12-26).' };
  assert.equal(unitId({ source: 'kickoff-question', milestone: 'm6', localId: 'K1' }), 'owner:kickoff-question:m6.K1');
  assert.equal(unitId(rule), unitId({ ...rule, line: 99, text: '  A  rule (owner, 2026-12-26). ' }));
  assert.notEqual(unitId(rule), unitId({ ...rule, text: 'A reworded rule (owner, 2026-12-26).' }));
});

test('mergeRetired keeps units a re-extraction no longer finds, marked retired, and revives ones found again', () => {
  const merged = mergeRetired([{ id: 'a' }, { id: 'b', retired: true }], [{ id: 'b', retired: true }, { id: 'c' }]);
  assert.deepEqual(merged, [{ id: 'a' }, { id: 'b' }, { id: 'c', retired: true }]);
});
