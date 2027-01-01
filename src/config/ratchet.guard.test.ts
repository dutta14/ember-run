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

/** Tunable-looking constants not yet moved into config (decision 16; 0 since the completion pass, decision 18). Never raise it. */
const PINNED = 0;

/** Literals that are indexing or a reciprocal's `1`, not values: `ROW[2]`, `1 / X.divisor` (decision 22). */
const isStructural = (n: ts.NumericLiteral): boolean =>
  (ts.isElementAccessExpression(n.parent) && n.parent.argumentExpression === n) ||
  (n.text === '1' && ts.isBinaryExpression(n.parent) && n.parent.left === n && n.parent.operatorToken.kind === ts.SyntaxKind.SlashToken);

const hasNumber = (node: ts.Node): boolean => {
  if (ts.isNumericLiteral(node)) return !isStructural(node);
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
        'const INDEXED = { a: ROWS[2], b: 1 / X.d };',
      ].join('\n'),
    });
    expect(found).toEqual(['render/three/added.ts:NEW_GLOW', 'render/three/added.ts:SIZED']);
    expect(counted([...FOUND, ...found]).length).toBeGreaterThan(PINNED);
    expect(unexpected([...FOUND, ...found])).toEqual(found);
  });
});

/** Implementation constants (architecture §3): fixed by maths or machinery, so they stay beside their code. */
/**
 * The counted ones: genuine tunables still inline beside their code. Empty since the completion pass moved the last 20
 * (decision 18); nothing may join it.
 */
const COUNTED: readonly string[] = [];

