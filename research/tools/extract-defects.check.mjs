import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ledgerRows, extractDefects } from './extract-defects.mjs';

const HEAD = '| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |\n| --- | --- | --- | --- | --- | --- | --- | --- |';

test('ledgerRows reads only tables with the exact R2 header, and stops at the table end', () => {
  const md = ['| # | Decision |', '| 1 | not a defect |', '', HEAD, '| 1 | M9 | qa | QA | Minor | tests | review | `abc` |', '', '| 2 | M9 | qa | QA | Minor | tests | review | `def` |'].join('\n');
  const rows = ledgerRows(md);
  assert.deepEqual(rows.map((r) => [r.localId, r.finder, r.fixCommit]), [['1', 'qa', '`abc`']]);
});

test('ledgerRows flags a reused row number instead of dropping either row', () => {
  const md = [HEAD, '| 1 | M9.5 | qa | QA | Minor | tests | review | `a` |', '| 2 | M9.5 | ci | CI | Minor | tests | ci | `b` |', '| 2 | M9 | qa | QA | Minor | tests | review | open |'].join('\n');
  const rows = ledgerRows(md);
  assert.deepEqual(rows.map((r) => Boolean(r.localIdReused)), [false, true, true]);
});

test('ledgerRows reads the M9.8 layout with a Description column', () => {
  const md = ['| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |', '| 1 | M9.8 | qa | QA | Minor | tests | review | The overlay hid the HUD | `abc` |'].join('\n');
  const [r] = ledgerRows(md);
  assert.deepEqual([r.description, r.fixCommit, Boolean(r.cellMismatch)], ['The overlay hid the HUD', '`abc`', false]);
});

test('the repo extraction finds the M9-M9.6 ledgers with unique ids', () => {
  const units = extractDefects(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const by = (m) => units.filter((u) => u.milestone === m).length;
  assert.deepEqual([by('m9'), by('m9.5'), by('m9.6')], [16, 3, 6]);
  assert.equal(new Set(units.map((u) => u.id)).size, units.length);
});
