"""
Ember Run M9.982: preview renders of the rock refuge kits from the game's camera (art direction only).

    Blender -b --factory-startup --python assets/src/refuge-rock/preview.py -- \
        --formation pile|knoll --layout core_tall|assembled|pieces --light neutral|orange \
        [--mockup <png>] [--out assets/src/refuge-rock/preview/<name>.png] [--tier high]

Imports the exported `.glb` (what the game loads), lays the pieces out, and renders side-on from slightly above
(vertical FOV 30°, pitch -8°, framed like `scripts/m998-shots.mjs`): the ground line at about 2/3 of the frame
height, about 70 px per metre at 1672 px wide. The light approximates the game's look: a hemisphere (sky 0xcfe0e4,
ground 0x34442f) plus a calm sun 0xffe2b8 from the upper right; `orange` swaps the sun for a low ember-orange side
light from the left. When `--mockup` is given the render is composited beside it. Outputs go to the gitignored
preview folder; this script is never part of the asset build (build.py reads no image).
"""

import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'refuges')

W, H = 1672, 941
VFOV = 30.0
PITCH = -8.0
PX_PER_M = 70.0
GROUND_FRAC = 0.66

# Assembled examples for a 25 m span: (part, x of the part's origin, mirrored). Wings are authored for the right side.
LAYOUTS = {
    'pile': [('core_tall', 0.0, False), ('trail_l', 11.6, False), ('trail_m', 16.9, False), ('trail_s', 20.8, False),
             ('trail_m', -10.9, True), ('trail_s', -14.6, True)],
    'knoll': [('core_tall', 0.0, False), ('shoulder_r', 10.2, False), ('cap_r', 15.9, False),
              ('shoulder_l', -9.3, True), ('cap_l', -14.4, True)],
}


def lin(h):
    out = []
    for s in ((h >> 16) & 255, (h >> 8) & 255, h & 255):
        c = s / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def setup_scene(light, cam_x, yaw=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 48
    s.cycles.use_denoising = True
    # The game has no bounce light (Lambert + hemisphere + sun): direct light only, the world counted as direct.
    s.cycles.max_bounces = 0
    s.render.resolution_x = W
    s.render.resolution_y = H
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    # World: hemisphere ambient, sky above (+Y up in these coordinates) and dark green below.
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    nt.links.new(sep.outputs[1], mr.inputs[0])
    mr.inputs[1].default_value = -1.0
    mr.inputs[2].default_value = 1.0
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(mr.outputs[0], mix.inputs[0])
    # The pine biome's light (src/biomes/pine/presentation.ts): calm, and the mid-fire step for `orange`. A three.js
    # light of intensity I gives albedo·I·cosθ/π, as a Cycles sun of strength I; a hemisphere of intensity I matches a
    # world of strength I/π.
    calm = light == 'neutral'
    mix.inputs[6].default_value = (*lin(0x34442f if calm else 0x4a3226), 1)
    mix.inputs[7].default_value = (*lin(0xcfe0e4 if calm else 0xd6b0a0), 1)
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = (1.0 if calm else 0.75) / math.pi
    nt.links.new(mix.outputs[2], bg.inputs['Color'])
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs[0], out.inputs['Surface'])
    sd = bpy.data.lights.new('sun', 'SUN')
    if calm:
        sd.color = lin(0xffe2b8)
        sd.energy = 2.0
        d = Vector((-0.5, -0.78, -0.38))  # travelling down and left: high from the right, slightly from the front
    else:
        sd.color = lin(0xffb070)
        sd.energy = 1.25
        d = Vector((0.85, -0.3, -0.42))  # the fire front's side: light travels left to right
    sd.angle = math.radians(2)
    sun = bpy.data.objects.new('sun', sd)
    s.collection.objects.link(sun)
    sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if not calm:
        # The apron's fire light: low, warm, from the left and front, reaching the lower couple of metres.
        for i, (px, pz) in enumerate(((-16.0, 6.0), (-6.0, 7.5))):
            pl = bpy.data.lights.new(f'fire{i}', 'POINT')
            pl.color = lin(0xff7a30)
            pl.energy = 4000.0
            pl.shadow_soft_size = 1.0
            po = bpy.data.objects.new(f'fire{i}', pl)
            s.collection.objects.link(po)
            po.location = (px, 0.8, pz)
    # Ground: a flat meadow at y = 0.
    me = bpy.data.meshes.new('ground')
    g = 200.0
    me.from_pydata([(-g, 0, -g), (g, 0, -g), (g, 0, g), (-g, 0, g)], [], [(0, 3, 2, 1)])
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    b = gm.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(0x4a5a26), 1)
    b.inputs['Roughness'].default_value = 1.0
    me.materials.append(gm)
    ob = bpy.data.objects.new('ground', me)
    s.collection.objects.link(ob)
    # Camera: identity looks down -Z with +Y up, which is exactly the game's view of the kit's front.
    cd = bpy.data.cameras.new('cam')
    cd.sensor_fit = 'VERTICAL'
    cd.angle_y = math.radians(VFOV)
    cam = bpy.data.objects.new('cam', cd)
    s.collection.objects.link(cam)
    s.camera = cam
    hfov = 2 * math.atan(math.tan(math.radians(VFOV) / 2) * W / H)
    dist = (W / PX_PER_M) / (2 * math.tan(hfov / 2))
    below = math.degrees(math.atan((GROUND_FRAC - 0.5) * 2 * math.tan(math.radians(VFOV) / 2)))
    h = dist * math.tan(math.radians(-PITCH + below))
    # --yaw orbits the camera about the vertical through (cam_x, 0): the game's ±35° see-through check.
    y = math.radians(yaw)
    cam.location = (cam_x + dist * math.sin(y), h, dist * math.cos(y))
    cam.rotation_euler = (math.radians(PITCH), y, 0)
    return s


