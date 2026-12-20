/* Test-only fake Web Audio context: enough surface for the engine, records connections and state. */

class FakeParam {
  value: number;
  target: number;
  constructor(v = 0) {
    this.value = v;
    this.target = v;
  }
  setValueAtTime(v: number): this {
    this.target = v;
    return this;
  }
  linearRampToValueAtTime(v: number): this {
    this.target = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number): this {
    this.target = v;
    return this;
  }
  setTargetAtTime(v: number): this {
    this.target = v;
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
}

export class FakeNode {
  readonly gain = new FakeParam(1);
  readonly frequency = new FakeParam(350);
  readonly Q = new FakeParam(1);
  readonly detune = new FakeParam(0);
  readonly pan = new FakeParam(0);
  readonly playbackRate = new FakeParam(1);
  readonly threshold = new FakeParam(-24);
  readonly knee = new FakeParam(30);
  readonly ratio = new FakeParam(12);
  readonly attack = new FakeParam(0.003);
  readonly release = new FakeParam(0.25);
  readonly delayTime = new FakeParam(0);
  type = '';
  buffer: unknown = null;
  loop = false;
  outputs = 0;
  stopped = false;
  constructor(readonly ctx: FakeAudioContext, readonly kind: string) {
    ctx.live.add(this);
  }
  connect<T>(to: T): T {
    this.outputs++;
    return to;
  }
  disconnect(): void {
    this.outputs = 0;
    this.ctx.live.delete(this);
  }
  start(): void {}
  stop(): void {
    this.stopped = true;
  }
}

export class FakeAudioContext {
  currentTime = 0;
  readonly sampleRate = 8000;
  state: 'running' | 'suspended' | 'closed' = 'suspended';
  readonly destination = { kind: 'destination' };
  /** Nodes created and not yet disconnected. */
  readonly live = new Set<FakeNode>();
  created = 0;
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
  createDelay(): FakeNode {
    return this.mk('delay');
  }
  createBuffer(_ch: number, length: number, sampleRate: number): { duration: number; getChannelData: () => Float32Array } {
    const data = new Float32Array(length);
    return { duration: length / sampleRate, getChannelData: () => data };
  }
  resume(): Promise<void> {
    if (this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    if (this.state !== 'closed') this.state = 'suspended';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
  /** The engine only sees the Web Audio surface it uses. */
  asContext(): AudioContext {
    return this as unknown as AudioContext;
  }
}
