import type { ContentDrawn, ContentFacts, SkinnedCopy } from '../render/diagnostics';
import type { Renderer as PixiRenderer } from '../render/pixi/Renderer';
import type { EmberDebugHook } from './debugHook';

/**
 * M5 guard: tests and the migrated dev scripts read the renderer only through the typed hook
 * (`__ember.diagnostics()` and friends), never its private fields, three.js objects or a cast-away type.
 */
const SOURCES = {
  ...import.meta.glob<string>('../../e2e/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../scripts/{m496-shots,m495-shots,m45-actor-shots,m495-perf,asset-shots}.mjs', { query: '?raw', import: 'default', eager: true }),
};

const BANNED: readonly [RegExp, string][] = [
  [/\.renderer\b/, 'reads the renderer directly; use __ember.diagnostics()'],
  [/from 'three'/, 'imports three.js; diagnostics are plain JSON'],
  [/__ember[!?]?\.\w+\s+as\s/, 'casts a hook member; the hook is fully typed'],
];

/** Every banned line in `files`, as "file:line: why". */
export function violations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    src.split('\n').forEach((line, i) => {
      for (const [re, why] of BANNED) if (re.test(line)) out.push(`${file.replace(/^(\.\.\/)+/, '')}:${i + 1}: ${why}`);
    });
  }
  return out;
}

/** Keys of `T` typed `unknown` or `any` (an untyped escape hatch); `never` when there are none. */
type NoUnknown<T> = { [K in keyof T]-?: unknown extends T[K] ? K : never }[keyof T];
type Assert<T extends true> = T;
export type HookFullyTyped = Assert<[NoUnknown<EmberDebugHook>] extends [never] ? true : false>;
// M8: the `content` block (its `placed` record, and M9 `drawn` rows) is plain typed data too.
export type ContentFullyTyped = Assert<[NoUnknown<ContentFacts> | NoUnknown<NonNullable<ContentFacts['placed']>> | NoUnknown<ContentDrawn> | NoUnknown<SkinnedCopy>] extends [never] ? true : false>;
export type HookHasNoRenderer = Assert<'renderer' extends keyof EmberDebugHook ? false : true>;
// The 2D renderer has no camera to snap, no GPU fence and no 3D projection (they're optional on GameRenderer).
export type PixiHasNo3dDebug = Assert<Extract<'snapCamera' | 'syncGpu' | 'projectToScreen', keyof PixiRenderer> extends never ? true : false>;

describe('debug hook guard (M5)', () => {
  it('scans every E2E spec and the 5 migrated dev scripts', () => {
    const files = Object.keys(SOURCES);
    expect(files.filter((f) => f.includes('/e2e/')).length).toBeGreaterThanOrEqual(8);
    expect(files.filter((f) => f.includes('/scripts/'))).toHaveLength(5);
  });

  it('no spec or migrated script reads renderer internals, imports three or casts the hook', () => {
    expect(violations(SOURCES)).toEqual([]);
  });

  it('names the file and line of a banned read', () => {
    const planted = { '../../e2e/x.spec.ts': "ok\nconst r = window.__ember!.renderer;\nconst c = window.__ember!.cues as Record<string, number>;" };
    expect(violations(planted)).toEqual([
      'e2e/x.spec.ts:2: reads the renderer directly; use __ember.diagnostics()',
      'e2e/x.spec.ts:3: casts a hook member; the hook is fully typed',
    ]);
  });

  it('the diagnostics contract and the hook types stay free of three.js', () => {
    const contracts = import.meta.glob<string>(['../render/diagnostics.ts', './debugHook.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(contracts)).toHaveLength(2);
    for (const [file, src] of Object.entries(contracts)) expect(src, file).not.toMatch(/from 'three'/);
    // Type-only imports are erased, so neither file can pull three.js (or anything else) in transitively at runtime.
    for (const [file, src] of Object.entries(contracts)) {
      const imports = src.split('\n').filter((l) => /^import\s/.test(l));
      expect(imports.length, file).toBeGreaterThan(0);
      for (const l of imports) expect(l, file).toMatch(/^import type\s/);
    }
  });
});
