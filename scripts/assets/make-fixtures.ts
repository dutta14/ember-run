/**
 * `npm run assets:fixtures [id…]` (architecture §3): writes the contract fixtures (`content/fixtures/<type>/<id>.json`
 * and `assets/fixtures/<type>/<id>/{high,medium,low}.glb`) from the in-memory model builder. Same input, same bytes:
 * a re-run leaves `git status` clean, and a test holds every committed fixture to this output.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { TIERS, type Tier } from '../../src/content/contract.ts';
import { rockKitBlocks, type BlockSpan } from '../../src/render/shared/rockKitBlocks.ts';
import type { RockFormation } from '../../src/render/shared/rockShelter.ts';
import { buildModel, type Piece } from './models.ts';
import { isMain, ROOT } from './repo.ts';

type V3 = [number, number, number];
type Model = NonNullable<Parameters<typeof buildModel>[0]>;

interface Fixture {
  readonly type: string;
  readonly entry: Record<string, unknown>;
  readonly tiers: Readonly<Record<Tier, Model>>;
}

/** A box in the game frame (+X forward, +Z the animal's right), turned into glTF space like models.ts's bones. */
const box = (bone: string, [x, y, z]: V3, [hx, hy, hz]: V3, rgb: V3): Piece => ({ bone, at: [-z, y, x], half: [hz, hy, hx], rgb });
const COAT: V3 = [0.78, 0.38, 0.14];
const DARK: V3 = [0.25, 0.16, 0.1];
const CREAM: V3 = [0.92, 0.86, 0.76];

/** Two of a piece, one per side (`_r` at +Z in the game frame, `_l` at −Z). */
const pair = (bone: string, [x, y, z]: V3, half: V3, rgb: V3): Piece[] => [box(`${bone}_r`, [x, y, z], half, rgb), box(`${bone}_l`, [x, y, -z], half, rgb)];
const legs = (): Piece[] => [
  ...pair('fore_upper', [0.18, 0.255, 0.062], [0.03, 0.085, 0.03], COAT),
  ...pair('fore_lower', [0.18, 0.085, 0.062], [0.025, 0.085, 0.025], DARK),
  ...pair('hind_upper', [-0.24, 0.275, 0.062], [0.035, 0.105, 0.03], COAT),
  ...pair('hind_lower', [-0.24, 0.085, 0.062], [0.025, 0.085, 0.025], DARK),
];
/** Tail segment `k` hangs off its bone (tail_0 at x −0.35, then every 0.042 m back). */
const tail = (k: number, last: number): Piece => box(`tail_${k}`, [-0.371 - 0.042 * k, 0.465, 0], [0.021, 0.03, 0.03], k === last ? CREAM : COAT);
const tails = (n: number): Piece[] => Array.from({ length: n }, (_, k) => tail(k, n - 1));
const core = (): Piece[] => [box('body', [-0.04, 0.42, 0], [0.24, 0.09, 0.08], COAT), box('head', [0.34, 0.55, 0], [0.08, 0.07, 0.07], COAT), ...legs()];
const detail = (): Piece[] => [box('head', [0.45, 0.52, 0], [0.04, 0.03, 0.035], CREAM), ...pair('ear', [0.315, 0.66, 0.042], [0.015, 0.04, 0.02], DARK), box('hind', [-0.2, 0.4, 0], [0.08, 0.08, 0.085], COAT)];

/** Every tier keeps the full skeleton (tail_0…tail_5) and all three sockets; only the boxes thin out. */
const quadruped = (pieces: Piece[]): Model => ({
  skeleton: 'quadruped',
  tails: 4,
  pieces,
  socketAt: { socket_mouth: [0, -0.03, 0.13], socket_back: [0, 0.1, 0], socket_head: [0, 0.07, 0] },
});

const CRATE = { at: [0, 0.25, 0] as V3, half: [0.25, 0.25, 0.25] as V3 };
const slats = (): Piece[] =>
  [0.1, 0.4].flatMap((y) => [
    { at: [0, y, 0.255] as V3, half: [0.26, 0.03, 0.008] as V3 },
    { at: [0, y, -0.255] as V3, half: [0.26, 0.03, 0.008] as V3 },
    { at: [0.255, y, 0] as V3, half: [0.008, 0.03, 0.26] as V3 },
    { at: [-0.255, y, 0] as V3, half: [0.008, 0.03, 0.26] as V3 },
  ]);
const posts = (): Piece[] => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ at: [0.24 * sx, 0.25, 0.24 * sz] as V3, half: [0.025, 0.25, 0.025] as V3 })));

const BARK: V3 = [0.36, 0.24, 0.15];
const NEEDLES: V3 = [0.16, 0.36, 0.2];
const trunk: Piece = { at: [0, 1.5, 0], half: [0.15, 1.5, 0.15], rgb: BARK, material: 'trunk' };
/** Stacked crown boxes, widest at the bottom, from y = 1.5 to 6. */
const crown = (n: number): Piece[] =>
  Array.from({ length: n }, (_, k) => {
    const h = 4.5 / n / 2;
    const w = 1.4 * (1 - k / n) + 0.2;
    return { at: [0, 1.5 + h * (2 * k + 1), 0] as V3, half: [w, h, w] as V3, rgb: NEEDLES, material: 'foliage' };
  });

const GREY: V3 = [0.46, 0.45, 0.42];

