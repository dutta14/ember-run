import { TREE_ART } from '../../../config/look/trees';
import { add, at, Builder, CARD_LEAF, cross, dot, mix3, norm, stub, sub, trunk, tube, type Lod, type Rng, type V3 } from './builder';
import { BUILDER_3D } from '../../../config/look/three/trees';

/**
 * Aspen (M4.95 design spec §4, §6.3): the white S-bent trunk and forks (part 0, the burnt skeleton), fine
 * twigs off the forks, and loose clusters of square leaf cards at the twig ends, with sky between them.
 * Two clusters per crown are "survivors" (id ≥ ASPEN_SURVIVOR): on collapse they shrivel to small charred
 * clumps instead of vanishing.
 */
const TC = TREE_ART.TREE_CARDS;
const AS = TC.aspen;
const DEG = Math.PI / 180;

/** Crown-piece ids at or above this are aspen "survivor" clumps (they shrivel rather than vanish on collapse). */
export const ASPEN_SURVIVOR = 10;

const C: V3 = [0, AS.centre, 0];
const crownOut = (p: V3): V3 => norm(sub(p, C));
const bend = (h: number): number => 0.015 * Math.sin(Math.PI * h * 1.5);
const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Forks: [height, yaw, length, up-angle°] (unchanged from M4.5 W3). */
type Fork = readonly [number, number, number, number];
export const FORKS0: readonly Fork[] = [
  [0.48, 0.3, 0.2, 40],
  [0.55, 0.3 + Math.PI * 0.95, 0.19, 44],
  [0.63, 1.9, 0.16, 36],
  [0.7, 4.4, 0.14, 34],
  [0.76, 2.9, 0.1, 22],
  [0.78, 5.6, 0.09, 26],
];
export const FORKS1: readonly Fork[] = [
  [0.52, 0.3, 0.2, 42],
  [0.62, 0.3 + Math.PI, 0.18, 40],
  [0.72, 1.9, 0.13, 32],
];

interface ForkLine {
  pts: readonly [V3, V3, V3];
  r: readonly [number, number, number];
  yaw: number;
  L: number;
}

function forkLine(f: Fork, fi: number, rng: Rng): ForkLine {
  const [h, a, L, upDeg] = f;
  const tw = BUILDER_3D.TRUNK_W * 0.8;
  const up = (upDeg + 8 * rng(60 + fi)) * DEG;
  const p: V3 = [bend(h), h, 0];
  const d: V3 = [Math.cos(a) * Math.sin(up), Math.cos(up), Math.sin(a) * Math.sin(up)];
  // A slight upward curl: two segments, the outer one steeper.
  const m: V3 = add(p, d, L * 0.55);
  const e: V3 = [m[0] + d[0] * L * 0.4, m[1] + d[1] * L * 0.45 + 0.02, m[2] + d[2] * L * 0.4];
  const r0 = tw * (fi < 4 ? 0.3 : 0.18);
  return { pts: [p, m, e], r: [r0, r0 * 0.6, r0 * 0.3], yaw: a, L };
}

/** Point, radius and local direction at arc fraction `s` along a fork. */
function onFork(fl: ForkLine, s: number): { p: V3; r: number; d: V3 } {
  const [p, m, e] = fl.pts;
  const l0 = Math.hypot(...sub(m, p));
  const l1 = Math.hypot(...sub(e, m));
  const x = s * (l0 + l1);
  if (x <= l0) {
    const k = x / l0;
    return { p: mix3(p, m, k), r: fl.r[0] + (fl.r[1] - fl.r[0]) * k, d: norm(sub(m, p)) };
  }
  const k = Math.min(1, (x - l0) / l1);
  return { p: mix3(m, e, k), r: fl.r[1] + (fl.r[2] - fl.r[1]) * k, d: norm(sub(e, m)) };
}

const yawRot = (d: V3, a: number): V3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
};

interface Twig {
  root: V3;
  tip: V3;
  dir: V3;
  len: number;
  side: boolean;
  fork: number;
  end: boolean;
}

