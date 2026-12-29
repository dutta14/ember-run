import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CONFIG_MODULES, listTunables, locate } from './registry';

/**
 * M9.97 live-tuning guard (architecture §4 and §8, decision 28): **no module-level value derived from a registered
 * editable leaf.** S1's sliders change config live and rebuild what's shown; a value copied out of config when a module
 * loads (`const HOP = T.rabbit.hop`, `new Color(T.back)`, a GLSL string with `${T.x}` baked in, `{ ...T.rows }`, a
 * table built by `T.rows.map(…)`) would never see the change. Read the leaf where it's used, or derive it when an
 * actor, material or scene is built.
 *
 * The scan walks every statement that runs at module load in game source outside `src/config/` (tests and `.d.ts`
 * excluded), follows imports, re-exports and aliases (`const C = TABLE.sub` keeps the live object and is fine), and
 * steps into any function or class the module calls or constructs at load, across files. Function bodies that only
 * run later (a `const f = () => …`, an object's method or getter, a class's instance members) are not load-time. It
 * reports a read of an editable leaf (a number, or an object holding one that is spread, destructured, passed to a
 * call, or iterated). A leaf that must stay baked in is declared `tunable: false` with its reason instead (decision 28).
 */
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

type ConfigOrigin = { kind: 'config'; module: string; table: string; path: string[]; dynamic: boolean };
type Origin =
  | ConfigOrigin
  | { kind: 'fn'; file: string; node: ts.SignatureDeclaration }
  | { kind: 'class'; file: string; node: ts.ClassLikeDeclaration }
  | { kind: 'thunks'; file: string; nodes: ts.Node[] };

interface FileInfo {
  sf: ts.SourceFile;
  imports: Map<string, { from: string; name: string }>;
  locals: Map<string, ts.Node>;
  exports: Map<string, { local?: string; from?: string; name?: string }>;
  stars: string[];
}

const K = ts.SyntaxKind;
const unwrap = (e: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) ? unwrap(e.expression) : e;

/**
 * The composition root: what it constructs at boot (the game controller, its audio engine and scene) is built once per
 * app, which is construction time, not a module-level copy (decision 28).
 */
const ENTRY = new Set(['main.tsx']);

/** Makers of cached live readers (`const C = liveColor(() => T.c)`): calling the result at load runs their callbacks. */
const THUNK_MAKERS = new Set(['liveColor']);

/** Callbacks handed to these run later, not at load. */
const DEFERS = new Set([...THUNK_MAKERS, 'addEventListener', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'then', 'catch', 'finally', 'subscribe', 'on', 'once']);