const ALLOW: Readonly<Record<string, string>> = {
  'agents/contract.ts:CONTRACT_VERSION': 'protocol version',
  'agents/ember/difficulty/definitions.ts:DIFFICULTY': 'measurement definitions, not game tuning (M13 decision 5)',
  'agents/ember/difficulty/definitions.ts:END_HEAT_TARGETS': 'provisional difficulty targets, parity-tested against systems.md §3.11 (M13 decisions 26, 46)',
  'agents/ember/difficulty/definitions.ts:STAGE_TARGETS': 'provisional difficulty targets, parity-tested against systems.md §3.11 (M13 decision 26)',
  'agents/ember/difficulty/definitions.ts:VARIETY_TARGETS': 'provisional difficulty targets, parity-tested against systems.md §3.11 (M13 decision 26)',
  'agents/ember/env.ts:EMBER_MAX_STEPS': 'agent episode cap (bots, not players)',
  'agents/ember/personas.ts:AUTOPILOT_PARAMS': 'bot policy (agents, not players)',
  'agents/ember/personas.ts:PERSONAS': 'bot policy (agents, not players)',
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
  'content/contract.ts:CONTRACTS': 'asset contract versions a build accepts',
  'content/contract.ts:KIT': 'asset contract tolerances (refuge kits, contract 2)',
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
  'render/shared/framing.ts:scratchWin': 'scratch object reused per call, not a value',
  'render/shared/rockShelter.ts:LEDGES': 'the crack has two side ledges, one per jamb (structure)',
  'render/shared/rockShelter.ts:PREF': 'row indices in each species\' order of preference (structure, design-spec §4.2)',
  'render/shared/rockShelter.ts:RUN_SCAN': 'scan bound for a run of low columns (0.3^16 is never reached), not a look',
  'render/shared/rockShelter.ts:cap': 'scratch per-row capacities reused per call, not a value',
  'render/shared/rockShelter.ts:count': 'scratch per-row counts reused per call, not a value',
  'render/shared/rockShelter.ts:fitSpan': 'scratch span returned by openingFit, reused per call, not a value',
  'render/shared/rockShelter.ts:rowSpan': 'scratch span returned by fitRow, reused per call, not a value',
  'render/shared/rockShelter.ts:tap': 'scratch taper reused per call, not a value',
  'render/shared/tierManager.ts:HITCH_MS': 'tier-manager machinery: a frame longer than this is a hitch, not a look',
  'render/shared/view3d.ts:DEG': 'unit conversion',
  'render/three/actors/leavers.ts:at': 'scratch length (a route point: x, z, yaw)',
  'render/three/actors/parts.ts:MAX_RABBITS': 'pool size',
  'render/three/actors/rockCrawl.ts:HALF_PI': 'unit conversion (a quarter turn)',
  'render/three/actors/view.fixture.ts:HALF': 'test-only fixture: the flat world\'s stream half-width (M9.99), never in the bundle',
  'render/three/actors/view.fixture.ts:REFUGE': 'test-only fixture: a refuge id (M9.99), never in the bundle',
  'render/three/actorsFx.ts:MAX_FX': 'pool size',
  'render/three/backdrop.ts:FG_CAP': 'pool size',
  'render/three/backdrop.ts:ROWS': 'live row readers (getters over config); the literals are row indices',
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
  'render/three/content/generators/kitRock.ts:up': 'axis vector, not an amount',
  'render/three/content/generators/procedural/deer/body.ts:DEER_THIGH': 'procedural model data: hind thigh loft rings (M9.985 decision 29)',
  'render/three/content/generators/procedural/deer/body.ts:SPINE': 'procedural model data: torso loft rings (M9.985)',
  'render/three/content/generators/procedural/rabbit/body.ts:RABBIT_HAUNCH': 'procedural model data: haunch loft rings (M9.985 decision 29)',
  'render/three/content/generators/procedural/rabbit/body.ts:RABBIT_EARS': 'procedural model data: ear bone heads (M9.985)',
  'render/three/content/generators/procedural/rabbit/body.ts:RABBIT_LEGS': 'procedural model data: leg joints and lengths (M9.985)',
  'render/three/content/generators/procedural/rabbit/body.ts:SPINE': 'procedural model data: torso loft rings (M9.985)',
  'render/three/content/legSolver.ts:AT': 'scratch object reused per frame',
  'render/three/content/legSolver.ts:HIP': 'scratch object reused per frame',
  'render/three/content/legSolver.ts:IK': 'scratch object reused per frame',
  'render/three/content/legSolver.ts:OUT': 'scratch object reused per frame',
  'render/three/content/legSolver.ts:PAW': 'scratch object reused per frame',
  'render/three/content/rigidSkin.ts:SLOTS': 'skinning attribute item size (vec4)',
  'render/three/content/poseQuadruped.ts:BOUND': 'gait leg phase pattern (Math.PI offsets)',
  'render/three/content/poseQuadruped.ts:TROT': 'gait leg phase pattern (Math.PI offsets)',
  'render/three/debugInfo.ts:PX1': 'readback scratch buffer',
  'render/three/fire.ts:K_BACK': 'enum value',
  'render/three/fire.ts:K_WILD': 'enum value',
  'render/three/flameFront.ts:LAYERS': 'fuel layer count (array size)',
  'render/three/flora/aspen.ts:ASPEN_SURVIVOR': 'card id offset marking survivor clusters (an id scheme)',
  'render/three/flora/aspen.ts:DEG': 'unit conversion',
  'render/three/flora/builder.ts:CARD_CROWN': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_LEAF': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_NEEDLE': 'shader card-kind enum',
  'render/three/flora/builder.ts:CARD_SOLID': 'shader card-kind enum',
  'render/three/flora/builder.ts:SOLID': 'card mask channel layout',
  'render/three/flora/conifer.ts:DEG': 'unit conversion',
  'render/three/forest.ts:CAP': 'instance pool sizes',
  'render/three/grade.ts:GRADE_FRAG': 'GLSL source',
  'render/three/inset.ts:DEG': 'unit conversion',
  'render/three/juice.ts:CAP': 'particle pool size',
  'render/three/juice.ts:GLOW': 'particle kind enum',
  'render/three/juice.ts:PUFF': 'particle kind enum',
  'render/three/juice.ts:RING': 'particle kind enum',
  'render/three/lighting.ts:HEMI_CAL': 'physical light calibration (π)',
  'render/three/lighting.ts:MAX_LIGHTS': 'light pool size (shader recompiles if it changes)',
  'render/three/look/materials.ts:LOOK_VIEW': 'uniform seeded with a placeholder viewport, overwritten on resize',
  'render/three/look/perimeter.ts:DIRS': 'neighbour offsets (maths)',
  'render/three/look/sense.ts:LUT': 'sRGB→linear lookup table',
  'render/three/overlay.ts:POOL': 'pool size',
  'render/three/propKinds.ts:PROP_BOULDER': 'enum value',
  'render/three/propKinds.ts:PROP_BOULDER_B': 'enum value',
  'render/three/propKinds.ts:PROP_BOULDER_C': 'enum value',
  'render/three/propKinds.ts:PROP_LOG': 'enum value',
  'render/three/propKinds.ts:PROP_STUMP': 'enum value',
  'render/three/propPack.ts:BOX': 'asset bounding boxes (asset contract)',
  'render/three/props.ts:WHITE': 'neutral white, a multiply identity',
  'render/three/refuge.ts:NEVER': 'sentinel time',
  'render/three/refugeKinds/rockStandIn.ts:FACES': 'a box\'s faces: axis, sign and corner picks (structure)',
  'render/three/refugeKinds/rockDressing.ts:tapered': 'scratch taper reused per call, not a value',
  'render/three/ridges.ts:COLS': 'mesh resolution',
  'render/three/ridges.ts:ROWS': 'mesh resolution',
  'render/three/ridges.ts:SAW_CAP': 'pool size',
  'render/three/rig.ts:DEG': 'unit conversion',
  'render/three/shadows.ts:TREE_BLOB_CAP': 'pool sizes per tier',
  'render/three/species/deerFrame.ts:NECK_UP': 'rig joint angle (anatomy, not a look)',
  'render/three/species/foxSkeleton.ts:FOX_BONE': 'bone indices',
  'render/three/species/foxSkeleton.ts:FOX_LEGS': 'derived from config skeleton',
  'render/three/species/foxSkeleton.ts:FOX_LIMB': 'derived from config skeleton (+ bone overlap)',
  'render/three/species/foxSkeleton.ts:FOX_TAIL_N': 'bone count (skeleton topology)',
  'render/three/species/kit.ts:DEG': 'unit conversion',
  'render/three/terrain/ground.ts:DRY': 'sentinel distance',
  'render/three/terrain/ground.ts:SURF_ASH': 'surface enum',
  'render/three/terrain/ground.ts:SURF_BANK': 'surface enum',
  'render/three/terrain/ground.ts:SURF_BURN': 'surface enum',
  'render/three/terrain/ground.ts:SURF_GRASS': 'surface enum',
  'render/three/terrain/shared.ts:GRID_COLS': 'grid resolution',
  'render/three/terrain/shared.ts:TRAMPLE_TILT': 'flattened-grass angle (geometry)',
  'render/three/terrain/water.ts:WATER_ACROSS': 'mesh resolution',
  'render/three/terrain/water.ts:WATER_CAP': 'pool size',
  'render/three/terrain/water.ts:WATER_ROWS': 'mesh resolution',
  'render/three/treeKit.ts:SEED': 'generator seeds',
  'render/three/treeKit.ts:TRI_BUDGET': 'triangle budgets per LOD (machinery)',
  'render/three/treeMaterial.ts:CARD_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:DEPTH_BODY': 'GLSL source',
  'render/three/treeMaterial.ts:NORMAL_BEGIN': 'GLSL source',
  'render/three/trees.ts:TAU': 'maths constant (2π)',
  'sim/fire.ts:CELL_BURNING': 'enum value',
  'sim/fire.ts:CELL_BURNT': 'enum value',
  'sim/fire.ts:CELL_UNBURNED': 'enum value',
  'sim/fire.ts:KIND_BACKBURN': 'enum value',
  'sim/fire.ts:KIND_WILD': 'enum value',
  'sim/fox.ts:UNLADEN': 'identity multipliers (1×)',
  'sim/refugeKinds.ts:REFUGE_RULES': 'kind behaviour wiring config to code; literals are 0 / structural',
  'sim/refugeRegistry.ts:RUNTIME_ID_BASE': 'id namespace offset',
  'sim/refugeTerrain.ts:REFUGE_TERRAIN': 'kind terrain wiring config to code; literals are structural',
  'sim/refugeTerrain.ts:ROCK_HASH_K': 'hash salt for the rock column hash and mass (terrainParity depends on it)',
  'sim/rng.ts:RNG_STREAMS': 'PRNG stream salts (GOLDEN depends on them)',
  'sim/species.ts:NO_LOAD': 'zero load (identity)',
  'sim/weather.ts:NEUTRAL_EFFECT': 'identity effect',
  'studio-api/settings.ts:STUDIO_STAGE': "the Character Studio's own stage numbers, never in the game's bundle (S1 decision 10)",
  'ui/Announcer.tsx:RESET_MS': 'screen-reader re-announce gap (assistive-tech mechanics)',
  'ui/ScrollCue.tsx:SCROLL_CUE_END_PX': 'scroll-end tolerance',
  'ui/Settings.tsx:VOL_PAGE': 'slider keyboard step (ARIA convention)',
  'ui/Settings.tsx:VOL_STEP': 'slider keyboard step (ARIA convention)',
  'ui/TitleScreen.tsx:MOTES': 'decorative mote layout generator (index maths)',
};
