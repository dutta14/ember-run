import type { Species } from '../sim/model';
import type { RefugeKind } from '../sim/types';
import type { QualityTier, RenderMode } from './types';

/**
 * M5 typed test diagnostics (architecture §3): the only seam E2E specs and dev scripts use to read renderer state.
 * Types only, and never `three`: every field is plain data (numbers, booleans, string unions, small arrays and
 * records of those), so a snapshot survives `JSON.stringify` and names no uniform, material, shader or program.
 * The producer is `render/three/diagnostics.ts`.
 */

export type RenderDiagnostics = ThreeDiagnostics;

export interface DiagnosticsOptions {
  /** Opt-in O(instances) arrays (`detail`): shrub and prop positions, ground vertices per surface. */
  detail?: boolean;
  /** Opt-in content block (M9 decision 21): the loader's facts and `drawn`, what each content id draws this frame. */
  content?: boolean;
  /** Opt-in shelter block (M9.98): per rock refuge, its sheltered followers and how many are drawn inside the mouth. */
  shelter?: boolean;
  /** Opt-in leaver block (M9.99 criterion 66): every saved animal walking off, its phase and where it stands. */
  leavers?: boolean;
}

/** A saved animal's exit phase (M9.99): out of the refuge, the bank shake (or a still pause), the walk, the fade. */
export type LeaverPhase = 'climbOut' | 'shake' | 'pause' | 'walkOff' | 'fade';

/** One leaver this frame (M9.99 pm-spec criterion 66). */
export interface LeaverFact {
  id: number;
  species: Species;
  refuge: RefugeKind;
  phase: LeaverPhase;
  /** Seconds into `phase` (sim clock). */
  phaseAge: number;
  /** Root (drawn world). */
  x: number;
  y: number;
  z: number;
  /** Drawn ground height under the root. */
  ground: number;
  /** The sim column under the root (meander-adjusted) is water, or burnt ground. */
  inWater: boolean;
  onBurnt: boolean;
  /** No burnt ground within reach: walking off over dry ground instead (criterion 13). */
  fallback: boolean;
  soak: number;
  alpha: number;
}

/** One rock refuge's shelter this frame (M9.98 pm-spec criterion 67). */
export interface ShelterFact {
  id: number;
  /** Followers sheltered or banked there (sim). */
  sheltered: number;
  /** Of those, drawn inside the mouth: x in `[shelter.x0, shelter.x1)` and behind the face (z ≤ `FACE_Z`). */
  drawnInShelter: number;
}

export type ShadowMode = 'map' | 'blobs' | 'none';
export type LayerId = 'ground' | 'water' | 'shrubs' | 'tufts' | 'props' | 'treeBlobs';
/** Tree species (mirrors `render/three/treeKit` SPECIES; the producer checks they match). */
export type TreeSpecies = 'pine' | 'fir' | 'aspen';
export type ActorFamily = 'fox' | Species;

export interface LayerStat {
  /** In the scene graph. */
  attached: boolean;
  visible: boolean;
  /** Instances drawn (1 for a plain mesh). */
  count: number;
  castShadow: boolean;
}

export interface ActorLayers {
  /** Flat-lit body look. */
  lit: boolean;
  /** Screen-space contour (inverted hull). */
  contour: boolean;
  /** The pre-M4.5 cream halo (`?halo=1` only). */
  legacyHalo: boolean;
}

export interface ForestMeshStat {
  species: TreeSpecies;
  lod: 0 | 1 | 2;
  visible: boolean;
  count: number;
  /** Triangles per instance. */
  triangles: number;
  alphaToCoverage: boolean;
}

export interface ThreeDiagnostics {
  kind: '3d';
  tier: QualityTier;
  /** The last drawn mode. */
  mode: RenderMode;
  /** Smoothed fire nearness 0..1. */
  nearness: number;
  effects: {
    /** The composer runs (bloom/shimmer tiers). */
    post: boolean;
    /** `final`: the grade is the last on-screen pass. `lutSize`: LUT edge, -1 if the calm and fire LUTs differ. `blend`: calm→fire. */
    grade: { final: boolean; lut: boolean; lutSize: number; blend: number };
    /** `source` draws the vignette at `alpha`; `overlayAlpha` is the sky overlay's own vignette alpha (≈ 0 when the grade draws it, so no double vignette). */
    vignette: { source: 'grade' | 'overlay'; alpha: number; overlayAlpha: number };
    /** `on`: the pass runs; `composited`: the grade adds it; `source`: UV, y up. */
    godRays: { on: boolean; composited: boolean; weight: number; source: [number, number] };
    /** `mapSize` is 0 unless `mode` is `'map'`. */
    shadows: { mode: ShadowMode; mapSize: number };
    smokeFrozen: boolean;
  };
  layers: Record<LayerId, LayerStat>;
  forest: {
    meshes: ForestMeshStat[];
    alphaToCoverage: boolean;
    /** The wind-motion switches as applied. */
    motion: { flutter: boolean; gusts: boolean; swayZ: boolean };
  };
  sky: {
    horizonY: number;
    cloudOctaves: number;
    /** The time-driven cloud drift term, wrapped to 0..64 (0 under reduced motion). */
    cloudDrift: number;
    sun: { x: number; y: number; r: number; alpha: number };
  };
  /** Visible ridge count, and the haze weight of each drawn ridge. */
  ridges: { drawn: number; haze: number[] };
  /** The inset refuge (-1 = none) and its last anchored sky (null until the inset draws). */
  inset: { id: number; sky: { horizonY: number; sunAlpha: number } | null };
  actors: {
    layers: Record<ActorFamily, ActorLayers>;
    drawn: Record<ActorFamily, number>;
    /** Drawn followers, in draw order. */
    drawnKinds: Species[];
    /** `smoke`: the smoke-rim weight 0..1 as applied; `backlit`: the backlit-edge fade. */
    foxLook: { smoke: number; backlit: number };
  };
  /** Seconds since the Firebreak label triggered, on the render clock; null while it hasn't. */
  labels: { firebreakAgeS: number | null };
  /** Only with `{ detail: true }`. */
  detail?: {
    shrubX: number[];
    propZ: number[];
    /** Ground vertices per surface kind. */
    groundSurface: { grass: number; ash: number; burning: number };
  };
  /** M8 content pipeline: only with `?asset=<id>` (pm-spec §4), so a plain debug snapshot stays byte-identical. */
  content?: ContentFacts;
  /** Only with `{ shelter: true }`: every rock refuge with sheltered or banked followers this frame. */
  shelters?: ShelterFact[];
  /** Only with `{ leavers: true }`: every leaver drawn or waiting this frame. */
  leavers?: LeaverFact[];
}

