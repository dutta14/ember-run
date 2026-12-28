import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawA6, allocate } from './draw-a6-pilot.mjs';

const ms = Array.from({ length: 40 }, (_, i) => `m${i}#1`);
const own = Array.from({ length: 40 }, (_, i) => ({ id: `owner:${i % 4 ? 'a' : 'b'}:${i}`, source: i % 4 ? 'a' : 'b' }));

test('drawA6 takes 15 from each pool, never an excluded id, and is repeatable for a seed', () => {
  const a = drawA6(ms, own, ms.slice(0, 20), 7);
  assert.equal(a.length, 30);
  assert.equal(a.filter((id) => id.startsWith('owner:')).length, 15);
  assert.ok(a.every((id) => !ms.slice(0, 20).includes(id)));
  assert.deepEqual(a, drawA6(ms, own, ms.slice(0, 20), 7));
});

test('allocate splits by size by the largest shortfall and gives every stratum at least one', () => {
  assert.deepEqual(allocate({ 'design-table': 12, 'decision-log': 52, 'kickoff-question': 63, 'owner-rule': 17, roadmap: 10 }, 15), {
    'decision-log': 5, 'design-table': 1, 'kickoff-question': 6, 'owner-rule': 2, roadmap: 1,
  });
  assert.deepEqual(allocate({ big: 99, tiny: 1 }, 5), { big: 4, tiny: 1 });
});

test('drawA6 stratifies the owner pool by source', () => {
  const owner = drawA6(ms, own, [], 3).filter((id) => id.startsWith('owner:'));
  assert.deepEqual([owner.filter((id) => id.startsWith('owner:a')).length, owner.filter((id) => id.startsWith('owner:b')).length], [11, 4]);
});
