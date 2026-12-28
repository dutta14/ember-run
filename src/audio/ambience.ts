import { AUDIO } from '../config/sound/mix';
import type { NoiseBank } from './synth';
import type { AudioScene } from './scene';

/** Continuous beds (design spec D.3): fire roar + crackle, wind + whistle, stream water, carried-ember hiss. */
export class Ambience {
  /** Number of looping voices the beds reserve in the 24-voice budget. */
  static readonly RESERVED = 7;
  readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly roar: GainNode;
  private readonly roarLp: BiquadFilterNode;
  private readonly firePan: StereoPannerNode;
  private readonly sparse: GainNode;
  private readonly dense: GainNode;
  private readonly crackleLp: BiquadFilterNode;
  private readonly crackle: GainNode;
  private readonly crackPan: StereoPannerNode;
  private readonly wind: GainNode;
  private readonly windBp: BiquadFilterNode;
  private readonly whistle: GainNode;
  private readonly whistleBp: BiquadFilterNode;
  private readonly water: GainNode;
  private readonly waterLp: BiquadFilterNode;
  private readonly waterPan: StereoPannerNode;
  private readonly carried: GainNode;
  private readonly carriedBp: BiquadFilterNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    noise: NoiseBank,
    amb: AudioNode,
    sfx: AudioNode,
  ) {
    const c = ctx;
    const t = c.currentTime;
    const gain = (v: number, to: AudioNode): GainNode => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(to);
      this.nodes.push(g);
      return g;
    };
    const filt = (type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode => {
      const n = c.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      n.connect(to);
      this.nodes.push(n);
      return n;
    };
    const pan = (p: number, to: AudioNode): StereoPannerNode => {
      const n = c.createStereoPanner();
      n.pan.value = p;
      n.connect(to);
      this.nodes.push(n);
      return n;
    };
    const src = (buf: AudioBuffer, to: AudioNode, rate = 1, offset = 0): void => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(to);
      s.start(t, offset);
      this.nodes.push(s);
      this.sources.push(s);
    };
    const lfo = (hz: number, depth: number, param: AudioParam): void => {
      const o = c.createOscillator();
      o.frequency.value = hz;
      const d = gain(depth, c.destination);
      d.disconnect();
      o.connect(d);
      d.connect(param);
      o.start(t);
      this.nodes.push(o);
      this.sources.push(o);
    };

    // Fire roar: two decorrelated brown noises, panned ±0.3, double lowpass, low shelf.
    this.firePan = pan(-0.75, amb);
    this.roar = gain(0, this.firePan);
    const breath = gain(1, this.roar);
    lfo(0.18, 0.2, breath.gain);
    const shelf = filt('lowshelf', 90, 0.7, breath);
    shelf.gain.value = 4;
    const lp2 = filt('lowpass', 900, 0.7, shelf);
    this.roarLp = filt('lowpass', 180, 0.7, lp2);
    src(noise.get('brown', 0), pan(-0.3, this.roarLp));
    src(noise.get('brown', 1), pan(0.3, this.roarLp), 1, 1.3);

    // Crackle: sparse + dense loops at non-aligned rates.
    this.crackPan = pan(-0.75, amb);
    this.crackle = gain(1, this.crackPan);
    this.crackleLp = filt('lowpass', 2200, 0.5, this.crackle);
    const hp = filt('highpass', 300, 0.7, this.crackleLp);
    this.sparse = gain(0, hp);
    this.dense = gain(0, hp);
    src(noise.get('crackleSparse'), this.sparse, 0.93);
    src(noise.get('crackleDense'), this.dense, 1.07, 2.1);

    // Wind: pink pair panned ±0.6 through a speed-tracking bandpass, plus a whistle layer.
    this.wind = gain(0, amb);
    this.windBp = filt('bandpass', 320, 0.8, this.wind);
    src(noise.get('pink', 0), pan(-0.6, this.windBp), 1, 0.7);
    src(noise.get('pink', 1), pan(0.6, this.windBp), 1, 2.2);
    this.whistle = gain(0, amb);
    this.whistleBp = filt('bandpass', 1600, 6, this.whistle);
    src(noise.get('pink', 0), this.whistleBp, 1, 3.1);

    // Stream: pink noise → three babbling bandpasses → lowpass.
    this.waterPan = pan(0, amb);
    this.water = gain(0, this.waterPan);
    this.waterLp = filt('lowpass', 3500, 0.7, this.water);
    const waterIn = gain(1, this.waterLp);
    waterIn.disconnect();
    const bands = [
      [600, 4, 3.3],
      [1400, 5, 5.1],
      [2600, 6, 7.7],
    ] as const;
    for (const [f, q, hz] of bands) {
      const g = gain(0.6, this.waterLp);
      lfo(hz, 0.4, g.gain);
      waterIn.connect(filt('bandpass', f, q, g));
    }
    src(noise.get('pink', 1), waterIn, 1, 0.4);

    // Carried-ember hiss (sfx bus, fox-local), flickering at 7 Hz.
    const cp = pan(-0.15, sfx);
    this.carried = gain(0, cp);
    const am = gain(1, this.carried);
    lfo(7, 0.2, am.gain);
    const clp = filt('lowpass', 5000, 0.7, am);
    this.carriedBp = filt('bandpass', 2400, 0.7, clp);
    src(noise.get('pink', 0), this.carriedBp, 1, 1.7);
  }

  /** Smoothly steer every bed toward the scene (call at ≤ 30 Hz). */
  apply(s: AudioScene, previewAmb: boolean): void {
    const t = this.ctx.currentTime;
    const tau = AUDIO.BED_TAU;
    const set = (p: AudioParam, v: number): void => {
      p.setTargetAtTime(v, t, tau);
    };
    set(this.roar.gain, s.roar);
    set(this.roarLp.frequency, s.roarCutoff);
    set(this.firePan.pan, s.firePan);
    set(this.crackPan.pan, Math.min(1, s.firePan + 0.15));
    set(this.sparse.gain, s.crackleSparse);
    set(this.dense.gain, s.crackleDense);
    set(this.crackleLp.frequency, s.crackleCutoff);
    set(this.wind.gain, previewAmb ? Math.max(s.wind, 0.03) : s.wind);
    set(this.windBp.frequency, s.windCenter);
    set(this.whistle.gain, s.whistle);
    set(this.whistleBp.frequency, 1600 + 40 * Math.max(0, (s.windCenter - 320) / 55));
    set(this.water.gain, previewAmb ? Math.max(s.water, 0.05) : s.water);
    set(this.waterPan.pan, s.waterPan);
    set(this.waterLp.frequency, s.waterCutoff);
    set(this.carried.gain, s.carried);
    set(this.carriedBp.frequency, s.carriedCutoff);
  }

  /** Silence the carried hiss immediately-ish (quit / run over). */
  silenceCarried(): void {
    this.carried.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }

  dispose(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    }
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = 0;
    this.sources.length = 0;
  }
}
