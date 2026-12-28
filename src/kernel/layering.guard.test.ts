import { posix } from 'node:path';

/**
 * M9.5 kernel layering guard (PM criterion 9): every non-test file under `src/kernel/` imports only other kernel
 * files, never the game, the renderers, config or any package. Scans source text (M7 pattern), so a forbidden import
 * fails here even when it would type-check. Keys are paths relative to `src/`.
 */
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })).map(([k, v]) => [posix.join('kernel', k), v]),
);

/** Static, side-effect, dynamic and `import.meta.glob` specifiers, in any quote style (M9.5 QA). */
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"`;]*?from\s+(['"`])([^'"`]+)\1|(?:^|\n)\s*import\s+(['"`])([^'"`]+)\3|import(?:\.meta\.glob(?:<[^>]*>)?)?\(\s*\[?\s*(['"`])([^'"`]+)\5/g;
const isTest = (f: string): boolean => /\.test\.tsx?$/.test(f);

/** Every import from a non-test kernel file that leaves the kernel, as "file → import". */
export function kernelViolations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    if (!file.startsWith('kernel/') || isTest(file)) continue;
    for (const m of src.matchAll(IMPORT)) {
      const spec = m[2] ?? m[4] ?? m[6] ?? '';
      const to = spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : spec;
      if (!to.startsWith('kernel/')) out.push(`${file} → ${to}`);
    }
  }
  return out;
}

describe('M9.5 kernel layering guard', () => {
  it('scans the kernel sources', () => {
    const files = Object.keys(SOURCES);
    expect(files).toContain('kernel/body.ts');
    expect(files).toContain('kernel/hazard.ts');
    expect(files).toContain('kernel/rng.ts');
  });

  it('finds no import leaving the kernel', () => {
    expect(kernelViolations(SOURCES)).toEqual([]);
  });

  it('flags each forbidden kind of import and allows kernel and test imports', () => {
    const forbidden = ['sim/world', 'render/types', 'audio/sounds', 'game/loop', 'ui/hud', 'config/rules/fox', 'biomes/schedule', 'content/registry', 'games/forager/game', 'copy/strings'];
    expect(
      kernelViolations({
        'kernel/body.ts': [
          ...forbidden.map((p) => `import { X } from '../${p}';`),
          "import type { Y } from '../sim/types';",
          "export { Z } from '../sim/fox';",
          "import '../sim/side';",
          "const m = import('../render/lazy');",
          "import * as T from 'three';",
          "import { Application } from 'pixi.js';",
          "import { wadingAt } from './ground';",
          "import type { Rng } from './rng';",
          'import { W } from "../sim/world";',
          'import type { Q } from "../../src/sim/types";',
          'export * from `../sim/fox`;',
          "import type {\n  A,\n  B,\n} from '../sim/../game/loop';",
          "const g = import.meta.glob<string>('../sim/*.ts', { eager: true });",
          'const h = import.meta.glob(["../render/*.ts"]);',
          'const d = import( "../audio/lazy" );',
          "import { body } from '../kernel/body';",
        ].join('\n'),
        'kernel/view.tsx': "import { Hud } from '../ui/hud';",
        'kernel/body.test.ts': "import { FOX } from '../config/rules/fox';",
      }),
    ).toEqual([
      ...forbidden.map((p) => `kernel/body.ts → ${p}`),
      'kernel/body.ts → sim/types',
      'kernel/body.ts → sim/fox',
      'kernel/body.ts → sim/side',
      'kernel/body.ts → render/lazy',
      'kernel/body.ts → three',
      'kernel/body.ts → pixi.js',
      'kernel/body.ts → sim/world',
      'kernel/body.ts → ../src/sim/types',
      'kernel/body.ts → sim/fox',
      'kernel/body.ts → game/loop',
      'kernel/body.ts → sim/*.ts',
      'kernel/body.ts → render/*.ts',
      'kernel/body.ts → audio/lazy',
      'kernel/view.tsx → ui/hud',
    ]);
  });
});
