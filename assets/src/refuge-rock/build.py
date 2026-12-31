"""
Ember Run M9.982: the rock refuge kits, authored in headless Blender.

    Blender -b --factory-startup --python assets/src/refuge-rock/build.py -- \
        --formation pile|knoll|all --seed 9820 [--out assets/refuges] [--samples 16]

Builds `refuge-rock-pile` and `refuge-rock-knoll` (architecture §3-5b, design spec §1-4): every piece is sculpted
high (shaped primitives with plane cuts, layered noise and chips, the opening carved to the code's profile), its
vertex occlusion ray-traced, then decimated to its tier share, unwrapped into one atlas per formation, baked
(tangent-space normal map plus the procedurally painted base colour with the non-directional occlusion multiplied
in, decision 11) and exported as one `.glb` per tier. Medium and Low are decimated from High with the same UVs and
take the same bake, downscaled. Reads no image file. Same seed and params give the same files.

Coordinates are the game's: metres, +Y up, front toward +Z with the face line at z = 0, the foot at y = 0; the
script builds in those axes and exports with `export_yup=False`, so Blender's own Z-up is never involved.
"""

import argparse
import hashlib
import json
import math
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils import noise as mnoise
from mathutils.bvhtree import BVHTree

# ---------------------------------------------------------------------------------------------------------------
# Parameters (the whole recipe; the seed picks the noise and the small offsets, never the layout)
# ---------------------------------------------------------------------------------------------------------------

PARAMS = {
    'tiers': {'high': 1.0, 'medium': 0.6, 'low': 0.3},
    'tex': {'high': 1024, 'medium': 512, 'low': 256},
    'bake_margin_px': 8,
    'uv_margin': 4 / 1024,  # ≥ 4 px on High, 2 on Medium, 1 on Low (design spec §4)
    # Linear texel-density factor by surface (design spec §4): backs, deep interior and buried faces get ¼ the area.
    'uv_back': 0.35,
    'uv_turf': 0.62,
    'ao_rays': 20,
    'ao_dist': 2.6,
    'mouth_half': 2.0,  # sockets at ±2.0 (the sim's 4 m mouth)
    # Round 3: the knoll's Medium/Low decimate part by part (decimate_parts), the turf and tunnel boosted.
    'per_part': {'pile': False, 'knoll': True},
    'part_min': 10,
    'part_mouth': (3.2, 2.5),
    'part_exp': 0.75,
    'part_boost': {0: 1.0, 1: 1.6, 2: 2.5},
    'pile': {
        # core_low drawn >= 0.75 x core_tall (decision 22).
        'H': {'core_low': 6.1, 'core_tall': 8.0},
        # Triangles per piece at High. Contract 2 counts the file (every part once) against 4,000 / 2,400 / 1,200.
        'tris': {'core_low': 1000, 'core_tall': 1250, 'trail_l': 730, 'trail_m': 580, 'trail_s': 430},
        # The gap: code opening (2 + GAP_PAD 0.15 + PILE_GAP_WIDEN 0.25 = 2.4 m half-width at the floor, GAP_MID 0.68
        # at half height, apex PILE_GAP_FOX 1.55 × 1.74 m fox = 2.7 m) plus 0.15-0.2 m margin; apex toward R (+x).
        'gap_left': [(-2.6, -0.1), (-2.6, 0.55), (-2.3, 0.95), (-1.95, 1.4), (-1.3, 2.0), (-0.5, 2.55), (0.55, 2.88)],
        'gap_right': [(2.62, -0.1), (2.6, 0.9), (2.42, 1.5), (2.08, 2.05), (1.4, 2.55), (0.55, 2.88)],
        'depth': 3.45,
        'taper': 0.3,
    },
    'knoll': {
        'H': {'core_low': 6.4, 'core_tall': 8.4},
        'tris': {'core_low': 1000, 'core_tall': 1250, 'shoulder_l': 420, 'shoulder_r': 560, 'cap_l': 370, 'cap_r': 370},
        # Round 3: the Low tier leans toward the cores (their dome and frame read close up); the file stays <= 1,200.
        'tris_tier': {'low': {'core_low': 350, 'core_tall': 430, 'shoulder_l': 105, 'shoulder_r': 130, 'cap_l': 90,
                              'cap_r': 90}},
        # Code opening: 2.15 m half-width at the floor, KNOLL_GAP_K 0.52 × peak; authored 0.2 m outside it, apex 4.6 m
        # at scale 1 (0.55 H), roof of 2-3 straight planes, left jamb leaning in, right one stepping in at a joint.
        'gap_left': [(-2.38, -0.1), (-2.38, 0.9), (-2.15, 1.9), (-1.85, 2.8), (-1.3, 3.55), (-0.55, 4.2), (0.35, 4.6)],
        'gap_right': [(2.4, -0.1), (2.4, 1.75), (2.18, 2.15), (2.05, 3.05), (1.45, 3.8), (0.95, 4.25), (0.35, 4.6)],
        'depth': 3.7,
        'taper': 0.3,
        # core_low's opening: apex 0.8 × 4.6 = 3.7 m, 0.55 of its drawn height (art director: 0.50-0.58).
        'low_yscale': 0.8,
    },
}

# Albedo (sRGB hex), design spec §3.
C = {
    'top': 0x9c9b93, 'top_hi': 0xa29e94, 'top_lo': 0x8e8a80,
    'side': 0x6e6d67, 'side_hi': 0x7e7b73, 'side_lo': 0x66645d,
    'speck_dark': 0x44413b, 'speck_light': 0xb0aca0,
    'crack': 0x26241f, 'crease': 0x2e2b25, 'foot': 0x3a3834, 'soil': 0x2e2a22, 'soil_lt': 0x3a3326,
    'mouth': 0x15130f, 'deep': 0x100e0b,
    'lichen_y': 0xa4a868, 'lichen_o': 0xb89a52, 'lichen_p': 0xb0ae9f,
    'moss': 0x4f5a2a, 'moss_lo': 0x4a5528, 'moss_tip': 0x74823a, 'moss_dry': 0x6a6638,
    # Round 3: the turf greener (linear green lead ~0.2-0.4), so the game's meadow pull, lift and fill (decision 51)
    # take the upper turf to the meadow's tone (ΔE <= 8); was 0x5e6533 / 0x52633a / 0x726e3c / 0x44502a.
    # Round 3.1: bluer and less yellow at the same lightness (the game's warm light eats blue; core_tall read
    # yellow-olive against the meadow, decision 70); was 0x5a6831 / 0x4e6634 / 0x6c703c / 0x43562a.
    'turf': 0x60825c, 'turf_green': 0x56805e, 'turf_dry': 0x6c8462, 'turf_hollow': 0x4a6c50,
}


def lin(h):
    """sRGB hex to a linear RGBA tuple."""
    out = []
    for s in ((h >> 16) & 255, (h >> 8) & 255, h & 255):
        c = s / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2], 1.0)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------------------------------------------
# The opening: a profile (x, y at the face) swept back with a taper; carve, interior and tunnel all read it
# ---------------------------------------------------------------------------------------------------------------


class Opening:
    def __init__(self, left, right, depth, taper, yscale=1.0):
        self.left = [(x, y * yscale if y > 0 else y) for x, y in left]
        self.right = [(x, y * yscale if y > 0 else y) for x, y in right]
        self.depth = depth
        self.taper = taper
        self.apex = self.left[-1]
        xs = np.linspace(self.left[0][0] - 0.6, self.right[0][0] + 0.6, 601)
        roof = np.full_like(xs, -10.0)
        for side in (self.left, self.right):
            for (x0, y0), (x1, y1) in zip(side[:-1], side[1:]):
                lo, hi = min(x0, x1), max(x0, x1)
                m = (xs >= lo) & (xs <= hi)
                if hi - lo < 1e-6:
                    roof[np.abs(xs - x0) < 0.002] = np.maximum(roof[np.abs(xs - x0) < 0.002], max(y0, y1))
                    continue
                t = (xs[m] - x0) / (x1 - x0)
                roof[m] = np.maximum(roof[m], y0 + t * (y1 - y0))
        self.xs = xs
        self.roof = roof

    def scale_at(self, z):
        return 1.0 - self.taper * np.clip(-z / self.depth, 0.0, 1.0)

    def roof_dilated(self, m):
        step = self.xs[1] - self.xs[0]
        k = max(1, int(round(m / step)))
        r = self.roof.copy()
        for s in range(1, k + 1):
            r = np.maximum(r, np.roll(self.roof, s))
            r = np.maximum(r, np.roll(self.roof, -s))
        r[r > -5] += m
        return r

    def outline(self, n):
        """Closed outline from the left floor, up and over, down to the right floor, resampled by length."""
        pts = list(self.left) + list(reversed(self.right[:-1]))
        seg = [math.dist(a, b) for a, b in zip(pts[:-1], pts[1:])]
        total = sum(seg)
        out = []
        for i in range(n):
            d = total * i / (n - 1)
            for j, L in enumerate(seg):
                if d <= L or j == len(seg) - 1:
                    t = min(1.0, d / L) if L > 0 else 0
                    a, b = pts[j], pts[j + 1]
                    out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
                    break
                d -= L
        return out

    def carve(self, P, margin, zfront=1.2):
        """Push every point inside the opening (dilated by margin, tapered with depth) out to its nearest wall."""
        P = P.copy()
        z = P[:, 2]
        sel = np.where((z > -(self.depth + 0.3)) & (z < zfront))[0]
        if len(sel) == 0:
            return P
        s = self.scale_at(z[sel])
        x = P[sel, 0] / s
        y = P[sel, 1] / s
        R = self.roof_dilated(margin)
        inside_x = R[None, :] > y[:, None]
        anyx = inside_x.any(axis=1)
        idx = np.clip(np.searchsorted(self.xs, x), 0, len(self.xs) - 1)
        inside = anyx & (R[idx] > y) & (y > -0.3)
        if not inside.any():
            return P
        ii = np.where(inside)[0]
        a = np.argmax(inside_x[ii], axis=1)
        b = len(self.xs) - 1 - np.argmax(inside_x[ii][:, ::-1], axis=1)
        xa = self.xs[a] - 0.01
        xb = self.xs[b] + 0.01
        yr = R[idx[ii]] + 0.01
        da = x[ii] - xa
        db = xb - x[ii]
        dr = yr - y[ii]
        nx = x[ii].copy()
        ny = y[ii].copy()
        pick = np.argmin(np.stack([da, db, dr], 1), axis=1)
        nx[pick == 0] = xa[pick == 0]
        nx[pick == 1] = xb[pick == 1]
        ny[pick == 2] = yr[pick == 2]
        P[sel[ii], 0] = nx * s[ii]
        P[sel[ii], 1] = ny * s[ii]
        return P

    def interior(self, P, pad=0.35):
        """0 at the face line, 1 by 0.8 m in, for points within the opening's footprint (plus pad)."""
        z = P[:, 2]
        s = self.scale_at(z)
        x = P[:, 0] / s
        y = P[:, 1] / s
        R = self.roof_dilated(pad)
        idx = np.clip(np.searchsorted(self.xs, x), 0, len(self.xs) - 1)
        inside = (R[idx] > y) & (x > self.xs[0] + 0.3) & (x < self.xs[-1] - 0.3)
        d = np.clip(-z / 0.8, 0.0, 1.0)
        return np.where(inside, d, 0.0)


# ---------------------------------------------------------------------------------------------------------------
# Geometry: shaped primitives sculpted with numpy, written into Blender meshes
# ---------------------------------------------------------------------------------------------------------------

_ICO = {}


def ico(sub):
    if sub not in _ICO:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        v = np.array([tuple(x.co) for x in bm.verts], dtype=np.float64)
        f = [tuple(x.index for x in face.verts) for face in bm.faces]
        bm.free()
        _ICO[sub] = (v, f)
    v, f = _ICO[sub]
    return v.copy(), list(f)


def fbm(P, scale, octaves, seed, gain=0.5):
    """Deterministic fractal noise per point (mathutils Perlin), roughly in [-1, 1]."""
    off = Vector(((seed * 37.1) % 997, (seed * 11.7) % 991, (seed * 23.3) % 983))
    out = np.empty(len(P))
    for i, p in enumerate(P):
        q = Vector(p) * scale + off
        out[i] = mnoise.fractal(q, 1.0 - gain, 2.0, octaves, noise_basis='PERLIN_ORIGINAL')
    return out