export function liveCopies(files: Record<string, string>, editable: ReadonlySet<string>, tables: (module: string) => Readonly<Record<string, unknown>> | undefined): string[] {
  const holds = new Set<string>();
  for (const k of editable) {
    const [m, t, p = ''] = k.split('|');
    const parts = p === '' ? [] : p.split('.');
    for (let i = 0; i < parts.length; i++) holds.add(`${m}|${t}|${parts.slice(0, i).join('.')}`);
  }
  const info = new Map<string, FileInfo>();
  const resolveSpec = (file: string, spec: string): string | undefined => {
    if (!spec.startsWith('.')) return undefined;
    const parts = file.split('/').slice(0, -1);
    for (const s of spec.replace(/\.(ts|tsx)$/, '').split('/')) {
      if (s === '..') parts.pop();
      else if (s !== '.') parts.push(s);
    }
    const base = parts.join('/');
    if (base.startsWith('config/') && tables(base.slice(7))) return `config:${base.slice(7)}`;
    for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) if (c in files) return c;
    return undefined;
  };
  for (const [file, src] of Object.entries(files)) {
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const fi: FileInfo = { sf, imports: new Map(), locals: new Map(), exports: new Map(), stars: [] };
    for (const st of sf.statements) {
      if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && !st.importClause?.isTypeOnly) {
        const from = resolveSpec(file, st.moduleSpecifier.text);
        const nb = st.importClause?.namedBindings;
        if (from && nb && ts.isNamedImports(nb)) for (const el of nb.elements) if (!el.isTypeOnly) fi.imports.set(el.name.text, { from, name: (el.propertyName ?? el.name).text });
      } else if (ts.isExportDeclaration(st) && !st.isTypeOnly) {
        const from = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? resolveSpec(file, st.moduleSpecifier.text) : undefined;
        if (!st.exportClause) {
          if (from) fi.stars.push(from);
        } else if (ts.isNamedExports(st.exportClause)) {
          for (const el of st.exportClause.elements) {
            const local = (el.propertyName ?? el.name).text;
            fi.exports.set(el.name.text, from ? { from, name: local } : { local });
          }
        }
      } else if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) fi.locals.set(d.name.text, d);
      } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) fi.locals.set(st.name.text, st);
    }
    info.set(file, fi);
  }

  const resolveExport = (file: string, name: string, depth: number): Origin | undefined => {
    if (depth > 20) return undefined;
    if (file.startsWith('config:')) {
      const module = file.slice(7);
      return tables(module) && name in (tables(module) ?? {}) ? { kind: 'config', module, table: name, path: [], dynamic: false } : undefined;
    }
    const fi = info.get(file);
    if (!fi) return undefined;
    const ex = fi.exports.get(name);
    if (ex?.from) return resolveExport(ex.from, ex.name ?? name, depth + 1);
    if (ex?.local) return resolveBinding(file, ex.local, depth + 1);
    if (fi.locals.has(name)) return resolveBinding(file, name, depth + 1);
    for (const s of fi.stars) {
      const o = resolveExport(s, name, depth + 1);
      if (o) return o;
    }
    return undefined;
  };
  const resolveBinding = (file: string, name: string, depth: number): Origin | undefined => {
    if (depth > 20) return undefined;
    const fi = info.get(file);
    if (!fi) return undefined;
    const imp = fi.imports.get(name);
    if (imp) return resolveExport(imp.from, imp.name, depth + 1);
    const decl = fi.locals.get(name);
    if (!decl) return undefined;
    if (ts.isFunctionDeclaration(decl)) return { kind: 'fn', file, node: decl };
    if (ts.isClassDeclaration(decl)) return { kind: 'class', file, node: decl };
    if (ts.isVariableDeclaration(decl) && decl.initializer) {
      const init = unwrap(decl.initializer);
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return { kind: 'fn', file, node: init };
      if (ts.isClassExpression(init)) return { kind: 'class', file, node: init };
      if (ts.isCallExpression(init) && ts.isIdentifier(init.expression) && THUNK_MAKERS.has(init.expression.text)) return { kind: 'thunks', file, nodes: [...init.arguments] };
      const c = resolveChain(file, init, depth + 1);
      if (c && valueAt(c) !== null && typeof valueAt(c) === 'object') return c;
    }
    return undefined;
  };
  /** Follows a chain to config: through imports, aliases, and local object literals (their values and getters). */
  const resolveChain = (file: string, e: ts.Expression, depth: number): ConfigOrigin | undefined => resolveSegs(file, e, [], depth);
  const resolveSegs = (file: string, e: ts.Expression, segs: (string | null)[], depth: number): ConfigOrigin | undefined => {
    if (depth > 40) return undefined;
    e = unwrap(e);
    if (ts.isPropertyAccessExpression(e)) return resolveSegs(file, e.expression, [e.name.text, ...segs], depth + 1);
    if (ts.isElementAccessExpression(e)) {
      const a = e.argumentExpression;
      const seg = ts.isStringLiteral(a) || ts.isNumericLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a) ? a.text : null;
      return resolveSegs(file, e.expression, [seg, ...segs], depth + 1);
    }
    if (ts.isObjectLiteralExpression(e)) return segs.length ? descend(file, e, segs, depth + 1) : undefined;
    if (!ts.isIdentifier(e)) return undefined;
    const fi = info.get(file);
    const decl = fi?.locals.get(e.text);
    if (decl && ts.isVariableDeclaration(decl) && decl.initializer && ts.isObjectLiteralExpression(unwrap(decl.initializer))) {
      return segs.length ? descend(file, unwrap(decl.initializer) as ts.ObjectLiteralExpression, segs, depth + 1) : undefined;
    }
    const base = resolveBinding(file, e.text, depth + 1);
    if (base?.kind !== 'config') return undefined;
    const i = segs.indexOf(null);
    const fixed = (i < 0 ? segs : segs.slice(0, i)) as string[];
    return { ...base, path: [...base.path, ...fixed], dynamic: base.dynamic || i >= 0 };
  };
  /** Into a local object literal: a named property, or (for `o[k]`) whichever property leads to an editable read. */
  const descend = (file: string, obj: ts.ObjectLiteralExpression, segs: (string | null)[], depth: number): ConfigOrigin | undefined => {
    const [seg, ...rest] = segs;
    let first: ConfigOrigin | undefined;
    for (const p of obj.properties) {
      const name = p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) || ts.isNumericLiteral(p.name)) ? p.name.text : undefined;
      if (name === undefined || (seg !== null && seg !== name)) continue;
      let target: ts.Expression | undefined;
      if (ts.isPropertyAssignment(p)) target = p.initializer;
      else if (ts.isShorthandPropertyAssignment(p)) target = p.name;
      else if (ts.isGetAccessor(p) && p.body?.statements.length === 1) {
        const r = p.body.statements[0];
        if (r && ts.isReturnStatement(r) && r.expression) target = r.expression;
      }
      if (!target) continue;
      const o = resolveSegs(file, target, rest, depth + 1);
      if (!o) continue;
      if (seg !== null) return o;
      const v = o.dynamic ? undefined : valueAt(o);
      const leaf = `${o.module}|${o.table}|${o.path.join('.')}`;
      if ((typeof v === 'number' && editable.has(leaf)) || holds.has(leaf)) return o;
      first ??= o;
    }
    return first;
  };
  /** The config value a chain names; `undefined` past its end (`TABLE.rows.map`). */
  function valueAt(c: ConfigOrigin): unknown {
    let v: unknown = tables(c.module)?.[c.table];
    for (const p of c.path) {
      if (v === null || typeof v !== 'object' || !Object.hasOwn(v, p)) return undefined;
      v = (v as Record<string, unknown>)[p];
    }
    return v;
  }
  /** The longest prefix of the chain that names a config value. */
  const known = (c: ConfigOrigin): string[] => {
    let v: unknown = tables(c.module)?.[c.table];
    const out: string[] = [];
    for (const p of c.path) {
      if (v === null || typeof v !== 'object' || !Object.hasOwn(v, p)) break;
      v = (v as Record<string, unknown>)[p];
      out.push(p);
    }
    return out;
  };

  const found = new Set<string>();
  const seen = new Set<ts.Node>();
  const topName = (fi: FileInfo, n: ts.Node): string => {
    let x = n;
    while (x.parent && x.parent !== fi.sf) x = x.parent;
    if (ts.isVariableStatement(x)) return x.declarationList.declarations.map((d) => d.name.getText(fi.sf)).join(',');
    if ((ts.isFunctionDeclaration(x) || ts.isClassDeclaration(x)) && x.name) return x.name.text;
    return `line ${fi.sf.getLineAndCharacterOfPosition(x.getStart(fi.sf)).line + 1}`;
  };
  const isRoot = (n: ts.Node): boolean => {
    const p = n.parent;
    if ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) && p.expression === n) return false;
    if (ts.isIdentifier(n)) {
      if (ts.isPropertyAccessExpression(p) && p.name === n) return false;
      if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === n) return false;
      if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p) || ts.isFunctionDeclaration(p) || ts.isClassDeclaration(p)) && p.name === n) return false;
      if (ts.isBindingElement(p) && p.propertyName === n) return false;
      if (ts.isTypeReferenceNode(p) || ts.isQualifiedName(p) || ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isLabeledStatement(p)) return false;
    }
    return true;
  };
  /** An object reference kept as is (an alias, a property or element value): still live. */
  const keepsReference = (n: ts.Node): boolean => {
    let p = n.parent;
    while (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isNonNullExpression(p)) p = p.parent;
    if (ts.isVariableDeclaration(p)) return ts.isIdentifier(p.name);
    return ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) || ts.isArrayLiteralExpression(p) || ts.isExportAssignment(p) || ts.isReturnStatement(p);
  };
  const deferred = (fn: ts.Node): boolean => {
    const p = fn.parent;
    if (ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn) || ts.isGetAccessor(fn) || ts.isSetAccessor(fn) || ts.isConstructorDeclaration(fn)) return true;
    if (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isReturnStatement(p) || ts.isArrowFunction(p)) return true;
    if (ts.isCallExpression(p) && p.expression !== fn) {
      const callee = p.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : '';
      return DEFERS.has(name);
    }
    return false;
  };
  const runBody = (file: string, node: ts.Node): void => {
    if (seen.has(node)) return;
    seen.add(node);
    const fi = info.get(file);
    if (!fi) return;
    if (ts.isClassLike(node)) {
      for (const m of node.members) {
        if (ts.isConstructorDeclaration(m) && m.body) walk(file, m.body);
        if (ts.isPropertyDeclaration(m) && m.initializer && !m.modifiers?.some((x) => x.kind === K.StaticKeyword)) walk(file, m.initializer);
      }
      if (node.heritageClauses) for (const h of node.heritageClauses) for (const t of h.types) callTarget(file, t.expression);
      return;
    }
    const body = (node as ts.FunctionLikeDeclaration).body;
    if (body) walk(file, body);
  };
  const callTarget = (file: string, callee: ts.Expression): void => {
    const e = unwrap(callee);
    if (!ts.isIdentifier(e)) return;
    const o = resolveBinding(file, e.text, 0);
    if (o?.kind === 'thunks') for (const a of o.nodes) runBody(o.file, a);
    else if (o && o.kind !== 'config') runBody(o.file, o.node);
  };
  const walk = (file: string, node: ts.Node): void => {
    const fi = info.get(file);
    if (!fi) return;
    const visit = (n: ts.Node): void => {
      if (ts.isTypeNode(n) || ts.isImportDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
      if (ts.isFunctionLike(n) && deferred(n)) return;
      if (ts.isClassLike(n)) {
        for (const m of n.members) {
          if (ts.isPropertyDeclaration(m) && m.initializer && m.modifiers?.some((x) => x.kind === K.StaticKeyword)) visit(m.initializer);
          if (ts.isClassStaticBlockDeclaration(m)) visit(m.body);
        }
        return;
      }
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) callTarget(file, n.expression);
      if ((ts.isIdentifier(n) || ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) && isRoot(n)) {
        const c = resolveChain(file, n, 0);
        if (c) {
          const v = c.dynamic ? undefined : valueAt(c);
          const where = `${file}:${topName(fi, n)}: ${n.getText(fi.sf)}`;
          const leaf = `${c.module}|${c.table}|${c.path.join('.')}`;
          if (typeof v === 'number') {
            if (editable.has(leaf)) found.add(where);
          } else if (holds.has(`${c.module}|${c.table}|${known(c).join('.')}`) && !(v !== undefined && typeof v === 'object' && keepsReference(n))) found.add(where);
          return;
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(node);
  };
  for (const [file, fi] of info) {
    if (ENTRY.has(file)) continue;
    for (const st of fi.sf.statements) {
      if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) {
        if (ts.isClassDeclaration(st)) for (const m of st.members) if ((ts.isPropertyDeclaration(m) && m.modifiers?.some((x) => x.kind === K.StaticKeyword)) || ts.isClassStaticBlockDeclaration(m)) walk(file, m);
        continue;
      }
      walk(file, st);
    }
  }
  return [...found].sort();
}

const FILES = Object.fromEntries(
  Object.entries(SOURCES)
    .map(([k, v]) => [k.replace(/^\.\.\//, '').replace(/^\.\//, 'config/'), v] as const)
    .filter(([k]) => !k.startsWith('config/')),
);
const EDITABLE = new Set(
  listTunables()
    .filter((e) => e.tunable)
    .map((e) => {
      const l = locate(e.key);
      return `${l.module}|${l.table}|${l.path}`;
    }),
);
const TABLES = new Map(CONFIG_MODULES.map((m) => [m.module, m.tables]));
const tablesOf = (module: string): Readonly<Record<string, unknown>> | undefined => TABLES.get(module);

describe('M9.97 live-tuning guard', () => {
  it('finds no module-level value derived from an editable config leaf', () => {
    expect(liveCopies(FILES, EDITABLE, tablesOf)).toEqual([]);
  });

  it('flags copies made at load and passes reads made later', () => {
    const files = {
      'config/look/x.ts': '',
      'render/three/x.ts': [
        "import { T } from '../../config/look/x';",
        "import { make } from './y';",
        'const A = T.hop;',
        'const ALIAS = T.ears;',
        'const B = ALIAS.near * 2;',
        'const S = `float h = ${T.hop};`;',
        'const R = T.rows.map((r) => r * 2);',
        'const D = { ...T.ears };',
        'const MADE = make();',
        'const LATER = (): number => T.hop;',
        'const OBJ = { get hop(): number { return T.hop; }, ears: T.ears };',
        'class V { k = T.hop; constructor() { this.k = T.ears.near; } }',
        'export const FIXED = T.seed;',
        'const G = { a: { get hop(): number { return T.hop; } }, b: { seed: T.seed } };',
        'const GC = G.a.hop + 1;',
        'const GK = (k: "a" | "b"): number => G[k].hop;',
        'const GD = ["a"].map((k) => G[k].hop);',
        'const LC = liveColor(() => T.ears.near);',
        'const LS = `vec3 c = ${LC().r};`;',
        'const LU = (): number => LC().g;',
      ].join('\n'),
      'render/three/y.ts': "import { T } from '../../config/look/x';\nexport function make(): number { return T.ears.far; }",
    };
    const editable = new Set(['look/x|T|hop', 'look/x|T|ears.near', 'look/x|T|ears.far', 'look/x|T|rows.0']);
    const t = { T: { hop: 0.12, seed: 7, ears: { near: 8, far: 14 }, rows: [3] } };
    const out = liveCopies(files, editable, (m) => (m === 'look/x' ? t : undefined));
    expect(out).toEqual([
      'render/three/x.ts:A: T.hop',
      'render/three/x.ts:B: ALIAS.near',
      'render/three/x.ts:D: T.ears',
      'render/three/x.ts:GC: G.a.hop',
      'render/three/x.ts:GD: G[k].hop',
      'render/three/x.ts:LC: T.ears.near',
      'render/three/x.ts:R: T.rows.map',
      'render/three/x.ts:S: T.hop',
      'render/three/y.ts:make: T.ears.far',
    ]);
  });
});
