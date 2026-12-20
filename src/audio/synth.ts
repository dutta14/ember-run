import { createRng, type Rng } from '../sim/rng';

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
    last = 0.98 * last + 0.02 * (rng.next() * 2 - 1) * 3.5;
    d[i] = last;
  }
  normalize(d, -3);
}

/** Poisson clicks (bandpassed-ish white bursts with decay) and a few low "pops". */
function fillCrackle(d: Float32Array, rng: Rng, sr: number, perSecond: number): void {
  d.fill(0);
  let t = 0;
  for (;;) {
    t += -Math.log(1 - rng.next()) / perSecond;
    const start = Math.floor(t * sr);
    if (start >= d.length) break;
    const amp = dbToGain(rng.range(-18, -3));
    if (rng.chance(0.15)) {
      const f = rng.range(180, 320);
      const len = Math.floor(0.05 * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const k = start + i;
        d[k] = (d[k] ?? 0) + amp * Math.sin((2 * Math.PI * f * i) / sr) * Math.exp(-i / (0.025 * sr / 3));
      }
    } else {
      const len = Math.floor(rng.range(0.002, 0.014) * sr);
      // One-pole high-pass on the burst approximates the 1.2–4 kHz band.
      let prev = 0;
      for (let i = 0; i < len && start + i < d.length; i++) {
        const w = rng.next() * 2 - 1;
        const hp = w - prev;
        prev = w;
        const k = start + i;
        d[k] = (d[k] ?? 0) + amp * hp * 0.5 * Math.exp((-4 * i) / len);
      }
    }
  }
  normalize(d, -6);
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