def vnormals(V, F):
    N = np.zeros_like(V)
    for f in F:
        a, b, c = V[f[0]], V[f[1]], V[f[2]]
        n = np.cross(b - a, c - a)
        for i in f:
            N[i] += n
    L = np.linalg.norm(N, axis=1, keepdims=True)
    return N / np.maximum(L, 1e-9)


def vnormals_fast(V, F):
    Fa = np.array(F, dtype=np.int64)
    n = np.cross(V[Fa[:, 1]] - V[Fa[:, 0]], V[Fa[:, 2]] - V[Fa[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, Fa[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def smin(a, b, k):
    return -k * np.logaddexp(-a / k, -b / k)


def smax(a, b, k):
    return k * np.logaddexp(a / k, b / k)


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def facet(rng, P, level, k, jitter=0.14, radial=0.02):
    """Weathered granite reads as broad flat facets meeting at soft edges (the mockups' look): project every vertex
    radially onto a coarse, jittered polyhedron of the same shape (icosphere level 1-3) and blend by k."""
    Vc, Fc = ico(level)
    d = P / np.linalg.norm(P, axis=1)[:, None]
    # Coarse corners: the shaped surface sampled along jittered coarse directions.
    Vc = Vc + np.array([[rng.uniform(-jitter, jitter) for _ in range(3)] for _ in range(len(Vc))]) / (level + 1)
    Vc /= np.linalg.norm(Vc, axis=1)[:, None]
    near = np.argmax(Vc @ d.T, axis=1)
    Q = P[near] * np.array([rng.uniform(1 - radial, 1 + radial * 0.7) for _ in range(len(Vc))])[:, None]
    out = P.copy()
    done = np.zeros(len(P), bool)
    for f in Fc:
        A, B, C = Q[f[0]], Q[f[1]], Q[f[2]]
        n = np.cross(B - A, C - A)
        if n @ A < 0:
            n = -n
            B, C = C, B
        s1 = d @ np.cross(A, B) >= -1e-9
        s2 = d @ np.cross(B, C) >= -1e-9
        s3 = d @ np.cross(C, A) >= -1e-9
        m = s1 & s2 & s3 & ~done
        if not m.any():
            continue
        t = (n @ A) / np.maximum(d[m] @ n, 1e-6)
        out[m] = d[m] * t[:, None]
        done |= m
    return P + (out - P) * k


def facet_hull(rng, P, m, k, radial=0.03):
    """Crisp convex facets (worn granite, the mockups' low-poly read): sample m jittered directions on the shaped
    surface, take their convex hull, and move every vertex radially onto it. Convex, so every edge reads as a ridge."""
    i = np.arange(m) + 0.5
    phi = np.arccos(1 - 2 * i / m)
    th = math.pi * (1 + math.sqrt(5)) * i
    D = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
    D += np.array([[rng.uniform(-1, 1) for _ in range(3)] for _ in range(m)]) * (1.2 / math.sqrt(m))
    D /= np.linalg.norm(D, axis=1)[:, None]
    d = P / np.linalg.norm(P, axis=1)[:, None]
    near = np.argmax(D @ d.T, axis=1)
    Q = P[near] * np.array([rng.uniform(1 - 0.3 * radial, 1 + 1.3 * radial) for _ in range(m)])[:, None]
    bm = bmesh.new()
    for q in Q:
        bm.verts.new(tuple(q))
    res = bmesh.ops.convex_hull(bm, input=bm.verts[:])
    faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]
    bm.normal_update()
    Nf = np.array([tuple(f.normal) for f in faces])
    Af = np.array([tuple(f.verts[0].co) for f in faces])
    bm.free()
    off = (Nf * Af).sum(1)
    keep = off > 1e-6
    Nf, off = Nf[keep], off[keep]
    nd = d @ Nf.T
    t = np.where(nd > 1e-6, off[None, :] / np.maximum(nd, 1e-6), np.inf).min(1)
    out = d * t[:, None]
    return P + (out - P) * k


def stone(rng, centre, half, kind='boulder', sub=5, planes=4, plane_k=0.5, bed=True, noise_amp=0.05, seedn=0,
          yaw=0.0, lean=0.0, chips=4, top_flat=0.0, facets=None, facet_k=0.85, facet_noise=0.45, facet_jit=(0.14, 0.02)):
    """A sub-rounded granite boulder ('woolsack') or an angular jointed block, in world metres.

    Superellipsoid base (exponent 2.4 boulder, 4.5 block), 3-6 broad planes cut with a soft minimum (edge radius
    plane_k), two octaves of noise along the normal, a few chips, and a flattened bed where it meets the ground.
    """
    V, F = ico(sub)
    n = 2.35 if kind == 'boulder' else 4.2
    r = (np.abs(V) ** n).sum(1) ** (-1.0 / n)
    P = V * r[:, None] * np.array(half)
    hx, hy, hz = half
    size = min(half)
    # Broad planes: random normals, biased to the sides and the top, at 72-90 % of the support distance.
    for j in range(planes):
        th = rng.uniform(0, 2 * math.pi)
        ph = rng.uniform(-0.25, 0.85) if kind == 'boulder' else rng.choice([0.0, 0.0, 0.9, -0.2])
        nrm = np.array([math.cos(th) * math.cos(ph), math.sin(ph), math.sin(th) * math.cos(ph)])
        nrm /= np.linalg.norm(nrm)
        sup = math.sqrt(((np.array(half) * nrm) ** 2).sum())
        d = sup * rng.uniform(0.76, 0.9)
        t = P @ nrm
        P += ((smin(t, d, plane_k * size * 0.35) - t))[:, None] * nrm[None, :]
    if top_flat > 0:
        t = P[:, 1]
        cap = hy * (1 - top_flat)
        P[:, 1] = smin(t, cap, 0.25 * size)
    if facets and facets > 10:
        P = facet_hull(rng, P, facets, facet_k, facet_jit[1])
    elif facets:
        P = facet(rng, P, facets, facet_k, *facet_jit)
    N = vnormals_fast(P, F)
    big = fbm(P, 0.45 / max(size, 0.5), 3, seedn * 7 + 1)
    mid = fbm(P, 1.6 / max(size, 0.5) + 0.9, 3, seedn * 7 + 2)
    amp = noise_amp * (facet_noise if facets else 1.0)
    P += N * (big * amp * size * 1.6 + mid * amp * size * 0.5)[:, None]
    # Chips: shallow spherical bites on upper and side surfaces.
    for _ in range(chips):
        i = rng.randrange(len(P))
        if P[i, 1] < -0.2 * hy:
            continue
        c = P[i]
        rad = rng.uniform(0.12, 0.3) * size + 0.1
        d = np.linalg.norm(P - c, axis=1)
        m = d < rad
        P[m] -= N[m] * ((1 - (d[m] / rad) ** 2) * rad * 0.22)[:, None]
    R = rot_y(yaw) @ rot_z(lean)
    P = P @ R.T + np.array(centre)
    if bed:
        P[:, 1] = smax(P[:, 1], np.zeros(len(P)), 0.12)
        P[:, 1] -= 0.12 * math.log(2.0) * np.exp(-np.maximum(P[:, 1], 0) / 0.12) * 0.0
        P[:, 1] = np.maximum(P[:, 1] - 0.083, 0.0)
    return P, F


def mound(x0, x1, z0, z1, height_fn, floor_fn, step=0.16, seedn=0, edge_jitter=0.0):
    """A closed turf slab: top surface y = height_fn(x, z) over a grid, bottom y = floor_fn(x, z), side skirts."""
    nx = int((x1 - x0) / step) + 1
    nz = int((z1 - z0) / step) + 1
    xs = np.linspace(x0, x1, nx)
    zs = np.linspace(z0, z1, nz)
    X, Z = np.meshgrid(xs, zs, indexing='ij')
    top = height_fn(X, Z)
    bot = floor_fn(X, Z)
    top = np.maximum(top, bot + 0.05)
    Pt = np.stack([X, top, Z], -1).reshape(-1, 3)
    Pb = np.stack([X, bot, Z], -1).reshape(-1, 3)
    # Edge raggedness (the fringe) on the top's outer ring only.
    V = np.concatenate([Pt, Pb])
    off = nx * nz
    F = []
    for i in range(nx - 1):
        for k in range(nz - 1):
            a = i * nz + k
            b = (i + 1) * nz + k
            # top faces up (+y): order a, a+1, b+1, b gives +y normal for x right, z forward
            F.append((a, a + 1, b + 1))
            F.append((a, b + 1, b))
            F.append((off + a, off + b + 1, off + a + 1))
            F.append((off + a, off + b, off + b + 1))
    ring = [(i, 0) for i in range(nx - 1)] + [(nx - 1, k) for k in range(nz - 1)] + \
           [(i, nz - 1) for i in range(nx - 1, 0, -1)] + [(0, k) for k in range(nz - 1, 0, -1)]
    for (i0, k0), (i1, k1) in zip(ring, ring[1:] + ring[:1]):
        a = i0 * nz + k0
        b = i1 * nz + k1
        F.append((a, b, off + b))
        F.append((a, off + b, off + a))
    F = fix_winding(V, F)
    return V, F


def fix_winding(V, F):
    """Orient each face away from the mesh's centroid line; good enough for the convex-ish slabs built here."""
    c = V.mean(0)
    out = []
    for f in F:
        a, b, cc = V[f[0]], V[f[1]], V[f[2]]
        n = np.cross(b - a, cc - a)
        m = (a + b + cc) / 3
        out.append(f if np.dot(n, m - c) >= 0 or abs(np.dot(n, m - c)) < 1e-12 else (f[0], f[2], f[1]))
    return out


def tunnel(op, rng, seedn, ring_n=34, rings=12, noise_amp=0.06, flare=0.0):
    """The interior: walls and roof of the opening swept back with a taper, a closed back wall; normals inward."""
    outline = op.outline(ring_n)
    zs = np.concatenate([[-0.35], np.linspace(-0.7, -op.depth, rings)])
    V = []
    for k, z in enumerate(zs):
        s = float(op.scale_at(np.array([z]))[0])
        cx = 0.0
        for (x, y) in outline:
            px, py = x * s, max(y, 0.0) * s if y > 0 else y
            if k == 0:
                # Front ring flares out into the surrounding rock, so its edge is buried.
                cxn = px - op.apex[0] * 0.0
                ln = math.hypot(cxn, max(py, 0.01) - 0.0)
                px += flare * (cxn / max(ln, 1e-6))
                py += flare * max(py, 0) / max(ln, 1e-6)
            V.append((px, py, z))
    V = np.array(V)
    N_out = np.zeros_like(V)
    # Noise along the outline's outward direction (from the profile's centre line).
    cy = op.apex[1] * 0.4
    d = V[:, :2] - np.array([0.0, cy])
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
    N_out[:, :2] = d
    nz = fbm(V, 0.9, 3, seedn * 13 + 5) * noise_amp + fbm(V, 3.1, 2, seedn * 13 + 6) * noise_amp * 0.4
    ground = V[:, 1] <= 0.0
    V[~ground, :2] += N_out[~ground, :2] * (nz[~ground, None] + noise_amp * 0.6)
    F = []
    for k in range(len(zs) - 1):
        for j in range(ring_n - 1):
            a = k * ring_n + j
            b = (k + 1) * ring_n + j
            F.append((a, b, b + 1))
            F.append((a, b + 1, a + 1))
    # back wall fan
    last = (len(zs) - 1) * ring_n
    back = V[last:last + ring_n]
    centre = back.mean(0)
    centre[2] -= 0.2
    ci = len(V)
    V = np.vstack([V, centre[None, :]])
    for j in range(ring_n - 1):
        F.append((last + j, last + j + 1, ci))
    # orient inward: normals point toward the tunnel's axis
    axis = np.array([0.0, cy, 0.0])
    out = []
    for f in F:
        a, b, c = V[f[0]], V[f[1]], V[f[2]]
        n = np.cross(b - a, c - a)
        m = (a + b + c) / 3
        toward = np.array([axis[0] - m[0], axis[1] - m[1], (-op.depth * 0.5) - m[2]])
        if f[2] == ci:
            toward = np.array([0, 0, 1.0])
        out.append(f if np.dot(n, toward) >= 0 else (f[0], f[2], f[1]))
    return V, out


def floor_slab(op, steps):
    """Grus floor inside the opening: flat to the first step, soft ramps to ledges B and C; slightly below the walls."""
    xl = op.left[0][0] - 0.25
    xr = op.right[0][0] + 0.25
    xs = np.linspace(xl, xr, 18)
    zs = np.linspace(-0.2, -op.depth - 0.1, 22)
    X, Z = np.meshgrid(xs, zs, indexing='ij')
    depth = -Z
    Y = np.zeros_like(X)
    for at, rise in steps:
        Y = np.maximum(Y, rise * smoothstep(at - 0.06, at + 0.06, depth))
    s = op.scale_at(Z)
    X = X * s
    Y = np.where(Z > 0.0, 0.0, Y)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    nz = len(zs)
    F = []
    for i in range(len(xs) - 1):
        for k in range(nz - 1):
            a = i * nz + k
            b = (i + 1) * nz + k
            F.append((a, b, b + 1))
            F.append((a, b + 1, a + 1))
    out = []
    for f in F:
        a, b, c = V[f[0]], V[f[1]], V[f[2]]
        n = np.cross(b - a, c - a)
        out.append(f if n[1] >= 0 else (f[0], f[2], f[1]))
    return V, out


class Comp:
    """One sculpted component of a piece: vertices, faces and per-vertex paint attributes."""

    def __init__(self, name, V, F, closed=True, tone=0.0, turf=0.0, occluder=True, sharp=None):
        self.name = name
        # Facet edges sharper than this angle (degrees) bake as crisp ridges (high source only; the low stays smooth).
        self.sharp = sharp
        self.V = V
        self.F = F
        self.closed = closed
        self.occluder = occluder
        self.attr = {
            'tone': np.full(len(V), tone),
            'turf': np.full(len(V), turf) if np.isscalar(turf) else turf,
            'interior': np.zeros(len(V)),
            'ao': np.ones(len(V)),
            'drape': np.zeros(len(V)),
            'seam': np.zeros(len(V)),
        }


# ---------------------------------------------------------------------------------------------------------------
# Pieces: pile
# ---------------------------------------------------------------------------------------------------------------

PILE_STEPS = [(1.25, 0.25), (2.0, 0.5)]


def pile_core(rng, H, seedn):
    p = PARAMS['pile']
    op = Opening(p['gap_left'], p['gap_right'], p['depth'], p['taper'])
    k = H / 8.0
    comps = []
    # L, the smaller lower boulder (-x); R, the taller lower (+x); T, the top, wider than tall, offset toward L and
    # leaning on R. Their inner edges are fixed in metres (they overlap the gap, which the carve then cuts out of them,
    # so the gap's walls are the boulders' own flanks); their sizes scale with H.
    L_half = (max(3.3 * k, 2.4), 2.35 * k, 3.0 * k + 0.3)
    L_c = (-1.2 - L_half[0], 3.6 * k - L_half[1] - 0.25 * k, -L_half[2] + 0.22)
    R_half = (max(3.9 * k, 2.7), 2.95 * k, 3.25 * k + 0.25)
    R_c = (1.0 + R_half[0], 5.25 * k - R_half[1] - 0.05 * k, -R_half[2] + 0.25)
    T_half = (max(4.5 * k, 3.6), 3.0 * k, 3.4 * k + 0.2)
    T_c = (-1.4 * k, H - T_half[1] + 0.1 * k, -T_half[2] + 0.12)
    stones = [
        ('L', L_c, L_half, -0.04, 0.10, 5),
        ('R', R_c, R_half, 0.07, -0.06, 5),
        ('T', T_c, T_half, 0.0, 0.05, 5),  # leans right, onto R
        # A buried back boulder closes the gap's back (design spec §1.1).
        ('B', (0.6 * k, 1.6 * k, -op.depth - 1.3), (3.0 * k, 2.0 * k + 0.3, 1.8), -0.02, 0.0, 4),
        # A wedge chocked into the L-T contact, so no sky shows between them.
        ('W', (L_c[0] + 0.55 * L_half[0], L_c[1] + L_half[1] + 0.1 * k, -1.6), (1.6, 0.75 * k, 1.3), -0.03, 0.0, 4),
        # Small stones tucked at each foot.
        ('fl', (L_c[0] - L_half[0] + 0.3, 0.55, -0.35), (1.05, 0.75, 0.9), 0.05, 0.0, 4),
        ('fr', (R_c[0] + R_half[0] - 0.2, 0.5, -0.55), (0.95, 0.7, 0.85), -0.03, 0.0, 4),
        ('fr2', (R_c[0] + R_half[0] + 0.75, 0.28, -0.6), (0.55, 0.4, 0.5), 0.02, 0.0, 4),
    ]
    for i, (nm, c, h, tone, yaw, sub) in enumerate(stones):
        hero = nm in ('L', 'R', 'T')
        V, F = stone(rng, c, h, 'boulder', sub=sub, planes=rng.randint(4, 5) if hero else 3, plane_k=0.3,
                     facets=48 if hero else 26, facet_k=1.0, facet_noise=0.15, facet_jit=(0, 0.07),
                     noise_amp=0.04, seedn=seedn * 17 + i, yaw=yaw + rng.uniform(-0.15, 0.15), chips=5 if hero else 1,
                     bed=nm != 'T', lean=-0.07 if nm == 'T' else 0.0, top_flat=0.1 if nm == 'T' else 0.0)
        V = op.carve(V, 0.14)
        comps.append(Comp(nm, V, F, tone=tone, sharp=9))
    TV, TF = tunnel(op, rng, seedn, flare=0.4)
    comps.append(Comp('tunnel', TV, TF, closed=False, occluder=True))
    FV, FF = floor_slab(op, PILE_STEPS)
    comps.append(Comp('floor', FV, FF, closed=False, occluder=True))
    ledges(comps, op, rng, seedn)
    for c in comps:
        c.attr['interior'] = op.interior(c.V)
        if c.name in ('tunnel', 'floor') or c.name.startswith('ledge'):
            c.attr['interior'] = np.clip(-c.V[:, 2] / 0.8, 0, 1)
    return comps, op


def ledges(comps, op, rng, seedn):
    """The owlets' side ledges: +0.6 m, 0.45 m wide, ~1 m deep, 0.5 m in from the mouth's end (both sides)."""
    for side, sx in (('l', -1), ('r', 1)):
        base = op.left[0][0] if sx < 0 else op.right[0][0]
        x = (base * op.scale_at(np.array([-1.0]))[0]) - sx * 0.12
        V, F = stone(rng, (x, 0.3, -1.05), (0.34, 0.31, 0.52), 'block', sub=3, planes=2, plane_k=0.3, noise_amp=0.03,
                     seedn=seedn * 5 + (1 if sx < 0 else 2), bed=True, chips=0)
        comps.append(Comp('ledge_' + side, V, F, tone=0.0))


def pile_trail(rng, name, seedn):
    """Wing clusters, authored for the right side: the inner (tallest) end at -x, shrinking outward to +x."""
    spec = {
        # (centre x, top y, half width, half depth, front z offset)
        # Round 3 (staircase): each piece's inner end sits at or under the previous piece's outer end, ends are
        # near flat, and the tops fall away outward; trail_s is a genuinely low stone group.
        'trail_l': [(-1.75, 1.05, 1.35, 1.3, -0.1), (0.2, 0.95, 1.1, 1.0, 0.2), (1.95, 0.68, 0.85, 0.7, 0.05),
                    (2.75, 0.35, 0.4, 0.35, 0.4), (0.0, 0.8, 0.9, 0.8, -1.8)],
        'trail_m': [(-1.35, 0.72, 1.05, 1.0, -0.1), (0.3, 0.6, 0.8, 0.85, 0.2), (1.75, 0.5, 0.65, 0.55, 0.0),
                    (0.2, 0.5, 0.7, 0.6, -1.5)],
        'trail_s': [(-1.2, 0.5, 0.65, 0.6, -0.05), (0.05, 0.44, 0.6, 0.5, 0.15), (1.2, 0.4, 0.6, 0.4, 0.05),
                    (0.55, 0.14, 0.5, 0.4, 0.55), (1.5, 0.12, 0.45, 0.35, -0.6)],
    }[name]
    comps = []
    for i, (x, top, hw, hd, fz) in enumerate(spec):
        hy = top * 0.62 + 0.05 if top > 0.3 else 0.22
        cy = top - hy
        c = (x + rng.uniform(-0.05, 0.05), cy, -hd + fz)
        sub = 5 if top > 1.5 else 4
        V, F = stone(rng, c, (hw, hy, hd), 'boulder', sub=sub, planes=rng.randint(3, 4), plane_k=0.45,
                     facets=22 if top < 1.5 else 34, facet_k=1.0, facet_noise=0.15, facet_jit=(0, 0.07), noise_amp=0.05,
                     seedn=seedn * 31 + i, yaw=rng.uniform(-0.5, 0.5), chips=2)
        comps.append(Comp(f's{i}', V, F, tone=rng.uniform(-0.06, 0.06), sharp=9))
    return comps


# ---------------------------------------------------------------------------------------------------------------
# Pieces: knoll
# ---------------------------------------------------------------------------------------------------------------


def piecewise(xp, yp):
    xp = np.array(xp, float)
    yp = np.array(yp, float)
    return lambda x: np.interp(x, xp, yp)


def hermite(x0, y0, s0, x1, y1, s1):
    """Cubic Hermite segment from (x0, y0) with slope s0 to (x1, y1) with slope s1, clamped outside [x0, x1]."""
    d = x1 - x0

    def f(x):
        t = np.clip((np.asarray(x, float) - x0) / d, 0.0, 1.0)
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * d * s0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * d * s1
    return f


def chain(*segs):
    """Join Hermite segments given as (x0, x1, f): each x uses the segment whose range holds it."""
    def f(x):
        x = np.asarray(x, float)
        out = segs[0][2](x)
        for x0, x1, g in segs[1:]:
            out = np.where(x >= x0, g(x), out)
        return out
    return f


def mound_front(x0, x1, z0, zfront, height_fn, floor_fn, nx_step=0.17, nz=48):
    """Like mound(), but each column's front edge sits at zfront(x): the grid runs from z0 to that edge."""
    nx = int((x1 - x0) / nx_step) + 1
    xs = np.linspace(x0, x1, nx)
    zf = zfront(xs)
    v = np.linspace(0.0, 1.0, nz)
    X = np.repeat(xs[:, None], nz, 1)
    Z = z0 + (zf[:, None] - z0) * v[None, :]
    top = height_fn(X, Z)
    bot = floor_fn(X, Z)
    top = np.maximum(top, bot + 0.05)
    V = np.concatenate([np.stack([X, top, Z], -1).reshape(-1, 3), np.stack([X, bot, Z], -1).reshape(-1, 3)])
    off = nx * nz
    F = []
    for i in range(nx - 1):
        for k in range(nz - 1):
            a, b = i * nz + k, (i + 1) * nz + k
            F += [(a, a + 1, b + 1), (a, b + 1, b), (off + a, off + b + 1, off + a + 1), (off + a, off + b, off + b + 1)]
    ring = [(i, 0) for i in range(nx - 1)] + [(nx - 1, k) for k in range(nz - 1)] + \
           [(i, nz - 1) for i in range(nx - 1, 0, -1)] + [(0, k) for k in range(nz - 1, 0, -1)]
    for (i0, k0), (i1, k1) in zip(ring, ring[1:] + ring[:1]):
        a, b = i0 * nz + k0, i1 * nz + k1
        F += [(a, b, off + b), (a, off + b, off + a)]
    return V, fix_winding(V, F)


# The knoll's turf crest (art director, round 1): a soft dome, highest over the cave, falling to KNOLL_E × H at
# each end of the core with slope KNOLL_S, so a shoulder continues the slope at <= ~30 degrees down to the ground.
KNOLL_E = 0.60
KNOLL_S = 0.55
KNOLL_XE = 7.2
KNOLL_PEAK_X = 0.8


def knoll_crest(H):
    k = H / 8.4
    E = KNOLL_E * H
    return chain((-99, KNOLL_PEAK_X, hermite(-KNOLL_XE, E, KNOLL_S * k, KNOLL_PEAK_X, H, 0.0)),
                 (KNOLL_PEAK_X, 99, hermite(KNOLL_PEAK_X, H, 0.0, KNOLL_XE, E, -KNOLL_S * k)))


def rise(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def outcrop(rng, x, z, ground, half, seedn, name):
    """A half-buried angular rock: its top 40-55 % stands out of the turf at (x, z)."""
    hy = half[1]
    cy = ground - hy * rng.uniform(0.1, 0.25)
    V, F = stone(rng, (x, cy, z), half, 'block', sub=4, planes=3, plane_k=0.4, noise_amp=0.04, seedn=seedn,
                 yaw=rng.uniform(-0.4, 0.4), lean=rng.uniform(-0.12, 0.12), chips=2, bed=False,
                 facets=24, facet_k=1.0, facet_noise=0.15, facet_jit=(0, 0.06))
    return Comp(name, V, F, tone=rng.uniform(-0.05, 0.05), sharp=11)


def boulder_cluster(rng, spec, seedn, prefix):
    """(x, front z, top above ground, half width, sunk fraction): mixed sizes, mixed depths, some half buried."""
    comps = []
    for i, (x, fz, top, hw, sunk) in enumerate(spec):
        hy = top / (2.0 * (1.0 - sunk))
        hd = hw * rng.uniform(0.8, 1.0)
        V, F = stone(rng, (x, top - hy, fz - hd), (hw, hy, hd), 'boulder', sub=4, planes=rng.randint(3, 4),
                     plane_k=0.35, noise_amp=0.05, seedn=seedn + i, yaw=rng.uniform(-0.6, 0.6), chips=2,
                     facets=22 if top < 1.2 else 30, facet_k=1.0, facet_noise=0.15, facet_jit=(0, 0.07))
        comps.append(Comp(f'{prefix}{i}', V, F, tone=rng.uniform(-0.06, 0.06), sharp=9))
    return comps


def knoll_core(rng, H, seedn):
    p = PARAMS['knoll']
    k = H / 8.4
    op = Opening(p['gap_left'], p['gap_right'], p['depth'], p['taper'], yscale=1.0 if k > 0.9 else p['low_yscale'])
    ap = op.apex[1]
    comps = []
    # The frame (design spec §1.2, art director round 1): six large angular blocks leaning in on the mouth under one
    # heavy head. lean is a rotation about z: negative tips a block's top toward +x. BK, hidden behind, closes gaps.
    blocks = [
        ('L1', (-3.75, 2.2 * k, -1.5), (1.7, 2.3 * k, 1.7), 0.02, 0.08, -0.2, True),
        ('L2', (-2.85, 4.35 * k, -1.6), (1.5, 1.3 * k, 1.6), -0.04, -0.1, -0.35, False),
        ('LO', (-5.85, 1.4 * k, -2.0), (1.25, 1.45 * k, 1.6), 0.05, 0.15, -0.12, True),
        ('R1', (3.95, 2.0 * k, -1.5), (1.6, 2.1 * k, 1.7), -0.04, -0.06, 0.05, True),
        ('R2', (3.2, 4.55 * k, -1.7), (1.55, 1.3 * k, 1.6), 0.03, 0.12, 0.3, False),
        ('RO', (5.95, 1.85 * k, -2.0), (1.2, 1.9 * k, 1.6), 0.06, -0.12, 0.15, True),
        ('HA', (0.25, ap + 0.75, -1.0), (3.25, 1.1, 1.3), 0.0, 0.04, 0.03, False),
        ('HB', (-0.3, ap + 1.5, -3.1), (3.4, 0.9, 1.7), -0.05, -0.06, -0.02, False),
        # Backing (hidden): BK sits wholly behind the tunnel, so the carve never leaves a membrane across the mouth;
        # low side fillers and a head filler close the frame's joints in front of it.
        ('BK', (0.0, 3.2 * k, -5.55), (5.8, 3.2 * k, 1.4), 0.0, 0.0, 0.0, True),
        ('BKL', (-4.3, 2.3 * k, -2.3), (1.95, 2.3 * k, 1.6), 0.0, 0.0, 0.0, True),
        ('BKR', (4.4, 2.3 * k, -2.3), (1.95, 2.3 * k, 1.6), 0.0, 0.0, 0.0, True),
        ('BKT', (0.0, ap + 1.35, -2.3), (2.9, 1.2, 1.6), 0.0, 0.0, 0.0, False),
        ('BKa', (-1.35, ap - 0.75, -2.3), (0.95, 0.95, 1.6), 0.0, 0.0, 0.0, False),
        ('BKb', (1.45, ap - 0.85, -2.3), (0.95, 0.95, 1.6), 0.0, 0.0, 0.0, False),
    ]
    frame = []
    for i, (nm, c, h, tone, yaw, lean, bed) in enumerate(blocks):
        V, F = stone(rng, c, h, 'block', sub=5, planes=rng.randint(2, 3), plane_k=0.35, noise_amp=0.04,
                     seedn=seedn * 19 + i, yaw=yaw, lean=lean, chips=3, bed=bed,
                     facets=20 if nm.startswith('BK') else 30, facet_k=1.0, facet_noise=0.15, facet_jit=(0, 0.06))
        V = op.carve(V, 0.14)
        cc = Comp(nm, V, F, tone=tone, sharp=12)
        comps.append(cc)
        if not nm.startswith('BK'):
            frame.append(cc)
    # Base boulders: a cluster at each side of the frame, mixed sizes and depths, some half buried.
    base = [(-6.3, 0.15, 1.3, 0.95, 0.15), (-5.0, 0.2, 0.55, 0.5, 0.45), (-6.85, -1.3, 2.1, 1.0, 0.0),
            (-4.45, 0.22, 0.4, 0.42, 0.3), (6.35, 0.1, 1.55, 1.0, 0.1), (5.15, 0.22, 0.7, 0.6, 0.5),
            (6.8, -1.5, 2.5, 1.05, 0.0), (4.7, 0.2, 0.35, 0.36, 0.2)]
    for c in boulder_cluster(rng, base, seedn * 23, 'b'):
        c.V = op.carve(c.V, 0.14)
        comps.append(c)

    # Turf: a dome draped over the frame. rock_top(x) is the frame's top along its front; in the frame the turf's
    # front edge is a ragged lip just under that top, set back from the rock's face; beyond the frame it runs out
    # to a toe on the ground. The shell under the lip is thin, so the lip overhangs.
    xs = np.linspace(-KNOLL_XE, KNOLL_XE, 145)
    rt = np.zeros_like(xs)
    for c in frame:
        m = c.V[:, 2] > -1.6
        idx = np.clip(np.round((c.V[m, 0] + KNOLL_XE) / (xs[1] - xs[0])).astype(int), 0, len(xs) - 1)
        np.maximum.at(rt, idx, c.V[m, 1])
    rt = np.array([rt[max(0, i - 4):i + 5].max() for i in range(len(rt))])
    rt = np.convolve(np.pad(rt, 3, mode='edge'), np.ones(7) / 7, mode='valid')
    rock_top = lambda x: np.interp(x, xs, rt)
    crest = knoll_crest(H)
    zc = -4.4
    pz = np.stack([xs, np.zeros_like(xs), np.zeros_like(xs)], 1)
    lip_z = -0.8 + 0.35 * fbm(pz, 1.1, 2, seedn * 3 + 7)
    frame_w = lambda x: rise((6.4 - np.abs(x)) / 1.6)

    def zfront(x):
        w = frame_w(x)
        return w * np.interp(x, xs, lip_z) + (1 - w) * 0.1

    def height(X, Z):
        c = crest(X) + fbm_grid(X, Z, 0.3, seedn * 3 + 1) * 0.28 * k
        w = frame_w(X)
        lip = np.minimum(rock_top(X) - 0.15, c - 0.3)
        zl = zfront(X)
        t = (zl - Z) / (zl - zc)
        hf = lip + (c - lip) * (1 - (1 - np.clip(t, 0, 1)) ** 2)
        ho = c * rise((0.1 - Z) / (0.1 - (zc - 1.0)))
        h = w * hf + (1 - w) * ho
        back = 0.35 + 0.65 * rise((Z + 7.9) / 2.6)
        return h * back

    roof_x = op.xs
    roof_y = op.roof_dilated(0.9)
    zm = -(op.depth + 0.6)

    def floor(X, Z):
        # Round 3: a closed, solid shell. Thin (a 0.75 m overhanging lip) only along the front where the frame stands
        # behind it, falling to the ground 1.6 m back; over the mouth it clears the tunnel's roof; elsewhere it sits
        # on the ground, so no hollow shows at +-35 degrees and decimation can't collapse a thin shell through itself.
        h = height(X, Z)
        zl = zfront(X[:, 0])[:, None]
        lip = rise((5.0 - np.abs(X)) / 0.9) * rise((Z - (zl - 1.6)) / 1.0) * np.maximum(h - 0.75, 0.0)
        mouth = np.where(Z > zm, np.clip(np.interp(X, roof_x, roof_y), 0.0, None), 0.0)
        return np.minimum(np.maximum(lip, mouth), np.maximum(h - 0.3, 0.0))

    V, F = mound_front(-KNOLL_XE, KNOLL_XE, -7.9, zfront, height, floor)
    V = op.carve(V, 0.25)
    comps.append(Comp('turf', V, F, closed=True, turf=1.0))
    TV, TF = tunnel(op, rng, seedn, rings=13)
    comps.append(Comp('tunnel', TV, TF, closed=False))
    FV, FF = floor_slab(op, PILE_STEPS)
    comps.append(Comp('floor', FV, FF, closed=False))
    ledges(comps, op, rng, seedn)
    for c in comps:
        c.attr['interior'] = op.interior(c.V)
        if c.name in ('tunnel', 'floor') or c.name.startswith('ledge'):
            c.attr['interior'] = np.clip(-c.V[:, 2] / 0.8, 0, 1)
    return comps, op


def fbm_grid(X, Z, scale, seedn):
    P = np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], 1)
    return fbm(P, scale, 3, seedn).reshape(X.shape)


def knoll_shoulder(rng, name, seedn, H=8.4):
    """A turf slope, authored for the right side: the inner end (-x) continues the core's crest (KNOLL_E × H, slope
    KNOLL_S) and falls at <= ~30 degrees; the outer end rolls down under the cap. Half-buried outcrops break through."""
    E = KNOLL_E * H - 0.05  # tucks 0.05 m under the core's edge (design spec §2.3)
    if name == 'shoulder_r':
        x0, x1, xm, hm, sm = -3.3, 3.3, 2.2, 0.30 * H, -0.35
        prof = chain((-99, xm, hermite(x0, E, -KNOLL_S, xm, hm, sm)), (xm, 99, hermite(xm, hm, sm, x1, 0.08 * H, -2.5)))
        rocks = [(-0.9, -2.6, (1.25, 0.8, 1.0)), (1.5, -1.4, (1.0, 0.65, 0.85))]
        depth = 9.0
    else:
        # The short side: a drop to a terrace at ~0.40 H, then the roll-off under the cap.
        x0, x1, xm, hm, sm = -2.35, 2.35, 1.0, 0.40 * H, -0.15
        prof = chain((-99, xm, hermite(x0, E, -KNOLL_S, xm, hm, sm)), (xm, 99, hermite(xm, hm, sm, x1, 0.1 * H, -3.0)))
        rocks = [(0.6, -1.5, (1.15, 0.7, 0.95))]
        depth = 8.5
    zc = -5.8

    def zfront(x):
        P = np.stack([x, np.zeros_like(x), np.zeros_like(x)], 1)
        return -0.05 + 0.12 * fbm(P, 1.3, 2, seedn * 5 + 3)

    def height(X, Z):
        c = prof(X) + fbm_grid(X, Z, 0.4, seedn * 3 + 2) * 0.18
        t = (zfront(X[:, 0])[:, None] - Z) / (zfront(X[:, 0])[:, None] - zc)
        back = 0.3 + 0.7 * rise((Z + depth) / 2.6)
        return c * rise(t) * back

    V, F = mound_front(x0, x1, -depth, zfront, height, lambda X, Z: np.zeros_like(X), nx_step=0.18)
    comps = [Comp('turf', V, F, closed=True, turf=1.0)]
    for i, (x, z, half) in enumerate(rocks):
        g = float(height(np.array([[x]]), np.array([[z]]))[0, 0])
        comps.append(outcrop(rng, x, z, g, half, seedn * 29 + i, f'r{i}'))
    return comps


def knoll_cap(rng, name, seedn, H=8.4):
    """End boulder group, authored for the right side: both ends ~0.1 H (round 3), a bigger boulder mid-group; mixed
    sizes and depths, some half buried; turf creeping on the big tops. cap_l and cap_r are two arrangements, not
    mirrors."""
    # Round 3 (staircase): caps alternate and a repeat is flipped, so all four ends sit near one low height
    # (~0.85 m) with the group's big boulder in the middle, clear of the 1.5 m end windows.
    if name == 'cap_r':
        spec = [(0.0, -0.9, 1.95, 1.2, 0.15), (-0.75, 0.2, 1.2, 0.55, 0.35), (-2.2, 0.0, 0.85, 0.7, 0.3),
                (2.25, 0.15, 0.78, 0.65, 0.35), (0.85, 0.2, 0.9, 0.5, 0.45), (1.6, -1.6, 0.7, 0.6, 0.4)]
    else:
        spec = [(0.2, -1.2, 1.75, 1.15, 0.1), (-2.1, 0.1, 0.88, 0.75, 0.3), (-0.7, 0.2, 1.05, 0.6, 0.4),
                (2.2, -0.2, 0.82, 0.7, 0.3), (1.0, 0.25, 0.6, 0.45, 0.2), (-1.9, -1.7, 0.6, 0.55, 0.5)]
    comps = boulder_cluster(rng, spec, seedn * 37, 'c')
    for c, (x, fz, top, hw, s) in zip(comps, spec):
        if top > 1.6:
            c.attr['drape'] = smoothstep(top - 0.8, top - 0.25, c.V[:, 1]) * 0.9
    return comps


# ---------------------------------------------------------------------------------------------------------------
# Blender plumbing
# ---------------------------------------------------------------------------------------------------------------


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.seed = 0
    s.cycles.use_denoising = False
    s.unit_settings.system = 'METRIC'


def mesh_obj(name, V, F, attrs=None, smooth=True, coll=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(f) for f in F])
    me.validate(clean_customdata=False)
    if attrs:
        for k, a in attrs.items():
            at = me.attributes.new(k, 'FLOAT', 'POINT')
            at.data.foreach_set('value', np.asarray(a, dtype=np.float32)[:len(me.vertices)])
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    if smooth:
        me.shade_smooth()
    return ob


def comp_object(c, prefix, F=None):
    ob = mesh_obj(f'{prefix}_{c.name}', c.V, c.F if F is None else F, c.attr)
    me = ob.data
    pa = me.attributes.new('comp_closed', 'INT', 'FACE')
    pa.data.foreach_set('value', [1 if c.closed else 0] * len(me.polygons))
    return ob


def ray_ao(comps, ground=True):
    """Hemisphere occlusion per vertex against every component of the piece and the ground (non-directional)."""
    allV, allF, off = [], [], 0
    for c in comps:
        if not c.occluder:
            off += 0
        allV.append(c.V)
        allF.extend([tuple(i + off for i in f) for f in c.F])
        off += len(c.V)
    if ground:
        g = 60.0
        base = off
        allV.append(np.array([[-g, -0.005, -g], [g, -0.005, -g], [g, -0.005, g], [-g, -0.005, g]]))
        allF.extend([(base, base + 2, base + 1), (base, base + 3, base + 2)])
    V = np.vstack(allV)
    bvh = BVHTree.FromPolygons([tuple(v) for v in V], allF, all_triangles=True, epsilon=0.0)
    nr = PARAMS['ao_rays']
    # Fixed cosine-weighted hemisphere (Fibonacci), rotated per vertex into its normal frame.
    i = np.arange(nr) + 0.5
    r = np.sqrt(i / nr)
    th = i * math.pi * (3 - math.sqrt(5))
    H = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - r * r)], 1)
    dist = PARAMS['ao_dist']
    for c in comps:
        N = vnormals_fast(c.V, c.F)
        if c.name in ('tunnel',):
            pass
        ao = np.empty(len(c.V))
        for vi, (p, n) in enumerate(zip(c.V, N)):
            t = np.cross(n, [0.0, 1.0, 0.0] if abs(n[1]) < 0.9 else [1.0, 0.0, 0.0])
            t /= np.linalg.norm(t)
            b = np.cross(n, t)
            o = Vector(p + n * 0.02)
            hit = 0.0
            for h in H:
                d = t * h[0] + b * h[1] + n * h[2]
                loc, _, _, dd = bvh.ray_cast(o, Vector(d), dist)
                if loc is not None:
                    hit += 1.0 - 0.5 * (dd / dist)
            ao[vi] = 1.0 - hit / nr
        c.attr['ao'] = ao


