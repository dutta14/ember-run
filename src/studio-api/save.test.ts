/**
 * The save check (S1 architecture §6.4): a round trip on a temporary copy of `src/config/`. A save changes exactly
 * the literal of each key it was given, in the file `locate` names, and nothing else anywhere; a conflict, a dry run
 * or a refused key writes nothing.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatLiteral, previewSave, save } from './save.node';
import { valueOf } from './registry';

const REPO = join(__dirname, '../..');
let root = '';

function snapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string): void => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.set(relative(root, p), readFileSync(p, 'utf8'));
    }
  };
  walk(dir);
  return out;
}

/** Every file that differs between two snapshots. */
function diff(a: Map<string, string>, b: Map<string, string>): string[] {
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'studio-save-'));
  cpSync(join(REPO, 'src/config'), join(root, 'src/config'), { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const FOOT = 'foxSkeleton.FOX_FOOTFALL.1';
const BACK = 'rabbitColors.back';
const WARM = 'actorArt.LOOK.warm.pow.1';

describe('save', () => {
  it('rewrites only the literals it was given, in place, and nothing else in any file', () => {
    const before = snapshot(root);
    const r = save(
      {
        changes: [
          { key: FOOT, from: valueOf(FOOT), to: 0.575 },
          { key: BACK, from: valueOf(BACK), to: 0x123abc },
          { key: WARM, from: valueOf(WARM), to: 2.25 },
        ],
      },
      { root },
    );
    expect(r).toMatchObject({ ok: true, written: true, conflicts: [], refused: [] });
    const after = snapshot(root);
    expect(diff(before, after)).toEqual(['src/config/look/actors/fox.ts', 'src/config/look/actors/rabbit.ts', 'src/config/look/actors/shared.ts']);
    const fox = after.get('src/config/look/actors/fox.ts') ?? '';
    expect(fox).toBe((before.get('src/config/look/actors/fox.ts') ?? '').replace('FOX_FOOTFALL: [0.45, 0.55, 0, 0.1]', 'FOX_FOOTFALL: [0.45, 0.575, 0, 0.1]'));
    expect(after.get('src/config/look/actors/rabbit.ts')).toBe((before.get('src/config/look/actors/rabbit.ts') ?? '').replace('back: 0x8a725a', 'back: 0x123abc'));
    expect(after.get('src/config/look/actors/shared.ts')).toBe((before.get('src/config/look/actors/shared.ts') ?? '').replace('pow: [2.4, 2.0, 1.8]', 'pow: [2.4, 2.25, 1.8]'));
  });

  it('reads back the written values (round trip)', () => {
    save({ changes: [{ key: FOOT, from: valueOf(FOOT), to: 0.6 }] }, { root });
    const again = previewSave({ changes: [{ key: FOOT, from: 0.6, to: valueOf(FOOT) }] }, { root });
    expect(again.conflicts).toEqual([]);
    expect(again.files[0]?.lines[0]?.before).toContain('FOX_FOOTFALL: [0.45, 0.6, 0, 0.1]');
  });

  it('previews the change line by line and writes nothing', () => {
    const before = snapshot(root);
    const p = previewSave({ changes: [{ key: FOOT, from: valueOf(FOOT), to: 0.5 }] }, { root });
    expect(p.ok).toBe(true);
    expect(p.files).toEqual([{ path: 'src/config/look/actors/fox.ts', lines: [expect.objectContaining({ key: FOOT, before: expect.stringContaining('[0.45, 0.55, 0, 0.1]'), after: expect.stringContaining('[0.45, 0.5, 0, 0.1]') })] }]);
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('writes nothing on a dry run', () => {
    const before = snapshot(root);
    const r = save({ changes: [{ key: FOOT, from: valueOf(FOOT), to: 0.5 }] }, { root, dryRun: true });
    expect(r).toMatchObject({ ok: true, written: false });
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('reports a conflict when the file changed under the studio, and writes nothing at all', () => {
    save({ changes: [{ key: FOOT, from: valueOf(FOOT), to: 0.6 }] }, { root });
    const before = snapshot(root);
    const r = save(
      {
        changes: [
          { key: BACK, from: valueOf(BACK), to: 0x111111 },
          { key: FOOT, from: valueOf(FOOT), to: 0.5 },
        ],
      },
      { root },
    );
    expect(r).toMatchObject({ ok: false, written: false, conflicts: [{ key: FOOT, expected: valueOf(FOOT), found: 0.6 }] });
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('refuses read-only, unknown and non-Characters keys', () => {
    const r = previewSave(
      {
        changes: [
          { key: 'actorArt.MOTION.fox.nod', from: 0, to: 1 },
          { key: 'nope.nothing', from: 0, to: 1 },
          { key: 'actorStage.FOX_Y', from: 0, to: 1 },
        ],
      },
      { root },
    );
    expect(r.ok).toBe(false);
    expect(r.refused.map((x) => x.key)).toEqual(['actorArt.MOTION.fox.nod', 'nope.nothing', 'actorStage.FOX_Y']);
  });

  it('formats colours as six hex digits and numbers in their shortest exact decimal', () => {
    expect(formatLiteral(0xabc, '0x000000', true)).toBe('0x000abc');
    expect(formatLiteral(0xabcdef, '0xFFFFFF', true)).toBe('0xABCDEF');
    expect(formatLiteral(0.1 + 0.2, '0.3', false)).toBe('0.30000000000000004');
    expect(formatLiteral(-1.5, '-1', false)).toBe('-1.5');
    expect(formatLiteral(1e-7, '0', false)).toBe('0.0000001');
  });
});
