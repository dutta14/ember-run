/**
 * The registry check (S1 architecture §6.3): the studio names no key itself, every value it shows is a number the
 * game reads, and every look value in the Characters modules is either shown under an animal or left out by name.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listTunables, locate } from '../config/registry';
import { ANIMALS, EXCLUDED, RULES, characterKeys, placementOf, tunables, valueOf } from './registry';

const STUDIO_SRC = join(__dirname, '../../studio/src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

/** Any string literal in `text` that is a registry key or a key prefix ('foxColors.' or 'actorArt.LOOK'). */
function hardCodedKeys(text: string, keys: readonly string[]): string[] {
  const tables = new Set(keys.map((k) => k.split('.')[0]));
  const all = new Set(keys);
  const out: string[] = [];
  for (const m of text.matchAll(/(['"`])([A-Za-z][\w.]*)\1/g)) {
    const s = m[2] ?? '';
    const head = s.split('.')[0] ?? '';
    if (all.has(s) || (s.includes('.') && tables.has(head))) out.push(s);
  }
  return out;
}

describe('studio registry', () => {
  const keys = listTunables().map((e) => e.key);

  it('has no hard-coded keys in the studio app', () => {
    // Tests name real keys on purpose (a fixture row); the app itself reads every key from the registry.
    const app = files(STUDIO_SRC).filter((f) => !/\.test\.tsx?$|[\\/]test[\\/]/.test(f));
    expect(app.length).toBeGreaterThan(10);
    const found = app.flatMap((f) => hardCodedKeys(readFileSync(f, 'utf8'), keys).map((k) => `${f}: ${k}`));
    expect(found).toEqual([]);
  });

  it('catches a hard-coded key (fixture)', () => {
    expect(hardCodedKeys(`setValue('foxColors.rim', 1); const p = "actorArt.LOOK";`, keys)).toEqual(['foxColors.rim', 'actorArt.LOOK']);
    expect(hardCodedKeys(`t('studio.save.title'); const s = 'fox';`, keys)).toEqual([]);
  });

  it('shows only numbers the game reads, each with its place in the file', () => {
    for (const a of ANIMALS)
      for (const t of tunables(a)) {
        expect(Number.isFinite(valueOf(t.key)), t.key).toBe(true);
        expect(locate(t.key).module).toMatch(/^look\//);
      }
  });

  it('places or names the exclusion of every look value in the Characters modules', () => {
    const missing = characterKeys().filter((k) => !k.placement && !Object.keys(EXCLUDED).some((p) => k.key === p || k.key.startsWith(`${p}.`)));
    expect(missing.map((k) => k.key)).toEqual([]);
  });

  it('shows something for every animal, and every rule still matches a key', () => {
    for (const a of ANIMALS) expect(tunables(a).length, a).toBeGreaterThan(20);
    const unused = RULES.filter(([p]) => !keys.some((k) => k === p || k.startsWith(`${p}.`))).map(([p]) => p);
    expect(unused).toEqual([]);
  });

  it('shows values shared by several animals under each of them', () => {
    const shared = characterKeys().filter((k) => (k.placement?.animals.length ?? 0) > 1);
    expect(shared.length).toBeGreaterThan(0);
    const under = new Map(ANIMALS.map((a) => [a, new Set(tunables(a).map((t) => t.key))]));
    for (const k of shared) for (const a of k.placement?.animals ?? []) expect(under.get(a)?.has(k.key), `${k.key} under ${a}`).toBe(true);
  });

  it('shows no rules value under any animal, so the M13.5 pre-heat keys need no drawn check', () => {
    const rules = new Set(listTunables().filter((e) => e.group === 'rules').map((e) => e.key));
    for (const k of ['fox.PRE_HEAT_RANGE', 'fox.PRE_HEAT_GAIN', 'fox.PRE_HEAT_CEIL']) expect(rules.has(k), k).toBe(true);
    for (const a of ANIMALS) expect(tunables(a).filter((t) => rules.has(t.key)).map((t) => t.key), a).toEqual([]);
  });

  it('leaves out excluded keys', () => {
    expect(placementOf('actorArt.LOOK.sensor')).toBeNull();
    expect(Object.keys(EXCLUDED).every((p) => !keys.some((k) => (k === p || k.startsWith(`${p}.`)) && placementOf(k)) || RULES.some(([r]) => r.startsWith(`${p}.`)))).toBe(true);
  });

  it("places each animal colour under every animal whose species code reads it", () => {
    // M9.985: each body's procedural folder; the owls' shared head and plumage (`owl/`) is read by both owls.
    const bodies = { rabbit: ['rabbit/body'], deer: ['deer/body'], owlet: ['owl/head', 'owlet/body', 'parent-owl/body'] } as const;
    for (const [a, files] of Object.entries(bodies)) {
      const text = files.map((f) => readFileSync(join(__dirname, `../render/three/content/generators/procedural/${f}.ts`), 'utf8')).join('\n');
      for (const [, name] of text.matchAll(/PALETTE\.FIXED\.(\w+)/g)) {
        const p = placementOf(`palette.FIXED.${name}`);
        // The owl files build both owls; which of the two draws a colour is the shown-means-drawn check's to say.
        const readers: readonly string[] = a === 'owlet' ? ['owlet', 'parentOwl'] : [a];
        if (p) expect(p.animals.some((x) => readers.includes(x)), `palette.FIXED.${name} read by ${a}`).toBe(true);
      }
    }
    expect(tunables('deer').map((t) => t.key)).toContain('palette.FIXED.foxCream');
  });

  it('shows the shared look values (actorArt.LOOK) under every animal', () => {
    for (const a of ANIMALS) expect(tunables(a).map((t) => t.key), a).toContain('actorArt.LOOK.liftMax');
  });

  it("lists only colours in the parent owl's Colour section", () => {
    const notColour = tunables('parentOwl').filter((t) => t.section === 'colour' && t.kind !== 'color');
    expect(notColour.map((t) => t.key)).toEqual([]);
  });
});

describe('P16: the actor shader values once baked at load (M9.985 decision 25)', () => {
  const KEYS = ['actorArt.LOOK.ember.r', 'actorArt.LOOK.ember.i', 'actorArt.LOOK.soak.sheenPow', 'actorArt.LOOK.soak.sheenI', 'actorArt.LOOK.contour.maxL'];

  /** The fragment text a look's lit body and contour compile to. */
  async function compiledText(): Promise<string> {
    const { Color, Vector4 } = await import('three');
    const { createActorLook } = await import('../render/three/look');
    const { createFogUniforms } = await import('../render/three/materials');
    const l = createActorLook(createFogUniforms(), { contour: 'large', coat: 0xe07a3a, length: 0.8 }, { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } }, 'p16');
    const text = [l.lit, l.contour].map((m) => {
      const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <emissivemap_fragment>\n#include <color_fragment>', defines: {} };
      m?.onBeforeCompile(shader as never, null as never);
      return `${shader.fragmentShader}|${m?.customProgramCacheKey()}`;
    });
    l.dispose();
    return text.join('\n');
  }

  it.each(KEYS)('%s reaches a rebuilt look with no reload, and is no longer left out as baked', async (key) => {
    const { setValue } = await import('./registry');
    const was = valueOf(key);
    const before = await compiledText();
    try {
      setValue(key, was + 0.123);
      const after = await compiledText();
      expect(after).not.toBe(before);
      expect(after).toContain((was + 0.123).toFixed(key.endsWith('sheenPow') ? 2 : 3));
    } finally {
      setValue(key, was);
    }
    expect(placementOf(key)).not.toBeNull();
  });
});