/** A fine twig (3 sides × 2 segments, part 0); the outer half sags under its leaves. */
function twig(b: Builder, root: V3, dir: V3, len: number, r0: number): V3 {
  const tw = AS.twigs;
  const mid = add(root, dir, len * 0.5);
  const tip: V3 = add(add(root, dir, len), [0, -tw.sag * len, 0]);
  tube(
    b,
    [
      { p: root, r: r0 },
      { p: mid, r: r0 * 0.7 },
      { p: tip, r: r0 * 0.4 },
    ],
    3,
    0,
    () => root,
    0,
    true,
  );
  return tip;
}

interface Cluster {
  c: V3;
  rc: number;
  cards: number;
  size: number;
  id: number;
}

/** Leaf cards around a cluster centre (§4.3): Fibonacci-sphere directions biased up and out, near-vertical faces. */
function cluster(b: Builder, rng: Rng, cl: Cluster, k: number, w: readonly [number, number, number]): void {
  const c: V3 = [cl.c[0], Math.max(AS.minY, cl.c[1]), cl.c[2]];
  const co = crownOut(c);
  const anchor: V3 = [c[0], c[1] - 0.6 * cl.rc, c[2]];
  const n = cl.cards;
  const phi0 = rng(41000 + k) * Math.PI * 2;
  const cn = (p: V3, face: V3): V3 => {
    const a = norm(sub(p, c));
    const g = crownOut(p);
    return norm([a[0] * w[0] + g[0] * w[1] + face[0] * w[2], a[1] * w[0] + g[1] * w[1] + face[1] * w[2], a[2] * w[0] + g[2] * w[1] + face[2] * w[2]]);
  };
  for (let i = 0; i < n; i++) {
    const key = 42000 + k * 16 + i;
    const yy = 1 - (2 * (i + 0.5)) / n;
    const th = Math.acos(Math.max(-1, Math.min(1, yy))) + (rng(key) - 0.5) * 0.5;
    const ph = phi0 + i * 2.39996323 + (rng(key + 5000) - 0.5) * 0.5;
    const d0: V3 = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    const dir = norm(add(add(d0, co, 0.35), [0, 0.25, 0]));
    const s = cl.size * (k < 0 ? 1 : 0.85 + 0.3 * rng(key + 9000));
    const ctr = add(c, dir, AS.lod0.push * cl.rc);
    const nc = norm([dir[0], 0.35 + 0.3 * dir[1], dir[2]]);
    const proj = (t: V3): V3 => sub(t, [nc[0] * dot(t, nc), nc[1] * dot(t, nc), nc[2] * dot(t, nc)]);
    let v = proj(norm(add(dir, [0, -0.4, 0])));
    if (Math.hypot(...v) < 0.2) v = proj([0, -1, 0]);
    v = norm(v);
    const u = cross(nc, v);
    const rimK = 0.35 + 0.65 * sstep(-0.3, 0.8, dot(dir, co));
    const at0 = at(1, rimK, cl.id, anchor);
    const r0 = add(ctr, v, -s / 2);
    const r1 = add(ctr, v, s / 2);
    b.card(
      [add(r0, u, -s / 2), add(r0, u, s / 2), add(r1, u, s / 2), add(r1, u, -s / 2)],
      [at0, at0, at0, at0],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      CARD_LEAF,
      rng(key + 13000),
      nc,
      cn,
    );
  }
}

const sid = (k: number, surv: boolean): number => (surv ? ASPEN_SURVIVOR + k : k % 7);

function forkTube(b: Builder, fl: ForkLine, sides: number): void {
  tube(
    b,
    fl.pts.map((p, i) => ({ p, r: fl.r[i] ?? 0 })),
    sides,
    0,
    () => fl.pts[0],
  );
}