# --- shader graph helpers ------------------------------------------------------------------------------------


class G:
    def __init__(self, nt):
        self.nt = nt
        self.n = nt.nodes
        self.l = nt.links

    def _in(self, sock, v):
        if v is None:
            return
        if isinstance(v, (int, float)):
            sock.default_value = float(v)
        elif isinstance(v, tuple):
            sock.default_value = v
        else:
            self.l.new(v, sock)

    def val(self, x):
        nd = self.n.new('ShaderNodeValue')
        nd.outputs[0].default_value = x
        return nd.outputs[0]

    def math(self, op, a, b=None, clamp=False):
        nd = self.n.new('ShaderNodeMath')
        nd.operation = op
        nd.use_clamp = clamp
        self._in(nd.inputs[0], a)
        if b is not None:
            self._in(nd.inputs[1], b)
        return nd.outputs[0]

    def add(self, a, b):
        return self.math('ADD', a, b)

    def mul(self, a, b, clamp=False):
        return self.math('MULTIPLY', a, b, clamp)

    def sub(self, a, b):
        return self.math('SUBTRACT', a, b)

    def smooth(self, x, e0, e1):
        nd = self.n.new('ShaderNodeMapRange')
        nd.interpolation_type = 'SMOOTHSTEP'
        self._in(nd.inputs[0], x)
        nd.inputs[1].default_value = e0
        nd.inputs[2].default_value = e1
        nd.inputs[3].default_value = 0.0
        nd.inputs[4].default_value = 1.0
        nd.clamp = True
        return nd.outputs[0]

    def mix(self, fac, a, b):
        nd = self.n.new('ShaderNodeMix')
        nd.data_type = 'RGBA'
        nd.clamp_factor = True
        self._in(nd.inputs[0], fac)
        self._in(nd.inputs[6], a)
        self._in(nd.inputs[7], b)
        return nd.outputs[2]

    def mulc(self, col, f):
        nd = self.n.new('ShaderNodeMix')
        nd.data_type = 'RGBA'
        nd.blend_type = 'MULTIPLY'
        nd.inputs[0].default_value = 1.0
        self._in(nd.inputs[6], col)
        cr = self.n.new('ShaderNodeCombineColor')
        for i in range(3):
            self._in(cr.inputs[i], f)
        self.l.new(cr.outputs[0], nd.inputs[7])
        return nd.outputs[2]

    def noise(self, vec, scale, detail=2.0, rough=0.5, dist=0.0, out=0):
        nd = self.n.new('ShaderNodeTexNoise')
        nd.noise_dimensions = '3D'
        self._in(nd.inputs[0], vec)
        nd.inputs[2].default_value = scale
        nd.inputs[3].default_value = detail
        nd.inputs[4].default_value = rough
        nd.inputs[8].default_value = dist
        return nd.outputs[out]

    def voronoi(self, vec, scale, feature='F1', rand=1.0, out=0, metric='EUCLIDEAN'):
        nd = self.n.new('ShaderNodeTexVoronoi')
        nd.voronoi_dimensions = '3D'
        nd.feature = feature
        nd.distance = metric
        self._in(nd.inputs[0], vec)
        nd.inputs[2].default_value = scale
        nd.inputs[8].default_value = rand
        return nd.outputs[out]

    def attr(self, name):
        nd = self.n.new('ShaderNodeAttribute')
        nd.attribute_type = 'GEOMETRY'
        nd.attribute_name = name
        return nd.outputs['Fac']

    def sep(self, vec):
        nd = self.n.new('ShaderNodeSeparateXYZ')
        self._in(nd.inputs[0], vec)
        return nd.outputs

    def vscale(self, vec, s):
        nd = self.n.new('ShaderNodeVectorMath')
        nd.operation = 'MULTIPLY'
        self._in(nd.inputs[0], vec)
        nd.inputs[1].default_value = s
        return nd.outputs[0]

    def vadd(self, vec, s):
        nd = self.n.new('ShaderNodeVectorMath')
        nd.operation = 'ADD'
        self._in(nd.inputs[0], vec)
        nd.inputs[1].default_value = s
        return nd.outputs[0]


