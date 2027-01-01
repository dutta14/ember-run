import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * M9.97 inline ratchet (architecture §6, decision 21): counts the inline number literals in game source outside
 * `src/config/` and `src/biomes/` (tests and `.d.ts` excluded), per file. A literal counts unless it is maths or
 * structure:
 * - its value is 0, 1, 2 or 0.5 (a unary minus belongs to its literal, so -1 is ignored too);
 * - it sits in a type, an import or export, an enum member, an element-access index (`a[3]`), a computed property
 *   name, a `case` label or a `for (…)` header;
 * - it is a direct operand of `===`, `!==`, `==`, `!=`, `%`, a shift or a bitwise operator.
 * Every other literal looks like a tunable. Each file's count is pinned in `PINNED`; a count may only go down (lower the
 * pin when it does), a file not listed may hold at most `NEW_FILE_MAX`, and `EXEMPT` files (procedural model data,
 * the forager's own tuning) are not counted, each with a reason. Keys are file paths relative to `src/`.
 */
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The most inline literals a file outside `PINNED` may hold. */
const NEW_FILE_MAX = 3;

const MATHS = new Set([0, 1, 2, 0.5]);
const K = ts.SyntaxKind;
const COMPARE = new Set<ts.SyntaxKind>([K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.EqualsEqualsToken, K.ExclamationEqualsToken]);
const BITWISE = new Set<ts.SyntaxKind>([
  K.PercentToken,
  K.LessThanLessThanToken,
  K.GreaterThanGreaterThanToken,
  K.GreaterThanGreaterThanGreaterThanToken,
  K.AmpersandToken,
  K.BarToken,
  K.CaretToken,
]);

const unwrapsTo = (node: ts.Node, target: ts.Node): boolean => {
  let x = node;
  while (x !== target) {
    if (!ts.isParenthesizedExpression(x.parent) && !ts.isPrefixUnaryExpression(x.parent) && x.parent !== target) return false;
    x = x.parent;
  }
  return true;
};

/** Is this literal (with its unary minus, if any) maths or structure rather than a value? */
function ignored(lit: ts.Expression): boolean {
  const v = Math.abs(Number(ts.isNumericLiteral(lit) ? lit.text : (lit as ts.PrefixUnaryExpression).operand.getText()));
  if (MATHS.has(v)) return true;
  let child: ts.Node = lit;
  for (let p = lit.parent; p; child = p, p = p.parent) {
    if (ts.isTypeNode(p) && !ts.isExpressionWithTypeArguments(p)) return true;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isEnumMember(p) || ts.isComputedPropertyName(p)) return true;
    if (ts.isElementAccessExpression(p) && p.argumentExpression === child) return true;
    if (ts.isCaseClause(p) && p.expression === child) return true;
    if (ts.isForStatement(p) && child !== p.statement) return true;
    if (ts.isBinaryExpression(p) && (COMPARE.has(p.operatorToken.kind) || BITWISE.has(p.operatorToken.kind)) && unwrapsTo(lit, child)) return true;
    if (ts.isFunctionLike(p) || ts.isClassLike(p) || ts.isBlock(p) || ts.isStatement(p)) break;
  }
  return false;
}

