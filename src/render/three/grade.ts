import { Color, Data3DTexture, LinearFilter, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SKY_ART } from '../../config/look/sky';
import { clamp01, LUMA_GLSL, luminance, smoothstep, type Rgb } from './colorMath';

/** One grade's parameters (design spec §E.3; SKY_ART.GRADE.calm / .fire). */
interface GradeParams {
  shadow: number;
  sStr: number;
  mid: number;
  mStr: number;
  hi: number;
  hStr: number;
  lift: number;
  contrast: number;
  sat: number;
}

const lumaRgb = (r: number, g: number, b: number): number => luminance([r, g, b]);

/** Grade blend factor: the calm look holds longer (§E.3, g = smoothstep(0.1, 0.9, n)). */
export function gradeBlend(n: number): number {
  return smoothstep(0.1, 0.9, n);
}

/** Vignette alpha for nearness n (§E.4 / §A.2). */
export function vignetteAlpha(n: number): number {
  return 0.1 + 0.3 * smoothstep(0.2, 1, n);
}

/** Hue (deg 0..360) and HSV saturation of a display-referred colour. */
function hueSat(r: number, g: number, b: number): [number, number] {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  if (d <= 1e-6) return [0, 0];
  let h: number;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, d / Math.max(mx, 1e-6)];
}

/** 1 at hue 175–205°, feathered 20° either side; scaled by saturation so greys aren't "teal". */
function cyanTeal(r: number, g: number, b: number): number {
  const [h, s] = hueSat(r, g, b);
  const k = h < 175 ? smoothstep(155, 175, h) : 1 - smoothstep(205, 225, h);
  return k * smoothstep(0.05, 0.2, s);
}

function tintRgb(hex: number): Rgb {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/** Bake one colour through a grade (display-referred sRGB in and out, clamped to 0..1). */
export function gradeColor(c: Rgb, p: GradeParams, protect: number, keepNeutral: boolean, out: Rgb = [0, 0, 0]): Rgb {
  const [r0, g0, b0] = c;
  const l = lumaRgb(r0, g0, b0);
  const sh = smoothstep(0.45, 0, l);
  const hi = smoothstep(0.55, 1, l);
  const md = 1 - sh - hi;
  // Tints shift hue around their own luma (not 0.5), so mid grey stays put (the §E.3 identity check).
  const st = tintRgb(p.shadow);
  const mt = tintRgb(p.mid);
  const ht = tintRgb(p.hi);
  const sl = lumaRgb(st[0], st[1], st[2]);
  const ml = lumaRgb(mt[0], mt[1], mt[2]);
  const hl = lumaRgb(ht[0], ht[1], ht[2]);
  let r = r0;
  let g = g0;
  let b = b0;
  const ch = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const v = i === 0 ? r : i === 1 ? g : b;
    const m = 1 + ((st[i] ?? sl) - sl) * 2 * sh * p.sStr + ((mt[i] ?? ml) - ml) * 2 * md * p.mStr + ((ht[i] ?? hl) - hl) * 2 * hi * p.hStr;
    let x = v * m;
    x = p.lift + x * (1 - p.lift);
    x = (x - 0.5) * p.contrast + 0.5;
    ch[i] = x;
  }
  r = ch[0] ?? 0;
  g = ch[1] ?? 0;
  b = ch[2] ?? 0;
  const lg = lumaRgb(r, g, b);
  r = lg + (r - lg) * p.sat;
  g = lg + (g - lg) * p.sat;
  b = lg + (b - lg) * p.sat;
  // Cool means safe: water and the refuge marker keep (1 - 0.7·hp) of the grade's colour shift only.
  const hp = cyanTeal(r0, g0, b0) * protect;
  if (hp > 0) {
    const k = 1 - hp;
    r = r0 + (r - r0) * k;
    g = g0 + (g - g0) * k;
    b = b0 + (b - b0) * k;
  }
  // Fire grade: pale neutrals (ash, rabbits) keep ≥ 70% of their neutrality.
  if (keepNeutral) {
    const [, s0] = hueSat(r0, g0, b0);
    const w = (1 - smoothstep(0.1, 0.22, s0)) * smoothstep(0.4, 0.5, l);
    if (w > 0) {
      const lo = lumaRgb(r, g, b);
      const k = 0.85 * w;
      r += (lo - r) * k;
      g += (lo - g) * k;
      b += (lo - b) * k;
    }
  }
  out[0] = clamp01(r);
  out[1] = clamp01(g);
  out[2] = clamp01(b);
  return out;
}

/** Bake a size³ RGBA8 LUT (red fastest, then green, then blue — the Data3DTexture layout). */
export function buildLut(p: GradeParams, size: number, protect: number, keepNeutral: boolean): Uint8Array {
  const data = new Uint8Array(size * size * size * 4);
  const c: Rgb = [0, 0, 0];
  const o: Rgb = [0, 0, 0];
  let i = 0;
  const s = size - 1;
  for (let bz = 0; bz < size; bz++) {
    for (let gy = 0; gy < size; gy++) {
      for (let rx = 0; rx < size; rx++) {
        c[0] = rx / s;
        c[1] = gy / s;
        c[2] = bz / s;
        gradeColor(c, p, protect, keepNeutral, o);
        data[i++] = Math.round(o[0] * 255);
        data[i++] = Math.round(o[1] * 255);
        data[i++] = Math.round(o[2] * 255);
        data[i++] = 255;
      }
    }
  }
  return data;
}