def paint_material(formation, seed):
    """The procedural painter on the high source: base colour (emission, for the bake) and relief (bump, for the
    normal bake). Driven by position, normal, pointiness and the per-vertex paint attributes; no light."""
    mat = bpy.data.materials.new('paint')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    g = G(nt)
    knoll = formation == 'knoll'
    tc = nt.nodes.new('ShaderNodeTexCoord')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    so = float((seed % 97) * 3.1)
    P = g.vadd(tc.outputs['Object'], (so, so * 0.7, so * 1.3))
    N = geo.outputs['Normal']
    ny = g.sep(N)[1]
    py = g.sep(tc.outputs['Object'])[1]
    ao = g.attr('ao')
    interior = g.attr('interior')
    turf = g.attr('turf')
    tone = g.attr('tone')
    drape = g.attr('drape')
    point = geo.outputs['Pointiness']

    # --- granite body: faces to tops by normal, low-frequency drift (1-3 m), per-boulder offset, grain (3-8 cm)
    up = g.smooth(ny, 0.15, 0.75)
    body = g.mix(up, lin(C['side']), lin(C['top']))
    drift = g.noise(P, 0.45, 2.0, 0.5)
    body = g.mulc(body, g.add(0.95, g.mul(drift, 0.10)))
    body = g.mulc(body, g.add(1.0, g.mul(tone, 1.3)))
    grain = g.noise(P, 18.0, 3.0, 0.65)
    body = g.mulc(body, g.add(0.96, g.mul(grain, 0.08)))
    # Speckle: dark biotite and light feldspar dots, 1.5-3 cm, few percent of the area.
    sp = g.voronoi(P, 42.0, 'F1', 1.0, 0)
    spm = g.noise(P, 9.0, 1.0, 0.5)
    dark = g.mul(g.smooth(sp, 0.2, 0.12), g.smooth(spm, 0.52, 0.6))
    body = g.mix(g.mul(dark, 0.4), body, lin(C['speck_dark']))
    sp2 = g.voronoi(g.vadd(P, (3.3, 1.1, 7.7)), 38.0, 'F1', 1.0, 0)
    light = g.mul(g.smooth(sp2, 0.18, 0.1), g.smooth(spm, 0.45, 0.38))
    body = g.mix(g.mul(light, 0.4), body, lin(C['speck_light']))
    # Chips and edge wear: lighter on convex edges (pointiness > 0.5).
    convex = g.smooth(point, 0.53, 0.62)
    body = g.mulc(body, g.add(1.0, g.mul(convex, 0.09)))
    concave = g.smooth(point, 0.47, 0.38)
    body = g.mulc(body, g.sub(1.0, g.mul(concave, 0.35)))

    # --- cracks (pile: few long hairlines; knoll: block joints) from Voronoi cell edges, masked sparse.
    cscale = 0.55 if knoll else 0.32
    ce = g.voronoi(g.noise(P, 0.6, 2.0, 0.5, 0.0, 1) if False else P, cscale, 'DISTANCE_TO_EDGE', 1.0, 0)
    cwarp = g.noise(P, 1.4, 2.0, 0.6)
    cmask = g.smooth(g.noise(g.vadd(P, (11.0, 3.0, 5.0)), 0.5, 1.0, 0.5), 0.52 if knoll else 0.6, 0.6 if knoll else 0.68)
    # Distance to a Voronoi edge is in scaled units: a 2-6 cm line is ~0.02 m half-width × scale.
    ce2 = g.add(ce, g.mul(g.sub(cwarp, 0.5), 0.006 * cscale))
    crack = g.mul(g.smooth(ce2, 0.04 * cscale, 0.008 * cscale), cmask)
    body = g.mix(g.mul(crack, 0.9), body, lin(C['crack']))

    # --- lichen: crustose rosettes (5-25 cm) in clusters (0.3-1.2 m) on lit, upper, non-moss faces.
    lc = g.smooth(g.noise(g.vadd(P, (5.0, 9.0, 2.0)), 1.1, 2.0, 0.55), 0.6, 0.68)
    lr = g.smooth(g.voronoi(P, 7.0, 'F1', 1.0, 0), 0.42, 0.3)
    lit = g.mul(g.smooth(ny, -0.25, 0.25), g.smooth(py, 0.6, 1.6))
    lich = g.mul(g.mul(lc, lr), lit)
    lcol = g.mix(g.smooth(g.noise(P, 0.8, 1.0, 0.5), 0.55, 0.65), lin(C['lichen_y']), lin(C['lichen_o']))
    lcol = g.mix(g.smooth(g.noise(g.vadd(P, (2.0, 2.0, 2.0)), 1.6, 1.0, 0.5), 0.66, 0.72), lcol, lin(C['lichen_p']))
    body = g.mix(g.mul(lich, 0.5), body, lcol)

    # --- moss on upward faces only (n.y 0.45 -> 0.8), patchy (0.5-1.5 m), feathered with a stipple.
    patch = g.noise(g.vadd(P, (7.0, 1.0, 3.0)), 0.95, 3.0, 0.55)
    stip = g.noise(P, 30.0, 2.0, 0.6)
    pm = g.add(patch, g.mul(g.sub(stip, 0.5), 0.16))
    thr = 0.33 if not knoll else 0.4
    mossm = g.mul(g.smooth(ny, 0.4, 0.75), g.smooth(pm, thr, thr + 0.12))
    mossm = g.mul(mossm, g.sub(1.0, g.smooth(interior, 0.0, 0.3)))
    mtone = g.noise(P, 3.5, 2.0, 0.6)
    mcol = g.mix(g.smooth(mtone, 0.35, 0.7), lin(C['moss_lo']), lin(C['moss_tip']))
    mcol = g.mix(g.smooth(g.noise(g.vadd(P, (4.0, 0.0, 9.0)), 0.6, 1.0, 0.5), 0.6, 0.68), mcol, lin(C['moss_dry']))
    rock = g.mix(mossm, body, mcol)

    # --- turf: soft patches 2-5 m, clump mottle 5-15 cm, soil gaps (denser on steep turf), drape onto rock.
    tp = g.noise(P, 0.17, 2.0, 0.5)
    tcol = g.mix(g.smooth(tp, 0.38, 0.55), lin(C['turf_green']), lin(C['turf']))
    tcol = g.mix(g.smooth(tp, 0.58, 0.7), tcol, lin(C['turf_dry']))
    tcol = g.mix(g.mul(g.smooth(g.noise(g.vadd(P, (1.0, 5.0, 1.0)), 0.5, 2.0, 0.5), 0.62, 0.72), 0.8), tcol,
                 lin(C['turf_hollow']))
    clump = g.noise(P, 9.0, 3.0, 0.6)
    tcol = g.mulc(tcol, g.add(0.94, g.mul(clump, 0.12)))
    steep = g.smooth(ny, 0.8, 0.35)
    gaps = g.mul(g.smooth(g.noise(P, 6.0, 2.0, 0.6), 0.7 - 0.0, 0.76), g.add(0.35, g.mul(steep, 0.65)))
    tcol = g.mix(gaps, tcol, lin(C['soil_lt']))
    # Seam-neutral band: the outer 0.6 m of any turf edge that can meet another piece takes the turf mean.
    seam = g.attr('seam')
    tcol = g.mix(g.mul(seam, 0.85), tcol, lin(C['turf']))
    # Drape: turf creeping on rock tops through a moss band, with a ragged noise fringe.
    fr = g.noise(g.vadd(P, (3.0, 3.0, 3.0)), 2.2, 2.0, 0.6)
    dm = g.smooth(g.add(drape, g.mul(g.sub(fr, 0.5), 0.9)), 0.35, 0.55)
    dm = g.mul(dm, g.smooth(ny, -0.1, 0.4))
    dband = g.smooth(g.add(drape, g.mul(g.sub(fr, 0.5), 0.9)), 0.2, 0.35)
    rock = g.mix(g.mul(dband, g.smooth(ny, -0.2, 0.3)), rock, lin(C['moss']))
    rock = g.mix(dm, rock, tcol)
    col = g.mix(turf, rock, tcol)

    # --- ground contact: lowest 0.4-0.6 m ramps to the foot colour, damp soil at the very foot.
    foot = g.smooth(py, 0.55, 0.0)
    col = g.mix(g.mul(foot, g.sub(1.0, turf)), col, lin(C['foot']))
    col = g.mix(g.mul(g.smooth(py, 0.1, 0.0), g.sub(1.0, turf)), col, lin(C['soil']))
    # --- baked non-directional occlusion (contacts, crevices), toward the crease colour.
    # Turf meeting the meadow takes no contact occlusion (the game's ground continues it).
    ao = g.add(ao, g.mul(g.sub(1.0, ao), g.mul(turf, g.smooth(py, 0.9, 0.2))))
    # Round 3: the upper turf keeps only half its occlusion (it read darker than the meadow in the game).
    ao = g.add(ao, g.mul(g.sub(1.0, ao), g.mul(turf, 0.5)))
    occ = g.smooth(ao, 0.95, 0.25)
    col = g.mix(g.mul(occ, 0.85), col, lin(C['crease']))
    col = g.mulc(col, g.add(0.7, g.mul(ao, 0.3)))
    # --- the opening: rim light band (0-0.4 m) to C_FOOT, then C_MOUTH by 0.8 m; nothing bright inside.
    col = g.mix(g.smooth(interior, 0.0, 0.5), col, lin(C['foot']))
    col = g.mix(g.smooth(interior, 0.45, 1.0), col, lin(C['mouth']))
    col = g.mix(g.mul(g.smooth(interior, 0.95, 1.0), g.smooth(ao, 0.6, 0.2)), col, lin(C['deep']))

    # --- relief for the normal bake (metres): cracks cut in, grain and clump bumps, moss cushions, chip pits.
    h = g.mul(crack, -0.012)
    h = g.add(h, g.mul(grain, 0.006 * (1 - 0.0)))
    h = g.add(h, g.mul(g.noise(P, 4.0, 3.0, 0.6), 0.018))
    chip = g.smooth(g.voronoi(g.vadd(P, (9.0, 9.0, 9.0)), 5.5, 'F1', 1.0, 0), 0.22, 0.12)
    chipm = g.smooth(g.noise(g.vadd(P, (2.0, 7.0, 1.0)), 0.9, 1.0, 0.5), 0.55, 0.62)
    h = g.add(h, g.mul(g.mul(chip, chipm), -0.02))
    h = g.add(h, g.mul(mossm, 0.012))
    h = g.add(h, g.mul(g.mul(turf, clump), 0.02))
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = 1.0
    nt.links.new(h, bump.inputs['Height'])
    diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(bump.outputs['Normal'], diff.inputs['Normal'])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(col, em.inputs['Color'])
    addn = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(diff.outputs[0], addn.inputs[0])
    nt.links.new(em.outputs[0], addn.inputs[1])
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(addn.outputs[0], out.inputs['Surface'])
    return mat