/** Inline literal count per file (keys relative to `src/`), files with none left out. */
export function inlineCounts(files: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [file, src] of Object.entries(files)) {
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let n = 0;
    const visit = (node: ts.Node): void => {
      if (ts.isNumericLiteral(node)) {
        const lit = ts.isPrefixUnaryExpression(node.parent) && node.parent.operator === K.MinusToken ? node.parent : node;
        if (!ignored(lit)) n++;
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    if (n) out[file] = n;
  }
  return out;
}

/** Files that break the ratchet: counts above their pin (or above `NEW_FILE_MAX` when unpinned), and pins to lower. */
function violations(counts: Record<string, number>): string[] {
  const out: string[] = [];
  for (const [file, n] of Object.entries(counts)) {
    if (file in EXEMPT) continue;
    const pin = PINNED[file];
    if (pin === undefined) {
      if (n > NEW_FILE_MAX) out.push(`${file}: ${n} inline literals in a new file (at most ${NEW_FILE_MAX}); move its tunables into config`);
    } else if (n > pin) out.push(`${file}: ${n} inline literals, pinned at ${pin}; move the new ones into config`);
    else if (n < pin) out.push(`${file}: ${n} inline literals, below its pin ${pin}; lower the pin to ${n}`);
  }
  for (const [file, pin] of Object.entries(PINNED)) {
    if (!(file in counts) && pin > 0) out.push(`${file}: no inline literals left (or file gone); drop its pin`);
    if (pin <= NEW_FILE_MAX) out.push(`${file}: pinned at ${pin}, within NEW_FILE_MAX; drop its pin`);
  }
  return out;
}

const FILES = Object.fromEntries(
  Object.entries(SOURCES)
    .map(([k, v]) => [k.replace(/^\.\.\//, '').replace(/^\.\//, 'config/'), v] as const)
    .filter(([k]) => !k.startsWith('config/') && !k.startsWith('biomes/')),
);
const COUNTS = inlineCounts(FILES);
const total = (c: Record<string, number>): number => Object.keys(PINNED).reduce((s, f) => s + (c[f] ?? 0), 0);

describe('M9.97 inline ratchet', () => {
  it('counts the inline literals that look like tunables, and ignores maths and structure', () => {
    const counts = inlineCounts({
      'render/three/added.ts': [
        'import { X } from "./x";',
        'type T = [number, 3];',
        'enum E { A = 7 }',
        'export function f(a: number[], i: number): number {',
        '  for (let k = 3; k < 9; k++) a[4] = k;',
        '  if (i === 5 || i % 3 > 0) return -1;',
        '  switch (i) { case 6: return 2 * Math.PI * 0.5; }',
        '  return a[i] * 0.37 - 12 + X.y;',
        '}',
      ].join('\n'),
    });
    expect(counts).toEqual({ 'render/three/added.ts': 2 });
  });

  it('fails on a deliberately added inline tunable in a pinned file, and on a new file above the threshold', () => {
    const [file, pin] = Object.entries(PINNED)[0] ?? ['', 0];
    expect(violations({ ...COUNTS, [file]: pin + 1 })).toEqual([`${file}: ${pin + 1} inline literals, pinned at ${pin}; move the new ones into config`]);
    expect(violations({ ...COUNTS, 'render/three/added.ts': NEW_FILE_MAX + 1 })).toHaveLength(1);
  });

  it('holds every file at or below its pin, and every pin exact (lower it when a count drops)', () => {
    expect(violations(COUNTS)).toEqual([]);
  });

  it('gives every exemption a reason, and lists only files that exist', () => {
    for (const [file, why] of Object.entries(EXEMPT)) {
      expect(why.trim(), file).not.toBe('');
      expect(Object.keys(FILES), file).toContain(file);
      expect(file in PINNED, file).toBe(false);
    }
  });

  it('pins the total, which may only go down', () => {
    expect(total(COUNTS)).toBe(PINNED_TOTAL);
  });
});

const GEOMETRY = 'procedural model data, replaced by authored models at M16';

/** Files not counted, each with its reason. */
const EXEMPT: Readonly<Record<string, string>> = {
  'games/forager/tuning.ts': 'the forager\'s own tuning table, outside the registry by design (decision 14)',
  'render/three/flora/aspen.ts': GEOMETRY,
  'render/three/flora/conifer.ts': GEOMETRY,
  'render/three/propGeometry.ts': GEOMETRY,
  'render/three/content/generators/procedural/deer/body.ts': GEOMETRY,
  'render/three/content/generators/procedural/fox/body.ts': GEOMETRY,
  'render/three/species/foxSkeleton.ts': GEOMETRY,
  'render/three/species/kit.ts': GEOMETRY,
  'render/three/content/generators/procedural/owl/head.ts': GEOMETRY,
  'render/three/content/generators/procedural/owlet/body.ts': GEOMETRY,
  'render/three/content/generators/procedural/parent-owl/body.ts': GEOMETRY,
  'render/three/content/generators/procedural/rabbit/body.ts': GEOMETRY,
  'render/three/refugeKinds/rockDressing.ts': GEOMETRY,
  'render/shared/rockKitBlocks.ts': GEOMETRY,
  'render/three/refugeKinds/rockStandIn.ts': GEOMETRY,
  'render/three/content/generators/kitRock.ts': GEOMETRY,
  'render/three/terrain/understoreyGeometry.ts': GEOMETRY,
  'content/contract.ts': 'asset contract facts (budgets, tolerances), each named and allowed in ratchet.guard and held to docs/design/asset-contract.md by contract.test.ts (M9.982 decision 14)',
  'render/three/actors/view.fixture.ts': 'the actors-view test fixture shared by view.m9985 and view.m999 tests, imported only by tests (M9.99)',
  'studio-api/settings.ts': "the Character Studio's own stage numbers, never in the game's bundle (S1 decision 10)",
  'agents/ember/difficulty/definitions.ts': 'measurement definitions and provisional targets, not game tuning; parity-tested against docs/design/systems.md §3.11 (M13 decisions 5, 26)',
};

/** Per-file inline literal counts (decision 21). Counts may only go down; lower the pin when one does. */
const PINNED: Readonly<Record<string, number>> = {
  'agents/ember/env.ts': 4,
  'agents/ember/policies.ts': 13,
  'agents/forager/policies.ts': 6,
  'audio/AudioEngine.ts': 20,
  'audio/fakeAudio.ts': 7,
  'audio/music.ts': 6,
  'audio/soundBank.ts': 11,
  'audio/synth.ts': 40,
  'game/autopilot.ts': 7,
  'game/debugInstall.ts': 4,
  'game/feedback.ts': 19,
  'game/frameBudget/budgetView.ts': 6,
  'game/frameBudget/targets.ts': 8,
  'game/frameClock.ts': 5,
  'game/hints.ts': 10,
  'games/forager/autopilot.ts': 8,
  'games/forager/ground.ts': 4,
  'games/forager/world.ts': 4,
  'render/shared/framing.ts': 9,
  'render/shared/palette.ts': 16,
  'render/shared/tierManager.ts': 6,
  'render/shared/view3d.ts': 11,
  'render/three/actors/followerStates.ts': 5,
  'render/three/actors/view.ts': 6,
  'render/three/actorsFx.ts': 56,
  'render/three/actorsWater.ts': 27,
  'render/three/backdrop.ts': 72,
  'render/three/backdropRows.ts': 28,
  'render/three/batch.ts': 17,
  'render/three/colorMath.ts': 13,
  'render/three/content/bindQuadruped.ts': 10,
  'render/three/content/debugPlace.ts': 10,
  'render/three/content/generators/fox.ts': 5,
  'render/three/content/generators/trees.ts': 5,
  'render/three/content/treeConform.ts': 15,
  'render/three/director.ts': 11,
  'render/three/fgTrunk.ts': 9,
  'render/three/fgTrunkGeometry.ts': 11,
  'render/three/fire.ts': 308,
  'render/three/flameFront.ts': 12,
  'render/three/flora/builder.ts': 5,
  'render/three/forest.ts': 21,
  'render/three/frame.ts': 8,
  'render/three/geometry.ts': 9,
  'render/three/grade.ts': 35,
  'render/three/inset.ts': 19,
  'render/three/juice.ts': 151,
  'render/three/lightPass.ts': 33,
  'render/three/lighting.ts': 13,
  'render/three/look/materials.ts': 12,
  'render/three/look/params.ts': 18,
  'render/three/look/perimeter.ts': 40,
  'render/three/look/probe.ts': 17,
  'render/three/look/sense.ts': 5,
  'render/three/look/sensor.ts': 5,
  'render/three/materials.ts': 6,
  'render/three/overlay.ts': 39,
  'render/three/post.ts': 8,
  'render/three/propPack.ts': 11,
  'render/three/props.ts': 90,
  'render/three/reactions.ts': 16,
  'render/three/refuge.ts': 55,
  'render/three/refugeKinds/meadow.ts': 14,
  'render/three/refugeKinds/rock.ts': 22,
  'render/three/refugeKinds/stream.ts': 27,
  'render/three/ridges.ts': 117,
  'render/three/rig.ts': 38,
  'render/three/shadows.ts': 21,
  'render/three/sky.ts': 17,
  'render/three/skyAnchor.ts': 8,
  'render/three/smoke.ts': 114,
  'render/three/species/deerFrame.ts': 4,
  'render/three/species/owlMotion.ts': 7,
  'render/three/terrain/ground.ts': 101,
  'render/three/terrain/shared.ts': 27,
  'render/three/terrain/understorey.ts': 59,
  'render/three/terrain/water.ts': 16,
  'render/three/treeKit.ts': 12,
  'render/three/treeMaterial.ts': 17,
  'render/three/trees.ts': 43,
  'sim/fire.ts': 7,
  'sim/noise.ts': 5,
  'sim/refugeTerrain.ts': 4,
  'sim/rng.ts': 5,
  'sim/terrain.ts': 11,
  'sim/testHelpers.ts': 4,
  'ui/Hud.tsx': 20,
  'ui/Overlays.tsx': 4,
  'ui/RunOver.tsx': 4,
  'ui/Settings.tsx': 4,
  'ui/TitleScreen.tsx': 19,
  'ui/store.ts': 6,
};

/** The sum over the pinned files: the headline number in the README Evidence. */
const PINNED_TOTAL = 2217; // 2243 before M9.982 exempted the asset contract's facts (26); 3503 before M9.975 deleted the 2D renderer's 25 pinned files and its flame LUT (2); 2345 before M9.98 exempted the rock outcrop's model data (101) and trimmed rock.ts (1)
