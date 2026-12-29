import { REVERB } from '../config/sound/mix';
import { createRng, type Rng } from '../kernel/rng';
import { SYNTH } from '../config/sound/synth';

/** Synthesis building blocks (design spec D.2). Everything here is context-agnostic. */

export const dbToGain = (db: number): number => (db <= -120 ? 0 : Math.pow(10, db / 20));
export const gainToDb = (g: number): number => (g <= 0 ? -Infinity : 20 * Math.log10(g));
/** Slider 0..100 → perceptual gain. */
export const sliderGain = (v: number): number => {
  const k = Math.max(0, Math.min(100, v)) / 100;
  return k * k;
};
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export type NoiseKind = 'white' | 'pink' | 'brown' | 'crackleSparse' | 'crackleDense';

const NOISE_S = 4;
const CRACKLE_S = 6;
const NOISE_SEED = 0xe3b3;

function normalize(d: Float32Array, peakDb: number): void {
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i] ?? 0));
  if (peak <= 0) return;
  const k = dbToGain(peakDb) / peak;
  for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? 0) * k;
}

function fillWhite(d: Float32Array, rng: Rng): void {
  for (let i = 0; i < d.length; i++) d[i] = rng.next() * 2 - 1;
}

/** Paul Kellet's refined pink filter. */
function fillPink(d: Float32Array, rng: Rng): void {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < d.length; i++) {
    const w = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
  }
  normalize(d, -3);
}

function fillBrown(d: Float32Array, rng: Rng): void {
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = SYNTH.fillBrown.last * last + SYNTH.fillBrown.last2 * (rng.next() * 2 - 1) * SYNTH.fillBrown.last3;
    d[i] = last;
  }
  normalize(d, SYNTH.fillBrown.normalizePeakDb);
}

/** Poisson clicks (bandpassed-ish white bursts with decay) and a few low "pops". */
function fillCrackle(d: Float32Array, rng: Rng, sr: number, perSecond: number): void {
  d.fill(0);
  let t = 0;
  for (;;) {
    t += -Math.log(1 - rng.next()) / perSecond;
    const start = Math.floor(t * sr);
    if (start >= d.length) break;
    const amp = dbToGain(rng.range(SYNTH.fillCrackle.ampRangeA, SYNTH.fillCrackle.ampRangeB));
    if (rng.chance(SYNTH.fillCrackle.chanceP)) {
      const f = rng.range(SYNTH.fillCrackle.fRangeA, SYNTH.fillCrackle.fRangeB);
      const len = Math.floor(SYNTH.fillCrackle.lenFloorX * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const k = start + i;
        d[k] = (d[k] ?? 0) + amp * Math.sin((2 * Math.PI * f * i) / sr) * Math.exp(-i / (SYNTH.fillCrackle.dExpX * sr / SYNTH.fillCrackle.dExpX2));
      }
    } else {
      const len = Math.floor(rng.range(SYNTH.fillCrackle.lenRangeA, SYNTH.fillCrackle.lenRangeB) * sr);
      // One-pole high-pass on the burst approximates the 1.2–4 kHz band.
      let prev = 0;
      for (let i = 0; i < len && start + i < d.length; i++) {
        const w = rng.next() * 2 - 1;
        const hp = w - prev;
        prev = w;
        const k = start + i;
        d[k] = (d[k] ?? 0) + amp * hp * SYNTH.fillCrackle.d * Math.exp((SYNTH.fillCrackle.dExpX3 * i) / len);
      }
    }
  }
  normalize(d, SYNTH.fillCrackle.normalizePeakDb);
}

/** Seeded noise and crackle buffers, generated once per context. */
export class NoiseBank {
  private readonly buffers = new Map<string, AudioBuffer>();

  constructor(ctx: BaseAudioContext, seconds = NOISE_S) {
    const sr = ctx.sampleRate;
    const rng = createRng(NOISE_SEED);
    const mk = (key: string, s: number, fill: (d: Float32Array) => void): void => {
      const b = ctx.createBuffer(1, Math.max(1, Math.floor(s * sr)), sr);
      fill(b.getChannelData(0));
      this.buffers.set(key, b);
    };
    for (let c = 0; c < 2; c++) {
      mk(`white${c}`, seconds, (d) => fillWhite(d, rng));
      mk(`pink${c}`, seconds, (d) => fillPink(d, rng));
      mk(`brown${c}`, seconds, (d) => fillBrown(d, rng));
    }
    const cs = (CRACKLE_S * seconds) / NOISE_S;
    mk('crackleSparse0', cs, (d) => fillCrackle(d, rng, sr, 6));
    mk('crackleDense0', cs, (d) => fillCrackle(d, rng, sr, 40));
  }

  get(kind: NoiseKind, copy = 0): AudioBuffer {
    const b = this.buffers.get(`${kind}${kind.startsWith('crackle') ? 0 : copy & 1}`);
    if (!b) throw new Error(`noise ${kind}`);
    return b;
  }
}

/**
 * Builds one voice's node graph and remembers every node so the engine can stop and
 * disconnect them. `out` is the voice's own gain (used for steal fades) → panner → bus.
 */
