import ts from 'typescript';
import { defineMeta } from './meta';
import { CONFIG_MODULES, buildRegistry, listTunables, locate } from './registry';

/**
 * M9.97 registry checks (architecture §6): meta is complete and in range, keys and prefixes are unique, every editable
 * leaf is a number literal in its source (S1's save rewrites one literal in place), and the registry covers every
 * config module.
 */

const SOURCES = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const GAME = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx', '!./**/*.meta.ts', '!./registry.ts', '!./meta.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const NOT_MODULES = new Set(['meta', 'registry']);
const moduleFiles = Object.keys(SOURCES)
  .map((f) => f.replace(/^\.\//, '').replace(/\.ts$/, ''))
  .filter((f) => !f.endsWith('.meta') && !NOT_MODULES.has(f))
  .sort();

function numericLeaves(v: unknown, path = '', out: string[] = []): string[] {
  if (typeof v === 'number') out.push(path);
  else if (v !== null && typeof v === 'object') for (const [k, x] of Object.entries(v)) numericLeaves(x, path === '' ? k : `${path}.${k}`, out);
  return out;
}

function unwrap(n: ts.Expression): ts.Expression {
  while (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isTypeAssertionExpression(n)) n = n.expression;
  return n;
}

const PARSED = new Map<string, ts.SourceFile>();

/** The source node a leaf path names, in `module`'s exported `table`. */
function sourceNode(module: string, table: string, path: string): ts.Expression | null {
  const src = SOURCES[`./${module}.ts`];
  if (src === undefined) return null;
  let sf = PARSED.get(module);
  if (!sf) PARSED.set(module, (sf = ts.createSourceFile(`${module}.ts`, src, ts.ScriptTarget.ES2022, true)));
  let node: ts.Expression | null = null;
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) if (d.name.getText(sf) === table && d.initializer) node = d.initializer;
  }
  for (const part of path === '' ? [] : path.split('.')) {
    if (!node) return null;
    const n = unwrap(node);
    if (ts.isArrayLiteralExpression(n)) node = (n.elements[Number(part)] as ts.Expression | undefined) ?? null;
    else if (ts.isObjectLiteralExpression(n)) {
      const p = n.properties.find((q) => ts.isPropertyAssignment(q) && q.name.getText(sf).replace(/^['"]|['"]$/g, '') === part);
      node = p && ts.isPropertyAssignment(p) ? p.initializer : null;
    } else return null;
  }
  return node ? unwrap(node) : null;
}

const isNumberLiteral = (n: ts.Expression | null): boolean =>
  !!n && (ts.isNumericLiteral(n) || (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(n.operand)));

/** The value a number literal spells, or undefined for anything else. */
function literalValue(n: ts.Expression | null): number | undefined {
  if (!n) return undefined;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  if (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(n.operand)) return -Number(n.operand.text);
  return undefined;
}

const entries = listTunables();

describe('M9.97 registry', () => {
  it('reads every editable key from game code (name-level: the table and the leaf name appear outside the declaring file)', () => {
    const filesWith = new Map<string, Set<string>>();
    for (const [file, src] of Object.entries(GAME)) for (const id of new Set(src.match(/[A-Za-z_$][\w$]*/g))) (filesWith.get(id) ?? filesWith.set(id, new Set()).get(id))?.add(file);
    const usedElsewhere = (id: string, own: string): boolean => [...(filesWith.get(id) ?? [])].some((f) => f !== own);
    const problems: string[] = [];
    for (const e of entries) {
      if (!e.tunable) continue;
      const { module, table, path } = locate(e.key);
      const own = `./${module}.ts`;
      const name = path.split('.').filter((p) => p !== '' && !/^\d+$/.test(p)).pop() ?? table;
      if (!usedElsewhere(table, own) || !usedElsewhere(name, own)) problems.push(`${e.key}: never read outside ${module}.ts`);
    }
    expect(problems).toEqual([]);
  });

  it('covers every config module', () => {
    expect(CONFIG_MODULES.map((m) => m.module).sort()).toEqual(moduleFiles);
  });

  it('files every config module under its group folder (rules/, look/, sound/, ui/)', () => {
    for (const m of CONFIG_MODULES) expect(m.module.split('/')[0], m.module).toBe(m.group);
  });

  it('declares meta for every numeric leaf of every exported table, and for nothing else', () => {
    const problems: string[] = [];
    for (const m of CONFIG_MODULES) {
      for (const [name, value] of Object.entries(m.tables)) {
        const leaves = numericLeaves(value);
        const tm = m.meta[`${name}_META`];
        if (!tm) {
          if (leaves.length) problems.push(`${m.module}: ${name} has no ${name}_META`);
          continue;
        }
        const declared = Object.keys(tm.leaves);
        for (const l of leaves) if (!declared.includes(l)) problems.push(`${m.module}: ${name}.${l} has no meta`);
        for (const l of declared) if (!leaves.includes(l)) problems.push(`${m.module}: ${name}_META.${l} names no numeric leaf`);
      }
      for (const name of Object.keys(m.meta)) if (!(name.replace(/_META$/, '') in m.tables)) problems.push(`${m.module}: ${name} names no table`);
    }
    expect(problems).toEqual([]);
  });

  it('gives every entry a label, a kind and a range that holds its value (none for colours)', () => {
    const problems: string[] = [];
    for (const e of entries) {
      if (!e.label.trim()) problems.push(`${e.key}: empty label`);
      if (e.kind === 'color' && e.range) problems.push(`${e.key}: colours have no range`);
      if (e.kind === 'int' && !Number.isInteger(e.value)) problems.push(`${e.key}: int kind, value ${e.value}`);
      if (e.range && !(e.range[0] < e.range[1] && e.value >= e.range[0] && e.value <= e.range[1]))
        problems.push(`${e.key}: ${e.value} outside [${e.range.join(', ')}]`);
      if (e.tunable && e.kind !== 'color' && !e.range) problems.push(`${e.key}: tunable with no range`);
      if (!e.tunable && !e.note) problems.push(`${e.key}: read-only with no note`);
    }
    expect(problems).toEqual([]);
  });

  it('has unique keys and unique prefixes', () => {
    const keys = entries.map((e) => e.key);
    expect(keys.length - new Set(keys).size).toBe(0);
    const prefixes = CONFIG_MODULES.flatMap((m) => Object.values(m.meta).map((t) => t.prefix));
    expect(prefixes.filter((p, i) => prefixes.indexOf(p) !== i)).toEqual([]);
    const leaves = CONFIG_MODULES.reduce((n, m) => n + Object.values(m.meta).reduce((k, t) => k + Object.keys(t.leaves).length, 0), 0);
    expect(entries.length).toBe(leaves);
  });

  it('refuses a duplicate key or a prefix containing a dot instead of overwriting', () => {
    const A = { x: { y: 1 } };
    const B = { y: 2 };
    const a = { module: 'a', group: 'look', tables: { A }, meta: { A_META: defineMeta<typeof A>('p', { 'x.y': { label: 'A', range: [0, 2] } }) } } as const;
    const b = { module: 'b', group: 'look', tables: { B }, meta: { B_META: defineMeta<typeof B>('p.x', { y: { label: 'B', range: [0, 4] } }) } } as const;
    const c = { module: 'c', group: 'look', tables: { B }, meta: { B_META: defineMeta<typeof B>('p', { y: { label: 'B', range: [0, 4] } }) } } as const;
    expect(() => buildRegistry([a, b])).toThrow(/contains '\.'/);
    expect(() => buildRegistry([c, c])).toThrow(/duplicate config key 'p\.y'/);
    expect(buildRegistry([a, c]).size).toBe(2);
  });

  it('declares every editable leaf as a number literal in its config file, and every computed one read-only', () => {
    const problems: string[] = [];
    for (const e of entries) {
      const { module, table, path } = locate(e.key);
      const literal = isNumberLiteral(sourceNode(module, table, path));
      if (e.tunable && !literal) problems.push(`${e.key}: tunable but not a number literal in ${module}.ts`);
    }
    expect(problems).toEqual([]);
  });

  it('reads every editable leaf from the literal S1 would rewrite (no later spread or assignment overrides it)', () => {
    const problems: string[] = [];
    for (const e of entries) {
      if (!e.tunable) continue;
      const { module, table, path } = locate(e.key);
      const v = literalValue(sourceNode(module, table, path));
      if (!Object.is(v, e.value)) problems.push(`${e.key}: source literal ${v}, runtime ${e.value}`);
    }
    expect(problems).toEqual([]);
  });

  it('locates every key at the value it reports, and throws for an unknown key', () => {
    for (const e of entries) {
      const { module, table, path } = locate(e.key);
      const m = CONFIG_MODULES.find((c) => c.module === module);
      const v = path === '' ? m?.tables[table] : path.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m?.tables[table]);
      expect(v, e.key).toBe(e.value);
    }
    expect(() => locate('no.such.key')).toThrow();
  });

  it('keeps file paths out of the public entry', () => {
    const allowed = new Set(['key', 'group', 'value', 'label', 'kind', 'unit', 'range', 'step', 'provisional', 'tunable', 'note']);
    expect(entries.flatMap((e) => Object.keys(e).filter((k) => !allowed.has(k)))).toEqual([]);
  });

  it('registers the M13.5 pre-heat keys as tunable rules whose whole range keeps pre-heat finite and short of lethal', () => {
    const pre = entries.filter((e) => /^fox\.PRE_HEAT_/.test(e.key));
    expect(pre.map((e) => e.key).sort()).toEqual(['fox.PRE_HEAT_CEIL', 'fox.PRE_HEAT_GAIN', 'fox.PRE_HEAT_RANGE']);
    for (const e of pre) {
      expect(e.group, e.key).toBe('rules');
      expect(e.tunable, e.key).toBe(true);
      const [lo, hi] = e.range ?? [NaN, NaN];
      expect(e.value, e.key).toBeGreaterThanOrEqual(lo);
      expect(e.value, e.key).toBeLessThanOrEqual(hi);
      expect(locate(e.key).module, e.key).toBe('rules/fox');
    }
    const range = (k: string) => pre.find((e) => e.key === k)?.range ?? [NaN, NaN];
    // The ramp divides by the range, and only contact may kill (decisions 11, 37): ceiling under 1, gain never negative.
    expect(range('fox.PRE_HEAT_RANGE')[0]).toBeGreaterThan(0);
    expect(range('fox.PRE_HEAT_CEIL')[1]).toBeLessThan(1);
    expect(range('fox.PRE_HEAT_GAIN')[0]).toBeGreaterThanOrEqual(0);
  });

  it('reports a live value after a table changes (sliders change config in place)', () => {
    const e = entries.find((x) => x.tunable && x.kind === 'number' && locate(x.key).path.includes('.'));
    expect(e).toBeDefined();
    if (!e) return;
    const { module, table, path } = locate(e.key);
    const m = CONFIG_MODULES.find((c) => c.module === module);
    const parts = path.split('.');
    const leaf = parts.pop() ?? '';
    const holder = parts.reduce<Record<string, unknown>>((o, p) => o[p] as Record<string, unknown>, m?.tables[table] as Record<string, unknown>);
    const was = holder[leaf] as number;
    holder[leaf] = was + 1;
    try {
      expect(listTunables().find((x) => x.key === e.key)?.value).toBe(was + 1);
    } finally {
      holder[leaf] = was;
    }
  });
});
