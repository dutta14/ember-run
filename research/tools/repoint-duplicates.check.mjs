import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSets, pickCanonical } from './repoint-duplicates.mjs';

const norm = (sets) => sets.map((s) => [...s].sort()).sort();

test('buildSets joins chains and mutual pairs into one set', () => {
  const p = new Map([['a', 'b'], ['b', 'a'], ['c', 'b']]);
  assert.deepEqual(norm(buildSets(p, () => false)), [['a', 'b', 'c']]);
});

test('buildSets does not join two units through a multi hub they both cite', () => {
  const p = new Map([['a', 'h'], ['c', 'h']]);
  assert.deepEqual(norm(buildSets(p, (id) => id === 'h')), [['a', 'h'], ['c', 'h']]);
});

test('pickCanonical orders by date, then source, then line, and never picks a retired unit', () => {
  const info = { x: { date: '2026-12-20', source: 'roadmap', line: 1 }, y: { date: '2026-12-20', source: 'design-table', line: 9 },
    z: { date: '2026-12-19', source: 'roadmap', line: 5, retired: true }, w: { date: null, source: 'design-table', line: 1 } };
  assert.equal(pickCanonical(['x', 'y', 'z', 'w'], (id) => info[id]), 'y');
  assert.equal(pickCanonical(['x', 'w'], (id) => info[id]), 'x');
});
