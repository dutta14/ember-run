import { ART } from '../../../config';
import { add, at, Builder, CARD_CROWN, CARD_NEEDLE, mix3, norm, spineCard, stub, trunk, tube, TRUNK_W, type CardNormal, type Lod, type Rng, type TubePt, type V3 } from './builder';

/**
 * Pine (spire) and fir (skirt) crowns (M4.95 design spec §2, §6.1, §6.2, §6.5): the M3.5 whorl layout driven by
 * `SpruceForm`, with each branch a drooping needle spray: a thin axis tube under a two-panel upper card,
 * two drooping side shoots and a pendant tip card. LOD1 keeps the whorls with one tilted spray card each; LOD2
 * is crown tiers only. Behind the sprays, camera-facing crown tiers (card kind 3, M4.95 art review 2) build the
 * dark conical layered mass up to the tip. Every LOD ends in a needled leader tuft (no smooth leader cone).
 */
const TC = ART.TREE_CARDS;
const CF = TC.conifer;
const ASPECT = TC.needle.aspect;
const DEG = Math.PI / 180;

/** Crown form: `spire` (tall slender spruce, sparser see-through top, ref #2) or `skirt` (broad dense fir skirt, ref #1). */
export interface SpruceForm {
  /** Max crown radius (unit height) and the height of the widest point. */
  rMax: number;
  yWide: number;
  /** Lowest whorl (the bare trunk base below it stays visible) and the leader start. */
  y0: number;
  yLeader: number;
  /** Taper exponent above the widest point (< 1 = convex, fuller top). */
  taper: number;
  /** Whorls at LOD0 / LOD1 and the spacing bias (> 1 = whorls closer together near the top). */
  w0: number;
  w1: number;
  bias: number;
  /** Branch-tip droop (fraction of length) at the bottom / top. */
  droopLo: number;
  droopHi: number;
  /** Trunk top: always inside the crown (never a bare pole above it). */
  trunkTop: number;
  stubs: readonly number[];
}

export const SPIRE: SpruceForm = { rMax: 0.115, yWide: 0.2, y0: 0.09, yLeader: 0.9, taper: 0.9, w0: 12, w1: 7, bias: 0.85, droopLo: 0.55, droopHi: 0.2, trunkTop: 0.82, stubs: [0.4, 0.55, 0.7] };
export const SKIRT: SpruceForm = { rMax: 0.145, yWide: 0.16, y0: 0.095, yLeader: 0.9, taper: 0.85, w0: 12, w1: 7, bias: 0.9, droopLo: 0.7, droopHi: 0.25, trunkTop: 0.8, stubs: [0.3, 0.48, 0.66] };

export function spruceR(f: SpruceForm, y: number): number {
  if (y <= f.yWide) return f.rMax * (0.78 + 0.22 * (y / f.yWide));
  const t = (y - f.yWide) / (1 - f.yWide);
  return f.rMax * Math.max(0.06, Math.pow(Math.max(0, 1 - t), f.taper));
}

/** Crown normals bent outward from the trunk axis (+ up): volume shading instead of facets. */
const crownNormal =
  (cy: number, up: number) =>
  (p: V3): V3 =>
    norm([p[0], (p[1] - cy) * 0.6 + up, p[2]]);

/** Fox-band soft floor (§2.6): C1-smooth, identity above floorY + 0.03, never below floorY. */
export function softFloor(y: number): number {
  const k = CF.floorY + 0.03;
  return y >= k ? y : CF.floorY + 0.03 * Math.exp((y - k) / 0.03);
}
const floorP = (p: V3): V3 => [p[0], softFloor(p[1]), p[2]];

const polyLen = (pts: readonly V3[]): number => {
  let l = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as V3;
    const c = pts[i] as V3;
    l += Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  }
  return l;
};

/** Card normal (§7): the face normal blended toward the crown normal by `wc`. */
const blendN =
  (crown: (p: V3) => V3, wc: number): CardNormal =>
  (p, face) =>
    norm(mix3(face, crown(p), wc));

interface Branch {
  y: number;
  a: number;
  len: number;
  droop: number;
  id: number;
  /** Rng key base for this branch (today's `lobe()` seed). */
  sd: number;
  /** Whorl crown fraction (short sprays above `shortT`). */
  t: number;
  /** Alternating roll sign. */
  sgn: number;
}

