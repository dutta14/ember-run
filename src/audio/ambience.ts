import { AUDIO } from '../config/sound/mix';
import type { NoiseBank } from './synth';
import type { AudioScene } from './scene';
import { AMBIENCE } from '../config/sound/ambience';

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
    this.firePan = pan(AMBIENCE.ctor.firePan, amb);
    this.roar = gain(0, this.firePan);
    const breath = gain(1, this.roar);
    lfo(AMBIENCE.ctor.lfoHz, AMBIENCE.ctor.lfoDepth, breath.gain);
    const shelf = filt('lowshelf', AMBIENCE.ctor.shelfFiltF, AMBIENCE.ctor.shelfFiltQ, breath);
    shelf.gain.value = AMBIENCE.ctor.value;
    const lp2 = filt('lowpass', AMBIENCE.ctor.lp2FiltF, AMBIENCE.ctor.lp2FiltQ, shelf);
    this.roarLp = filt('lowpass', AMBIENCE.ctor.roarLpFiltF, AMBIENCE.ctor.roarLpFiltQ, lp2);
    src(noise.get('brown', 0), pan(AMBIENCE.ctor.panP, this.roarLp));
    src(noise.get('brown', 1), pan(AMBIENCE.ctor.panP2, this.roarLp), 1, AMBIENCE.ctor.srcOffset);

    // Crackle: sparse + dense loops at non-aligned rates.
    this.crackPan = pan(AMBIENCE.ctor.crackPan, amb);
    this.crackle = gain(1, this.crackPan);
    this.crackleLp = filt('lowpass', AMBIENCE.ctor.crackleLpFiltF, AMBIENCE.ctor.crackleLpFiltQ, this.crackle);
    const hp = filt('highpass', AMBIENCE.ctor.hpFiltF, AMBIENCE.ctor.hpFiltQ, this.crackleLp);
    this.sparse = gain(0, hp);
    this.dense = gain(0, hp);
    src(noise.get('crackleSparse'), this.sparse, AMBIENCE.ctor.srcRate);
    src(noise.get('crackleDense'), this.dense, AMBIENCE.ctor.srcRate2, AMBIENCE.ctor.srcOffset2);

    // Wind: pink pair panned ±0.6 through a speed-tracking bandpass, plus a whistle layer.
    this.wind = gain(0, amb);
    this.windBp = filt('bandpass', AMBIENCE.ctor.windBpFiltF, AMBIENCE.ctor.windBpFiltQ, this.wind);
    src(noise.get('pink', 0), pan(AMBIENCE.ctor.panP3, this.windBp), 1, AMBIENCE.ctor.srcOffset3);
    src(noise.get('pink', 1), pan(AMBIENCE.ctor.panP4, this.windBp), 1, AMBIENCE.ctor.srcOffset4);
    this.whistle = gain(0, amb);
    this.whistleBp = filt('bandpass', AMBIENCE.ctor.whistleBpFiltF, AMBIENCE.ctor.whistleBpFiltQ, this.whistle);
    src(noise.get('pink', 0), this.whistleBp, 1, AMBIENCE.ctor.srcOffset5);

    // Stream: pink noise → three babbling bandpasses → lowpass.
    this.waterPan = pan(0, amb);
    this.water = gain(0, this.waterPan);
    this.waterLp = filt('lowpass', AMBIENCE.ctor.waterLpFiltF, AMBIENCE.ctor.waterLpFiltQ, this.water);
    const waterIn = gain(1, this.waterLp);
    waterIn.disconnect();
    const bands = [
      AMBIENCE.ctor.bandsN0,
      AMBIENCE.ctor.bandsN1,
      AMBIENCE.ctor.bandsN2,
    ] as const;
    for (const [f, q, hz] of bands) {
      const g = gain(AMBIENCE.ctor.gGainV, this.waterLp);
      lfo(hz, AMBIENCE.ctor.lfoDepth2, g.gain);
      waterIn.connect(filt('bandpass', f, q, g));
    }
    src(noise.get('pink', 1), waterIn, 1, AMBIENCE.ctor.srcOffset6);

    // Carried-ember hiss (sfx bus, fox-local), flickering at 7 Hz.
    const cp = pan(AMBIENCE.ctor.cpPanP, sfx);
    this.carried = gain(0, cp);
    const am = gain(1, this.carried);
    lfo(AMBIENCE.ctor.lfoHz2, AMBIENCE.ctor.lfoDepth3, am.gain);
    const clp = filt('lowpass', AMBIENCE.ctor.clpFiltF, AMBIENCE.ctor.clpFiltQ, am);
    this.carriedBp = filt('bandpass', AMBIENCE.ctor.carriedBpFiltF, AMBIENCE.ctor.carriedBpFiltQ, clp);
    src(noise.get('pink', 0), this.carriedBp, 1, AMBIENCE.ctor.srcOffset7);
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
    set(this.crackPan.pan, Math.min(1, s.firePan + AMBIENCE.apply.minValues));
    set(this.sparse.gain, s.crackleSparse);
    set(this.dense.gain, s.crackleDense);
    set(this.crackleLp.frequency, s.crackleCutoff);
    set(this.wind.gain, previewAmb ? Math.max(s.wind, AMBIENCE.apply.maxValues) : s.wind);
    set(this.windBp.frequency, s.windCenter);
    set(this.whistle.gain, s.whistle);
    set(this.whistleBp.frequency, AMBIENCE.apply.setV + AMBIENCE.apply.setV2 * Math.max(0, (s.windCenter - AMBIENCE.apply.maxValues2) / AMBIENCE.apply.maxValues3));
    set(this.water.gain, previewAmb ? Math.max(s.water, AMBIENCE.apply.maxValues4) : s.water);
    set(this.waterPan.pan, s.waterPan);
    set(this.waterLp.frequency, s.waterCutoff);
    set(this.carried.gain, s.carried);
    set(this.carriedBp.frequency, s.carriedCutoff);
  }

  /** Silence the carried hiss immediately-ish (quit / run over). */
  silenceCarried(): void {
    this.carried.gain.setTargetAtTime(0, this.ctx.currentTime, AMBIENCE.silenceCarried.targetTimeConstant);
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
