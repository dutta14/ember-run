import { posix } from 'node:path';
import { loadManifest } from '../../../content/manifest';
import { GENERATORS } from './generators';

/**
 * M9 generator guard (architecture §3.3, PM criterion 10): only `content/generators/*` builds content, so every view
 * draws what the registry hands it. Fails if a production module outside the generators imports a builder module,
 * directly or through a barrel that re-exports one, or if any module but `audio/sounds.ts` imports `SOUNDS`. Builders
 * may import builders. Scans source text; keys are paths under `src/`.
 */
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../../../**/*.ts', '!../../../**/*.test.ts', '!../../../**/*.fixture.ts', '!../../../**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(([k, v]) => [
    posix.join('render/three/content', k),
    v,
  ]),
);

/** Modules that construct a content entry's geometry. Generic toolkits (species/kit, flora/builder, geometry) are not. */
const BUILDERS = [
  'render/three/species/fox.ts',
  'render/three/species/rabbit.ts',
  'render/three/species/deer.ts',
  'render/three/species/owlet.ts',
  'render/three/flora/conifer.ts',
  'render/three/flora/aspen.ts',
  'render/three/treeKit.ts',
  'render/three/refugeKinds/rockOutcrop.ts',
  'render/three/propGeometry.ts',
  'render/three/terrain/understoreyGeometry.ts',
  'render/three/fgTrunk.ts',
];

const SOUNDS_HOME = 'audio/soundBank.ts';
const SOUNDS_RESOLVER = 'audio/sounds.ts';

/**
 * Imports that still break a rule today, each removed by the WP that moves its consumer onto the registry. WP-2 and
 * WP-3 shrink the builder rows to empty, WP-4 the `SOUNDS` row; a row that no longer matches fails the last test.
 */