export class VoiceGraph {
  readonly nodes: AudioNode[] = [];
  readonly sources: AudioScheduledSourceNode[] = [];
  readonly out: GainNode;
  readonly panner: StereoPannerNode;
  /** Latest scheduled end (context time). */
  end = 0;

  constructor(
    readonly ctx: BaseAudioContext,
    readonly noiseBank: NoiseBank,
    readonly rng: Rng,
    dest: AudioNode,
    pan: number,
  ) {
    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = Math.max(-1, Math.min(1, pan));
    this.out = ctx.createGain();
    this.out.connect(this.panner);
    this.panner.connect(dest);
    this.nodes.push(this.out, this.panner);
  }

  get t(): number {
    return this.ctx.currentTime;
  }

  gain(v = 1, to: AudioNode = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    g.connect(to);
    this.nodes.push(g);
    return g;
  }

  filter(type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode {
    const n = this.ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    n.connect(to);
    this.nodes.push(n);
    return n;
  }

  osc(type: OscillatorType, f: number, to: AudioNode, at: number, dur: number, cents = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = cents;
    o.connect(to);
    o.start(at);
    o.stop(at + dur + 0.02);
    this.nodes.push(o);
    this.sources.push(o);
    this.end = Math.max(this.end, at + dur + 0.02);
    return o;
  }

  noise(kind: NoiseKind, to: AudioNode, at: number, dur: number, rate = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    const buf = this.noiseBank.get(kind, this.rng.int(0, 1));
    s.buffer = buf;
    s.loop = true;
    s.playbackRate.value = rate;
    s.connect(to);
    s.start(at, this.rng.next() * Math.max(0, buf.duration - 0.5));
    s.stop(at + dur + 0.02);
    this.nodes.push(s);
    this.sources.push(s);
    this.end = Math.max(this.end, at + dur + 0.02);
    return s;
  }

  /** Percussive envelope: linear attack to `peak`, exponential decay to −60 dB over `d` s. */
  env(g: GainNode, at: number, a: number, d: number, peak: number): void {
    const p = g.gain;
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(peak, at + Math.max(0.002, a));
    p.setTargetAtTime(0, at + Math.max(0.002, a), Math.max(0.001, d / 6.9));
  }

  /** Exponential frequency sweep on a param. */
  sweep(param: AudioParam, from: number, to: number, at: number, dur: number): void {
    param.setValueAtTime(from, at);
    param.exponentialRampToValueAtTime(Math.max(1, to), at + Math.max(0.005, dur));
  }

  /** ± cents / ± fraction helpers using the audio-only RNG. */
  cents(c: number): number {
    return (this.rng.next() * 2 - 1) * c;
  }

  vary(x: number, frac: number): number {
    return x * (1 + (this.rng.next() * 2 - 1) * frac);
  }
}

interface FdnReverb {
  /** Send into this node. */
  readonly input: GainNode;
  readonly nodes: AudioNode[];
}


/**
 * Convolution-free reverb (M3.5): a 4-line feedback delay network with a Householder
 * feedback matrix (A = I − ½·11ᵀ, orthogonal, so it's stable for any loop gain < 1), one-pole
 * style damping in every loop and per-line gains set for the requested RT60. Lines 0/2 feed
 * the left side and 1/3 the right, for width without a channel merger.
 */
export function fdnReverb(ctx: BaseAudioContext, out: AudioNode, rt60: number, predelay: number, dampHz: number, wet = SYNTH.fdnReverb.wet): FdnReverb {
  const nodes: AudioNode[] = [];
  const gain = (v: number): GainNode => {
    const g = ctx.createGain();
    g.gain.value = v;
    nodes.push(g);
    return g;
  };
  const input = gain(1);
  const pre = ctx.createDelay(1);
  pre.delayTime.value = Math.max(0, predelay);
  nodes.push(pre);
  input.connect(pre);
  const wetGain = gain(wet);
  wetGain.connect(out);
  const sides = SYNTH.fdnReverb.sides.map((p) => {
    const n = ctx.createStereoPanner();
    n.pan.value = p;
    n.connect(wetGain);
    nodes.push(n);
    return n;
  });
  const house = gain(-2 / REVERB.FDN_LINES.length);
  const sums = REVERB.FDN_LINES.map(() => gain(1));
  REVERB.FDN_LINES.forEach((len, i) => {
    const sum = sums[i];
    const side = sides[i % 2];
    if (!sum || !side) return;
    const d = ctx.createDelay(1);
    d.delayTime.value = len;
    nodes.push(d);
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = dampHz;
    // Lowpass Q is in dB in Web Audio: −3.01 dB = Butterworth, never above unity, so the loop stays stable.
    damp.Q.value = -3.0103;
    nodes.push(damp);
    const fb = gain(Math.pow(10, (-3 * len) / Math.max(0.1, rt60)));
    pre.connect(sum);
    sum.connect(d);
    d.connect(damp);
    damp.connect(fb);
    fb.connect(sum);
    fb.connect(house);
    fb.connect(side);
  });
  for (const s of sums) house.connect(s);
  return { input, nodes };
}
