import { Color, DataTexture, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { applyMood, createActorLook } from '../look';
import { createFogUniforms } from '../materials';
import { MaterialAdapter } from './adaptMaterial';
import { MATERIALS_3D } from '../../../config/look/three/scene';

const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };
const look = (): ReturnType<typeof createActorLook> => createActorLook(ctx.fog, MATERIALS_3D.DEFAULT_LOOK_SPEC, ctx.ember, 'content');

/** Run a material's onBeforeCompile on a minimal shader and return the uniforms it installed. */
function compiled(m: MeshLambertMaterial | MeshBasicMaterial): Record<string, unknown> {
  const shader = {
    uniforms: {},
    vertexShader: '#include <project_vertex>',
    fragmentShader: '#include <fog_fragment>\n#include <emissivemap_fragment>\n#include <color_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, null as never);
  return shader.uniforms;
}

describe('adaptMaterial.ts (K11)', () => {
  it('keeps base colour, its texture and the normal map, and drops metallic, roughness and emissive', () => {
    const map = new DataTexture();
    const normalMap = new DataTexture();
    const src = new MeshStandardMaterial({ color: 0x336699, map, normalMap, metalness: 1, roughness: 0.1, emissive: 0xff0000 });
    const { lit, contour } = new MaterialAdapter(ctx, look()).adapt(src, true);
    expect(lit).toBeInstanceOf(MeshLambertMaterial);
    expect([lit.map, lit.normalMap, lit.color.getHex(), lit.vertexColors]).toEqual([map, normalMap, 0x336699, true]);
    expect(lit.emissive.getHex()).toBe(0);
    expect('metalness' in lit).toBe(false);
    expect(contour?.map).toBe(map);
    expect(contour?.color.getHex()).toBe(0x336699);
  });

  it('carries the same patch uniforms as a procedural actor material, on the handle look so the mood drives it', () => {
    const l = look();
    const { lit, contour } = new MaterialAdapter(ctx, l).adapt(new MeshStandardMaterial(), false);
    const mine = compiled(lit);
    expect(Object.keys(mine).sort()).toEqual(Object.keys(compiled(l.lit)).sort());
    expect(Object.keys(compiled(contour as MeshBasicMaterial)).sort()).toEqual(Object.keys(compiled(l.contour as MeshBasicMaterial)).sort());
    expect(lit.customProgramCacheKey()).toBe(l.lit.customProgramCacheKey());
    applyMood(l, { n: 1, s: 0, soak: 0, bgL: null, dt: 1 });
    expect(mine.uWarmI).toBe(l.uniforms.uWarmI);
    expect(l.uniforms.uWarmI.value).toBeGreaterThan(0);
  });

  it('adapts each source material once per vertex-colour use, and dispose frees what it made', () => {
    const a = new MaterialAdapter(ctx, look());
    const src = new MeshStandardMaterial();
    const first = a.adapt(src, false);
    expect(a.adapt(src, false)).toBe(first);
    expect(a.adapt(src, true)).not.toBe(first);
    const freed = vi.fn();
    first.lit.addEventListener('dispose', freed);
    a.dispose();
    expect(freed).toHaveBeenCalledTimes(1);
  });
});