/** LOD0 (§4.1–§4.3): trunk, 6 forks, 17 twigs, 30 clusters, 3 stubs. */
function aspen0(b: Builder, rng: Rng): void {
  const tw = BUILDER_3D.TRUNK_W * 0.8;
  const tt = AS.twigs;
  trunk(b, 6, 4, 0.8, tw / 2, tw / 4.5, 1.15, bend);
  const forks = FORKS0.map((f, fi) => forkLine(f, fi, rng));
  forks.forEach((fl) => forkTube(b, fl, 4));
  const twigs: Twig[] = [];
  forks.forEach((fl, fi) => {
    const fr = fi < 4 ? [0.45, 0.75, 1.0] : [0.6, 1.0];
    fr.forEach((s, j) => {
      const key = 50000 + fi * 8 + j;
      const o = onFork(fl, s);
      const end = s >= 1;
      const sign = j % 2 ? -1 : 1;
      let dir: V3;
      if (end) dir = yawRot(o.d, sign * 10 * DEG);
      else {
        const turn = sign * (tt.yaw[0] + tt.yaw[1] * rng(key)) * DEG;
        const el = (tt.elev[0] + tt.elev[1] * rng(key + 1)) * DEG;
        const hd = fl.yaw + turn;
        dir = [Math.cos(hd) * Math.cos(el), Math.sin(el), Math.sin(hd) * Math.cos(el)];
      }
      const len = Math.min(tt.len[3], Math.max(tt.len[2], fl.L * (tt.len[0] + tt.len[1] * rng(key + 2))));
      const r0 = Math.max(tt.r[0], tt.r[1] * o.r);
      const tip = twig(b, o.p, dir, len, r0);
      twigs.push({ root: o.p, tip, dir, len, side: !end, fork: fi, end });
    });
  });
  // Leader twig: from the trunk top up to the crown top.
  const lroot: V3 = [bend(0.8), 0.8, 0];
  const ldir: V3 = norm([0.08, 1, 0.04]);
  twigs.push({ root: lroot, tip: twig(b, lroot, ldir, 0.1, tt.r[0] * 1.3), dir: ldir, len: 0.1, side: false, fork: -1, end: true });

  const L0 = AS.lod0;
  const rcOf = (k: number): number => L0.rc[0] * (L0.rc[1] + L0.rc[2] * rng(43000 + k));
  const cards = (k: number): number => L0.cards[0] + Math.floor(rng(44000 + k) * (L0.cards[1] - L0.cards[0] + 1));
  const cls: { c: V3; rc: number; surv: boolean }[] = [];
  // Twig-end clusters (17); survivors: fork 0's end twig and the crown top (leader).
  twigs.forEach((t, i) => {
    const rc = rcOf(i);
    cls.push({ c: add(add(t.tip, t.dir, 0.4 * rc), [0, 0.15 * rc, 0]), rc, surv: (t.fork === 0 && t.end) || t.fork === -1 });
  });
  // Twig-mid clusters on the 10 longest side twigs.
  twigs
    .map((t, i) => ({ t, i }))
    .filter((x) => x.t.side)
    .sort((a, c) => c.t.len - a.t.len || a.i - c.i)
    .slice(0, 10)
    .forEach(({ t }, j) => {
      const rc = rcOf(20 + j);
      const p = add(t.root, sub(t.tip, t.root), 0.55);
      const out = norm([p[0], 0.8, p[2]]);
      cls.push({ c: add(p, out, 0.6 * rc), rc, surv: false });
    });
  // Fork-inner clusters on forks 0–2.
  for (let fi = 0; fi < 3; fi++) {
    const rc = rcOf(40 + fi);
    cls.push({ c: add((onFork(forks[fi] as ForkLine, 0.5)).p, [0, 0.8 * rc, 0]), rc, surv: false });
  }
  cls.forEach((cl, k) => {
    const size = L0.size[0];
    cluster(b, rng, { c: cl.c, rc: cl.rc, cards: cl.surv ? L0.cards[1] : cards(k), size, id: sid(k, cl.surv) }, k, TC.normal.aspen[0]);
  });
  // Charred twig stubs (shown only when burnt).
  for (let j = 0; j < 3; j++) stub(b, [bend(0.6 + 0.08 * j), 0.6 + 0.08 * j, 0], rng(70 + j) * Math.PI * 2, 0.08, -0.5, tw * 0.12, 3);
}

