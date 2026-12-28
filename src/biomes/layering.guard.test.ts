import { posix } from 'node:path';

/**
 * M7 layering guard (architecture §4.3, PM criterion 39), with M9.97's meta and registry edges: scans source text, so a forbidden import fails here even
 * when it would type-check. Keys are paths relative to `src/`.
 */
const strip = (files: Record<string, string>, from: string): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [posix.join(from, k), v]));

const SOURCES: Record<string, string> = strip(import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }), 'biomes');

const IMPORT = /(?:^|\n)\s*(import|export)\s+(type\s+)?[^'"]*?from\s+'([^']+)'|import\('([^']+)'\)/g;
const isTest = (f: string): boolean => /\.test\.tsx?$/.test(f);

interface Edge {
  file: string;
  /** Resolved path relative to `src/` for relative specifiers; the bare package name otherwise. */
  to: string;
  typeOnly: boolean;
}

function edges(file: string, src: string): Edge[] {
  const out: Edge[] = [];
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[3] ?? m[4] ?? '';
    const to = spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : spec;
    out.push({ file, to, typeOnly: m[2] !== undefined });
  }
  return out;
}

const PRESENTATION = new Set(['biomes/presentation', 'biomes/pine/presentation']);
const GAMEPLAY_HALF = new Set(['biomes/gameplay.ts', 'biomes/pine/gameplay.ts', 'biomes/pine/fire.ts']);

/** Every broken layering rule in `files`, as "file → import: why". */
export function layeringViolations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const e of edges(file, src)) {
      const bad = (why: string): number => out.push(`${file} → ${e.to}: ${why}`);
      if (file.startsWith('biomes/') && !isTest(file)) {
        if (/^(sim|render|audio|game|ui)\//.test(e.to) || /^(three|pixi\.js)$/.test(e.to)) bad('biomes/ is a leaf');
        if (GAMEPLAY_HALF.has(file) && /presentation$/.test(e.to)) bad('the gameplay half never reads presentation');
      }
      if (file.startsWith('sim/') && PRESENTATION.has(e.to)) bad('the sim never reads presentation');
      if (!isTest(file) && file !== 'config/registry.ts' && (e.to.endsWith('.meta') || e.to === 'config/registry')) bad('only the registry imports meta; game code never imports either');
      if (file.startsWith('config/') && !isTest(file) && !e.to.startsWith('config/')) {
        const speciesType = file === 'config/art/actors.ts' && e.to === 'sim/model' && e.typeOnly;
        if (!speciesType) bad('config/ imports only config/');
      }
    }
  }
  return out;
}

describe('M7 layering guard', () => {
  it('scans every source under src/', () => {
    const files = Object.keys(SOURCES);
    expect(files).toContain('game/loop.ts');
    expect(files).toContain('config/registry.ts');
    expect(files).toContain('biomes/presentation.ts');
    expect(files).toContain('biomes/pine/fire.ts');
    expect(files).toContain('sim/terrain.ts');
    expect(files).toContain('config/art/actors.ts');
  });

  it('finds no layering violation', () => {
    expect(layeringViolations(SOURCES)).toEqual([]);
  });

  it('flags each forbidden import kind', () => {
    expect(
      layeringViolations({
        'biomes/schedule.ts': "import { World } from '../sim/world';\nimport * as T from 'three';",
        'biomes/pine/fire.ts': "import { PINE_PRESENTATION } from './presentation';",
        'sim/terrain.ts': "import type { BiomePresentation } from '../biomes/presentation';",
        'config/view.ts': "import { SIM } from '../sim/types';",
        'config/art/actors.ts': "import { Species } from '../../sim/model';",
        'render/three/actors/rabbit.ts': "import { RABBIT_META } from '../../../config/look/actors/rabbit.meta';",
        'game/loop.ts': "import { listTunables } from '../config/registry';",
        'config/fox.ts': "import type { FOX_META } from './fox.meta';",
      }),
    ).toEqual([
      'biomes/schedule.ts → sim/world: biomes/ is a leaf',
      'biomes/schedule.ts → three: biomes/ is a leaf',
      'biomes/pine/fire.ts → biomes/pine/presentation: the gameplay half never reads presentation',
      'sim/terrain.ts → biomes/presentation: the sim never reads presentation',
      'config/view.ts → sim/types: config/ imports only config/',
      'config/art/actors.ts → sim/model: config/ imports only config/',
      'render/three/actors/rabbit.ts → config/look/actors/rabbit.meta: only the registry imports meta; game code never imports either',
      'game/loop.ts → config/registry: only the registry imports meta; game code never imports either',
      'config/fox.ts → config/fox.meta: only the registry imports meta; game code never imports either',
    ]);
  });
});
