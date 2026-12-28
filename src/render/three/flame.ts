import { FIRE_ART } from '../../config/look/fire';
import { hexLin, type Rgb } from './colorMath';

/**
 * §D.1 flame colour ramps (wildfire / backburn) by temperature T ∈ [0, 1] (1 = hottest).
 * Stops come from FIRE_ART.FLAME (sRGB hex); the GLSL and the TS evaluator share them, so the
 * ramp the shader draws is the one the tests check.
 */
type FlameKind = 'wild' | 'back';

interface RampSample {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface Stop {
  t: number;
  rgb: Rgb;
  a: number;
}

function stops(kind: FlameKind): Stop[] {
  const F = FIRE_ART.FLAME;
  const cols = kind === 'wild' ? F.wild : F.back;
  const ts = kind === 'wild' ? F.wildT : F.backT;
  const as = kind === 'wild' ? F.wildA : F.backA;
  // Ascending T for the lookup.
  return cols.map((c, i) => ({ t: ts[i] ?? 0, rgb: hexLin(c), a: as[i] ?? 0 })).sort((p, q) => p.t - q.t);
}

const WILD = stops('wild');
const BACK = stops('back');

/** Linear rgb + alpha of a ramp at T (clamped). */
export function flameRamp(kind: FlameKind, T: number): RampSample {
  const s = kind === 'wild' ? WILD : BACK;
  const t = Math.min(1, Math.max(0, T));
  let i = 0;
  while (i < s.length - 2 && t > (s[i + 1]?.t ?? 1)) i++;
  const p = s[i] as Stop;
  const q = s[i + 1] as Stop;
  const k = q.t > p.t ? (t - p.t) / (q.t - p.t) : 0;
  return { r: p.rgb[0] + (q.rgb[0] - p.rgb[0]) * k, g: p.rgb[1] + (q.rgb[1] - p.rgb[1]) * k, b: p.rgb[2] + (q.rgb[2] - p.rgb[2]) * k, a: p.a + (q.a - p.a) * k };
}

/** Card gain for backburns: keeps the peak (T = 1, HDR 1.25) under the 0.82 bloom threshold. */
export const BACK_GAIN = 0.8;
/** Post bloom luminance threshold the ramps are tuned against (§D.1). */
export const BLOOM_THRESHOLD = 0.95;

/** HDR multiplier at T: wildfire cores bloom (1 + 1.8T²), backburns never do (1 + 0.25T). */
export function flameHdr(kind: FlameKind, T: number): number {
  return kind === 'wild' ? 1 + 0.6 * T * T : 1 + 0.2 * T;
}

const f = (v: number): string => (Number.isInteger(v) ? `${v}.0` : `${+v.toFixed(5)}`);

function glslRamp(name: string, s: Stop[]): string {
  let body = `vec4 ${name}(float T) {\n  T = clamp(T, 0.0, 1.0);\n`;
  for (let i = 0; i < s.length - 1; i++) {
    const p = s[i] as Stop;
    const q = s[i + 1] as Stop;
    const pv = `vec4(${f(p.rgb[0])}, ${f(p.rgb[1])}, ${f(p.rgb[2])}, ${f(p.a)})`;
    const qv = `vec4(${f(q.rgb[0])}, ${f(q.rgb[1])}, ${f(q.rgb[2])}, ${f(q.a)})`;
    const cond = i === s.length - 2 ? '' : `if (T <= ${f(q.t)}) `;
    body += `  ${cond}return mix(${pv}, ${qv}, (T - ${f(p.t)}) / ${f(q.t - p.t)});\n`;
  }
  return `${body}}\n`;
}

/** `vec4 wildRamp(float T)` and `vec4 backRamp(float T)` (linear rgb, alpha). */
export const FLAME_RAMP_GLSL = glslRamp('wildRamp', WILD) + glslRamp('backRamp', BACK);

const blue = hexLin(FIRE_ART.FLAME.blueRoot);
export const FLAME_BLUE_GLSL = `const vec3 FLAME_BLUE = vec3(${f(blue[0])}, ${f(blue[1])}, ${f(blue[2])});\n`;

// M4.5 F1/F2: core → mid → tip ramp (T = 1 → 0) for ground sheets and crown tongues; alpha comes from wildRamp.
const F2 = FIRE_ART.FLAME2;
export const FLAME2_RAMP_GLSL = glslRamp('flame2Ramp', [
  { t: 0, rgb: hexLin(F2.tip), a: 1 },
  { t: 0.5, rgb: hexLin(F2.mid), a: 1 },
  { t: 1, rgb: hexLin(F2.core), a: 1 },
]);