/** LOD1 (§6.3): trunk, 3 forks, 9 clusters of 5 cards. */
function aspen1(b: Builder, rng: Rng): void {
  const tw = BUILDER_3D.TRUNK_W * 0.8;
  const L1 = AS.lod1;
  trunk(b, 4, 2, 0.8, tw / 2, tw / 4.5, 1.15, bend);
  const forks = FORKS1.map((f, fi) => forkLine(f, fi, rng));
  forks.forEach((fl) => forkTube(b, fl, 3));
  const rc = L1.rc;
  const cs: { c: V3; surv: boolean }[] = [];
  forks.forEach((fl, fi) => {
    const e = onFork(fl, 1);
    cs.push({ c: add(add(e.p, e.d, 0.4 * rc), [0, 0.15 * rc, 0]), surv: fi === 0 });
  });
  forks.forEach((fl) => cs.push({ c: add(onFork(fl, 0.5).p, [0, 0.8 * rc, 0]), surv: false }));
  cs.push({ c: [bend(0.85) * 0.5, 0.86, 0], surv: true });
  // Fillers at the M4.5 LOD0 lobe positions 3 (fork 3's tip) and 5 (fork 5's tip, pulled in).
  const t3 = forkLine(FORKS0[3] as Fork, 3, rng).pts[2];
  const t5 = forkLine(FORKS0[5] as Fork, 5, rng).pts[2];
  cs.push({ c: [t3[0] * 0.92, t3[1] + 0.025, t3[2] * 0.92], surv: false });
  cs.push({ c: [t5[0] * 0.8, t5[1] + 0.02, t5[2] * 0.8], surv: false });
  cs.forEach((cl, k) => cluster(b, rng, { c: cl.c, rc, cards: L1.cards, size: L1.size, id: sid(k, cl.surv) }, -1 - k, TC.normal.aspen[1]));
}

/** LOD2 (§6.3): trunk and 4 clusters of 2 crossed vertical cards at the M4.5 blob centres. */
function aspen2(b: Builder, rng: Rng): void {
  const tw = BUILDER_3D.TRUNK_W * 0.8;
  trunk(b, 3, 1, 0.7, tw / 2, tw / 4, 1);
  const s = AS.lod2.size;
  const w = TC.normal.aspen[2];
  const cs: V3[] = [
    [0, 0.74, 0],
    [0.09, 0.66, 0.02],
    [-0.08, 0.68, -0.03],
    [0.02, 0.86, 0],
  ];
  cs.forEach((c0, k) => {
    const c: V3 = [c0[0], Math.max(AS.minY, c0[1]), c0[2]];
    const id = k === 1 ? ASPEN_SURVIVOR + k : k;
    const anchor: V3 = [c[0], c[1] - 0.08, c[2]];
    const yaw0 = rng(45000 + k) * Math.PI;
    const cn = (p: V3, face: V3): V3 => {
      const a = norm(sub(p, c));
      const g = crownOut(p);
      return norm([a[0] * w[0] + g[0] * w[1] + face[0] * w[2], a[1] * w[0] + g[1] * w[1] + face[1] * w[2], a[2] * w[0] + g[2] * w[1] + face[2] * w[2]]);
    };
    for (let j = 0; j < AS.lod2.cards; j++) {
      const yaw = yaw0 + (j * Math.PI) / 2;
      const u: V3 = [Math.cos(yaw) * (s / 2), 0, Math.sin(yaw) * (s / 2)];
      const y0 = c[1] - 0.06;
      const y1 = c[1] + 0.07;
      const lo = at(1, 0.45, id, anchor);
      const hi = at(1, 0.95, id, anchor);
      b.card(
        [
          [c[0] - u[0], y0, c[2] - u[2]],
          [c[0] + u[0], y0, c[2] + u[2]],
          [c[0] + u[0], y1, c[2] + u[2]],
          [c[0] - u[0], y1, c[2] - u[2]],
        ],
        [lo, lo, hi, hi],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        CARD_LEAF,
        rng(46000 + k * 4 + j),
        [-u[2], 0, u[0]],
        cn,
      );
    }
  });
}

export function aspen(b: Builder, lod: Lod, rng: Rng): void {
  if (lod === 0) aspen0(b, rng);
  else if (lod === 1) aspen1(b, rng);
  else aspen2(b, rng);
}
