import type { AudioCounters, OfflineId, OfflineLevel } from '../audio/AudioEngine';
import type { SoundParams } from '../audio/soundBank';
import type { ActorProbeResult, DiagnosticsOptions, RenderDiagnostics } from '../render/diagnostics';
import type { QualityTier, RendererDebugInfo, RenderMode } from '../render/types';
import type { World } from '../sim/world';
import type { AutopilotPhase, AutopilotPlan } from './autopilot';
import type { FeelCue, FeelCueType } from './feel';

/**
 * `window.__ember`, installed only with `?debug=1` (visual checks, E2E and scripted play). Types only: the install
 * stays in `loop.ts` (`installDebugHook`). Renderer state is read only through `diagnostics()` (M5): there is no
 * untyped renderer handle, and no hook field is `unknown` or `any` (debugHook.guard.test.ts).
 */
export interface EmberDebugHook {
  readonly world: World;
  /** Start a deterministic scripted run (or null to hand control back). Cleared on restart. */
  autopilot(plan: AutopilotPlan | null): void;
  readonly phase: AutopilotPhase | null;
  info(): (RendererDebugInfo & { fps: number }) | null;
  /** Start a fresh run (scripted checks: memory stability over restarts). */
  restart(): void;
  /** M3 audio counters (live voices / nodes), or null with `?feel=0`. */
  audio(): AudioCounters | null;
  /** Feel cues seen this run, by type (scripted juice checks). */
  readonly cues: Readonly<Partial<Record<FeelCueType, number>>>;
  /** Offline render of one sound, a bed or the music through the real master chain (peak / RMS check). */
  renderOffline(id: OfflineId, params?: SoundParams, seconds?: number): Promise<OfflineLevel>;
  /** Fire one feel cue through renderer/audio/haptics (moments the autopilot can't reach, e.g. ember pickup). */
  cue(c: FeelCue): void;
  /**
   * M5: typed plain-data snapshot of the last drawn frame (`render/diagnostics.ts`); `{ kind: '2d' }` on the 2D
   * view, null while no renderer is up. `detail` adds O(instances) arrays.
   */
  diagnostics(opts?: DiagnosticsOptions): RenderDiagnostics | null;
  /** Measure every drawn actor's perimeter contrast on the next drawn frame (3D only; null otherwise). */
  probeActors(): Promise<ActorProbeResult> | null;
  /** Snap the camera to its settled framing now, without stepping the sim. False without a 3D camera rig. */
  snapCamera(): boolean;
  /** World points → CSS px and NDC depth through the live camera, in input order. Null with no renderer or on 2D. */
  projectToScreen(points: [number, number, number][]): ScreenPoint[] | null;
  /** Time the loop's own `renderer.render` calls over a wall-clock window. Null with no renderer. */
  timeRender(opts: RenderTimingOptions): Promise<RenderTiming> | null;
  /**
   * Call `fn` after every fixed sim step (or null to stop). For E2E checks that measure or steer the
   * sim: unlike rAF, it sees every step however slowly frames are drawn. Key events it dispatches
   * reach the next step's input. Kept across restarts; `fn` gets the current world.
   */
  onStep(fn: ((world: World) => void) | null): void;
  /** The screen-reader announcement queue (E2E diagnostics). */
  announceQueue(): { queued: { type: string; text: string }[]; lastAnnounceMs: number };
  /**
   * Fast-forward a running game by up to `seconds` of sim time without drawing. The frame body runs as usual
   * in catch-up-sized chunks (steps, onStep, autopilot, feel, HUD, toasts, announcements), and the frame clock
   * moves on by the sim time run, so feedback timers see that time pass. Stops early when `until(world)` holds
   * after a step, the run ends or the game is paused. `pause` pauses on the step it stopped at; `settle` then
   * snaps the camera to its settled framing (otherwise it eases there over the next drawn frames).
   */
  advance(seconds: number, opts?: AdvanceOptions): AdvanceResult;
}

export interface AdvanceOptions {
  until?: (world: World) => boolean;
  pause?: boolean;
  /** After stepping, snap the camera (`renderer.snapCamera`). Off by default. */
  settle?: boolean;
}

export interface AdvanceResult {
  steps: number;
  /** `notRunning`: not on the playing screen with a view up, so nothing ran. */
  reason: 'time' | 'until' | 'over' | 'paused' | 'notRunning';
}

export interface RenderTimingOptions {
  /** Wall-clock window, 0.5..30 s. */
  seconds: number;
  /** Fence the GPU after each draw so samples include GPU time (default true). */
  gpuSync?: boolean;
  /** Samples dropped from the front; default min(10, n >> 3). */
  warmupFrames?: number;
}

export interface RenderTiming {
  /** Kept samples. */
  frames: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  /** False if the renderer has no GPU fence (2D path). */
  gpuSynced: boolean;
  tier: QualityTier | null;
  mode: RenderMode;
  /** From `info()` at the end of the window. */
  drawCalls: number;
  triangles: number;
}

/** A projected world point: CSS px from the canvas's top-left, and NDC depth (> 1 = behind the camera). */
export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

declare global {
  interface Window {
    __ember?: EmberDebugHook;
  }
}
