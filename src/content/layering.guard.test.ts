import { posix } from 'node:path';

/**
 * M8 layering guard (architecture §3, PM criterion 42): the sim never reads content, so a model swap can't change a
 * seeded run, and `src/content/` stays a leaf any chunk can import. Scans source text; keys are paths under `src/`.
 */
const under = (files: Record<string, string>, from: string): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [posix.join(from, k), v]));

const SOURCES: Record<string, string> = {
  ...under(import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true }), 'content'),
  ...under(import.meta.glob<string>('../sim/**/*.ts', { query: '?raw', import: 'default', eager: true }), 'content'),
};

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"]*?from\s+'([^']+)'|import\('([^']+)'\)|import\.meta\.glob(?:<[^>]*>)?\(\s*\[?\s*'([^']+)'|(?:^|\n)\s*import\s+'([^']+)'/g;

/** Every broken rule in `files`, as "file → import: why". */
function violations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const m of src.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
      const to = spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : spec;
      if (file.startsWith('sim/') && /^(content\/|\.\.\/content\/|\/content\/)/.test(to)) out.push(`${file} → ${to}: the sim never reads content`);
      if (file.startsWith('content/') && !/\.test\.ts$/.test(file) && (/^(render|sim|game|ui)\//.test(to) || /^(three|pixi\.js)(\/|$)/.test(to))) {
        out.push(`${file} → ${to}: src/content/ is a leaf`);
      }
    }
  }
  return out;
}

describe('M8 content layering guard', () => {
  it('scans content/ and sim/ sources', () => {
    expect(Object.keys(SOURCES)).toEqual(expect.arrayContaining(['content/schema.ts', 'content/manifest.ts', 'sim/world.ts']));
  });

  it('finds no layering violation', () => {
    expect(violations(SOURCES)).toEqual([]);
  });

  it('flags each forbidden import kind', () => {
    expect(
      violations({
        'sim/world.ts': "import { loadManifest } from '../content/manifest';\nconst j = import.meta.glob('/content/**/*.json');",
        'sim/fire.ts': "import fox from '../../content/species/fox.json';\nimport '../content/schema';",
        'content/registry.ts': "import type { QualityTier } from '../render/types';\nimport { Bone } from 'three';\nimport('pixi.js');",
        'content/registry.test.ts': "import { buildFoxRig } from '../render/three/species/fox';",
      }),
    ).toEqual([
      'sim/world.ts → content/manifest: the sim never reads content',
      'sim/world.ts → /content/**/*.json: the sim never reads content',
      'sim/fire.ts → ../content/species/fox.json: the sim never reads content',
      'sim/fire.ts → content/schema: the sim never reads content',
      'content/registry.ts → render/types: src/content/ is a leaf',
      'content/registry.ts → three: src/content/ is a leaf',
      'content/registry.ts → pixi.js: src/content/ is a leaf',
    ]);
  });
});