/** A needle card along `spine` at the fixed needle aspect (width = aspect × spine length). */
function needleCard(b: Builder, spine: readonly V3[], vs: readonly number[], rimKs: readonly number[], lat: V3, roll: number, br: Branch, seed: number, out: V3, cn: CardNormal, scale = 1): void {
  spineCard(b, spine, vs, rimKs, lat, roll, ASPECT * polyLen(spine) * scale, 1, br.id, [0, br.y, 0], CARD_NEEDLE, seed, out, cn, softFloor);
}

/** One branch spray (LOD0 §2.2/§2.3, LOD1 §6.1). */
function spray(b: Builder, rng: Rng, br: Branch, lod0: boolean, cn: CardNormal): void {
  const ca = Math.cos(br.a);
  const sa = Math.sin(br.a);
  const tw = TRUNK_W;
  const root: V3 = [ca * tw * 0.3, br.y + br.len * 0.1, sa * tw * 0.3];
  const L = br.len * (lod0 ? 1 : CF.lod1.scale);
  // `d > 1` keeps following the d^1.6 sag (T droops past the branch end).
  const along = (d: number, lat: number, dy: number): V3 => {
    const sag = -br.droop * L * Math.pow(d, 1.6);
    return [root[0] + ca * L * d - sa * lat * L, root[1] + sag + dy * L, root[2] + sa * L * d + ca * lat * L];
  };
  const lat: V3 = [-sa, 0, ca];
  const up: V3 = [ca * 0.25, 1, sa * 0.25];
  const seed = (j: number): number => rng(30000 + br.sd * 8 + j);
  const anchor: V3 = [0, br.y, 0];
  if (!lod0) {
    // One drooping spray tilted toward the side camera, its serrated tip reaching past the crown tiers (an
    // isolated vertical pendant read as a fern frond).
    needleCard(b, [along(0.2, 0, 0.02), along(0.6, 0, 0.01), along(1, 0, 0)], [0, 0.5, 1], [0.3, 0.6, 0.9], lat, br.sgn * CF.lod1.roll * DEG, br, seed(0), up, cn);
    return;
  }
  const short = br.t > CF.shortT;
  const tr = CF.tubeR;
  const tp: TubePt[] = short
    ? [
        { p: floorP(along(0, 0, 0)), r: tr[0], k: 0 },
        { p: floorP(along(0.9, 0, 0)), r: tr[2], k: 0.15 },
      ]
    : [
        { p: floorP(along(0, 0, 0)), r: tr[0], k: 0 },
        { p: floorP(along(0.5, 0, 0)), r: tr[1], k: 0.08 },
        { p: floorP(along(0.95, 0, 0)), r: tr[2], k: 0.15 },
      ];
  tube(b, tp, 3, 1, () => anchor, br.id, true);
  const uRoll = br.sgn * (CF.u.roll[0] + CF.u.roll[1] * rng(br.sd + 17)) * DEG;
  const lift = CF.u.lift;
  if (short) {
    // Upper-crown sprays face the side camera (a near-flat card is edge-on there and the top read as a bare spike).
    needleCard(b, [along(0, 0, lift), along(1, 0, lift)], [0, 1], [0.1, 0.9], lat, br.sgn * CF.short.roll * DEG, br, seed(0), up, cn);
    const tl: V3 = [lat[0] * br.sgn, 0, lat[2] * br.sgn];
    needleCard(b, [along(0.45, 0, -0.01), along(1.1, 0, CF.t.drop)], [0, 1], [0.8, 1], lat, 90 * DEG, br, seed(3), tl, cn);
    return;
  }
  needleCard(b, [along(0, 0, lift), along(0.5, 0, lift), along(1, 0, lift * (2 / 3))], [0, 0.5, 1], [0.1, 0.55, 0.9], lat, uRoll, br, seed(0), up, cn);
  const S = CF.s;
  for (const s of br.t <= S.maxT ? [1, -1] : []) {
    const ls: V3 = [lat[0] * s, 0, lat[2] * s];
    needleCard(b, [along(S.root[0], S.root[1] * s, S.root[2]), along(S.tip[0], S.tip[1] * s, S.tip[2])], [0, 1], [0.25, 0.7], ls, -S.roll * DEG, br, seed(s > 0 ? 1 : 2), add(up, ls, 0.8), cn);
  }
  const T = CF.t;
  needleCard(b, [along(T.from, 0, -0.01), along(T.to, 0, T.drop)], [0, 1], [0.8, 1], lat, -br.sgn * T.roll * DEG, br, seed(3), up, cn);
}

