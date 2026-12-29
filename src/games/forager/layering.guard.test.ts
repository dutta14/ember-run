/**
 * M9.5 forager guard (PM criteria 10–11): every file under `src/games/forager/`, tests included, imports only
 * `src/kernel/` and its own files; no file outside it, tests included, imports from `src/games/`, so it never
 * reaches a player build. The one exception is `src/agents/` (M9.95), which its own guard keeps out of player builds. Scans source text (M7 pattern). Keys are paths relative to `src/`. Paths are joined here
 * because this folder may not import `node:path` either. This file is left out of the scan: its fixtures are
 * forbidden imports on purpose.
 */
/** Static, side-effect, dynamic and `import.meta.glob` specifiers, in any quote style (M9.5 QA). */
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"`;]*?from\s+(['"`])([^'"`]+)\1|(?:^|\n)\s*import\s+(['"`])([^'"`]+)\3|import(?:\.meta\.glob(?:<[^>]*>)?)?\(\s*\[?\s*(['"`])([^'"`]+)\5/g;

/** `spec` resolved against `file`'s folder, relative to `src/` (bare package names pass through). */
function resolve(file: string, spec: string): string {
  if (!spec.startsWith('.')) return spec;
  const parts = file.split('/').slice(0, -1);
  for (const p of spec.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  return parts.join('/');
}

const SELF = 'games/forager/layering.guard.test.ts';
const SRC: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }))
    .map(([k, v]) => [resolve(SELF, k), v] as const)
    .filter(([k]) => k !== SELF),
);

/** Every broken forager rule in `files`, as "file → import: why". */
export function foragerViolations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const m of src.matchAll(IMPORT)) {
      const to = resolve(file, m[2] ?? m[4] ?? m[6] ?? '');
      if (file.startsWith('games/forager/') && !to.startsWith('kernel/') && !to.startsWith('games/forager/')) {
        out.push(`${file} → ${to}: the forager imports only the kernel and itself`);
      }
      if (!file.startsWith('games/forager/') && !file.startsWith('agents/') && to.startsWith('games/')) {
        out.push(`${file} → ${to}: games never reach a player build`);
      }
    }
  }
  return out;
}

describe('M9.5 forager guard', () => {
  it('scans the forager and the rest of src/', () => {
    const files = Object.keys(SRC);
    expect(files).toContain('games/forager/world.ts');
    expect(files).toContain('games/forager/forager.test.ts');
    expect(files).toContain('sim/world.ts');
    expect(files).toContain('main.tsx');
  });

  it('finds no forbidden import', () => {
    expect(foragerViolations(SRC)).toEqual([]);
  });

  it('flags each forbidden kind of import and allows the kernel, its own files and the agents', () => {
    expect(
      foragerViolations({
        'games/forager/world.ts': [
          "import { World } from '../../sim/world';",
          "import type { Terrain } from '../../sim/terrain';",
          "import { FOX } from '../../config/rules/fox';",
          "export { x } from '../other/game';",
          "import * as T from 'three';",
          "const m = import('../../render/lazy');",
          "import { moveBody } from '../../kernel/body';",
          "import { Nightfall } from './night';",
          'import { Fox } from "../../sim/fox";',
          "import type {\n  Rng,\n} from '../../kernel/../sim/rng';",
          'const g = import.meta.glob(`../../game/*.ts`);',
        ].join('\n'),
        'games/forager/forager.test.ts': "import { posix } from 'node:path';\nimport { it } from 'vitest';",
        'game/loop.ts': "import { ForagerWorld } from '../games/forager/world';",
        'main.tsx': "const f = import('./games/forager/world');\nconst all = import.meta.glob(\"./games/**/*.ts\");",
        'sim/world.test.ts': "import { ForagerWorld } from '../games/forager/world';",
        'agents/forager/env.ts': "import { ForagerWorld } from '../../games/forager/world';",
      }),
    ).toEqual([
      'games/forager/world.ts → sim/world: the forager imports only the kernel and itself',
      'games/forager/world.ts → sim/terrain: the forager imports only the kernel and itself',
      'games/forager/world.ts → config/rules/fox: the forager imports only the kernel and itself',
      'games/forager/world.ts → games/other/game: the forager imports only the kernel and itself',
      'games/forager/world.ts → three: the forager imports only the kernel and itself',
      'games/forager/world.ts → render/lazy: the forager imports only the kernel and itself',
      'games/forager/world.ts → sim/fox: the forager imports only the kernel and itself',
      'games/forager/world.ts → sim/rng: the forager imports only the kernel and itself',
      'games/forager/world.ts → game/*.ts: the forager imports only the kernel and itself',
      'games/forager/forager.test.ts → node:path: the forager imports only the kernel and itself',
      'games/forager/forager.test.ts → vitest: the forager imports only the kernel and itself',
      'game/loop.ts → games/forager/world: games never reach a player build',
      'main.tsx → games/forager/world: games never reach a player build',
      'main.tsx → games/**/*.ts: games never reach a player build',
      'sim/world.test.ts → games/forager/world: games never reach a player build',
    ]);
  });
});
