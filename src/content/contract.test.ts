import { Group, MeshBasicMaterial } from 'three';
import { buildFoxRig } from '../render/three/species/fox';
import { QUADRUPED_BONES } from './contract';

describe('contract v1 quadruped skeleton', () => {
  const rig = buildFoxRig(new Group(), new MeshBasicMaterial(), []);
  const named = QUADRUPED_BONES.map(([name]) => name);

  it('is the fox rig parent table, bone for bone, up to tail_0', () => {
    QUADRUPED_BONES.forEach(([, parent], i) => {
      const fromFox = rig.bones.indexOf(rig.bones[i]?.parent as (typeof rig.bones)[number]);
      expect([named[i], fromFox < 0 ? null : named[fromFox]]).toEqual([named[i], parent]);
    });
  });

  it('puts _r bones on the near side (+Z in game space), as the fox does', () => {
    for (const side of ['fore_upper', 'hind_upper']) {
      expect(rig.bones[named.indexOf(`${side}_r`)]?.position.z).toBeGreaterThan(0);
      expect(rig.bones[named.indexOf(`${side}_l`)]?.position.z).toBeLessThan(0);
    }
    expect(rig.bones[named.indexOf('ear_r')]?.position.z).toBeGreaterThan(0);
  });
});
