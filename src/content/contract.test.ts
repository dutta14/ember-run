import { Group, MeshBasicMaterial } from 'three';
import { buildFoxRig, foxGeometry } from '../render/three/content/generators/procedural/fox/body';
import doc from '../../docs/design/asset-contract.md?raw';
import { BIRD_BONES, BUDGETS, GENERATORS, KIT_CORES, KIT_MATERIAL, KIT_SOCKETS, KIT_WINGS, LICENCES, QUADRUPED_BONES, SIZE_CLASSES, SOCKETS, SOUND_GENERATOR, TREE_MATERIALS } from './contract';

describe('contract v1 quadruped skeleton', () => {
  const rig = buildFoxRig(new Group(), new MeshBasicMaterial(), [], foxGeometry(false));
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

describe('docs/design/asset-contract.md', () => {
  it('says which contract version it is', () => {
    expect(doc).toContain('**Contract 2.**');
  });

  it('names every bone, socket, size class, tree material, generator, kit part and allowed licence in contract.ts', () => {
    const names = [...QUADRUPED_BONES, ...BIRD_BONES]
      .map(([name]) => name)
      .concat(SOCKETS, SIZE_CLASSES, LICENCES, TREE_MATERIALS, GENERATORS, SOUND_GENERATOR, KIT_CORES, KIT_WINGS.pile, KIT_WINGS.knoll, KIT_SOCKETS, KIT_MATERIAL);
    expect(names.filter((n) => !doc.includes(`\`${n}\``))).toEqual([]);
  });

  it('lists every budget number, formatted as the validator prints it (texture sides ungrouped, like 1024×2048)', () => {
    const shown = Object.values(BUDGETS).flatMap((tiers) =>
      Object.values(tiers).flatMap((b) => [b.triangles, b.bones, b.bytes].map((n) => n.toLocaleString('en-US')).concat(String(b.texture))),
    );
    expect(shown.filter((n) => !doc.includes(n))).toEqual([]);
  });
});