/** Leader tuft (§2.4): three crossed vertical needle cards at the spire tip. */
function tuft(b: Builder, f: SpruceForm, cn: CardNormal, rng: Rng): void {
  const [y0, y1] = CF.tuft;
  const br: Branch = { y: f.yLeader, a: 0, len: y1 - y0, droop: 0, id: 6, sd: 0, t: 1, sgn: 1 };
  for (const yaw of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    const lat: V3 = [Math.cos(yaw), 0, Math.sin(yaw)];
    needleCard(b, [[0, y0, 0], [0, y1, 0]], [0, 1], [0.85, 1], lat, 0, br, rng(29000 + yaw), [-lat[2], 0, lat[0]], cn, CF.tuftW);
  }
}

const smoothstep01 = (x: number, a: number, b: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Crown tiers (M4.95 art review 2, design spec §6.5): one camera-facing trapezoid card per tier (kind 3), narrow
 * at its attach point and wide at its drooped tips, overlapping the tier below. Their union is a conical,
 * whorl-edged spruce silhouette like the ridge impostor spires; the top tier ends in a point. Positions are
 * (signed lateral, y, 0): the vertex shader turns x toward the camera about the trunk axis.
 */
function crownTiers(b: Builder, rng: Rng, f: SpruceForm, lod: Lod): void {
  const C = CF.crown;
  const n = C.tiers[lod];
  const yA = f.y0 + 0.05;
  const yTop = C.top[lod];
  const gap = (yTop - yA) / (n - 1);
  for (let k = 0; k < n; k++) {
    const last = k === n - 1;
    const y = last ? yTop : yA + gap * k + (rng(32100 + k) - 0.5) * 0.25 * gap;
    // LOD0: the mass narrows in the upper crown so the short sprays, not the tier, make the silhouette there.
    const rK = C.r[lod] * (lod === 0 ? 1 - (1 - CF.upper.tierR) * smoothstep01((y - f.y0) / (f.yLeader - f.y0), CF.upper.t, 1) : 1);
    const R0 = spruceR(f, y) * rK;
    const yBot = Math.max(CF.floorY + 0.004, y - C.drop[0] * gap - C.drop[1] * R0);
    const R = spruceR(f, Math.max(yBot, f.y0)) * rK * (0.92 + 0.16 * rng(32200 + k));
    const tw = last ? 0.02 : C.topW;
    const yT = last ? Math.min(1, y + 0.02) : y;
    const bot = at(1, C.rimK[lod], C.id, [0, y, 0]);
    const top = bot;
    b.card(
      [
        [-R, yBot, 0],
        [R, yBot, 0],
        [tw * R, yT, 0],
        [-tw * R, yT, 0],
      ],
      [bot, bot, top, top],
      [
        [0, 0],
        [1, 0],
        [0.5 + 0.5 * tw, 1],
        [0.5 - 0.5 * tw, 1],
      ],
      CARD_CROWN,
      rng(32000 + k),
      [0, 0, 1],
      null,
    );
  }
}

function spruce(b: Builder, lod: Lod, rng: Rng, f: SpruceForm, crown: (p: V3) => V3): void {
  const tw = TRUNK_W;
  const cn = blendN(crown, (TC.normal.conifer[lod] as readonly [number, number])[0]);
  if (lod === 2) {
    trunk(b, 3, 1, 0.35, tw / 2, tw / 4, 1);
    crownTiers(b, rng, f, 2);
    tuft(b, f, cn, rng);
    return;
  }
  const lod0 = lod === 0;
  b.vn = crown;
  trunk(b, 6, lod0 ? 3 : 1, f.trunkTop, tw / 2, tw / 6, lod0 ? 1.35 : 1.2);
  // The dark inner mass between the sprays, continuous to just under the tuft (it hides the upper trunk).
  crownTiers(b, rng, f, lod);
  // M3.7 B: the mid LOD gets more, broken whorls (per-branch height jitter, looser angles, more gaps).
  const W = lod0 ? f.w0 : f.w1 + 2;
  const wGap = (f.yLeader - 0.04 - f.y0) / Math.max(1, W - 1);
  const lean = rng(5) * Math.PI * 2;
  let yaw0 = rng(6) * Math.PI * 2;
  let n = 0;
  for (let w = 0; w < W; w++) {
    const u = Math.min(1, (w + 0.35 * (rng(900 + w) - 0.5)) / (W - 0.6));
    const y = f.y0 + (f.yLeader - 0.04 - f.y0) * Math.pow(Math.max(0, u), f.bias);
    const t = (y - f.y0) / (f.yLeader - f.y0);
    const m = lod0 && t > CF.upper.t ? CF.upper.m : t > 0.8 ? (lod0 ? 4 : 3) : lod0 ? 4 + Math.floor(rng(950 + w) * 2.99) : 3 + Math.floor(rng(950 + w) * 1.99);
    yaw0 += 0.9 + rng(960 + w) * 1.2;
    const R = spruceR(f, y);
    const id = Math.min(6, Math.floor(y * 7));
    for (let k = 0; k < m; k++) {
      if (w > 0 && rng(1000 + w * 10 + k) < (lod0 ? 0.08 : 0.16)) continue;
      const a = yaw0 + (k / m) * Math.PI * 2 + (rng(1200 + w * 10 + k) - 0.5) * (lod0 ? 0.7 : 1.3);
      const side = 1 + 0.18 * Math.cos(a - lean);
      const len = Math.max(CF.short.minLen * (1 - 0.5 * t), R * (lod0 ? 0.85 + 0.35 * rng(1300 + w * 10 + k) : 0.7 + 0.6 * rng(1300 + w * 10 + k)) * side);
      const droop = (f.droopLo + (f.droopHi - f.droopLo) * t) * (0.75 + 0.5 * rng(1400 + w * 10 + k));
      const yk = lod0 || w === 0 ? y : Math.min(f.yLeader - 0.05, y + (rng(1450 + w * 10 + k) - 0.5) * 0.7 * wGap);
      spray(b, rng, { y: yk, a, len, droop, id, sd: 1500 + w * 10 + k, t, sgn: n++ % 2 ? -1 : 1 }, lod0, cn);
    }
  }
  // LOD0 upper crown: extra whorls of short sprays between the top whorls, so the needles run continuous to
  // the tuft (sparse flat whorls on a bare top read as a dead spike).
  if (lod0) {
    CF.upper.extra.forEach((y, w) => {
      const t = (y - f.y0) / (f.yLeader - f.y0);
      const R = spruceR(f, y);
      yaw0 += 0.9 + rng(2960 + w) * 1.2;
      for (let k = 0; k < CF.upper.m; k++) {
        const a = yaw0 + (k / CF.upper.m) * Math.PI * 2 + (rng(3200 + w * 10 + k) - 0.5) * 0.7;
        const len = Math.max(CF.short.minLen * (1 - 0.5 * t), R * (CF.upper.len[0] + CF.upper.len[1] * rng(3300 + w * 10 + k)));
        const droop = f.droopHi * (0.75 + 0.5 * rng(3400 + w * 10 + k));
        spray(b, rng, { y, a, len, droop, id: 6, sd: 3500 + w * 10 + k, t, sgn: n++ % 2 ? -1 : 1 }, true, cn);
      }
    });
  }
  b.vn = null;
  tuft(b, f, cn, rng);
  // Charred stubs, angled 20° down.
  const levels = lod0 ? f.stubs : f.stubs.slice(0, 2);
  levels.forEach((h, k) => {
    const rk = spruceR(f, h);
    const a = rng(800 + k) * Math.PI * 2;
    for (const s2 of [0, Math.PI]) stub(b, [0, h, 0], a + s2, 0.6 * rk, 20 * DEG, tw * 0.2, 3);
  });
}

export function pine(b: Builder, lod: Lod, rng: Rng): void {
  spruce(b, lod, rng, SPIRE, crownNormal(0.35, 0.04));
}

export function fir(b: Builder, lod: Lod, rng: Rng): void {
  spruce(b, lod, rng, SKIRT, crownNormal(0.3, 0.04));
}