def load_parts(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    # The importer converts glTF +Y up to Blender +Z up; undo that so the kit stays in its own (+Y up) axes.
    parts = {}
    for o in new:
        if o.type == 'MESH':
            parts[o.name.split('.')[0]] = o
    return parts


def place(parts, layout, facts):
    """Put each part's face line on z = 0; a core's mouth centre (its sockets' midpoint) on the given x."""
    used = {}
    for nm, x, mirror in layout:
        src = parts[nm]
        if nm in used:
            ob = src.copy()
            bpy.context.scene.collection.objects.link(ob)
        else:
            ob = src
            used[nm] = True
        f = facts[nm]
        ox = 0.0
        if 'sockets' in f:
            ox = (f['sockets']['socket_mouth_l'][0] + f['sockets']['socket_mouth_r'][0]) / 2
        mx = Matrix.Scale(-1, 4, (1, 0, 0)) if mirror else Matrix()
        # The importer turned glTF +Y up into Blender +Z up; -90° about X takes the part back to the kit's frame.
        ob.matrix_world = Matrix.Translation((x, 0, -f['face_z'])) @ mx @ Matrix.Translation((-ox, 0, 0)) @ \
            Matrix.Rotation(math.radians(-90), 4, 'X')
    for nm, o in parts.items():
        if nm not in used:
            o.hide_render = True


def composite(render_path, mockup, out_path, label_h=0):
    r = bpy.data.images.load(render_path)
    m = bpy.data.images.load(mockup)
    rw, rh = r.size
    mw, mh = m.size
    rp = np.array(r.pixels[:], dtype=np.float32).reshape(rh, rw, 4)
    mp = np.array(m.pixels[:], dtype=np.float32).reshape(mh, mw, 4)
    if (mw, mh) != (rw, rh):
        m.scale(rw, rh)
        mp = np.array(m.pixels[:], dtype=np.float32).reshape(rh, rw, 4)
    gap = 12
    out = np.ones((rh, rw * 2 + gap, 4), dtype=np.float32)
    out[:, :mw if mw == rw else rw] = mp
    out[:, rw + gap:] = rp
    img = bpy.data.images.new('cmp', rw * 2 + gap, rh, alpha=True)
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = out_path
    img.file_format = 'PNG'
    img.save()


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--formation', default='pile')
    ap.add_argument('--layout', default='core_tall')
    ap.add_argument('--light', default='neutral')
    ap.add_argument('--tier', default='high')
    ap.add_argument('--mockup', default='')
    ap.add_argument('--cam-x', type=float, default=None)
    ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--out', default='')
    ap.add_argument('--yaw', type=float, default=0.0)
    a = ap.parse_args(argv)
    out = a.out or os.path.join(HERE, 'preview', f'{a.formation}-{a.layout}-{a.tier}-{a.light}.png')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cam_x = a.cam_x if a.cam_x is not None else 2.0
    s = setup_scene(a.light, cam_x, a.yaw)
    s.cycles.samples = a.samples
    parts = load_parts(os.path.join(KITS, f'refuge-rock-{a.formation}', f'{a.tier}.glb'))
    with open(os.path.join(HERE, f'layout-{a.formation}.json')) as fh:
        facts = json.load(fh)
    if a.layout == 'assembled':
        place(parts, LAYOUTS[a.formation], facts)
    elif a.layout == 'pieces':
        names = sorted(parts)
        x = -18.0
        lay = []
        for nm in names:
            bb = [parts[nm].matrix_world @ Vector(c) for c in parts[nm].bound_box]
            wdt = max(v.x for v in bb) - min(v.x for v in bb)
            lay.append((nm, x + wdt / 2 - (max(v.x for v in bb) + min(v.x for v in bb)) / 2, False))
            x += wdt + 1.5
        place(parts, lay, facts)
    else:
        place(parts, [(a.layout, 0.0, False)], facts)
    render_path = out if not a.mockup else out.replace('.png', '.render.png')
    s.render.filepath = render_path
    bpy.ops.render.render(write_still=True)
    if a.mockup:
        composite(render_path, a.mockup, out)
    print('wrote', out)


if __name__ == '__main__':
    main()
