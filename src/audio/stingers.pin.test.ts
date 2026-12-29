import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { FeelCue } from '../game/feel';
import { stingersFor, type Stinger } from './scene';

/**
 * M9.97 QA: every feel cue's stingers (sound, params, pan x, delay) over a spread of payloads, pinned from the untouched
 * code at `8f6f038`. The seeded audio-parity run reaches only the branches its run produces (a multi-rabbit escape's
 * staggered plops, for one, it never does). Never edit the hash.
 */
const SURFACES = ['grass', 'ash', 'water'] as const;
const SPECIES = ['rabbit', 'deer', 'owlet'] as const;
const B = [false, true] as const;

const cues = (): FeelCue[] => {
  const c: FeelCue[] = [{ type: 'dash' }, { type: 'dashDenied' }, { type: 'closeCall' }, { type: 'objective' }, { type: 'runOver' }];
  for (const surface of SURFACES) {
    c.push({ type: 'jump', surface });
    for (const tier of ['soft', 'medium', 'hard'] as const)
      for (const slopeBoost of B) for (const i of [0, 0.4, 1]) c.push({ type: 'land', impact: 3 + 9 * i, i, tier, surface, slope: i - 0.5, slopeBoost });
  }
  for (const source of ['fire', 'drift'] as const) c.push({ type: 'emberPicked', source });
  for (const reason of ['water', 'timeout', 'caught', 'other']) c.push({ type: 'emberOut', reason });
  for (const reason of ['noEmber', 'nothingToBurn'] as const) c.push({ type: 'emberDenied', reason });
  for (const x of [80, 100, 140]) {
    c.push({ type: 'emberDropped', x }, { type: 'followerScattered', id: 2, x }, { type: 'parentSwoop', x }, { type: 'refugeFailed', refugeId: 1, x }, { type: 'meadowQualified', refugeId: 1, x });
    c.push({ type: 'spotFire', toX: x }, { type: 'firebreak', x0: x, x1: x + 12 });
    for (const species of SPECIES) c.push({ type: 'followerJoined', id: 1, index: 0, x, species }, { type: 'followerJoined', id: 4, index: 3, x, species }, { type: 'animalCall', id: 1, x, species });
    for (const n of [0, 1, 2, 3, 5]) c.push({ type: 'sheltered', refugeId: 1, n, x });
    for (const p of B) {
      c.push({ type: 'refugeBanked', refugeId: 1, protected: p, x });
      for (const n of [0, 1, 2, 3, 5]) c.push({ type: 'rabbitsEscaping', refugeId: 1, n, protected: p, x });
    }
    for (const kind of ['stream', 'rock', 'meadow'] as const) c.push({ type: 'refugeEntered', refugeId: 1, kind, x });
    for (const firebreak of B) for (const first of B) for (const saved of B) c.push({ type: 'fireStopped', x0: x, x1: x + 8, firebreak, first, saved });
    for (const first of B) c.push({ type: 'sparksJumped', fromX: x, toX: x + 20, first });
  }
  for (const species of SPECIES) for (const cap of ['line', 'species'] as const) c.push({ type: 'lineFull', species, cap });
  for (const toX of [58, 142, 160]) c.push({ type: 'spotFire', toX });
  for (const strength of [0, 0.3, 0.7, 1]) c.push({ type: 'nearMiss', strength });
  return c;
};

describe('stinger pins (M9.97 QA, from 8f6f038)', () => {
  it('keeps every cue\'s stingers', () => {
    const out: Stinger[] = [];
    const counts = cues().map((c) => stingersFor(c, 100, out));
    const text = JSON.stringify({ counts, out }, (_k, v: unknown) => (Object.is(v, -0) ? '-0' : v));
    expect(out.length).toBeGreaterThan(100);
    expect(createHash('sha256').update(text).digest('hex').slice(0, 16)).toMatchInlineSnapshot(`"4f72489c0ff26dc3"`);
  });
});