const ALLOWED = [
  // WP-2: species views and the debug placement read `rabbit`, `deer`, `owlet`, `parent-owl` and `fox` handles.
  'render/three/actors.ts → render/three/species/index.ts',
  'render/three/actors.ts → render/three/species/fox.ts',
  'render/three/content/bindQuadruped.ts → render/three/species/fox.ts',
  'render/three/content/debugPlace.ts → render/three/species/fox.ts',
  // WP-3: trees, props, rock and scenery read `pine`/`fir`/`aspen`, `boulder`/`log`/`stump`, `refuge-rock`, `shrub`/`tuft`/`trunk` kits.
  'render/three/forest.ts → render/three/treeKit.ts',
  'render/three/trees.ts → render/three/treeKit.ts',
  'render/three/backdropRows.ts → render/three/treeKit.ts',
  'render/three/backdrop.ts → render/three/treeKit.ts',
  'render/three/backdrop.ts → render/three/fgTrunk.ts',
  'render/three/props.ts → render/three/propGeometry.ts',
  'render/three/refugeKinds/rock.ts → render/three/refugeKinds/rockOutcrop.ts',
  'render/three/terrain/understorey.ts → render/three/terrain/understoreyGeometry.ts',
  // WP-4: `audio/sounds.ts` becomes the one resolver.
  'audio/AudioEngine.ts → audio/soundBank.ts (SOUNDS)',
];

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^'"]*?)\s*from\s+'([^']+)'|import\('([^']+)'\)|(?:^|\n)\s*import\s+'([^']+)'/g;

/** The `src/` key a relative specifier names (`x.ts` or `x/index.ts`), or null for a package or unknown path. */
function resolve(file: string, spec: string, files: Record<string, string>): string | null {
  if (!spec.startsWith('.')) return null;
  const p = posix.join(posix.dirname(file), spec).replace(/\.(ts|js)$/, '');
  return [`${p}.ts`, `${p}/index.ts`].find((k) => k in files) ?? null;
}

/** Every broken rule in `files`, as "file → module". */
function violations(files: Record<string, string>): string[] {
  const edges = Object.entries(files).flatMap(([file, src]) =>
    [...src.matchAll(IMPORT)]
      // A whole-clause `import type` loads no code, so it can't build anything.
      .filter((m) => m[1] === undefined)
      .map((m) => ({ file, clause: m[2] ?? '', reexport: /^\s*export/.test(m[0]), to: resolve(file, m[3] ?? m[4] ?? m[5] ?? '', files) })),
  );
  // A barrel that re-exports a builder is a builder too (to a fixpoint: barrels of barrels).
  const builders = new Set(BUILDERS);
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of edges) {
      if (e.reexport && e.to && builders.has(e.to) && !builders.has(e.file)) {
        builders.add(e.file);
        grew = true;
      }
    }
  }
  const out: string[] = [];
  for (const { file, clause, to } of edges) {
    if (!to) continue;
    if (builders.has(to) && !builders.has(file) && !file.startsWith('render/three/content/generators/')) out.push(`${file} → ${to}`);
    if (to === SOUNDS_HOME && file !== SOUNDS_RESOLVER && /\bSOUNDS\b|\*/.test(clause)) out.push(`${file} → ${to} (SOUNDS)`);
  }
  return [...new Set(out)];
}

describe('M9 generator guard', () => {
  it('scans every production module and no test', () => {
    expect(Object.keys(SOURCES)).toEqual(expect.arrayContaining(['render/three/actors.ts', 'render/three/content/generators/index.ts', 'audio/AudioEngine.ts', 'render/three/species/index.ts']));
    expect(Object.keys(SOURCES).filter((k) => /\.test\.ts$/.test(k))).toEqual([]);
    for (const b of [...BUILDERS, SOUNDS_HOME]) expect(Object.keys(SOURCES)).toContain(b);
  });

  it('finds no import outside the allow-list', () => {
    expect(violations(SOURCES).filter((v) => !ALLOWED.includes(v))).toEqual([]);
  });

  it('flags a direct builder import, one through a barrel, and a SOUNDS import outside audio/sounds.ts', () => {
    const files = {
      'render/three/species/fox.ts': 'export function buildFoxRig() {}',
      'render/three/species/index.ts': "export { buildFoxRig } from './fox';",
      'render/three/species/kit.ts': 'export const shape = 1;',
      'render/three/zoo.ts': "export * from './species';",
      'render/three/actors.ts': "import { buildFoxRig } from './species/fox';\nimport { shape } from './species/kit';",
      'render/three/followers.ts': "import { ACTOR_BUILDERS } from './species';",
      'render/three/hud.ts': "import type { Species } from './species/fox';",
      'render/three/pen.ts': "import { zoo } from './zoo';",
      'render/three/content/generators/fox.ts': "import { buildFoxRig } from '../../species/fox';",
      'audio/soundBank.ts': 'export const SOUNDS = {};',
      'audio/AudioEngine.ts': "import { SOUNDS, type SoundId } from './soundBank';",
      'audio/mixer.ts': "import * as bank from './soundBank';",
      'audio/voices.ts': "import type { SoundId } from './soundBank';",
      'audio/sounds.ts': "import { SOUNDS } from './soundBank';",
    };
    expect(violations(files)).toEqual([
      'render/three/actors.ts → render/three/species/fox.ts',
      'render/three/followers.ts → render/three/species/index.ts',
      'render/three/pen.ts → render/three/zoo.ts',
      'audio/AudioEngine.ts → audio/soundBank.ts (SOUNDS)',
      'audio/mixer.ts → audio/soundBank.ts (SOUNDS)',
    ]);
  });

  it('keeps no stale allow-list row', () => {
    const found = violations(SOURCES);
    expect(ALLOWED.filter((a) => !found.includes(a))).toEqual([]);
  });

  it('has a generator for every production manifest and a production manifest for every generator', () => {
    const named = loadManifest(false).entries.flatMap((e) => (e.source.kind === 'procedural' ? [e.source.generator] : []));
    expect([...new Set(named)].sort()).toEqual(Object.keys(GENERATORS).sort());
  });
});
