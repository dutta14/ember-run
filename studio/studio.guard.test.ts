import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

/**
 * S1 check 2 (architecture §6): the studio reaches the game only through `src/studio-api/index.ts`, and the game
 * never reaches the studio. Scans source text, so a forbidden import fails here even when it would type-check.
 * The one exception is the dev server (`studio/vite.config.ts` and its `studio/saveServer.ts`), which runs the save
 * writer in Node.
 */
const ROOT = join(__dirname, '..');

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

const DOOR = 'src/studio-api/index';
const SERVER = new Set(['studio/vite.config.ts', 'studio/saveServer.ts', 'studio/saveServer.test.ts']);
const SELF = 'studio/studio.guard.test.ts';
const SERVER_DOORS = new Set([DOOR, 'src/studio-api/save.node', 'src/studio-api/saveTypes']);

/** Repo-relative targets of a file's relative imports, extension stripped. */
function targets(file: string, src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[1] ?? m[2] ?? m[3] ?? '';
    if (spec.startsWith('.')) out.push(posix.join(posix.dirname(file), spec).replace(/\.(tsx?|css)$/, ''));
  }
  return out;
}

/** Every broken studio boundary in `files` (repo-relative paths → source), as "file → target: why". */
export function studioViolations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const to of targets(file, src)) {
      if (file.startsWith('studio/') && to.startsWith('src/')) {
        const allowed = SERVER.has(file) ? SERVER_DOORS : new Set([DOOR]);
        if (!allowed.has(to)) out.push(`${file} → ${to}: the studio reads the game only through ${DOOR}.ts`);
      }
      if (file.startsWith('src/') && to.startsWith('studio/')) out.push(`${file} → ${to}: the game never imports the studio`);
    }
  }
  return out;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === 'node_modules' || d.name === 'dist') return [];
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

function load(dir: string): Record<string, string> {
  return Object.fromEntries(walk(join(ROOT, dir)).map((p) => [relative(ROOT, p).split(sep).join('/'), readFileSync(p, 'utf8')]));
}

describe('studio boundary', () => {
  it('has no forbidden import in either direction', () => {
    // This file's fixtures are forbidden imports by design.
    const { [SELF]: _self, ...files } = { ...load('studio'), ...load('src') };
    expect(Object.keys(files).some((f) => f.startsWith('studio/src/'))).toBe(true);
    expect(studioViolations(files)).toEqual([]);
  });

  it('catches the studio reaching past the API door', () => {
    expect(studioViolations({ 'studio/src/x.ts': "import { FOX } from '../../src/config/rules/fox';" })).toHaveLength(1);
    expect(studioViolations({ 'studio/src/x.ts': "import { listTunables } from '../../src/studio-api/registry';" })).toHaveLength(1);
    expect(studioViolations({ 'studio/src/c/x.tsx': "const m = import('../../../src/render/three/frame');" })).toHaveLength(1);
    expect(studioViolations({ 'studio/src/x.ts': "import type { Tunable } from '../../src/studio-api/index';" })).toEqual([]);
  });

  it('keeps the save writer for the dev server only', () => {
    const src = "type M = typeof import('../src/studio-api/save.node');";
    expect(studioViolations({ 'studio/vite.config.ts': src, 'studio/saveServer.ts': src })).toEqual([]);
    expect(studioViolations({ 'studio/src/x.ts': src.replace('../src', '../../src') })).toHaveLength(1);
  });

  it('catches the game importing the studio', () => {
    expect(studioViolations({ 'src/ui/x.ts': "import { App } from '../../studio/src/App';" })).toHaveLength(1);
    expect(studioViolations({ 'src/main.ts': "import '../studio/src/styles/studio.css';" })).toHaveLength(1);
  });
});
