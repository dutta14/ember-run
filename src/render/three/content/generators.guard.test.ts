import { posix } from 'node:path';
import { loadVisualManifest } from '../../../content/visualManifest';
import { GENERATORS } from './generators';

/**
 * M9 generator guard (architecture §3.3, PM criterion 10): only `content/generators/*` builds content, so every view
 * draws what the registry hands it. Fails if a production module outside the generators imports a builder module,
 * directly or through a barrel that re-exports one, or if any module but `audio/sounds.ts` imports `SOUNDS`. Builders
 * may import builders. Scans source text; keys are paths under `src/`.
 *
 * M9.985 (PM criteria 1–2): every procedural animal body lives in `generators/procedural/<species>/`. Outside that
 * folder only its content entries (`ENTRIES`) may import it, and a species folder imports no other species' folder
 * except a shared kit (`SHARED`), so deleting one species' folder breaks only its entry.
 */
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../../../**/*.ts', '!../../../**/*.test.ts', '!../../../**/*.fixture.ts', '!../../../**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(([k, v]) => [
    posix.join('render/three/content', k),
    v,
  ]),
);

/** Modules that construct a content entry's geometry. Generic toolkits (species/kit, flora/builder, geometry) are not. */
const BUILDERS = [
  'render/three/flora/conifer.ts',
  'render/three/flora/aspen.ts',
  'render/three/treeKit.ts',
  'render/three/refugeKinds/rockDressing.ts',
  'render/three/refugeKinds/rockKit.ts',
  'render/three/propGeometry.ts',
  'render/three/terrain/understoreyGeometry.ts',
  'render/three/fgTrunkGeometry.ts',
];

const GENERATORS_DIR = 'render/three/content/generators/';
const PROCEDURAL = `${GENERATORS_DIR}procedural/`;
/** The content entries that name a procedural body (the registry's generators for the fox and the followers). */
const ENTRIES = [`${GENERATORS_DIR}fox.ts`, `${GENERATORS_DIR}followers.ts`];
/** Procedural folders shared by more than one species: the owls' plumage and head. */
const SHARED = ['owl'];
/** The species folder of a procedural file (`deer` for `…/procedural/deer/body.ts`), or null outside it. */
const folderOf = (file: string): string | null => (file.startsWith(PROCEDURAL) ? (file.slice(PROCEDURAL.length).split('/')[0] ?? null) : null);