function lutTexture(data: Uint8Array, size: number): Data3DTexture {
  const t = new Data3DTexture(data, size, size, size);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Both LUT textures, baked once per renderer. */
function createGradeLuts(): { calm: Data3DTexture; fire: Data3DTexture } {
  const G = SKY_ART.GRADE;
  return {
    calm: lutTexture(buildLut(G.calm, G.size, G.hueProtect, false), G.size),
    fire: lutTexture(buildLut(G.fire, G.size, G.hueProtect, true), G.size),
  };
}

// M4.5 T-fix: ash-neutral mask (see GRADE_FRAG). Below ASH_SAT_LO saturation the fire grade's
// chroma is undone by ASH_NEUTRAL_K·g; above ASH_SAT_HI it applies in full.
export const ASH_NEUTRAL_K = 0.8;
export const ASH_SAT_LO = 0.1;
export const ASH_SAT_HI = 0.28;

/** CPU mirror of the shader's ash-neutral weight for an input saturation and fire blend g. */
export function ashNeutralK(sat: number, g: number): number {
  const t = Math.min(1, Math.max(0, (sat - ASH_SAT_LO) / (ASH_SAT_HI - ASH_SAT_LO)));
  return ASH_NEUTRAL_K * Math.min(1, Math.max(0, g)) * (1 - t * t * (3 - 2 * t));
}

const GRADE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/**
 * Final pass (replaces OutputPass): Neutral tone mapping + sRGB (three's own chunks, so
 * decision m3.5#5 holds), then the calm/fire LUT blend (§E.3), god-ray composite (§D.7)
 * and the vignette (§E.4). One full-screen draw.
 */
const GRADE_FRAG = /* glsl */ `
${LUMA_GLSL}
#define ASH_NEUTRAL_K ${ASH_NEUTRAL_K.toFixed(3)}
#define ASH_SAT_LO ${ASH_SAT_LO.toFixed(3)}
#define ASH_SAT_HI ${ASH_SAT_HI.toFixed(3)}
uniform sampler2D tDiffuse;
uniform highp sampler3D uLutA;
uniform highp sampler3D uLutB;
uniform float uLutOn;
uniform float uG;
uniform float uLutSize;
uniform sampler2D tRays;
uniform float uRaysOn;
uniform vec3 uRayTint;
uniform vec3 uVigColor;
uniform float uVigA;
uniform vec2 uAspect;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  if (uRaysOn > 0.0) c.rgb += texture2D(tRays, vUv).rgb * uRayTint;
  #ifdef TONE_MAPPING
    c.rgb = toneMapping(c.rgb);
  #endif
  c = linearToOutputTexel(c);
  if (uLutOn > 0.0) {
    vec3 pre = clamp(c.rgb, 0.0, 1.0);
    vec3 q = pre * ((uLutSize - 1.0) / uLutSize) + 0.5 / uLutSize;
    vec3 a = texture(uLutA, q).rgb;
    vec3 b = texture(uLutB, q).rgb;
    c.rgb = mix(a, b, uG);
    // M4.5 T-fix: ash stays neutral grey under fire. Low-saturation inputs keep the graded
    // luminance but take back their own chroma, so the fire LUT can't tint them pink.
    float mx = max(pre.r, max(pre.g, pre.b));
    float sat = mx > 0.0 ? (mx - min(pre.r, min(pre.g, pre.b))) / mx : 0.0;
    float nk = ASH_NEUTRAL_K * uG * (1.0 - smoothstep(ASH_SAT_LO, ASH_SAT_HI, sat));
    float lg = luma(c.rgb);
    float li = luma(pre);
    c.rgb = mix(c.rgb, pre * (lg / max(li, 1e-3)), nk);
  }
  // Ellipse (aspect 1.3) centred at (60%, 50%), inner 0.45 → outer 1.05 of the half-diagonal.
  vec2 d = (vUv - vec2(0.6, 0.5)) * uAspect;
  d.x /= 1.3;
  float r = length(d) / length(uAspect * 0.5);
  float v = smoothstep(0.45, 1.05, r) * uVigA;
  c.rgb = mix(c.rgb, uVigColor, v);
  // The frame is opaque: coverage alpha from cut-out cards (A2C trees, ridges) must not reach the canvas.
  gl_FragColor = vec4(c.rgb, 1.0);
}
`;

interface GradeUniforms {
  tDiffuse: { value: Texture | null };
  uLutA: { value: Data3DTexture };
  uLutB: { value: Data3DTexture };
  uLutOn: { value: number };
  uG: { value: number };
  uLutSize: { value: number };
  tRays: { value: Texture | null };
  uRaysOn: { value: number };
  uRayTint: { value: Color };
  uVigColor: { value: Color };
  uVigA: { value: number };
  uAspect: { value: Vector2 };
}

export class GradePass extends Pass {
  readonly uniforms: GradeUniforms;
  private readonly material: ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly luts: { calm: Data3DTexture; fire: Data3DTexture };

  constructor() {
    super();
    this.luts = createGradeLuts();
    this.uniforms = {
      tDiffuse: { value: null },
      uLutA: { value: this.luts.calm },
      uLutB: { value: this.luts.fire },
      uLutOn: { value: 1 },
      uG: { value: 0 },
      uLutSize: { value: SKY_ART.GRADE.size },
      tRays: { value: null },
      uRaysOn: { value: 0 },
      uRayTint: { value: new Color(1, 1, 1) },
      uVigColor: { value: new Color(SKY_ART.VIGNETTE.calm) },
      uVigA: { value: 0 },
      uAspect: { value: new Vector2(1, 1) },
    };
    this.material = new ShaderMaterial({ name: 'ErGrade', uniforms: { ...this.uniforms }, vertexShader: GRADE_VERT, fragmentShader: GRADE_FRAG, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
  }

  override setSize(w: number, h: number): void {
    this.uniforms.uAspect.value.set(Math.max(1, w) / Math.max(1, h), 1);
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
    this.luts.calm.dispose();
    this.luts.fire.dispose();
  }
}
