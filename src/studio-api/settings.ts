/**
 * The stage's own numbers (S1 architecture §3): how the studio frames, lights and drives one animal. Studio-only, never
 * in the game's bundle, so they live here rather than in `src/config/` (S1 decision 10).
 */
export const STUDIO_STAGE = {
  /** Stream columns either side of the animal in the water states (the game's stream refuges are a few columns wide). */
  streamHalf: 3,
  /** Refuge id of the stage's one stream. */
  refugeId: 1,
  /** Jump: time held on the ground after touchdown, so the landing squash plays out (s). */
  landHold: 0.45,
  /** Huddle: length of the settled loop (s), and how long before t = 0 the animal hopped in, so the loop starts settled. */
  huddleLoop: 2.4,
  /** Walk: the follower's speed (m/s), below the deer's walk-to-trot switch (M9.985 decision 12). */
  walkSpeed: 1.5,
  huddleSettled: 4,
  /** Cheer: time after the game's own length, so the last frame shows the animal at rest (s). */
  tail: 0.4,
  /** Fear: how long the game's scatter takes to shrink an animal to nothing (s), the literal in `FollowerStates.scatter`. */
  scatterFade: 0.5,
  /** Camera: vertical field of view (°), distance as a multiple of the animal's height, near and far planes (m). */
  fov: 30,
  distK: 4.2,
  /** Narrower than this aspect (a compare pane), the camera backs off so the animal's length still fits. */
  fitAspect: 1.2,
  /** The narrowest aspect the fit allows for (a pane squeezed to a sliver). */
  minAspect: 0.1,
  near: 0.05,
  far: 200,
  /** Default orbit (°) and the pitch limits (°). */
  yaw: -30,
  pitch: 10,
  pitchMin: -5,
  pitchMax: 80,
  /** Zoom limits as a multiple of the default distance. */
  zoomMin: 0.35,
  zoomMax: 3,
  /** The ground the animal stands on: disc radius (m) and colours (the viewport token's neutral, a stream). */
  groundR: 14,
  ground: 0x4a463f,
  bed: 0x2d2a26,
  water: 0x3b5866,
  waterAlpha: 0.72,
  clear: 0x3a3a3a,
  /** Rain: the game's smoke veil, wind and soak as the nearest inputs it has to wet weather (decision 6, S1 decision 12). */
  rainSmoke: 0.55,
  rainWind: 1.6,
  rainSoak: 2,
  /** Night: the calm light scaled down and cooled (approximate until the game has a night). */
  nightHemi: 0.28,
  nightSun: 0.12,
  nightExposure: 0.75,
  nightTint: 0x6f86b8,
  /** Fog density added per unit of smoke veil (the game thickens its fog with smoke the same way). */
  smokeFogK: 0.012,
  /** Draw order of the stream surface (after the animal, which the waterline clips). */
  waterOrder: 40,
  /** Segments of the ground disc. */
  groundSegs: 48,
  /** Smallest framed height (m), so a hidden or folded animal still frames. */
  minFrameH: 0.2,
  /** Swoop: share of the parent owl's spread-wing span framed as if it were height (the pane is wider than tall). */
  swoopSpanK: 0.5,
  /** The follower's id on the stage (any id the game could give it). */
  followerId: 7,
  /** Slack when counting sim steps up to a time, so float error never drops the last step. */
  stepSlack: 1e-6,
} as const;
