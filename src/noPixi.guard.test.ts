import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * M9.975 guard (architecture §3): the 2D renderer is gone, so nothing under `src/`, `studio/` or `e2e/` imports
 * `pixi.js` (or any `pixi` package), and `package.json` doesn't list it. Replaces the pixi rules the layering guards
 * carried. Scans source text, so a planted import fails here even before it would type-check.
 */
const ROOT = join(__dirname, '..');
const SELF = 'src/noPixi.guard.test.ts';
const DIRS = ['src', 'studio', 'e2e'];
const SKIP = new Set(['node_modules', 'dist']);

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"`]*?from\s+['"`]([^'"`]+)['"`]|import\(\s*['"`]([^'"`]+)['"`]\s*\)|require\(\s*['"`]([^'"`]+)['"`]\s*\)|(?:^|\n)\s*import\s+['"`]([^'"`]+)['"`]/g;
const PIXI = /^(?:pixi(?:\.js)?|@pixi\/.+|pixi[.-].+)$/;

function walk(dir: string, out: string[]): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(?:[cm]?[jt]sx?)$/.test(e.name)) out.push(p);
  }
}

/** Every pixi import in `files` (repo-relative path → source), as "file → specifier". */
export function pixiImports(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const m of src.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
      if (PIXI.test(spec)) out.push(`${file} → ${spec}`);
    }
  }
  return out;
}

/** Every pixi package `package.json` lists, in any dependency block. */
export function pixiDependencies(pkg: Record<string, unknown>): string[] {
  const blocks = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
  return blocks.flatMap((b) => Object.keys((pkg[b] as Record<string, string> | undefined) ?? {}).filter((n) => PIXI.test(n)).map((n) => `${b}: ${n}`));
}

function sources(): Record<string, string> {
  const paths: string[] = [];
  for (const d of DIRS) walk(join(ROOT, d), paths);
  return Object.fromEntries(
    paths.map((p) => [relative(ROOT, p).split(sep).join('/'), readFileSync(p, 'utf8')] as const).filter(([f]) => f !== SELF),
  );
}

describe('M9.975 no-pixi guard', () => {
  const files = sources();

  it('scans src/, studio/ and e2e/', () => {
    const paths = Object.keys(files);
    for (const d of DIRS) expect(paths.some((f) => f.startsWith(`${d}/`)), d).toBe(true);
    expect(paths).toContain('src/main.tsx');
  });

  it('finds no pixi import and no pixi dependency', () => {
    expect(pixiImports(files)).toEqual([]);
    expect(pixiDependencies(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Record<string, unknown>)).toEqual([]);
  });

  it('flags each kind of planted pixi import and dependency, and ignores look-alikes', () => {
    expect(
      pixiImports({
        'src/render/planted.ts': [
          "import { Application } from 'pixi.js';",
          "import type { Container } from 'pixi.js';",
          "export { Sprite } from 'pixi';",
          "const p = import('pixi.js');",
          "import 'pixi.js/unsafe-eval';",
          "import { Filter } from '@pixi/core';",
          "import { Spine } from 'pixi-spine';",
          "import { pixel } from './pixiLike';",
          "import { Vector2 } from 'three';",
        ].join('\n'),
        'e2e/planted.spec.ts': 'const pixi = require("pixi.js");',
      }),
    ).toEqual([
      'src/render/planted.ts → pixi.js',
      'src/render/planted.ts → pixi.js',
      'src/render/planted.ts → pixi',
      'src/render/planted.ts → pixi.js',
      'src/render/planted.ts → pixi.js/unsafe-eval',
      'src/render/planted.ts → @pixi/core',
      'src/render/planted.ts → pixi-spine',
      'e2e/planted.spec.ts → pixi.js',
    ]);
    expect(pixiDependencies({ dependencies: { 'pixi.js': '^8.24.0', three: '^0.170.0' }, devDependencies: { '@pixi/devtools': '1' } })).toEqual([
      'dependencies: pixi.js',
      'devDependencies: @pixi/devtools',
    ]);
  });
});
