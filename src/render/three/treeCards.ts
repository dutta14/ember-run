import { TREE_ART } from '../../config/look/trees';

/**
 * M4.95 procedural needle, crown-tier and leaf patterns for tree cards (design spec §3, §5, §6.5), shared by the tree colour and
 * shadow-depth materials. Both return a signed distance in card units (> 0 inside), analytic and hash-based
 * (no textures, no fbm). Callers compute the card footprint with `fwidth` *before* any branch (M4.94 decision 20)
 * and pass it in, then derive coverage with `erCoverageW`. Needs `NOISE_GLSL` (`erHash`).
 */
const N = TREE_ART.TREE_CARDS.needle;
const LF = TREE_ART.TREE_CARDS.leaf;
const f = (x: number): string => x.toFixed(4);
const A = (): number => (N.angle * Math.PI) / 180;
const JA = (): number => (LF.jitA * Math.PI) / 180;
const BURN = TREE_ART.TREE_CARDS.burn;
const CR = TREE_ART.TREE_CARDS.conifer.crown;

/** Needle aspect (card width ÷ length) and rows per card length, for the callers' footprint terms. */
const NEEDLE_GLSL_CONSTS = (): string => /* glsl */ `
const float ER_NA = ${f(N.aspect)};
const float ER_NR = ${f(N.rows)};
`;

