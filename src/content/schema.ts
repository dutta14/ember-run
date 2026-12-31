import {
  CONTRACTS,
  GENERATORS,
  KIT_CORES,
  KIT_SOCKETS,
  KIT_WINGS,
  LICENCES,
  SIZE_CLASSES,
  SOCKETS,
  SOUND_GENERATOR,
  TIERS,
  type GeneratorName,
  type KitPartName,
  type KitSocketName,
  type SizeClass,
  type SocketName,
  type Tier,
} from './contract.ts';

/** Folders under `content/` (and `content/fixtures/`); an entry's `type` is its folder. */
export const CONTENT_TYPES = ['species', 'trees', 'props', 'refuges', 'scenery', 'audio'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
const MOTIONS = ['skinned', 'parts', 'static', 'clips'] as const;
const SKELETONS = ['quadruped', 'bird'] as const;
const ORIGINS = ['authored', 'generated', 'licensed'] as const;

export interface AuthoredSource {
  readonly kind: 'authored';
  /** Paths relative to `assets/<type>/` (or `assets/fixtures/<type>/` for a fixture). */
  readonly tiers: Readonly<Record<Tier, string>>;
}
export interface ProceduralSource {
  readonly kind: 'procedural';
  /** A model generator, or `sfx` for every audio entry. */
  readonly generator: GeneratorName | typeof SOUND_GENERATOR;
  /** The one open object in the schema: the generator validates it. */
  readonly params: Readonly<Record<string, unknown>>;
}
interface LicenceInput {
  readonly url: string;
  readonly licence: string;
  readonly author: string;
}
interface Licence {
  readonly origin: (typeof ORIGINS)[number];
  readonly spdx: string;
  readonly author: string;
  /** `generated` only: the tool, the plan it ran, and every input it was given. */
  readonly tool?: string;
  readonly plan?: string;
  readonly inputs?: readonly LicenceInput[];
}

/** Contract 2 entry (architecture §4). Presentation facts only: nothing here ever feeds the sim. */
export interface ContentEntry {
  readonly contract: number;
  readonly id: string;
  readonly type: ContentType;
  /** Required for every type but `audio` (decision 14). */
  readonly sizeClass?: SizeClass;
  readonly heightM?: number;
  readonly motion?: (typeof MOTIONS)[number];
  readonly skeleton?: (typeof SKELETONS)[number];
  readonly sockets?: readonly (SocketName | KitSocketName)[];
  /** Contract 2: a refuge kit's pieces, named top-level nodes in every tier's file (§7). */
  readonly parts?: readonly KitPartName[];
  readonly clips?: readonly string[];
  readonly proceduralMotion?: boolean;
  readonly critical: boolean;
  readonly source: AuthoredSource | ProceduralSource;
  readonly licence: Licence;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const has = (list: readonly string[], v: unknown): boolean => typeof v === 'string' && list.includes(v);
const TOP = ['contract', 'id', 'type', 'sizeClass', 'heightM', 'motion', 'skeleton', 'sockets', 'parts', 'clips', 'proceduralMotion', 'critical', 'source', 'licence'];
const ALL_WINGS: readonly string[] = [...KIT_WINGS.pile, ...KIT_WINGS.knoll];

/** `content/[fixtures/]<folder>/<name>.json` → folder and name; null for any other path. */
export function entryPath(path: string): { folder: string; name: string; fixture: boolean } | null {
  const m = /^content\/(fixtures\/)?([^/]+)\/([^/]+)\.json$/.exec(path);
  return m ? { fixture: m[1] !== undefined, folder: m[2] ?? '', name: m[3] ?? '' } : null;
}

/** Collects problem lines for one file; the helpers return whether the value passed. */
class Problems {
  readonly lines: string[] = [];
  private readonly path: string;
  constructor(path: string) {
    this.path = path;
  }
  say(m: string): false {
    this.lines.push(`${this.path}: ${m}`);
    return false;
  }
  closed(o: Json, keys: readonly string[], at: string): void {
    for (const k of Object.keys(o)) if (!keys.includes(k)) this.say(`unknown key "${at}${k}" (manifests are closed; gameplay values belong in rules tables)`);
  }
  need(o: Json, k: string, at = ''): boolean {
    return o[k] === undefined ? this.say(`missing required key "${at}${k}"`) : true;
  }
  bad(k: string, what: string, v: unknown): false {
    return this.say(`"${k}" must be ${what} (got ${JSON.stringify(v)})`);
  }
  pick(o: Json, k: string, list: readonly string[], at = ''): void {
    if (o[k] !== undefined && !has(list, o[k])) this.bad(at + k, `one of ${list.join(', ')}`, o[k]);
  }
}

/** Lowercase letters, digits, `_` and `-`, starting with a letter or digit (also CI's `changed-ids.ts` output rule). */
export const SAFE_ID = /^[a-z0-9][a-z0-9_-]*$/;

/** Every problem with `json` as the entry at repo-relative `path`, one line each in the §4 format. Never throws. */
export function validateEntry(json: unknown, path: string): string[] {
  const p = new Problems(path);
  if (!isObj(json)) return [`${path}: must be a JSON object`];
  p.closed(json, TOP, '');
  if (p.need(json, 'contract') && !CONTRACTS.includes(json.contract as number)) p.say(`contract ${JSON.stringify(json.contract)} is not supported (this build accepts ${CONTRACTS.join(' or ')})`);

  const where = entryPath(path);
  if (!where) p.say('not under content/<type>/ or content/fixtures/<type>/');
  if (p.need(json, 'id')) {
    if (!isStr(json.id)) p.bad('id', 'a string', json.id);
    // The CI's `asset-plan` prints ids into a job matrix, so they stay in this safe set (`scripts/assets/changed-ids.ts`).
    else if (!SAFE_ID.test(json.id)) p.say(`id ${JSON.stringify(json.id)} is not [a-z0-9_-]`);
    else if (where && json.id !== where.name) p.say(`id "${json.id}" does not match file name "${where.name}"`);
  }
  if (p.need(json, 'type')) {
    p.pick(json, 'type', CONTENT_TYPES);
    if (has(CONTENT_TYPES, json.type) && where && json.type !== where.folder) p.say(`type "${String(json.type)}" does not match folder "${where.folder}"`);
  }

  const audio = json.type === 'audio';
  for (const k of ['sizeClass', 'heightM', 'motion']) if (!audio) p.need(json, k);
  p.pick(json, 'sizeClass', SIZE_CLASSES);
  if (json.heightM !== undefined && !(typeof json.heightM === 'number' && json.heightM > 0)) p.bad('heightM', 'a positive number of metres', json.heightM);
  p.pick(json, 'motion', MOTIONS);
  if (json.motion === 'skinned') p.need(json, 'skeleton');
  p.pick(json, 'skeleton', SKELETONS);
  if (json.clips !== undefined && !(Array.isArray(json.clips) && json.clips.every(isStr))) p.bad('clips', 'a list of clip names', json.clips);
  else if (json.motion === 'clips' && p.need(json, 'clips') && (json.clips as unknown[]).length === 0) p.bad('clips', 'a non-empty list of clip names', json.clips);
  if (json.parts !== undefined) validateKit(json, p);
  else if (json.sockets !== undefined && !(Array.isArray(json.sockets) && json.sockets.every((s) => has(SOCKETS, s)) && new Set(json.sockets).size === json.sockets.length)) {
    p.bad('sockets', `a list of distinct names from ${SOCKETS.join(', ')}`, json.sockets);
  }
  for (const k of ['proceduralMotion', 'critical']) if (json[k] !== undefined && typeof json[k] !== 'boolean') p.bad(k, 'true or false', json[k]);
  p.need(json, 'critical');

  if (p.need(json, 'source')) validateSource(json.source, audio, p);
  if (isObj(json.source) && json.source.kind === 'authored' && isStr(json.id)) {
    if (json.skeleton === 'bird') p.say(`authored "${json.id}" needs the bird binding (M16 A2); contract v1.1 accepts procedural birds only`);
    if (json.type === 'scenery') p.say(`authored "${json.id}" has no consumer until M16.1; contract v1.1 accepts procedural scenery only`);
  }
  if (p.need(json, 'licence')) validateLicence(json.licence, p);
  return p.lines;
}

/**
 * Contract 2 refuge kit (§7, §8): `contract` 2, a static authored `refuges` entry, both cores and one wing family
 * (the knoll's with a cap), and exactly the two mouth sockets.
 */
function validateKit(json: Json, p: Problems): void {
  const parts = json.parts;
  if (json.contract !== 2) p.say('"parts" needs contract 2');
  if (json.type !== 'refuges' || json.motion !== 'static' || (isObj(json.source) && json.source.kind !== 'authored')) p.say('"parts" is for authored static refuge kits only');
  if (!(Array.isArray(parts) && parts.length > 0 && parts.every(isStr) && new Set(parts).size === parts.length)) {
    return void p.bad('parts', 'a non-empty list of distinct node names', parts);
  }
  for (const n of parts) if (!has(KIT_CORES, n) && !ALL_WINGS.includes(n)) p.say(`part "${n}" is not a kit part name (${[...KIT_CORES, ...ALL_WINGS].join(', ')})`);
  for (const c of KIT_CORES) if (!parts.includes(c)) p.say(`kit is missing part "${c}"`);
  const wings = parts.filter((n) => ALL_WINGS.includes(n));
  const family = wings.every((n) => has(KIT_WINGS.pile, n)) ? 'pile' : wings.every((n) => has(KIT_WINGS.knoll, n)) ? 'knoll' : null;
  if (wings.length === 0 || family === null) p.say('a kit\'s wings are one family: trail_* (pile) or shoulder_* and cap_* (knoll)');
  else if (family === 'knoll' && !wings.some((n) => n.startsWith('cap_'))) p.say('a knoll kit needs a cap_l or cap_r (the knoll always ends in a cap)');
  const sockets = json.sockets;
  if (!(Array.isArray(sockets) && sockets.length === KIT_SOCKETS.length && KIT_SOCKETS.every((s) => sockets.includes(s)))) p.bad('sockets', `${KIT_SOCKETS.join(' and ')} on a kit`, sockets);
}

function validateSource(src: unknown, audio: boolean, p: Problems): void {
  if (!isObj(src)) return void p.bad('source', 'an object', src);
  if (!p.need(src, 'kind', 'source.')) return;
  p.pick(src, 'kind', ['authored', 'procedural'], 'source.');
  if (src.kind === 'authored') {
    if (audio) p.say('authored audio needs a milestone decision (contract v1 accepts procedural audio only)');
    p.closed(src, ['kind', 'tiers'], 'source.');
    if (!p.need(src, 'tiers', 'source.')) return;
    const tiers = src.tiers;
    if (!isObj(tiers)) return void p.bad('source.tiers', 'an object', tiers);
    p.closed(tiers, TIERS, 'source.tiers.');
    for (const t of TIERS) {
      const f = tiers[t];
      if (p.need(tiers, t, 'source.tiers.') && !(isStr(f) && f.endsWith('.glb') && !f.startsWith('/') && !f.split('/').includes('..'))) {
        p.bad(`source.tiers.${t}`, 'a relative path to a .glb', f);
      }
    }
  } else if (src.kind === 'procedural') {
    p.closed(src, ['kind', 'generator', 'params'], 'source.');
    if (p.need(src, 'generator', 'source.')) p.pick(src, 'generator', audio ? [SOUND_GENERATOR] : GENERATORS, 'source.');
    if (p.need(src, 'params', 'source.') && !isObj(src.params)) p.bad('source.params', 'an object', src.params);
  }
}

function validateLicence(lic: unknown, p: Problems): void {
  if (!isObj(lic)) return void p.bad('licence', 'an object', lic);
  p.closed(lic, ['origin', 'spdx', 'author', 'tool', 'plan', 'inputs'], 'licence.');
  if (p.need(lic, 'origin', 'licence.')) p.pick(lic, 'origin', ORIGINS, 'licence.');
  if (p.need(lic, 'spdx', 'licence.') && !has(LICENCES, lic.spdx)) {
    p.say(`licence ${JSON.stringify(lic.spdx)} does not allow public redistribution (allowed: ${LICENCES.join(', ')})`);
  }
  if (p.need(lic, 'author', 'licence.') && !isStr(lic.author)) p.bad('licence.author', 'a string', lic.author);
  if (lic.origin !== 'generated') return;
  for (const k of ['tool', 'plan', 'inputs']) if (lic[k] === undefined) p.say(`generated assets need licence.${k}`);
  if (lic.inputs === undefined) return;
  if (!Array.isArray(lic.inputs) || lic.inputs.length === 0) return void p.bad('licence.inputs', 'a non-empty list', lic.inputs);
  lic.inputs.forEach((input: unknown, i) => {
    const at = `licence.inputs[${i}].`;
    if (!isObj(input)) return void p.bad(at.slice(0, -1), 'an object', input);
    p.closed(input, ['url', 'licence', 'author'], at);
    for (const k of ['url', 'licence', 'author']) p.need(input, k, at);
  });
}