const SOUNDS_HOME = 'audio/soundBank.ts';
const SOUNDS_RESOLVER = 'audio/sounds.ts';

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^'"]*?)\s*from\s+'([^']+)'|import\s*\(\s*'([^']+)'\s*\)|(?:^|\n)\s*import\s+'([^']+)'/g;
/** Any quote style reads as a single quote, so `"…"` and backtick specifiers can't slip past `IMPORT`. */
const oneQuote = (src: string): string => src.replace(/["`]/g, "'");

/** The `src/` key a relative specifier names (`x.ts` or `x/index.ts`), or null for a package or unknown path. */
function resolve(file: string, spec: string, files: Record<string, string>): string | null {
  if (!spec.startsWith('.')) return null;
  const p = posix.join(posix.dirname(file), spec).replace(/\.(ts|js)$/, '');
  return [`${p}.ts`, `${p}/index.ts`].find((k) => k in files) ?? null;
}

/** Every broken rule in `files`, as "file → module". */
function violations(files: Record<string, string>): string[] {
  const edges = Object.entries(files).flatMap(([file, src]) =>
    [...oneQuote(src).matchAll(IMPORT)]
      // A whole-clause `import type` loads no code, so it can't build anything.
      .filter((m) => m[1] === undefined)
      .map((m) => ({ file, clause: m[2] ?? '', reexport: /^\s*export/.test(m[0]), to: resolve(file, m[3] ?? m[4] ?? m[5] ?? '', files) })),
  );
  // A barrel that re-exports a builder is a builder too (to a fixpoint: barrels of barrels).
  const builders = new Set([...BUILDERS, ...Object.keys(files).filter((f) => f.startsWith(PROCEDURAL))]);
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
    if (builders.has(to) && !builders.has(file) && !file.startsWith(GENERATORS_DIR)) out.push(`${file} → ${to}`);
    const into = folderOf(to);
    const from = folderOf(file);
    if (into !== null && from === null && file.startsWith(GENERATORS_DIR) && !ENTRIES.includes(file)) out.push(`${file} → ${to} (not a content entry)`);
    if (into !== null && from !== null && into !== from && !SHARED.includes(into)) out.push(`${file} → ${to} (another species)`);
    if (to === SOUNDS_HOME && file !== SOUNDS_RESOLVER && /\bSOUNDS\b|\*/.test(clause)) out.push(`${file} → ${to} (SOUNDS)`);
  }
  return [...new Set(out)];
}

describe('M9 generator guard', () => {
  it('scans every production module and no test', () => {
    expect(Object.keys(SOURCES)).toEqual(expect.arrayContaining(['render/three/actors/view.ts', 'render/three/content/generators/index.ts', 'audio/AudioEngine.ts', 'audio/sounds.ts', 'render/three/species/motion.ts']));
    expect(Object.keys(SOURCES).filter((k) => /\.test\.ts$/.test(k))).toEqual([]);
    for (const b of [...BUILDERS, ...ENTRIES, SOUNDS_HOME]) expect(Object.keys(SOURCES)).toContain(b);
    const folders = new Set(Object.keys(SOURCES).flatMap((f) => folderOf(f) ?? []));
    expect([...folders].sort()).toEqual(['deer', 'fox', 'owl', 'owlet', 'parent-owl', 'rabbit']);
  });

  it('finds no forbidden import', () => {
    expect(violations(SOURCES)).toEqual([]);
  });

  it('flags a direct builder import, one through a barrel, a procedural body imported outside its entries or by another species, and a SOUNDS import outside audio/sounds.ts', () => {
    const files = {
      'render/three/content/generators/procedural/fox/body.ts': 'export function buildFoxRig() {}',
      'render/three/species/index.ts': "export { buildFoxRig } from '../content/generators/procedural/fox/body';",
      'render/three/species/kit.ts': 'export const shape = 1;',
      'render/three/zoo.ts': "export * from './species';",
      'render/three/actors.ts': "import { buildFoxRig } from './content/generators/procedural/fox/body';\nimport { shape } from './species/kit';",
      'render/three/followers.ts': "import { ACTOR_BUILDERS } from './species';",
      'render/three/hud.ts': "import type { Species } from './content/generators/procedural/fox/body';",
      'render/three/pen.ts': "import { zoo } from './zoo';",
      'render/three/content/generators/fox.ts': "import { buildFoxRig } from './procedural/fox/body';",
      'audio/soundBank.ts': 'export const SOUNDS = {};',
      'audio/AudioEngine.ts': "import { SOUNDS, type SoundId } from './soundBank';",
      'audio/mixer.ts': "import * as bank from './soundBank';",
      'audio/voices.ts': "import type { SoundId } from './soundBank';",
      'audio/sounds.ts': "import { SOUNDS } from './soundBank';",
      'render/three/quoted.ts': 'import { buildFoxRig } from "./content/generators/procedural/fox/body";',
      'render/three/ticked.ts': 'const m = import ( `./content/generators/procedural/fox/body` );',
      'render/three/content/generators/procedural/rabbit/body.ts': 'export const rabbit = 1;',
      'render/three/content/generators/procedural/owl/head.ts': 'export const head = 1;',
      'render/three/content/generators/procedural/owlet/body.ts': "import { head } from '../owl/head';",
      'render/three/content/generators/procedural/deer/body.ts': "import { rabbit } from '../rabbit/body';",
      'render/three/content/generators/followers.ts': "import { rabbit } from './procedural/rabbit/body';",
      'render/three/content/generators/trees.ts': "import { rabbit } from './procedural/rabbit/body';",
      'render/three/actors/view.ts': "import { rabbit } from '../content/generators/procedural/rabbit/body';",
    };
    expect(violations(files)).toEqual([
      'render/three/actors.ts → render/three/content/generators/procedural/fox/body.ts',
      'render/three/followers.ts → render/three/species/index.ts',
      'render/three/pen.ts → render/three/zoo.ts',
      'audio/AudioEngine.ts → audio/soundBank.ts (SOUNDS)',
      'audio/mixer.ts → audio/soundBank.ts (SOUNDS)',
      'render/three/quoted.ts → render/three/content/generators/procedural/fox/body.ts',
      'render/three/ticked.ts → render/three/content/generators/procedural/fox/body.ts',
      'render/three/content/generators/procedural/deer/body.ts → render/three/content/generators/procedural/rabbit/body.ts (another species)',
      'render/three/content/generators/trees.ts → render/three/content/generators/procedural/rabbit/body.ts (not a content entry)',
      'render/three/actors/view.ts → render/three/content/generators/procedural/rabbit/body.ts',
    ]);
  });

  // M9.985 QA (criteria 1–2): the rule above, simulated on the real tree. Deleting a species' folder leaves dangling
  // imports only in its content entries; deleting the shared owl kit, only in the owls' folders.
  it('leaves dangling imports only in the content entries when any one species folder is deleted, and only in the owls when the shared kit is', () => {
    const dangling = (gone: string): string[] => {
      const left = Object.fromEntries(Object.entries(SOURCES).filter(([f]) => folderOf(f) !== gone));
      return [
        ...new Set(
          Object.entries(left).flatMap(([file, src]) =>
            [...oneQuote(src).matchAll(IMPORT)].flatMap((m) => {
              const spec = m[3] ?? m[4] ?? m[5] ?? '';
              return resolve(file, spec, SOURCES) !== null && resolve(file, spec, left) === null ? [file] : [];
            }),
          ),
        ),
      ].sort();
    };
    const folders = [...new Set(Object.keys(SOURCES).flatMap((f) => folderOf(f) ?? []))].sort();
    expect(folders).toEqual(expect.arrayContaining(['deer', 'fox', 'owl', 'owlet', 'rabbit']));
    for (const gone of folders) {
      const broken = dangling(gone);
      expect(broken.length, gone).toBeGreaterThan(0);
      if (SHARED.includes(gone)) for (const f of broken) expect(ENTRIES.includes(f) || (folderOf(f) !== null && folderOf(f) !== gone), `${gone}: ${f}`).toBe(true);
      else expect(broken.filter((f) => !ENTRIES.includes(f)), gone).toEqual([]);
    }
  });

  it('has a generator for every production manifest and a production manifest for every generator', () => {
    const named = loadVisualManifest(false).entries.flatMap((e) => (e.source.kind === 'procedural' ? [e.source.generator] : []));
    expect([...new Set(named)].sort()).toEqual(Object.keys(GENERATORS).sort());
  });
});