/**
 * Refuge kit fixtures (contract 2, M9.982 WP-0): boxes standing in for each kit piece, at the design spec's sizes
 * (`rockKitBlocks`, which the game's code-built stand-in shares, decision 10), each part's boxes as pieces.
 */
const block = ([x0, x1, y0, y1, z0, z1]: BlockSpan): Piece => ({ at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rgb: GREY });
const KIT_TEX: Record<Tier, number> = { high: 1024, medium: 512, low: 256 };
const blockKit = (formation: RockFormation, t: Tier, stones: number): Model => {
  const k = rockKitBlocks(formation, stones);
  return {
    kit: {
      tex: KIT_TEX[t],
      parts: Object.entries(k.parts).map(([name, b]) => ({ name, pieces: b.map(block) })),
      sockets: k.sockets.map((s) => ({ parent: s.parent, name: s.name, at: [...s.at] as V3 })),
    },
  };
};
const pileKit = (t: Tier, stones: number): Model => blockKit('pile', t, stones);
const knollKit = (t: Tier, stones: number): Model => blockKit('knoll', t, stones);
const kitEntry = (id: string, parts: string[]): Record<string, unknown> => ({
  contract: 2,
  id,
  type: 'refuges',
  sizeClass: 'refuge',
  heightM: 9,
  motion: 'static',
  parts,
  sockets: ['socket_mouth_l', 'socket_mouth_r'],
  critical: false,
  source: { kind: 'authored', tiers: tiersOf(id) },
  licence,
});

const licence = { origin: 'authored', spdx: 'MIT', author: 'Ember Run (scripts/assets/make-fixtures.ts)' };
const tiersOf = (id: string): Record<Tier, string> => Object.fromEntries(TIERS.map((t) => [t, `${id}/${t}.glb`])) as Record<Tier, string>;

export const FIXTURES: Readonly<Record<string, Fixture>> = {
  'test-quadruped': {
    type: 'species',
    entry: {
      contract: 1,
      id: 'test-quadruped',
      type: 'species',
      sizeClass: 'small-animal',
      heightM: 0.7,
      motion: 'skinned',
      skeleton: 'quadruped',
      sockets: ['socket_mouth', 'socket_back', 'socket_head'],
      proceduralMotion: true,
      critical: false,
      source: { kind: 'authored', tiers: tiersOf('test-quadruped') },
      licence,
    },
    tiers: {
      high: quadruped([...core(), ...detail(), ...tails(6)]),
      medium: quadruped([...core(), ...detail(), ...tails(2)]),
      low: quadruped([...core(), ...tails(1)]),
    },
  },
  'test-crate': {
    type: 'props',
    entry: {
      contract: 1,
      id: 'test-crate',
      type: 'props',
      sizeClass: 'prop-small',
      heightM: 0.5,
      motion: 'static',
      critical: false,
      source: { kind: 'authored', tiers: tiersOf('test-crate') },
      licence,
    },
    tiers: {
      high: { pieces: [CRATE, ...slats()], texture: [128, 128], planks: true },
      medium: { pieces: [CRATE, ...posts()], texture: [64, 64], planks: true },
      low: { pieces: [CRATE], texture: [32, 32], planks: true },
    },
  },
  'test-tree': {
    type: 'trees',
    entry: {
      contract: 1,
      id: 'test-tree',
      type: 'trees',
      sizeClass: 'tree',
      heightM: 6,
      motion: 'static',
      critical: false,
      source: { kind: 'authored', tiers: tiersOf('test-tree') },
      licence,
    },
    tiers: {
      high: { pieces: [trunk, ...crown(4)] },
      medium: { pieces: [trunk, ...crown(3)] },
      low: { pieces: [trunk, ...crown(2)] },
    },
  },
  'test-rock-kit': {
    type: 'refuges',
    entry: kitEntry('test-rock-kit', ['core_low', 'core_tall', 'trail_l', 'trail_m', 'trail_s']),
    tiers: { high: pileKit('high', 3), medium: pileKit('medium', 1), low: pileKit('low', 0) },
  },
  'test-rock-kit-knoll': {
    type: 'refuges',
    entry: kitEntry('test-rock-kit-knoll', ['core_low', 'core_tall', 'shoulder_l', 'shoulder_r', 'cap_l', 'cap_r']),
    tiers: { high: knollKit('high', 3), medium: knollKit('medium', 1), low: knollKit('low', 0) },
  },
};

/** Repo-relative path → bytes for one fixture: its entry JSON and its three tier files. */
export async function buildFixture(id: string): Promise<Record<string, Uint8Array>> {
  const f = FIXTURES[id];
  if (!f) throw new Error(`no fixture "${id}"; known: ${Object.keys(FIXTURES).join(', ')}`);
  const out: Record<string, Uint8Array> = { [`content/fixtures/${f.type}/${id}.json`]: new TextEncoder().encode(`${JSON.stringify(f.entry, null, 2)}\n`) };
  for (const t of TIERS) out[`assets/fixtures/${f.type}/${id}/${t}.glb`] = await buildModel(f.tiers[t]);
  return out;
}

async function main(): Promise<void> {
  const ids = process.argv.slice(2);
  for (const id of ids.length > 0 ? ids : Object.keys(FIXTURES))
    for (const [path, bytes] of Object.entries(await buildFixture(id))) {
      mkdirSync(dirname(join(ROOT, path)), { recursive: true });
      writeFileSync(join(ROOT, path), bytes);
      console.log(`${path} (${bytes.length.toLocaleString('en-US')} B)`);
    }
}

if (isMain(import.meta.url)) await main();