# ---------------------------------------------------------------------------------------------------------------
# Low meshes: cull hidden faces, decimate to the tier share
# ---------------------------------------------------------------------------------------------------------------


def evaluated_copy(ob, name):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.name = name
    return me


def tri_count(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


def cull_hidden(comps):
    """Drop faces deep inside another closed component (they can never be seen) before decimating."""
    trees = []
    for c in comps:
        if c.closed:
            trees.append((c.name, BVHTree.FromPolygons([tuple(v) for v in c.V], c.F, all_triangles=True)))
    keep = []
    for c in comps:
        V = c.V
        inside_v = np.zeros(len(V), bool)
        for nm, t in trees:
            if nm == c.name:
                continue
            # Inside = the first surface met going up, going back and going sideways is left from its inside (its
            # normal along the ray) and at least 6 cm away; a nearest-face test misreads points in front of a slab.
            for i in np.where(~inside_v)[0]:
                p = Vector(V[i])
                ok = True
                for d in ((0.0, 1.0, 0.0), (0.0, 0.0, -1.0), (1.0, 0.0, 0.0), (-1.0, 0.0, 0.0)):
                    dv = Vector(d)
                    loc, nrm, _, dist = t.ray_cast(p, dv, 40.0)
                    if loc is None or nrm.dot(dv) <= 0 or dist < 0.06:
                        ok = False
                        break
                inside_v[i] = ok
        Fk = [f for f in c.F if not (inside_v[f[0]] and inside_v[f[1]] and inside_v[f[2]])]
        keep.append(Fk)
    return keep


def build_low(comps, target, name, kept=None):
    """High comps -> one decimated, smooth-shaded low mesh of about `target` triangles (pieces' own faces only)."""
    kept = kept if kept is not None else cull_hidden(comps)
    V_all, F_all, A_all, off = [], [], {}, 0
    for c, Fk in zip(comps, kept):
        V_all.append(c.V)
        F_all.extend([tuple(i + off for i in f) for f in Fk])
        off += len(c.V)
    V = np.vstack(V_all)
    ob = mesh_obj(name + '_tmp', V, F_all, None)
    # Remove vertices that no face uses.
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bm.to_mesh(ob.data)
    bm.free()
    me = decimate_to(ob, target, name)
    bpy.data.objects.remove(ob)
    lo = bpy.data.objects.new('lo_' + name, me)
    bpy.context.scene.collection.objects.link(lo)
    return lo


def vertex_kinds(me, src_V, src_kind):
    """Round 3: each vertex of a piece mesh takes the kind (KIND_*) of its nearest sculpted vertex (in the mesh's
    frame), so decimate_parts can tell the turf shell and the tunnel from the rocks."""
    from mathutils.kdtree import KDTree
    t = KDTree(len(src_V))
    for i, v in enumerate(src_V):
        t.insert(Vector(v), i)
    t.balance()
    return np.array([src_kind[t.find(v.co)[1]] for v in me.vertices], int)


KIND_ROCK, KIND_TURF, KIND_TUNNEL = 0, 1, 2


def decimate_parts(src, target, name, kinds):
    """Round 3 (the knoll's Low): decimate each loose part (a block, a boulder, the turf shell, the tunnel) on its own,
    so a collapse never drags one part's vertices across another's (the spikes and slivers of a global collapse) and
    every block stays a clean angular rock. Each part gets a share of `target` by its triangle count, at least
    PARAMS['part_min'] triangles. Only genuine pebbles (fewer than 2 × part_min faces as authored) may be dropped
    when their share falls below that; any larger part keeps at least part_min (round 3.1: dropping a frame block
    opened a hole in core_low's inner wall, decision 68). The tunnel's parts stay as authored. The turf shell and the tunnel get a boost
    (PARAMS['part_boost']): a coarse dome reads jagged, a coarse tunnel bulges into the mouth and hides the followers.
    On a core, parts centred within PARAMS['part_mouth'][0] m of the mouth's middle get a further
    PARAMS['part_mouth'][1]× (the frame's blocks keep the opening's shape)."""
    bm = bmesh.new()
    bm.from_mesh(src)
    bm.faces.ensure_lookup_table()
    part = [-1] * len(bm.faces)
    parts = []
    for f in bm.faces:
        if part[f.index] >= 0:
            continue
        k = len(parts)
        stack, members = [f], []
        part[f.index] = k
        while stack:
            cur = stack.pop()
            members.append(cur.index)
            for e in cur.edges:
                for of in e.link_faces:
                    if part[of.index] < 0:
                        part[of.index] = k
                        stack.append(of)
        parts.append(members)
    boost = PARAMS['part_boost']
    mx, mb = PARAMS['part_mouth']
    sizes = np.array([len(m) for m in parts], float) ** PARAMS['part_exp']
    guard = set()
    for k, m in enumerate(parts):
        kk = np.bincount([kinds[v.index] for j in m for v in bm.faces[j].verts], minlength=3).argmax()
        sizes[k] *= boost[int(kk)]
        if name.startswith('core') and abs(np.mean([v.co.x for j in m for v in bm.faces[j].verts])) < mx:
            sizes[k] *= mb
        # The tunnel's pieces back the game's veils: never drop them.
        if kk == KIND_TUNNEL:
            guard.add(k)
    pmin = PARAMS['part_min']
    # The tunnel's parts stay as authored (a collapsed wall opens the mouth to the world, decision 68).
    fixed = sorted(guard)
    fixed_tris = sum(len(parts[k]) for k in fixed)
    keep = [k for k in range(len(parts)) if k not in fixed]
    while True:
        share = (target - fixed_tris) * sizes[keep] / sizes[keep].sum()
        # Only pebbles go: a big block (a frame stone) whose share is small keeps pmin (decision 68's hole).
        small = [i for i, s_ in zip(keep, share) if s_ < pmin and i not in guard and len(parts[i]) < 2 * pmin]
        if not small:
            break
        keep.remove(min(small, key=lambda i: sizes[i]))
    out = bmesh.new()
    scale = 1.0
    for attempt in range(8):
        out.free()
        out = bmesh.new()
        total = 0
        alloc = list(zip(fixed, [len(parts[k]) for k in fixed]))
        alloc += list(zip(keep, np.maximum((target * scale - fixed_tris) * sizes[keep] / sizes[keep].sum(), pmin)))
        for i, t in alloc:
            t = max(t, 4)
            pb = bm.copy()
            pb.faces.ensure_lookup_table()
            drop = set(range(len(pb.faces))) - set(parts[i])
            bmesh.ops.delete(pb, geom=[pb.faces[j] for j in sorted(drop)], context='FACES')
            bmesh.ops.delete(pb, geom=[v for v in pb.verts if not v.link_faces], context='VERTS')
            me = bpy.data.meshes.new(f'{name}_p{i}')
            pb.to_mesh(me)
            pb.free()
            ob = bpy.data.objects.new('tmp_part', me)
            bpy.context.scene.collection.objects.link(ob)
            dm = decimate_to(ob, int(t), me.name + '_d') if tri_count(me) > t else me.copy()
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(me)
            total += tri_count(dm)
            out.from_mesh(dm)
            bpy.data.meshes.remove(dm)
        if total <= target:
            break
        scale *= target / total * 0.995
    bm.free()
    res = bpy.data.meshes.new(name)
    out.to_mesh(res)
    out.free()
    res.shade_smooth()
    return res


def decimate_to(ob, target, name):
    """Collapse-decimate to the largest triangle count at or under `target` (searched on the ratio)."""
    mod = ob.modifiers.new('dec', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.use_collapse_triangulate = True
    total = tri_count(ob.data)
    lo, hi = 0.0, min(1.0, target / total * 1.05)
    best = fewest = None
    ratio = min(1.0, target / total)
    for _ in range(14):
        mod.ratio = ratio
        me = evaluated_copy(ob, name)
        got = tri_count(me)
        if got <= target:
            lo = ratio
            if best is None or got > best[0]:
                if best is not None:
                    bpy.data.meshes.remove(best[1])
                best = (got, me)
            else:
                bpy.data.meshes.remove(me)
            if got >= target - 2 or ratio >= 1.0:
                break
        else:
            if fewest is None or got < fewest[0]:
                if fewest is not None:
                    bpy.data.meshes.remove(fewest[1])
                fewest = (got, me)
            else:
                bpy.data.meshes.remove(me)
            hi = ratio
        ratio = (lo + hi) / 2 if hi > lo + 1e-6 else lo * 0.97
    ob.modifiers.remove(mod)
    # A small closed part may not reach a tiny target: keep its fewest (the caller re-fits the total).
    if best is None:
        best, fewest = fewest, None
    if fewest is not None:
        bpy.data.meshes.remove(fewest[1])
    me = best[1]
    me.name = name
    me.shade_smooth()
    return me


# ---------------------------------------------------------------------------------------------------------------
# UVs: one atlas per formation; backs, deep interior and turf at lower texel density
# ---------------------------------------------------------------------------------------------------------------


def unwrap_atlas(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uvl = bm.loops.layers.uv.active
    turf = bm.verts.layers.float.get('turf')
    interior = bm.verts.layers.float.get('interior')
    bm.faces.ensure_lookup_table()
    # Islands by shared UV edges.
    seen = set()
    islands = []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack = [f]
        seen.add(f.index)
        isl = []
        while stack:
            cur = stack.pop()
            isl.append(cur)
            for lp in cur.loops:
                e = lp.edge
                for of in e.link_faces:
                    if of.index in seen:
                        continue
                    # connected in UV if both edge ends share UVs
                    ok = True
                    for v in e.verts:
                        uv1 = [l[uvl].uv for l in cur.loops if l.vert == v][0]
                        uv2 = [l[uvl].uv for l in of.loops if l.vert == v][0]
                        if (uv1 - uv2).length > 1e-5:
                            ok = False
                    if ok:
                        seen.add(of.index)
                        stack.append(of)
        islands.append(isl)
    for isl in islands:
        n = Vector((0, 0, 0))
        area = 0.0
        tsum = 0.0
        dsum = 0.0
        zsum = 0.0
        for f in isl:
            a = f.calc_area()
            n += f.normal * a
            area += a
            tsum += sum(v[turf] for v in f.verts) / len(f.verts) * a if turf else 0
            dsum += sum(v[interior] for v in f.verts) / len(f.verts) * a if interior else 0
            zsum += f.calc_center_median().z * a
        if area <= 0:
            continue
        n.normalize()
        k = 1.0
        if n.z < -0.35 and n.y < 0.5:
            k = PARAMS['uv_back']
        if n.y < -0.5:
            k = PARAMS['uv_back']
        if dsum / area > 0.97 and zsum / area < -1.5:
            k = PARAMS['uv_back']
        if tsum / area > 0.5:
            k = min(k, PARAMS['uv_turf'])
        if k != 1.0:
            cu = Vector((0, 0))
            cnt = 0
            for f in isl:
                for l in f.loops:
                    cu += l[uvl].uv
                    cnt += 1
            cu /= cnt
            for f in isl:
                for l in f.loops:
                    l[uvl].uv = cu + (l[uvl].uv - cu) * k
    bm.to_mesh(me)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=PARAMS['uv_margin'],
                            shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------------------------------------------------------------------------------------------------------------
# Bake
# ---------------------------------------------------------------------------------------------------------------


def bake(highs, low, size, samples):
    s = bpy.context.scene
    s.cycles.samples = samples
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = 0.4
    s.render.bake.max_ray_distance = 1.2
    s.render.bake.margin = PARAMS['bake_margin_px']
    s.render.bake.margin_type = 'EXTEND'
    s.render.bake.use_clear = True
    mat = bpy.data.materials.new('bake_target')
    mat.use_nodes = True
    nt = mat.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = tex
    low.data.materials.clear()
    low.data.materials.append(mat)
    imgs = {}
    for kind in ('basecolor', 'normal'):
        img = bpy.data.images.new(f'bake_{kind}', size, size, alpha=False, float_buffer=False)
        img.colorspace_settings.name = 'sRGB' if kind == 'basecolor' else 'Non-Color'
        tex.image = img
        for o in bpy.context.scene.objects:
            o.select_set(False)
        for h in highs:
            h.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        if kind == 'basecolor':
            bpy.ops.object.bake(type='EMIT')
        else:
            s.render.bake.normal_space = 'TANGENT'
            bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
        imgs[kind] = img
    return imgs


def scaled_pixels(img, size):
    """Box-filter the bake down to `size` (a power-of-two step) in numpy. (Image.copy() of an unsaved bake gives back
    the blank generated image, so Blender's own scale can't be used here.)"""
    W = img.size[0]
    px = np.empty(W * W * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    f = W // size
    return px.reshape(size, f, size, f, 4).mean(axis=(1, 3)).astype(np.float32).ravel()


def tier_image(name, src, size, kind):
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'sRGB' if kind == 'basecolor' else 'Non-Color'
    if size == src.size[0]:
        px = np.empty(size * size * 4, dtype=np.float32)
        src.pixels.foreach_get(px)
    else:
        px = scaled_pixels(src, size)
    if kind == 'normal':
        p = px.reshape(-1, 4)
        v = p[:, :3] * 2 - 1
        v /= np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-6)
        # A bake ray that lands on a neighbour's hidden face (a block's buried flank, the turf's skirt) bakes a
        # normal turned away from the surface, which renders black. No real relief here tilts past 60°: clamp it.
        zmin = 0.5
        bad = v[:, 2] < zmin
        xy = v[bad, :2]
        xy *= (math.sqrt(1 - zmin * zmin) / np.maximum(np.linalg.norm(xy, axis=1, keepdims=True), 1e-6))
        v[bad, :2] = xy
        v[bad, 2] = zmin
        p[:, :3] = (v + 1) * 0.5
        px = p.ravel()
    img.pixels.foreach_set(px)
    # A JPEG base colour keeps the kit inside the file budget (asset contract §8); the normal map stays PNG.
    if kind == 'basecolor':
        scratch = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'preview', '.scratch')
        os.makedirs(scratch, exist_ok=True)
        path = os.path.join(scratch, f'{name}-{size}.jpg')
        img.file_format = 'JPEG'
        img.save(filepath=path, quality=88)
        bpy.data.images.remove(img)
        img = bpy.data.images.load(path)
        img.name = name
        img.colorspace_settings.name = 'sRGB'
    img.pack()
    return img


def kit_material(name, base, nrm):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 1.0
    bsdf.inputs['Metallic'].default_value = 0.0
    t1 = nt.nodes.new('ShaderNodeTexImage')
    t1.image = base
    t2 = nt.nodes.new('ShaderNodeTexImage')
    t2.image = nrm
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.space = 'TANGENT'
    nt.links.new(t1.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(t2.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
    return mat


# ---------------------------------------------------------------------------------------------------------------
# Formation build
# ---------------------------------------------------------------------------------------------------------------


def piece_list(formation):
    if formation == 'pile':
        return ['core_low', 'core_tall', 'trail_l', 'trail_m', 'trail_s']
    return ['core_low', 'core_tall', 'shoulder_l', 'shoulder_r', 'cap_l', 'cap_r']


def sculpt_piece(formation, name, seed):
    pidx = piece_list(formation).index(name)
    rng = random.Random(seed * 1009 + pidx * 101 + (0 if formation == 'pile' else 7))
    seedn = (seed % 1000) + pidx * 7 + (0 if formation == 'pile' else 500)
    P = PARAMS[formation]
    op = None
    if formation == 'pile':
        if name.startswith('core'):
            comps, op = pile_core(rng, P['H'][name], seedn)
        else:
            comps = pile_trail(rng, name, seedn)
    else:
        if name.startswith('core'):
            comps, op = knoll_core(rng, P['H'][name], seedn)
        elif name.startswith('shoulder'):
            comps = knoll_shoulder(rng, name, seedn)
        else:
            comps = knoll_cap(rng, name, seedn)
    # Origin: cores keep the mouth's centre at x = 0; wings are centred on their own bounding box in x.
    if not name.startswith('core'):
        allV = np.vstack([c.V for c in comps])
        cx = (allV[:, 0].min() + allV[:, 0].max()) / 2
        for c in comps:
            c.V[:, 0] -= cx
    else:
        # Contract 2 / decision 21: the front at most FRONT_OUT 0.25 m ahead of the socket line (z = 0): a soft
        # limit (tanh) on what bulges forward. Decision 18: the back within ~8.25 m behind it, so a deep crown's back
        # half (beyond 4 m, never seen from the game camera) is compressed in z.
        zmin = min(c.V[:, 2].min() for c in comps)
        for c in comps:
            z = c.V[:, 2]
            fwd = z > 0
            z[fwd] = 0.24 * np.tanh(z[fwd] / 0.24)
            if zmin < -8.1:
                back = z < -4.0
                z[back] = -4.0 + (z[back] + 4.0) * (4.1 / (-4.0 - zmin))
    allV = np.vstack([c.V for c in comps])
    xmin, xmax = allV[:, 0].min(), allV[:, 0].max()
    for c in comps:
        if c.attr['turf'].max() > 0:
            c.attr['seam'] = np.maximum(smoothstep(xmin + 0.75, xmin + 0.15, c.V[:, 0]),
                                        smoothstep(xmax - 0.75, xmax - 0.15, c.V[:, 0])) * c.attr['turf']
    # Turf drape on rock: rock vertices near the turf's surface.
    turfc = [c for c in comps if c.attr['turf'].max() > 0.5]
    if turfc:
        t = BVHTree.FromPolygons([tuple(v) for v in turfc[0].V], turfc[0].F, all_triangles=True)
        for c in comps:
            if c in turfc:
                continue
            dr = c.attr['drape']
            for i, v in enumerate(c.V):
                loc, nrm, _, d = t.find_nearest(Vector(v), 1.2)
                if loc is not None:
                    sd = (Vector(v) - loc).dot(nrm)
                    dr[i] = max(dr[i], float(1.0 - smoothstep(0.0, 0.9, max(sd, 0.0))))
    ray_ao(comps)
    return comps, op


def build_formation(formation, seed, out_dir, samples, log):
    t0 = time.time()
    reset()
    names = piece_list(formation)
    P = PARAMS[formation]
    paint = paint_material(formation, seed)
    highs, lows, report, srcs = {}, {}, {'pieces': {}}, {}
    spacing = 40.0
    for i, nm in enumerate(names):
        comps, op = sculpt_piece(formation, nm, seed)
        hs = []
        # Faces buried inside another closed component are dropped from the bake source too: a bake ray must never
        # land on a hidden skirt or core (it would bake an inward normal, which renders black).
        kept = cull_hidden(comps)
        for c, Fk in zip(comps, kept):
            ob = comp_object(c, f'{nm}_hi', Fk)
            if c.sharp:
                ob.data.set_sharp_from_angle(angle=math.radians(c.sharp))
            ob.data.materials.append(paint)
            ob.location.x = i * spacing
            hs.append(ob)
        highs[nm] = hs
        lo = build_low(comps, P['tris'][nm], nm, kept)
        lo.location.x = i * spacing
        pa = lo.data.attributes.new('piece', 'INT', 'FACE')
        pa.data.foreach_set('value', [i] * len(lo.data.polygons))
        lows[nm] = lo
        allV = np.vstack([c.V for c in comps])
        kind = lambda c: KIND_TURF if c.attr['turf'].mean() > 0.5 else \
            KIND_TUNNEL if c.name in ('tunnel', 'floor') or c.name.startswith('ledge') else KIND_ROCK
        used = [np.unique(np.asarray(Fk, int)) if len(Fk) else np.zeros(0, int) for Fk in kept]
        srcs[nm] = (np.vstack([c.V[u] for c, u in zip(comps, used)]),
                    np.concatenate([np.full(len(u), kind(c)) for c, u in zip(comps, used)]))
        report['pieces'][nm] = {'bbox': [list(map(lambda v: round(float(v), 3), allV.min(0))),
                                         list(map(lambda v: round(float(v), 3), allV.max(0)))]}
        log(f'  {formation}/{nm}: sculpted {sum(len(c.F) for c in comps):,} tris high, low {tri_count(lo.data)}')
    # One atlas: join copies of every low. (matrix_world is stale until the depsgraph updates: the last piece's low
    # would otherwise join at the origin, over the first piece's highs.)
    bpy.context.view_layer.update()
    atlas_me = bpy.data.meshes.new('atlas')
    bm = bmesh.new()
    for i, nm in enumerate(names):
        me = lows[nm].data.copy()
        me.transform(lows[nm].matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    bm.to_mesh(atlas_me)
    bm.free()
    atlas = bpy.data.objects.new('atlas', atlas_me)
    bpy.context.scene.collection.objects.link(atlas)
    atlas_me.shade_smooth()
    for nm in names:
        lows[nm].hide_render = True
        lows[nm].hide_set(True)
    unwrap_atlas(atlas)
    log(f'  {formation}: unwrapped atlas ({tri_count(atlas_me)} tris) at {time.time() - t0:.0f}s')
    all_highs = [h for nm in names for h in highs[nm]]
    imgs = bake(all_highs, atlas, PARAMS['tex']['high'], samples)
    log(f'  {formation}: baked at {time.time() - t0:.0f}s')
    if DEBUG_DIR:
        for kind, img in imgs.items():
            img.filepath_raw = os.path.join(DEBUG_DIR, f'{formation}-{kind}.png')
            img.file_format = 'PNG'
            img.save()
    # Split the atlas back into pieces (UVs kept), at the origin.
    piece_mesh = {}
    for i, nm in enumerate(names):
        bm = bmesh.new()
        bm.from_mesh(atlas_me)
        lay = bm.faces.layers.int.get('piece')
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] != i], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        me = bpy.data.meshes.new(f'{nm}_high')
        bm.to_mesh(me)
        bm.free()
        me.transform(__import__('mathutils').Matrix.Translation((-i * spacing, 0, 0)))
        piece_mesh[nm] = me
    for h in all_highs:
        h.hide_render = True
    # Origins (contract 2 §3): each part's own bottom centre. The face line (z = 0 while sculpting) and the mouth move
    # with it; the sockets carry the mouth, and the layout file records every part's face line for the assembler.
    layout = {}
    for nm in names:
        me = piece_mesh[nm]
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        co[:, 1] = np.maximum(co[:, 1], 0.0)
        cx = round(float(co[:, 0].min() + co[:, 0].max()) / 2, 3)
        cz = round(float(co[:, 2].min() + co[:, 2].max()) / 2, 3)
        co[:, 0] -= cx
        co[:, 2] -= cz
        me.vertices.foreach_set('co', co.ravel())
        me.update()
        ent = {'face_z': round(-cz, 3), 'x': [round(float(co[:, 0].min()), 3), round(float(co[:, 0].max()), 3)],
               'z': [round(float(co[:, 2].min()), 3), round(float(co[:, 2].max()), 3)],
               'height': round(float(co[:, 1].max()), 3)}
        if nm.startswith('core'):
            h = PARAMS['mouth_half']
            ent['sockets'] = {'socket_mouth_l': [round(-h - cx, 3), 0.0, round(-cz, 3)],
                              'socket_mouth_r': [round(h - cx, 3), 0.0, round(-cz, 3)]}
        layout[nm] = ent
        sv, st = srcs[nm]
        srcs[nm] = (sv - np.array([cx, 0.0, cz]), st)
    report['layout'] = layout
    # Tiers.
    results = {}
    for tier, share in PARAMS['tiers'].items():
        size = PARAMS['tex'][tier]
        base = tier_image(f'{formation}_basecolor', imgs['basecolor'], size, 'basecolor')
        nrm = tier_image(f'{formation}_normal', imgs['normal'], size, 'normal')
        old = bpy.data.materials.get('rock')
        if old is not None:
            old.name = f'rock_prev_{tier}'
        mat = kit_material('rock', base, nrm)
        objs = []
        tri = {}
        for nm in names:
            src = piece_mesh[nm]
            if tier == 'high':
                me = src.copy()
            else:
                tmp = bpy.data.objects.new('tmp', src)
                bpy.context.scene.collection.objects.link(tmp)
                tgt = P.get('tris_tier', {}).get(tier, {}).get(nm, int(P['tris'][nm] * share))
                if PARAMS['per_part'][formation]:
                    me = decimate_parts(src, tgt, nm + '_' + tier, vertex_kinds(src, *srcs[nm]))
                else:
                    me = decimate_to(tmp, tgt, nm + '_' + tier)
                bpy.data.objects.remove(tmp)
            me.name = nm
            for k in [a.name for a in me.attributes]:
                at = me.attributes.get(k)
                if at is not None and not k.startswith('.') and k not in ('position', 'sharp_face') \
                        and at.domain != 'CORNER':
                    me.attributes.remove(at)
            co = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            co[:, 1] = np.maximum(co[:, 1], 0.0)
            me.vertices.foreach_set('co', co.ravel())
            me.update()
            me.materials.clear()
            me.materials.append(mat)
            me.shade_smooth()
            ob = bpy.data.objects.new(nm, me)
            bpy.context.scene.collection.objects.link(ob)
            objs.append(ob)
            tri[nm] = tri_count(me)
            if nm.startswith('core'):
                for sock, at in layout[nm]['sockets'].items():
                    # Blender names are unique per file; the export renames these back (see fix_socket_names).
                    e = bpy.data.objects.new(f'{sock}{SOCK_SUFFIX}{nm}', None)
                    bpy.context.scene.collection.objects.link(e)
                    e.parent = ob
                    e.location = at
                    objs.append(e)
        path = os.path.join(out_dir, f'refuge-rock-{formation}', f'{tier}.glb')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        export(objs, path)
        fix_socket_names(path)
        for o in objs:
            bpy.data.objects.remove(o)
        results[tier] = {'tris': tri, 'bytes': os.path.getsize(path), 'sha256': sha(path), 'tex': size}
        log(f'  {formation}/{tier}: {sum(tri.values())} tris over {len(names)} parts, {results[tier]["bytes"]:,} B')
    report['tiers'] = results
    report['seconds'] = round(time.time() - t0, 1)
    report['checks'] = map_checks(imgs, atlas_me)
    return report


SOCK_SUFFIX = '__under__'
DEBUG_DIR = ''


def fix_socket_names(path):
    """Every core carries its own `socket_mouth_l` / `_r` (contract 2 §8): strip the uniqueness suffix in the GLB."""
    with open(path, 'rb') as f:
        data = bytearray(f.read())
    jlen = int.from_bytes(data[12:16], 'little')
    js = json.loads(data[20:20 + jlen].decode('utf-8'))
    for n in js.get('nodes', []):
        if SOCK_SUFFIX in n.get('name', ''):
            n['name'] = n['name'].split(SOCK_SUFFIX)[0]
    txt = json.dumps(js, separators=(',', ':')).encode('utf-8')
    txt += b' ' * ((4 - len(txt) % 4) % 4)
    rest = data[20 + jlen:]
    out = bytearray(data[:12]) + len(txt).to_bytes(4, 'little') + data[16:20] + txt + rest
    out[8:12] = len(out).to_bytes(4, 'little')
    with open(path, 'wb') as f:
        f.write(out)


def export(objs, path):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=False,
                              export_apply=True, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_materials='EXPORT', export_image_format='AUTO', export_vertex_color='NONE',
                              export_attributes=False, export_extras=False, export_cameras=False,
                              export_lights=False, export_animations=False, export_skins=False,
                              export_morph=False)


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def map_checks(imgs, atlas_me):
    """The build's own checks (PM criterion 31): normal map tilt share, and moss mask texels on steep faces."""
    n = imgs['normal']
    px = np.empty(n.size[0] * n.size[1] * 4, dtype=np.float32)
    n.pixels.foreach_get(px)
    v = px.reshape(-1, 4)[:, :3] * 2 - 1
    used = np.linalg.norm(v, axis=1) > 0.5
    tilt = np.degrees(np.arccos(np.clip(v[used, 2] / np.linalg.norm(v[used], axis=1), -1, 1)))
    block = v.reshape(n.size[1], n.size[0], 3)[: n.size[1] // 32 * 32, : n.size[0] // 32 * 32]
    bm = block.reshape(n.size[1] // 32, 32, n.size[0] // 32, 32, 3).mean((1, 3))
    return {
        'normal_tilt_gt5_share': round(float((tilt > 5).mean()), 3),
        'normal_block_mean_max_dev': round(float(np.abs(bm - np.array([0, 0, 1])).max()), 3),
        'normal_block_mean_p95_dev': round(float(np.percentile(np.abs(bm - np.array([0, 0, 1])).max(-1), 95)), 3),
    }


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--formation', default='all', choices=['pile', 'knoll', 'all'])
    ap.add_argument('--seed', type=int, default=9820)
    ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), 'refuges'))
    ap.add_argument('--samples', type=int, default=16)
    ap.add_argument('--report', default='')
    ap.add_argument('--debug-dir', default='', help='also save the 1024 bakes here (inspection only)')
    a = ap.parse_args(argv)
    global DEBUG_DIR
    DEBUG_DIR = a.debug_dir

    def log(m):
        print(m, flush=True)

    rep = {'blender': bpy.app.version_string, 'seed': a.seed, 'formations': {}}
    for f in (['pile', 'knoll'] if a.formation == 'all' else [a.formation]):
        log(f'refuge-rock-{f}: seed {a.seed}')
        rep['formations'][f] = build_formation(f, a.seed, a.out, a.samples, log)
        # The kit's layout facts (each part's face line, extents and sockets) for the assembler and the previews.
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'layout-{f}.json'), 'w') as fh:
            json.dump(rep['formations'][f]['layout'], fh, indent=1, sort_keys=True)
            fh.write('\n')
    if a.report:
        with open(a.report, 'w') as fh:
            json.dump(rep, fh, indent=1, sort_keys=True)
    log(json.dumps(rep, indent=1, sort_keys=True))


if __name__ == '__main__':
    main()
