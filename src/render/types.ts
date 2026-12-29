import type { FeelCue } from '../game/feel';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';
import type { ScreenPoint } from '../game/debugHook';
import type { ActorProbeResult, DiagnosticsOptions, RenderDiagnostics } from './diagnostics';

export type { ScreenPoint } from '../game/debugHook';
export type { DiagnosticsOptions, RenderDiagnostics, ThreeDiagnostics } from './diagnostics';

/** What the game loop is showing: drives camera behaviour and whether animation advances. */
export type RenderMode = 'title' | 'play' | 'paused' | 'over';

/** 3D quality tiers (design spec §9). */
export type QualityTier = 'high' | 'medium' | 'low';
export type QualitySetting = QualityTier | 'auto';

export interface RenderFlags {
  reducedMotion: boolean;
  reducedFlash: boolean;
}

export interface RendererDebugInfo {
  zoom: number;
  /** Refuge id shown in the picture-in-picture inset, or −1. */
  inset: number;
  /** 3D: the inset refuge's water and near bank are inside the built scene columns (null = no inset). */
  insetFramed?: boolean | null;
  particles: number;
  /** Always '3d' since M9.975 retired the 2D view; kept so scripts and specs that read it don't change. */
  kind: '3d';
  /** 3D only. */
  tier?: QualityTier;
  drawCalls?: number;
  triangles?: number;
  lights?: number;
  geometries?: number;
  textures?: number;
  /** Fox height on screen in CSS px (feet → ear tip). 3D only. */
  foxPx?: number;
  /** NDC distance from the screen centre to the nearest foreground-trunk inner edge (Infinity = none on screen). 3D only. */
  fgInnerNdc?: number;
  /** Foreground trunks with an end inside the frame (floating bottom / cut top); must be 0. 3D only. */
  fgFloating?: number;
  /** Fox screen box [centreX, topY, feetY] in CSS px (contrast probe). 3D only. */
  foxBox?: [number, number, number];
  /** Drawn rabbits as flattened [centreX, topY, feetY] triples in CSS px (contrast probe). 3D only. */
  rabbitBoxes?: number[];
  /** M3.5 item 5: world x of the creeping wildfire leading edge (null when no fire is drawn). */
  fireLeadX?: number | null;
  /** Last frame time passed in by the loop (ms). */
  frameMs?: number;
}

/** Notifications from a renderer back to the game controller. */
export interface RendererCallbacks {
  /** Auto quality is already on Low and still too slow. The host only tells the player (`notice.lowest`). */
  onTooSlow(): void;
  onContextLost(): void;
  onContextRestored(): void;
  /** Auto tier changed (for the Settings "Now: {tier}" line). */
  onTierChange(tier: QualityTier): void;
}

/** The game loop's view of the Three.js renderer; the loop never touches the library directly. */
export interface GameRenderer {
  readonly debugInfo: RendererDebugInfo;
  /**
   * `dt`: animation step in seconds (clamped to 0.25 s by the loop; 0 while paused).
   * `frameMs`: the real, unclamped time since the previous frame, for frame-rate measurement.
   */
  render(world: World, mode: RenderMode, alpha: number, dt: number, frameMs?: number): void;
  resetRun(world: World): void;
  onEvent(e: GameEvent, world: World): void;
  /** M3 feel cue (juice, §4.1b firebreak beats, D6/D7). Optional: renderers draw what they support. */
  cue?(c: FeelCue): void;
  /** M3 continuous feel levels for this frame (speed 0..1 drives speed lines). Not called with `?feel=0`. */
  feelLevels?(speed: number): void;
  setFlags(f: RenderFlags): void;
  setTouchLayout(touch: boolean): void;
  setQuality?(q: QualitySetting): void;
  /** M5 typed test diagnostics of the last drawn frame (debug hook only; plain data, on demand). */
  diagnostics(opts?: DiagnosticsOptions): RenderDiagnostics;
  /** Debug hook: snap the camera to its settled framing for `world` now (3D only). */
  snapCamera?(world: World): void;
  /** Debug-only GPU fence after a draw, for the render timer (3D only). */
  syncGpu?(): void;
  /** Debug hook: every drawn actor's perimeter contrast on the next drawn frame (3D only). */
  actorProbe?(): Promise<ActorProbeResult>;
  /** Debug hook: world points → CSS px and NDC depth through the live camera (3D only). */
  projectToScreen?(points: readonly (readonly [number, number, number])[]): ScreenPoint[];
  destroy(): void;
}

export interface RendererOptions {
  quality: QualitySetting;
  flags: RenderFlags;
  /** Auto may report `onTooSlow` once it is on Low and still too slow. */
  autoFallback: boolean;
  callbacks: RendererCallbacks;
  /** `?debug=1`: also load the 3D diagnostics producer (debug-only code players never fetch). */
  debug?: boolean;
  /** `?debug=1&asset=<id>`: place this content entry ahead of the fox and report it in the diagnostics (3D only). */
  asset?: DebugAsset;
  /** `?debug=1&swap=<id>:<fixture-id>[,…]` (dev and test builds): draw each fixture in its id's gameplay view (3D only). */
  swaps?: readonly ContentSwap[];
}

/** One `swap=` pair (pm-spec §4): content id `id` draws fixture entry `fixture` in its gameplay view. */
export interface ContentSwap {
  id: string;
  fixture: string;
}

/** `?asset=<id>[&count=n][&turn=deg]` (pm-spec 22, 22a; decision 29). */
export interface DebugAsset {
  id: string;
  /** Instances to place; undefined without `?count=` (two, in the fox's lane). */
  count?: number;
  /** Instance `i` is yawed `i × turn` degrees (a turntable in one frame for `asset-shots.mjs`); undefined = none. */
  turn?: number;
}
