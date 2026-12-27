import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agreement, compare } from './agreement.mjs';

test('agreement gives kappa 1 for identical labels and 0 when agreement is at chance', () => {
  assert.equal(agreement(['a', 'b', 'a', 'b'], ['a', 'b', 'a', 'b'], 2).kappa, 1);
  assert.equal(agreement(['a', 'a', 'b', 'b'], ['a', 'b', 'a', 'b'], 2).kappa, 0);
});

test('a dominant category keeps raw agreement high while kappa falls; PABAK shows the prevalence effect', () => {
  const a = [...Array(28).fill('agent'), 'owner', 'agent'];
  const b = [...Array(28).fill('agent'), 'owner', 'unknown'];
  const r = agreement(a, b, 4);
  assert.ok(r.po > 0.95 && r.kappa < r.pabak);
});

test('compare reports abstentions and their exclusion per dimension', () => {
  const rec = (id, origin) => ({ id, origin, trigger: 'build', kind: 'design', authority: 'agent', multi: 'no', supersedes: 'no' });
  const r = compare([rec('x', 'engineer'), rec('y', 'architect')], [rec('x', 'engineer'), rec('y', 'abstain')]);
  assert.equal(r.origin.abstained, 1);
  assert.equal(r.origin.excludingAbstain.kappa, 1);
});

test('compare scores only the dimensions both files carry, so Part B and v1.3 level files work unchanged', () => {
  const b = (id, severity) => ({ id, found_by: 'qa', area: 'tests', severity, escaped: 'unit', fixed: 'same-milestone' });
  const r = compare([b('x', 'minor'), b('y', 'major')], [b('x', 'minor'), b('y', 'minor')]);
  assert.deepEqual(Object.keys(r), ['found_by', 'area', 'severity', 'escaped', 'fixed']);
  assert.equal(r.severity.po, 0.5);
});
