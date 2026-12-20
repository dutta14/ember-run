import type { FeelCue } from '../game/feel';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';

/** What the game loop is showing: drives camera behaviour and whether animation advances. */
export type RenderMode = 'title' | 'play' | 'paused' | 'over';

export type RendererKind = '3d' | '2d';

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
  kind: RendererKind;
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
  /** Auto quality is on Low and still too slow: swap to 2D at the next run boundary. */
  onFallbackRequest(): void;
  onContextLost(): void;
  onContextRestored(): void;
  /** Auto tier changed (for the Settings "Now: {tier}" line). */
  onTierChange(tier: QualityTier): void;
}

/**
 * The game loop's view of a renderer. Both the Pixi 2D renderer and the Three.js 2.5D
 * renderer implement it; the loop never touches either library directly.
 */
export interface GameRenderer {
  readonly kind: RendererKind;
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
  destroy(): void;
}