export const CARD_GLSL = (): string => /* glsl */ `
${NEEDLE_GLSL_CONSTS()}
float erEnv(float v) {
  return 0.5 * ER_NA * mix(${f(N.env[0])}, 1.0, smoothstep(0.0, ${f(N.env[1])}, v)) * (1.0 - ${f(N.env[3])} * smoothstep(${f(N.env[2])}, 1.0, v));
}
// sd > 0 inside. n = (tipT: 0 at the twig → 1 at the needle tip, needle hash, twig sd); the fallback blends
// n.xy to the averages. bold: needle/twig width ×; fb: footprint fallback range in rows/px; fp: rows per px
// (fwidth(v)·rows, from the caller); lk: needle length × (burn shrink); vt: (fwidth(v), fallback px per tooth).
float erNeedleSD(vec2 uv, float seed, float bold, vec2 fb, float fp, float lk, vec2 vt, out vec3 n) {
  const float SA = ${f(Math.sin(A()))};
  const float CA = ${f(Math.cos(A()) / Math.sin(A()))};
  float v = uv.y;
  float x = abs(uv.x - 0.5) * ER_NA;
  float side = step(0.5, uv.x);
  float env = erEnv(v);
  float sdTwig = 0.5 * mix(${f(N.twigW[0])}, ${f(N.twigW[1])}, v) * bold - x;
  // Needle rows: lines leaving the twig at vk along (sin a, cos a); nearest row by one floor.
  float r = (v - x * CA) * ER_NR + 0.5 * side;
  float k = floor(r + 0.5);
  float perp = abs(r - k) * SA / ER_NR;
  float h = erHash(vec2(k + 37.0 * side, seed * 97.0));
  float vk = (k - 0.5 * side) / ER_NR;
  float L = env * (${f(1 - N.lenJit)} + ${f(2 * N.lenJit)} * h) / SA;
  L *= mix(1.0, ${f(N.drop[1])}, step(h, ${f(N.drop[0])}));
  L *= 1.0 - step(fract(h * 7.31), ${f(N.thin[2])} * smoothstep(${f(N.thin[0])}, ${f(N.thin[1])}, v));
  L *= lk;
  float t = x / SA;
  float tn = clamp(t / max(L, 1e-4), 0.0, 1.0);
  float hw = 0.5 * mix(${f(N.w[0])}, ${f(N.w[1])}, tn) * bold;
  float sdN = min(min(hw - perp, L - t), vk);
  // Footprint fallback: rows closer than ~2 px fade to the envelope silhouette: a root-wide tapering wedge
  // (no petiole: a narrow root read as a leaf stalk) with fine teeth swept along the needle direction, sized
  // to ~vt.y px each (two octaves blended, so the tooth count never pops) and ragged by per-row noise.
  float fk = smoothstep(fb.x, fb.y, fp);
  float envF = 0.5 * ER_NA * ${f(N.fallbackEnv[0])} * (1.0 - ${f(N.fallbackEnv[1])} * v);
  float nT = clamp(1.0 / (vt.y * max(vt.x, 1e-5)), ${f(N.fallbackTeeth.n[0])}, ${f(N.fallbackTeeth.n[1])});
  float l2 = log2(nT);
  float o0 = exp2(floor(l2));
  float rt = v - x * CA;
  float ro = 0.37 * side + seed * 3.1;
  float tooth = ${f(N.fallbackTeeth.amp)} * mix(1.0 - fract(rt * o0 + ro), 1.0 - fract(rt * 2.0 * o0 + ro), fract(l2));
  // Teeth narrower than ~1.5 px fade out (no sparkle).
  tooth *= smoothstep(1.2, 2.5, 1.0 / (nT * max(vt.x, 1e-5)));
  float sdE = envF * lk * (0.9 + 0.2 * erNoise(vec2(v * ER_NR + 0.5 * side, seed * 97.0 + 37.0 * side)) - tooth) - x;
  float sd = max(sdTwig, mix(sdN, sdE, fk));
  sd = min(sd, (1.0 - v) * 0.5);
  // The twig colour fades with the needles (a pale midrib on the fallback wedge read as a leaf vein).
  n = vec3(mix(sdTwig > 0.0 ? 0.0 : tn, 0.5, fk), mix(h, 0.5, fk), mix(sdTwig, -1.0, fk));
  return sd;
}
// M4.95 art review 2 crown tier (card kind 3, camera-facing): u spans the tier width (0.5 = trunk axis), v the
// tier height (0 drooped tips → 1 attach point). Returns sd in px (> 0 inside) from the card footprint fw.
// n = (lateral fraction 0 axis → 1 edge, tooth hash, −1: no twig). tpx: px per side tooth; lk: radius × (burn).
float erCrownSD(vec2 uv, float seed, vec2 fw, float tpx, float lk, out vec3 n) {
  float sx = uv.x * 2.0 - 1.0;
  float X = abs(sx);
  float Y = uv.y;
  float side = step(0.0, sx);
  float hw = (${f(CR.topW)} + ${f(1 - CR.topW)} * pow(max(1.0 - Y, 0.0), ${f(CR.shape)})) * lk;
  // Side teeth hang down and out (the tip at each tooth's lower end), ~tpx px tall, two octaves blended.
  float nT = clamp(1.0 / (tpx * max(fw.y, 1e-5)), ${f(CR.teeth[0])}, ${f(CR.teeth[1])});
  float l2 = log2(nT);
  float o0 = exp2(floor(l2));
  float ro = seed * 7.13 + 0.37 * side;
  float p0 = Y * o0 + ro;
  float p1 = Y * 2.0 * o0 + ro;
  float h0 = erHash(vec2(floor(p0), seed * 41.0 + side));
  float h1 = erHash(vec2(floor(p1), seed * 43.0 + side));
  float saw = mix(fract(p0) * (0.6 + 0.8 * h0), fract(p1) * (0.6 + 0.8 * h1), fract(l2));
  float ampK = smoothstep(1.2, 2.5, 1.0 / (nT * max(fw.y, 1e-5)));
  float sdS = (hw * (1.0 - ${f(CR.amp)} * ampK * saw) - X) / max(2.0 * fw.x, 1e-6);
  // Lower edge: drooped tips at the outer corners, the skirt rising toward the trunk (the tier below shows
  // under it: the layered whorl edge), with hanging pendant tips.
  float q = X * ${f(CR.fringe[1])} + seed * 5.3;
  float pend = 1.0 - abs(2.0 * fract(q) - 1.0);
  float pK = smoothstep(1.5, 3.0, 1.0 / (${f(CR.fringe[1])} * max(2.0 * fw.x, 1e-5)));
  float yb = 0.3 * (1.0 - smoothstep(0.15, 0.95, X / max(hw, 1e-3))) + ${f(CR.fringe[0])} * (1.0 - pK * pend * (0.5 + erHash(vec2(floor(q), seed * 29.0))));
  float sdB = (Y - yb) / max(fw.y, 1e-6);
  float sdT = (1.0 - Y) / max(fw.y, 1e-6);
  n = vec3(clamp(X / max(hw, 1e-3), 0.0, 1.0), mix(h0, h1, fract(l2)), -1.0);
  return min(sdS, min(sdB, sdT));
}
const vec4 ER_LS[6] = vec4[6](
  vec4(0.50, 0.58, 0.00, 1.00), vec4(0.46, 0.42, -0.96, 0.92), vec4(0.54, 0.46, 0.87, 0.95),
  vec4(0.47, 0.24, -1.40, 0.85), vec4(0.53, 0.28, 1.31, 0.88), vec4(0.50, 0.40, -0.26, 0.80));
// Per-leaf colour hash (shared with the leaf colour terms).
float erLeafHash(float id) { return erHash(vec2(id, 11.0)); }
// sd > 0 inside. lf = (leafId, best blade sd / R, |midrib distance| / R, browning 0..1). burnK: per-leaf drop
// (§10.5); toothK: tooth strength; rk: blade radius ×.
float erLeafSD(vec2 uv, float seed, float burnK, float toothK, float rk, out vec4 lf) {
  float n = ${f(LF.count[0])} + floor(erHash(vec2(seed * 53.0, 1.0)) * ${f(LF.count[1] - LF.count[0] + 1)});
  float lid0 = floor(seed * 97.0);
  float sdSP = -1.0;
  float best = -1.0, second = -1.0, bi = 0.0, bR = 0.0, bBr = 0.0;
  vec2 bq = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= n) break;
    vec4 s = ER_LS[i];
    float hi = erHash(vec2(seed * 31.0 + float(i), 7.0));
    float thr = ${f(BURN.leafDrop[0])} + ${f(BURN.leafDrop[1])} * fract(hi * 5.17);
    // Yellower leaves drop first.
    thr *= fract(erLeafHash(lid0 + float(i)) * 3.7) < ${f(LF.yellow[0])} ? 0.8 : 1.0;
    if (burnK > thr) continue;
    float a = s.z + (hi - 0.5) * ${f(2 * JA())};
    float br = smoothstep(thr - ${f(BURN.brown)}, thr, burnK);
    float R = ${f(LF.R)} * s.w * (${f(1 - LF.jitS)} + ${f(2 * LF.jitS)} * fract(hi * 13.1)) * rk * (1.0 - ${f(BURN.curl)} * br);
    vec2 d = vec2(sin(a), cos(a));
    vec2 p = uv - s.xy;
    vec2 q = vec2(dot(p, vec2(d.y, -d.x)), dot(p, d));
    sdSP = max(sdSP, ${f(LF.petiole[0])} - length(q - vec2(0.0, clamp(q.y, -${f(LF.petiole[1])}, 0.0))));
    float c = R - length(q - vec2(0.0, 0.95 * R));
    if (c > best) { second = best; best = c; bi = float(i); bq = q; bR = R; bBr = br; }
    else second = max(second, c);
  }
  // The stem holds only while a leaf remains.
  if (bR > 0.0) sdSP = max(sdSP, ${f(LF.stem[0])} - max(abs(uv.x - 0.5), max(-uv.y, uv.y - ${f(LF.stem[1])})));
  // Detail on the nearest blade only: pointed tip, flattened base, crenate teeth.
  vec2 cq = bq - vec2(0.0, 0.95 * bR);
  float l = length(cq);
  float ct = cq.y / max(l, 1e-4);
  float th = atan(cq.x, cq.y);
  float rr = bR * (1.0 + ${f(LF.tip[0])} * pow(max(ct, 0.0), ${f(LF.tip[1])})) * (1.0 - ${f(LF.base)} * pow(max(-ct, 0.0), 2.0));
  rr -= toothK * ${f(LF.teeth[1])} * bR * (0.5 + 0.5 * sin(th * ${f(LF.teeth[0])})) * (1.0 - pow(max(ct, 0.0), 6.0));
  float blade = bR > 0.0 ? rr - l : -1.0;
  lf = vec4(lid0 + bi, blade / max(bR, 1e-4), abs(bq.x) / max(bR, 1e-4), bBr);
  return max(sdSP, max(second, blade));
}
`;