/** The content loader and the `?asset=` placement, as plain data (pm-spec §4). */
export interface ContentFacts {
  /** Every critical entry id the boot preload finished. */
  preloaded: string[];
  /** The lazy glTF chunk has loaded. */
  gltfLoaded: boolean;
  errors: string[];
  /** The placed entry; null while loading, or when the id is unknown or failed. */
  placed: null | {
    id: string;
    kind: 'authored' | 'procedural';
    tier: QualityTier;
    triangles: number;
    bones: number;
    /** Each declared socket: found on the first instance and in the scene. */
    sockets: Record<string, boolean>;
    /** Mean drawn colour (0..255) of a box in the middle of the first instance; zeros until sampled (WebGL2 only). */
    rgb: [number, number, number];
    /** Play frames drawn with no instance after the first one showed (a tier swap must keep this 0). */
    missingFrames: number;
    /** `sampleBoneZ`: the bend of `fore_upper_r` (rad) on skinned quadrupeds, else null. */
    instances: { x: number; visible: boolean; sampleBoneZ: number | null }[];
  };
  /** With `diagnostics({ content: true })`: every preloaded id and the handle its gameplay view draws (pm-spec §4). */
  drawn?: Record<string, ContentDrawn>;
  /** With `diagnostics({ content: true })`: every placed rock refuge (M9.982 pm-spec 26). */
  rocks?: RockFact[];
  /**
   * With `diagnostics({ content: true })`: each formation's rock kit, the tier it's ready at, or null while it's missing,
   * not yet asked for, loading or failed (M9.982 decision 60). A rock still beyond the 3 m overhang takes a ready kit.
   */
  rockKits?: Record<'pile' | 'knoll', string | null>;
}

/** One placed rock refuge (M9.982 pm-spec 26): how it draws and where its mouth sockets landed. */
export interface RockFact {
  /** The refuge's id. */
  id: number;
  formation: 'pile' | 'knoll';
  /** `kit`: assembled from its formation's rock kit; `stand-in`: the code-built stand-in while the kit loads or failed. */
  look: 'kit' | 'stand-in';
  /** World x of `socket_mouth_l` and `socket_mouth_r`. */
  sockets: [number, number];
  /** A kit rock's tier and how its pieces' material binds its maps (M9.982 decision 46); absent for a stand-in. */
  kit?: RockKitFact;
}

/** What a kit rock's pieces draw with: the tier served and each map's size, colour space and the pieces' attributes. */
export interface RockKitFact {
  tier: string;
  /** Base colour map: width in px and colour space; null when the material has none. */
  map: { px: number; space: string } | null;
  normalMap: { px: number; space: string; scale: [number, number] } | null;
  /** Every piece's geometry carries uv (and tangent, when authored). */
  uv: boolean;
  tangent: boolean;
  /** Draw calls the rock's pieces take (one instanced mesh per part and mirror). */
  pieceDraws: number;
  /** The core the assembler chose (`core_low` or `core_tall`; M9.982 decision 64). */
  core: string | null;
  /** World y of the drawn rock's top (m), from its pieces' bounds. */
  top: number;
}

/** One gameplay view's content (pm-spec §4): the handle it draws and how many copies it drew on the last frame. */
export interface ContentDrawn {
  form: 'model' | 'batch' | 'kit';
  kind: 'authored' | 'procedural';
  tier: QualityTier;
  /** Copies the renderer reached on the last frame (under the scene, visible, with a visible mesh). */
  instances: number;
  /**
   * Play frames on which this view drew no copy after drawing one, while it wanted copies (pushed, placed or shown;
   * M9 decision 52). A tier swap moves the view to the new handle in one step, so a correct swap adds none.
   */
  missingFrames: number;
  /** Followers drawn from a skinned `model` handle only (M9 decision 30): each copy drawn this frame. */
  copies?: SkinnedCopy[];
}

/** One skinned follower copy (pm-spec criterion 35): where it drew, where its batch twin would, and its sampled leg. */
export interface SkinnedCopy {
  /** World x of the copy's drawn `body` bone, read from the scene graph. */
  x: number;
  /** World x of the same rest point under `FollowerMotion`'s matrix for the animal (the batch path's body matrix). */
  twinX: number;
  /** Rotation (rad) of `fore_upper_r` away from its rest pose; null when the rig has no such bone. */
  sampleBone: number | null;
}

/** The perimeter-contrast probe of every drawn actor on one frame (`render/three/look/probe.ts`, plain data). */
export interface ActorProbeResult {
  w: number;
  h: number;
  actors: { who: string; result: { p3: number; median: number; minRun: number; pass: boolean; n: number; worst: number; medDe: number } }[];
}
