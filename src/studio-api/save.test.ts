/**
 * The save check (S1 architecture §6.4): a round trip on a temporary copy of `src/config/`. A save changes exactly
 * the literal of each key it was given, in the file `locate` names, and nothing else anywhere; a conflict, a dry run
 * or a refused key writes nothing.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatLiteral, previewSave, save } from './save.node';
import { ANIMALS, tunables, valueOf } from './registry';
import { locate } from '../config/registry';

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

/** A copy inside the repo (git-ignored `coverage/`), where the test runner will load modules from. */
function inRepo(): void {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(REPO, 'coverage'), { recursive: true });
  root = mkdtempSync(join(REPO, 'coverage', 'studio-save-'));
  cpSync(join(REPO, 'src/config'), join(root, 'src/config'), { recursive: true });
}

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

  it('refuses a key listed twice, so two edits never overlap one literal', () => {
    const before = snapshot(root);
    const r = save(
      {
        changes: [
          { key: FOOT, from: valueOf(FOOT), to: 0.6 },
          { key: FOOT, from: valueOf(FOOT), to: 0.65 },
        ],
      },
      { root },
    );
    expect(r).toMatchObject({ ok: false, written: false, refused: [{ key: FOOT, reason: 'listed twice' }] });
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('refuses a colour outside 0x000000 to 0xFFFFFF and a fraction for a colour or a whole number', () => {
    const r = previewSave(
      {
        changes: [
          { key: BACK, from: valueOf(BACK), to: -1 },
          { key: 'rabbitColors.rim', from: valueOf('rabbitColors.rim'), to: 0x1000000 },
          { key: 'rabbitColors.nose', from: valueOf('rabbitColors.nose'), to: 291.5 },
          { key: 'foxAnim.update.n2', from: valueOf('foxAnim.update.n2'), to: 3.1 },
        ],
      },
      { root },
    );
    expect(r.ok).toBe(false);
    expect(r.refused.map((x) => x.reason)).toEqual(['not a colour', 'not a colour', 'not a whole number', 'not a whole number']);
  });

  it('refuses a value that is not a finite number', () => {
    for (const to of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(previewSave({ changes: [{ key: FOOT, from: valueOf(FOOT), to }] }, { root }).refused).toEqual([{ key: FOOT, reason: 'not a number' }]);
    }
  });

  it('writes nothing for a value equal to what is on disk', () => {
    const before = snapshot(root);
    const r = save({ changes: [{ key: WARM, from: valueOf(WARM), to: valueOf(WARM) }] }, { root });
    expect(r).toMatchObject({ ok: true, files: [] });
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('writes a negative literal in place, keeping the sign in the literal', () => {
    const KEY = 'rabbitPose.ears.splayFar';
    save({ changes: [{ key: KEY, from: valueOf(KEY), to: -0.2 }] }, { root });
    expect(readFileSync(join(root, 'src/config/look/actors/rabbit.ts'), 'utf8')).toContain('splayFar: -0.2,');
    save({ changes: [{ key: KEY, from: -0.2, to: 0.05 }] }, { root });
    expect(readFileSync(join(root, 'src/config/look/actors/rabbit.ts'), 'utf8')).toContain('splayFar: 0.05,');
  });

  it('changes only the right one of two equal literals on one line', () => {
    const KEY = 'actorArt.LOOK.liftBy.deer';
    const line = (): string => readFileSync(join(root, 'src/config/look/actors/shared.ts'), 'utf8').split('\n')[42] ?? '';
    const before = line();
    expect(before).toContain('rabbit: 0.28, deer: 0.28,');
    const r = save({ changes: [{ key: KEY, from: valueOf(KEY), to: 0.285 }] }, { root });
    expect(r.written).toBe(true);
    expect(line()).toBe(before.replace('deer: 0.28,', 'deer: 0.285,'));
  });

  it('reports only the changed key as a conflict and writes none of the others', () => {
    save({ changes: [{ key: WARM, from: valueOf(WARM), to: 2.5 }] }, { root });
    const before = snapshot(root);
    const r = save(
      {
        changes: [
          { key: FOOT, from: valueOf(FOOT), to: 0.5 },
          { key: WARM, from: valueOf(WARM), to: 2.1 },
          { key: BACK, from: valueOf(BACK), to: 0x222222 },
        ],
      },
      { root },
    );
    expect(r.conflicts).toEqual([{ key: WARM, expected: valueOf(WARM), found: 2.5 }]);
    expect(r.written).toBe(false);
    expect(diff(before, snapshot(root))).toEqual([]);
  });

  it('writes every editable value the studio shows, and the saved files read back the new values', async () => {
    inRepo();
    const shown = new Map<string, { kind: string; value: number; tunable: boolean }>();
    for (const a of ANIMALS) for (const t of tunables(a)) shown.set(t.key, t);
    const editable = [...shown].filter(([, t]) => t.tunable);
    const next = (t: { kind: string; value: number }): number => (t.kind === 'color' ? (t.value + 1) % 0x1000000 : t.kind === 'int' ? t.value + 1 : t.value + 0.125);
    const r = save({ changes: editable.map(([key, t]) => ({ key, from: t.value, to: next(t) })) }, { root });
    expect(r).toMatchObject({ ok: true, written: true, refused: [], conflicts: [] });
    const mods = new Map<string, Record<string, unknown>>();
    for (const [key, t] of editable) {
      const at = locate(key);
      if (!mods.has(at.module)) mods.set(at.module, (await import(/* @vite-ignore */ join(root, 'src/config', `${at.module}.ts`))) as Record<string, unknown>);
      const table = mods.get(at.module)?.[at.table];
      const got = at.path === '' ? table : at.path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], table);
      expect(got, key).toBeCloseTo(next(t), 9);
    }
  });

  it("the game's own code reads a saved value from the file", async () => {
    // The whole game source in a temporary copy, so its imports of the saved config resolve to the copy.
    inRepo();
    rmSync(join(root, 'src'), { recursive: true });
    cpSync(join(REPO, 'src'), join(root, 'src'), { recursive: true, filter: (p) => !p.endsWith('.test.ts') });
    save(
      {
        changes: [
          { key: 'palette.FIXED.fox', from: valueOf('palette.FIXED.fox'), to: 0x123456 },
          { key: 'followerMotion.rabbit.scale', from: valueOf('followerMotion.rabbit.scale'), to: 1.25 },
        ],
      },
      { root },
    );
    const motion = (await import(/* @vite-ignore */ join(root, 'src/render/three/species/motion.ts'))) as typeof import('../render/three/species/motion');
    expect(motion.FOX_LOOK.coat).toBe(0x123456);
    expect(motion.FOLLOWER_MOTION.rabbit.scale).toBe(1.25);
  });

  it("round-trips a parent owl value: the game's swoop code reads the saved size, and the saved file previews no conflict", async () => {
    inRepo();
    rmSync(join(root, 'src'), { recursive: true });
    cpSync(join(REPO, 'src'), join(root, 'src'), { recursive: true, filter: (p) => !p.endsWith('.test.ts') });
    const KEY = 'followerMotion.parentOwl.scaleBy';
    expect(tunables('parentOwl').map((t) => t.key)).toContain(KEY);
    const r = save({ changes: [{ key: KEY, from: valueOf(KEY), to: 3 }] }, { root });
    expect(r).toMatchObject({ ok: true, written: true, conflicts: [] });
    const motion = (await import(/* @vite-ignore */ join(root, 'src/render/three/species/motion.ts'))) as typeof import('../render/three/species/motion');
    const divisor = valueOf('followerMotion.parentOwl.scaleDivisor');
    expect(motion.FOLLOWER_MOTION['parent-owl'].scale).toBeCloseTo(3 / divisor, 9);
    expect(motion.FOLLOWER_MOTION['parent-owl'].scale).not.toBeCloseTo(valueOf(KEY) / divisor, 3);
    expect(previewSave({ changes: [{ key: KEY, from: 3, to: valueOf(KEY) }] }, { root }).conflicts).toEqual([]);
  });
});
