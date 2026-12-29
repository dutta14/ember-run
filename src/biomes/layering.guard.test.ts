import { posix } from 'node:path';

/**
 * M7 layering guard (architecture §4.3, PM criterion 39), with M9.97's meta, registry and config-group edges and S1's studio API edge (only `studio-api/` reads the registry beside it; game code never imports `studio-api/`): scans source text, so a forbidden import fails here even
 * when it would type-check. Keys are paths relative to `src/`.
 */
const strip = (files: Record<string, string>, from: string): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [posix.join(from, k), v]));

const SOURCES: Record<string, string> = strip(import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }), 'biomes');

const IMPORT = /(?:^|\n)\s*(import|export)\s+(type\s+)?[^'"]*?from\s+['"]([^'"]+)['"]|import\(['"]([^'"]+)['"]\)/g;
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
    // `allowImportingTsExtensions` is on, so `./rabbit.meta.ts` must resolve like `./rabbit.meta`.
    const to = spec.startsWith('.') ? posix.join(posix.dirname(file), spec).replace(/\.tsx?$/, '') : spec;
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
      const studioApi = file.startsWith('studio-api/');
      if (!isTest(file) && file !== 'config/registry.ts' && (e.to.endsWith('.meta') || (e.to === 'config/registry' && !studioApi)))
        bad('only the registry imports meta; game code never imports either');
      if (!isTest(file) && !studioApi && e.to.startsWith('studio-api/')) bad("game code never imports the studio's API");
      if (file.startsWith('config/') && !isTest(file) && !e.to.startsWith('config/')) {
        const speciesType = file === 'config/look/actors/shared.ts' && e.to === 'sim/model' && e.typeOnly;
        if (!speciesType) bad('config/ imports only config/');
      }
      if (file.startsWith('config/rules/') && !isTest(file) && e.to.startsWith('config/') && !e.to.startsWith('config/rules/') && e.to !== 'config/meta')
        bad('config/rules/ imports only config/rules/');
      if (file.startsWith('sim/') && /^config\/(look|sound|ui)\//.test(e.to)) bad('the sim reads only config/rules/');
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
    expect(files).toContain('config/look/actors/shared.ts');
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
        'config/look/camera.ts': "import { SIM } from '../../sim/types';",
        'config/look/actors/shared.ts': "import { Species } from '../../../sim/model';",
        'config/rules/fox.ts': "import { RENDER } from '../look/camera';",
        'sim/fire.ts': "import { FIRE_FX } from '../config/look/fire';",
        'render/three/actors/rabbit.ts': "import { RABBIT_META } from '../../../config/look/actors/rabbit.meta';",
        'game/loop.ts': "import { listTunables } from '../config/registry';",
        'config/rules/world.ts': "import type { FOX_META } from './fox.meta';",
        'render/three/actors/view.ts': "import { tunables } from '../../../studio-api/registry';",
        'studio-api/stage.ts': "import { FOX_META } from '../config/look/actors/fox.meta';",
      }),
    ).toEqual([
      'biomes/schedule.ts → sim/world: biomes/ is a leaf',
      'biomes/schedule.ts → three: biomes/ is a leaf',
      'biomes/pine/fire.ts → biomes/pine/presentation: the gameplay half never reads presentation',
      'sim/terrain.ts → biomes/presentation: the sim never reads presentation',
      'config/look/camera.ts → sim/types: config/ imports only config/',
      'config/look/actors/shared.ts → sim/model: config/ imports only config/',
      'config/rules/fox.ts → config/look/camera: config/rules/ imports only config/rules/',
      'sim/fire.ts → config/look/fire: the sim reads only config/rules/',
      'render/three/actors/rabbit.ts → config/look/actors/rabbit.meta: only the registry imports meta; game code never imports either',
      'game/loop.ts → config/registry: only the registry imports meta; game code never imports either',
      'config/rules/world.ts → config/rules/fox.meta: only the registry imports meta; game code never imports either',
      "render/three/actors/view.ts → studio-api/registry: game code never imports the studio's API",
      'studio-api/stage.ts → config/look/actors/fox.meta: only the registry imports meta; game code never imports either',
    ]);
  });

  it('flags a forbidden import written with a .ts extension or double quotes', () => {
    expect(
      layeringViolations({
        'render/three/actors/rabbit.ts': "import { RABBIT_META } from '../../../config/look/actors/rabbit.meta.ts';",
        'game/loop.ts': "import { listTunables } from '../config/registry.ts';",
        'sim/fire.ts': 'import { FIRE_FX } from "../config/look/fire";',
        'sim/terrain.ts': "import type { BiomePresentation } from '../biomes/presentation.ts';",
      }),
    ).toEqual([
      'render/three/actors/rabbit.ts → config/look/actors/rabbit.meta: only the registry imports meta; game code never imports either',
      'game/loop.ts → config/registry: only the registry imports meta; game code never imports either',
      'sim/fire.ts → config/look/fire: the sim reads only config/rules/',
      'sim/terrain.ts → biomes/presentation: the sim never reads presentation',
    ]);
  });
});
