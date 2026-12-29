import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * M9.97 ratchet (architecture §6): a top-level `const` outside `src/config/` and `src/biomes/` whose initializer holds a
 * number literal (outside any function or class body inside it) looks like a tunable. Each one is either an
 * implementation constant in `ALLOW` (with a one-line reason) or counted; the count is pinned and may only go down.
 * Keys are `file:NAME`, file relative to `src/`.
 */
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Tunable-looking constants not yet moved into config (decision 16). Lower it when one moves; never raise it. */
const PINNED = 20;

const hasNumber = (node: ts.Node): boolean => {
  if (ts.isNumericLiteral(node)) return true;
  if (ts.isFunctionLike(node) || ts.isClassLike(node)) return false;
  return ts.forEachChild(node, (c) => (hasNumber(c) ? true : undefined)) ?? false;
};

/** Every tunable-looking top-level const in `files` (keys relative to `src/`), as `file:NAME`. */
export function ratchetCandidates(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const st of sf.statements) {
      if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) continue;
      for (const d of st.declarationList.declarations) {
        if (d.initializer && hasNumber(d.initializer)) out.push(`${file}:${d.name.getText(sf)}`);
      }
    }
  }
  return out.sort();
}

const FILES = Object.fromEntries(
  Object.entries(SOURCES)
    .map(([k, v]) => [k.replace(/^\.\.\//, '').replace(/^\.\//, 'config/'), v] as const)
    .filter(([k]) => !k.startsWith('config/') && !k.startsWith('biomes/')),
);
const FOUND = ratchetCandidates(FILES);
const counted = (found: readonly string[]): string[] => found.filter((k) => !(k in ALLOW));
const unexpected = (found: readonly string[]): string[] => counted(found).filter((k) => !COUNTED.includes(k));

describe('M9.97 ratchet guard', () => {
  it('scans src/ outside config/ and biomes/', () => {
    const files = Object.keys(FILES);
    expect(files).toContain('render/three/fire.ts');
    expect(files).toContain('ui/Hud.tsx');
    expect(files.some((f) => f.startsWith('config/') || f.startsWith('biomes/') || f.endsWith('.test.ts'))).toBe(false);
  });

  it(`counts at most ${PINNED} tunable-looking constants outside config`, () => {
    expect(unexpected(FOUND)).toEqual([]);
    expect(counted(FOUND).length).toBeLessThanOrEqual(PINNED);
    expect(COUNTED.length).toBeLessThanOrEqual(PINNED);
  });

  it('gives every allowlisted constant a reason, and lists only constants that exist', () => {
    for (const [key, why] of Object.entries(ALLOW)) expect(why.trim(), key).not.toBe('');
    expect(Object.keys(ALLOW).filter((k) => !FOUND.includes(k))).toEqual([]);
    expect(COUNTED.filter((k) => !FOUND.includes(k) || k in ALLOW)).toEqual([]);
  });

  it('flags a deliberately added table, nested literals included, and skips function bodies and non-const', () => {
    const found = ratchetCandidates({
      'render/three/added.ts': [
        'export const NEW_GLOW = { radius: 0.4, tint: [1, 2] };',
        'const NAME = "fox";',
        'let counter = 3;',
        'export const make = (): number => 3;',
        'function f(): number { const inner = 2; return inner; }',
        'const SIZED = new Array(16);',
      ].join('\n'),
    });
    expect(found).toEqual(['render/three/added.ts:NEW_GLOW', 'render/three/added.ts:SIZED']);
    expect(counted([...FOUND, ...found]).length).toBeGreaterThan(PINNED);
    expect(unexpected([...FOUND, ...found])).toEqual(found);
  });
});

/** Implementation constants (architecture §3): fixed by maths or machinery, so they stay beside their code. */
/**
 * The counted ones: genuine tunables still inline beside their code. Each is a follow-up move; drop it here (and lower
 * `PINNED`) when it moves. Nothing new may join this list.
 */
const COUNTED: readonly string[] = [
  'audio/soundBank.ts:SOUNDS', // sound recipes: levels and priorities inline in build closures
  'game/hints.ts:REFUGE_HINTS', // rock hint `within: 45`
  'render/three/actors/parts.ts:ACTOR_C', // inline hex (streak) beside palette reads
  'render/three/actorsFx.ts:C', // inline hexes (splash, drop)
  'render/three/backdrop.ts:ROWS', // backdrop pine rows (z, spacing, heights)
  'render/three/flora/aspen.ts:FORKS0', // aspen fork layout
  'render/three/flora/aspen.ts:FORKS1', // aspen fork layout
  'render/three/refugeKinds/rockOutcrop.ts:C_LICHEN', // lichen hexes
  'render/three/refugeKinds/rockOutcrop.ts:C_TUFT', // tuft hexes
  'render/three/species/deer.ts:C', // deer coat hexes
  'render/three/species/fox.ts:C', // fox coat hexes
  'render/three/species/motion.ts:FOLLOWER_MOTION', // hop, lanes, top, look length
  'render/three/species/motion.ts:FOX_LOOK', // fox look length, senseW
  'render/three/species/motion.ts:owlet', // owlet hop, lanes, look row
  'render/three/species/owlMotion.ts:RIDE_SEATS', // owlet riding seats
  'render/three/species/owlMotion.ts:RIDE_STEADY', // owlet riding steadiness
  'render/three/species/owlet.ts:C', // owlet plumage hexes
  'render/three/species/rabbit.ts:C', // rabbit coat hexes
  'render/three/terrain/ground.ts:C_ASH_WARM', // warm-ash hex
  'sim/species.ts:SPECIES', // per-species score weight, wading, trample, scare multipliers inline
];

const ALLOW: Readonly<Record<string, string>> = {
  'agents/contract.ts:CONTRACT_VERSION': 'protocol version',
  'agents/ember/env.ts:EMBER_MAX_STEPS': 'agent episode cap (bots, not players)',
  'agents/ember/policies.ts:DASH_NEAR': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:DASH_SPARE': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:DROP_AGAIN': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:DROP_AT': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:JUMP_HOLD': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:LEAP': 'bot policy (agents, not players)',
  'agents/ember/policies.ts:RANDOM_SALT': 'PRNG salt',
  'agents/ember/policies.ts:SHELTER': 'bot policy (agents, not players)',
  'agents/forager/env.ts:FORAGER_MAX_STEPS': 'agent episode cap (bots, not players)',
  'agents/forager/policies.ts:DASH_NEAR': 'bot policy (agents, not players)',
  'agents/forager/policies.ts:DROP': 'bot policy (agents, not players)',
  'agents/forager/policies.ts:LOOK': 'bot policy (agents, not players)',
  'agents/forager/policies.ts:RANDOM_SALT': 'PRNG salt',
  'agents/forager/policies.ts:STOP_SLACK': 'bot policy (agents, not players)',
  'agents/observation.ts:OBS_WINDOW': 'agent observation window (bots, not players)',
  'agents/protocol.ts:PROTOCOL_VERSION': 'protocol version',
  'agents/runner.ts:MAX_BATCH': 'input bound',
  'agents/runner.ts:MAX_SEED': 'u32 bound',
  'audio/AudioEngine.ts:BED_CALM': 'offline self-check fixture',
  'audio/AudioEngine.ts:BED_FIRE': 'offline self-check fixture',
  'audio/AudioEngine.ts:OFFLINE_SETTLE_S': 'offline self-check render length',
  'audio/music.ts:DMAJ9_FALLBACK': 'defensive fallback chord, unreachable with valid config',
  'audio/scene.ts:WIND_SWELL_DIR': 'signs (+1/−1), not amounts',
  'audio/soundBank.ts:D': 'equal-temperament note frequencies (physics)',
  'audio/synth.ts:CRACKLE_S': 'noise buffer length',
  'audio/synth.ts:NOISE_S': 'noise buffer length',
  'audio/synth.ts:NOISE_SEED': 'PRNG seed',
  'content/contract.ts:BUDGETS': 'asset triangle/texture budgets (asset contract)',
  'content/contract.ts:CONTRACT_VERSION': 'asset contract version',
  'content/contract.ts:QUADRUPED_MIN_TAIL': 'asset contract rule',
  'content/contract.ts:REST_EPS': 'numeric tolerance',
  'content/contract.ts:SPACE': 'asset contract tolerances',
  'content/contract.ts:TEX': 'texture budget sizes (asset contract)',
  'content/contract.ts:TEX_SMALL': 'texture budget sizes (asset contract)',
  'game/feedback.ts:PRIORITY': 'ordering, not amounts',
  'game/frameBudget/budgetProbe.ts:REFRESH_MS': 'instrumentation refresh',
  'game/frameBudget/frameBudget.ts:FRAME_SLACK_MS': 'instrumentation tolerance',
  'game/frameBudget/frameBudget.ts:WINDOW_FRAMES': 'instrumentation window',
  'game/frameBudget/targets.ts:FRAME_TARGET_MS': '60 Hz frame time',
  'game/frameBudget/targets.ts:HEADROOM': 'instrumentation headroom',
  'game/frameBudget/targets.ts:MEASURED': 'recorded measurements, not choices',
  'game/haptics.ts:PRIO': 'ordering, not amounts',
  'game/renderTiming.ts:TIMING_SECONDS': 'URL option bounds',
  'game/settings.ts:DEFAULT_SETTINGS': 'defaults read from config (0/100 are bounds)',
  'game/urlOptions.ts:COUNT_MAX': 'URL option bound',
  'game/urlOptions.ts:COUNT_MIN': 'URL option bound',
  'games/forager/autopilot.ts:DASH_NEAR': 'forager is sealed (decision): imports kernel only',
  'games/forager/autopilot.ts:DITCH_DROP': 'forager is sealed (decision): imports kernel only',
  'games/forager/tuning.ts:BASKET': 'forager\'s own tuning home (sealed game, decision)',
  'games/forager/tuning.ts:CAMP': 'forager\'s own tuning home (sealed game, decision)',
  'games/forager/tuning.ts:FORAGER_BODY': 'forager\'s own tuning home (sealed game, decision)',
  'games/forager/tuning.ts:GROUND': 'forager\'s own tuning home (sealed game, decision)',
  'games/forager/tuning.ts:NIGHT': 'forager\'s own tuning home (sealed game, decision)',
  'games/forager/world.ts:BUSH_SALT': 'PRNG salt',
  'games/forager/world.ts:GENERATE_AHEAD': 'forager is sealed (decision): generation horizon',
  'games/forager/world.ts:GROUND_SALT': 'PRNG salt',
  'games/forager/world.ts:START_X': 'forager is sealed (decision): spawn point',
  'iconPaths.ts:ICON_GRID': 'icon drawing grid (SVG geometry)',
  'render/pixi/actors/drifts.ts:MAX_DRIFT_GLOWS': 'sprite pool size',
  'render/pixi/actors/foxTail.ts:TAIL_N': 'tail chain segment count (geometry resolution)',
  'render/pixi/actors/foxTrail.ts:TRAIL_N': 'trail history length (buffer size)',
  'render/pixi/actors/fx.ts:MAX_FX': 'sprite pool size',
  'render/pixi/actors/refugeMarkers.ts:MAX_BADGES': 'sprite pool size',
  'render/pixi/fire/glows.ts:GLOW_SLOTS': 'sprite pool size',
  'render/pixi/parallax.ts:TILE': 'texture tile size in px',
  'render/pixi/smokeVeil.ts:BANDS': 'gradient band count (mesh resolution)',
  'render/pixi/speciesDraw.ts:DEER_LEGS': 'leg phase layout (Math.PI offsets)',
  'render/shared/framing.ts:scratchWin': 'scratch object reused per call, not a value',
  'render/shared/palette.ts:LUT_SIZE': 'lookup-table resolution (buffer size)',
  'render/shared/tierManager.ts:HITCH_MS': 'tier-manager machinery: a frame longer than this is a hitch, not a look',
  'render/shared/view3d.ts:DEG': 'unit conversion',
  'render/three/actors/parts.ts:MAX_RABBITS': 'pool size',
  'render/three/actorsFx.ts:MAX_FX': 'pool size',
  'render/three/backdrop.ts:FG_CAP': 'pool size',
  'render/three/backdrop.ts:UP': 'unit axis vector',
  'render/three/backdropRows.ts:BASE': 'enum value',
  'render/three/backdropRows.ts:CLEAR': 'enum value',
  'render/three/backdropRows.ts:EDGE': 'enum value',
  'render/three/backdropRows.ts:LOOK': 'lookup-table size',
  'render/three/backdropRows.ts:NONE': 'enum value',
  'render/three/backdropRows.ts:clr': 'scratch tuple reused per call',
  'render/three/backdropRows.ts:clr2': 'scratch tuple reused per call',
  'render/three/batch.ts:CARD_MODE_STRIDE': 'shader attribute packing stride',
  'render/three/batch.ts:CARD_SEED_RANGE': 'shader attribute packing range',
  'render/three/batch.ts:FLAME_CARD_MODE': 'shader mode enum',
  'render/three/batch.ts:FRAG_BODY': 'GLSL source',
  'render/three/batch.ts:ITEM_SIZES': 'vertex attribute item sizes',
  'render/three/content/bindQuadruped.ts:DEG': 'unit conversion',
  'render/three/content/bindQuadruped.ts:G': 'scratch object reused per frame',
  'render/three/content/bindQuadruped.ts:LEG': 'scratch object reused per frame',
  'render/three/content/bindQuadruped.ts:PAW': 'scratch object reused per frame',
  'render/three/content/debugPlace.ts:AHEAD': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:DEFAULT_HEIGHT': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:DEG': 'unit conversion',
  'render/three/content/debugPlace.ts:LANE_BACK': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:PREVIEW_V': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:RGB_CAP': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:RGB_EVERY': 'debug placement tool, not in the game',
  'render/three/content/debugPlace.ts:STEP': 'debug placement tool, not in the game',
  'render/three/content/generators/fox.ts:FOX_SOCKETS': 'rig sockets: asset contract geometry',
  'render/three/content/poseQuadruped.ts:BOUND': 'gait leg phase pattern (Math.PI offsets)',
  'render/three/content/poseQuadruped.ts:TROT': 'gait leg phase pattern (Math.PI offsets)',
  'render/three/debugInfo.ts:PX1': 'readback scratch buffer',
  'render/three/fire.ts:K_BACK': 'enum value',
  'render/three/fire.ts:K_WILD': 'enum value',
  'render/three/flame.ts:FLAME2_RAMP_GLSL': 'GLSL built from config ramp',
  'render/three/flame.ts:FLAME_BLUE_GLSL': 'GLSL built from config',
  'render/three/flameFront.ts:LAYERS': 'fuel layer count (array size)',
  'render/three/flora/aspen.ts:ASPEN_SURVIVOR': 'card id offset marking survivor clusters (an id scheme)',
  'render/three/flora/aspen.ts:C': 'derived from config',
  'render/three/flora/aspen.ts:DEG': 'unit conversion',
  'render/three/flora/builder.ts:CARD_CROWN': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_LEAF': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_NEEDLE': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_SOLID': 'shader card-kind enum',
  'render/three/flora/builder.ts:SOLID': 'card mask channel layout',
  'render/three/flora/conifer.ts:DEG': 'unit conversion',
  'render/three/forest.ts:CAP': 'instance pool sizes',
  'render/three/forest.ts:CONTACT_CAP': 'derived from config',
  'render/three/grade.ts:GRADE_FRAG': 'GLSL source',
  'render/three/inset.ts:DEG': 'unit conversion',
  'render/three/juice.ts:CAP': 'particle pool size',
  'render/three/juice.ts:GLOW': 'particle kind enum',
  'render/three/juice.ts:PUFF': 'particle kind enum',
  'render/three/juice.ts:RING': 'particle kind enum',
  'render/three/lighting.ts:HEMI_CAL': 'physical light calibration (π)',
  'render/three/lighting.ts:MAX_LIGHTS': 'light pool size (shader recompiles if it changes)',
  'render/three/look/materials.ts:CONTOUR_FRAG': 'GLSL source',
  'render/three/look/materials.ts:LIT_BODY': 'GLSL source',
  'render/three/look/materials.ts:LOOK_VIEW': 'uniform seeded with a placeholder viewport, overwritten on resize',
  'render/three/look/perimeter.ts:DIRS': 'neighbour offsets (maths)',
  'render/three/look/sense.ts:LUT': 'sRGB→linear lookup table',
  'render/three/overlay.ts:POOL': 'pool size',
  'render/three/post.ts:RAYS_FRAG': 'GLSL source',
  'render/three/post.ts:ShimmerShader': 'shader definition',
  'render/three/propKinds.ts:PROP_BOULDER': 'enum value',
  'render/three/propKinds.ts:PROP_BOULDER_B': 'enum value',
  'render/three/propKinds.ts:PROP_BOULDER_C': 'enum value',
  'render/three/propKinds.ts:PROP_LOG': 'enum value',
  'render/three/propKinds.ts:PROP_STUMP': 'enum value',
  'render/three/propPack.ts:BOX': 'asset bounding boxes (asset contract)',
  'render/three/props.ts:WHITE': 'neutral white, a multiply identity',
  'render/three/refuge.ts:NEVER': 'sentinel time',
  'render/three/refugeKinds/rockOutcrop.ts:SEG': 'mesh resolution',
  'render/three/ridges.ts:COLS': 'mesh resolution',
  'render/three/ridges.ts:FRAG': 'GLSL source',
  'render/three/ridges.ts:ROWS': 'mesh resolution',
  'render/three/ridges.ts:SAW_CAP': 'pool size',
  'render/three/rig.ts:DEG': 'unit conversion',
  'render/three/shadows.ts:TREE_BLOB_CAP': 'pool sizes per tier',
  'render/three/sky.ts:SKY_FRAG': 'GLSL source',
  'render/three/smoke.ts:COLUMN_RISE_N': 'derived from config',
  'render/three/species/deer.ts:HIPS': 'rig hip layout derived from config frame',
  'render/three/species/deer.ts:HOCK': 'rig joint angle (anatomy, not a look)',
  'render/three/species/deerFrame.ts:DEER_STRIDE': 'derived from config frame',
  'render/three/species/deerFrame.ts:HEAD': 'derived from config frame',
  'render/three/species/deerFrame.ts:NECK_UP': 'rig joint angle (anatomy, not a look)',
  'render/three/species/fox.ts:BONES': 'skeleton hierarchy derived from config',
  'render/three/species/foxSkeleton.ts:FOX_BONE': 'bone indices',
  'render/three/species/foxSkeleton.ts:FOX_LEGS': 'derived from config skeleton',
  'render/three/species/foxSkeleton.ts:FOX_LIMB': 'derived from config skeleton (+ bone overlap)',
  'render/three/species/foxSkeleton.ts:FOX_REACH': 'derived from config skeleton',
  'render/three/species/foxSkeleton.ts:FOX_TAIL_N': 'bone count (skeleton topology)',
  'render/three/species/kit.ts:DEG': 'unit conversion',
  'render/three/terrain/ground.ts:ASH_WARM_R': 'derived from config',
  'render/three/terrain/ground.ts:C_BANK_DRY': 'Color built from palette',
  'render/three/terrain/ground.ts:C_HZ_CALM': 'Color built from palette',
  'render/three/terrain/ground.ts:DRY': 'sentinel distance',
  'render/three/terrain/ground.ts:GROUND_DETAIL_COLOR': 'GLSL source',
  'render/three/terrain/ground.ts:GROUND_DETAIL_EMISSIVE': 'GLSL source',
  'render/three/terrain/ground.ts:ROWS_Z': 'terrain mesh row spacing (mesh resolution)',
  'render/three/terrain/ground.ts:SURF_ASH': 'surface enum',
  'render/three/terrain/ground.ts:SURF_BANK': 'surface enum',
  'render/three/terrain/ground.ts:SURF_BURN': 'surface enum',
  'render/three/terrain/ground.ts:SURF_GRASS': 'surface enum',
  'render/three/terrain/shared.ts:C_TRAMPLE': 'Color built from palette',
  'render/three/terrain/shared.ts:GRID_COLS': 'grid resolution',
  'render/three/terrain/shared.ts:TRAMPLE_TILT': 'flattened-grass angle (geometry)',
  'render/three/terrain/water.ts:WATER_ACROSS': 'mesh resolution',
  'render/three/terrain/water.ts:WATER_CAP': 'pool size',
  'render/three/terrain/water.ts:WATER_FRAG': 'GLSL source',
  'render/three/terrain/water.ts:WATER_ROWS': 'mesh resolution',
  'render/three/treeCards.ts:A': 'derived from config',
  'render/three/treeCards.ts:CARD_GLSL': 'GLSL source',
  'render/three/treeCards.ts:JA': 'derived from config',
  'render/three/treeKit.ts:SEED': 'generator seeds',
  'render/three/treeKit.ts:TRI_BUDGET': 'triangle budgets per LOD (machinery)',
  'render/three/treeMaterial.ts:CARD_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:DEPTH_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:FRAG_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:NORMAL_BEGIN': 'GLSL source',
  'render/three/treeMaterial.ts:RIM_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:VERT_BODY': 'GLSL source',
  'render/three/trees.ts:TAU': 'maths constant (2π)',
  'sim/fire.ts:CELL_BURNING': 'enum value',
  'sim/fire.ts:CELL_BURNT': 'enum value',
  'sim/fire.ts:CELL_UNBURNED': 'enum value',
  'sim/fire.ts:KIND_BACKBURN': 'enum value',
  'sim/fire.ts:KIND_WILD': 'enum value',
  'sim/followers.ts:BACK_CAPACITY': 'derived from SPECIES',
  'sim/fox.ts:UNLADEN': 'identity multipliers (1×)',
  'sim/refugeKinds.ts:REFUGE_RULES': 'kind behaviour wiring config to code; literals are 0 / structural',
  'sim/refugeRegistry.ts:RUNTIME_ID_BASE': 'id namespace offset',
  'sim/refugeTerrain.ts:REFUGE_TERRAIN': 'kind terrain wiring config to code; literals are structural',
  'sim/rng.ts:RNG_STREAMS': 'PRNG stream salts (GOLDEN depends on them)',
  'sim/species.ts:NO_LOAD': 'zero load (identity)',
  'sim/weather.ts:NEUTRAL_EFFECT': 'identity effect',
  'ui/Announcer.tsx:RESET_MS': 'screen-reader re-announce gap (assistive-tech mechanics)',
  'ui/ScrollCue.tsx:SCROLL_CUE_END_PX': 'scroll-end tolerance',
  'ui/Settings.tsx:VOL_PAGE': 'slider keyboard step (ARIA convention)',
  'ui/Settings.tsx:VOL_STEP': 'slider keyboard step (ARIA convention)',
  'ui/TitleScreen.tsx:MOTES': 'decorative mote layout generator (index maths)',
};
