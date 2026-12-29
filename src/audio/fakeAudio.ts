/* Test-only fake Web Audio context: enough surface for the engine, records connections and state. */

/**
 * M9.97 audio parity: an opt-in trace of everything the engine asks of the graph (nodes created, connections, parameter
 * writes and schedules with their values and times, source starts and stops). Off unless `FakeAudioContext.trace` is set.
 */
type AudioTrace = (entry: string) => void;

const at = (args: readonly unknown[]): string => args.map(String).join(',');

class FakeParam {
  // Private (`#`) and prototype members stay out of `Object.keys`, so the M6 call trace that serializes nodes is unchanged.
  readonly #node: FakeNode;
  readonly #name: string;
  #v: number;
  declare value: number;
  target: number;
  constructor(node: FakeNode, name: string, v = 0) {
    this.#node = node;
    this.#name = name;
    this.#v = v;
    Object.defineProperty(this, 'value', {
      enumerable: true,
      get: () => this.#v,
      set: (x: number) => {
        this.#node.ctx.trace?.(`${this.id}=${x}`);
        this.#v = x;
      },
    });
    this.target = v;
  }
  get id(): string {
    return `${this.#node.id}.${this.#name}`;
  }
  private log(op: string, args: readonly unknown[]): void {
    this.#node.ctx.trace?.(`${this.id}.${op}(${at(args)})`);
  }
  setValueAtTime(v: number, t?: number): this {
    this.log('set', [v, t]);
    this.target = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t?: number): this {
    this.log('lin', [v, t]);
    this.target = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number, t?: number): this {
    this.log('exp', [v, t]);
    this.target = v;
    return this;
  }
  setTargetAtTime(v: number, t?: number, tau?: number): this {
    this.log('target', [v, t, tau]);
    this.target = v;
    return this;
  }
  cancelScheduledValues(t?: number): this {
    this.log('cancel', [t]);
    return this;
  }
}

class FakeNode {
  readonly #id: string;
  readonly gain = new FakeParam(this, 'gain', 1);
  readonly frequency = new FakeParam(this, 'frequency', 350);
  readonly Q = new FakeParam(this, 'Q', 1);
  readonly detune = new FakeParam(this, 'detune', 0);
  readonly pan = new FakeParam(this, 'pan', 0);
  readonly playbackRate = new FakeParam(this, 'playbackRate', 1);
  readonly threshold = new FakeParam(this, 'threshold', -24);
  readonly knee = new FakeParam(this, 'knee', 30);
  readonly ratio = new FakeParam(this, 'ratio', 12);
  readonly attack = new FakeParam(this, 'attack', 0.003);
  readonly release = new FakeParam(this, 'release', 0.25);
  readonly delayTime = new FakeParam(this, 'delayTime', 0);
  declare type: string;
  declare buffer: unknown;
  declare loop: boolean;
  outputs = 0;
  stopped = false;
  constructor(
    readonly ctx: FakeAudioContext,
    readonly kind: string,
  ) {
    ctx.live.add(this);
    this.#id = `${kind}${ctx.created}`;
    ctx.trace?.(`new ${this.#id}`);
    const traced = <T>(key: string, v: T, show: (v: T) => string): void => {
      let cur = v;
      Object.defineProperty(this, key, {
        enumerable: true,
        get: () => cur,
        set: (x: T) => {
          ctx.trace?.(`${this.#id}.${key}=${show(x)}`);
          cur = x;
        },
      });
    };
    traced('type', '', String);
    traced<unknown>('buffer', null, (b) => (b as { id?: string } | null)?.id ?? 'null');
    traced('loop', false, String);
  }
  get id(): string {
    return this.#id;
  }
  connect<T>(to: T): T {
    this.ctx.trace?.(`${this.id}>${(to as { id?: string }).id ?? 'destination'}`);
    this.outputs++;
    return to;
  }
  disconnect(): void {
    this.ctx.trace?.(`${this.id}.disconnect`);
    this.outputs = 0;
    this.ctx.live.delete(this);
  }
  start(...args: unknown[]): void {
    this.ctx.trace?.(`${this.id}.start(${at(args)})`);
  }
  stop(...args: unknown[]): void {
    this.ctx.trace?.(`${this.id}.stop(${at(args)})`);
    this.stopped = true;
  }
}

interface FakeBuffer {
  readonly id: string;
  readonly duration: number;
  getChannelData: () => Float32Array;
}

export class FakeAudioContext {
  currentTime = 0;
  readonly sampleRate = 8000;
  state: 'running' | 'suspended' | 'closed' = 'suspended';
  readonly destination = { kind: 'destination' };
  /** Nodes created and not yet disconnected. */
  readonly live = new Set<FakeNode>();
  created = 0;
  readonly #buffers: FakeBuffer[] = [];
  #trace: AudioTrace | null = null;
  /** Buffers created, in order (the audio parity test hashes their samples). */
  get buffers(): readonly FakeBuffer[] {
    return this.#buffers;
  }
  get trace(): AudioTrace | null {
    return this.#trace;
  }
  set trace(t: AudioTrace | null) {
    this.#trace = t;
  }
  private mk(kind: string): FakeNode {
    this.created++;
    return new FakeNode(this, kind);
  }
  createGain(): FakeNode {
    return this.mk('gain');
  }
  createBiquadFilter(): FakeNode {
    return this.mk('biquad');
  }
  createOscillator(): FakeNode {
    return this.mk('osc');
  }
  createBufferSource(): FakeNode {
    return this.mk('buffer');
  }
  createStereoPanner(): FakeNode {
    return this.mk('panner');
  }
  createDynamicsCompressor(): FakeNode {
    return this.mk('compressor');
  }
  createDelay(...args: unknown[]): FakeNode {
    const n = this.mk('delay');
    this.trace?.(`${n.id}.max(${at(args)})`);
    return n;
  }
  createBuffer(_ch: number, length: number, sampleRate: number): FakeBuffer {
    const data = new Float32Array(length);
    const b = {
      id: `buf${this.#buffers.length}`,
      duration: length / sampleRate,
      getChannelData: () => data,
    };
    this.trace?.(`new ${b.id}(${at([_ch, length, sampleRate])})`);
    this.#buffers.push(b);
    return b;
  }
  resume(): Promise<void> {
    this.trace?.('resume');
    if (this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.trace?.('suspend');
    if (this.state !== 'closed') this.state = 'suspended';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.trace?.('close');
    this.state = 'closed';
    return Promise.resolve();
  }
  /** The engine only sees the Web Audio surface it uses. */
  asContext(): AudioContext {
    return this as unknown as AudioContext;
  }
}
