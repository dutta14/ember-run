import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { listTunables, locate, placementOf } from './registry';
import type { SaveChange, SaveConflict, SaveFile, SaveLine, SavePreview, SaveRequest, SaveResult } from './saveTypes';

/**
 * The save writer (S1 architecture §5), run by the studio's dev server only. Each value is found by `locate(key)` in
 * its config file's syntax tree and only that literal's text is replaced: comments, layout and every other character
 * stay as they were. A key whose file value differs from what the studio started from is a conflict and nothing is
 * written; a value that isn't a plain number literal in the file is refused.
 */

export interface SaveOptions {
  /** Repo root (tests pass a temporary copy). */
  root: string;
  /** Preview only: report what would change, write nothing. */
  dryRun?: boolean;
}

interface Found {
  start: number;
  end: number;
  text: string;
}

function unwrap(e: ts.Expression): ts.Expression {
  let x = e;
  for (;;) {
    if (ts.isAsExpression(x) || ts.isSatisfiesExpression(x) || ts.isParenthesizedExpression(x) || ts.isTypeAssertionExpression(x)) x = x.expression;
    else if (ts.isCallExpression(x) && x.getText().startsWith('Object.freeze(') && x.arguments[0]) x = x.arguments[0];
    else return x;
  }
}

function propName(n: ts.PropertyName): string | null {
  if (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n)) return n.text;
  return null;
}

function tableInit(sf: ts.SourceFile, table: string): ts.Expression | null {
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === table && d.initializer) return d.initializer;
  }
  return null;
}

/** The literal holding `path` in `table`, or a reason it can't be written. */
function find(sf: ts.SourceFile, table: string, path: string): Found | string {
  let e = tableInit(sf, table);
  if (!e) return `no ${table} in the file`;
  for (const seg of path === '' ? [] : path.split('.')) {
    const x = unwrap(e);
    let next: ts.Expression | undefined;
    if (ts.isObjectLiteralExpression(x)) {
      for (const p of x.properties) if (ts.isPropertyAssignment(p) && propName(p.name) === seg) next = p.initializer;
    } else if (ts.isArrayLiteralExpression(x) && /^\d+$/.test(seg)) {
      const el = x.elements[Number(seg)];
      if (el && !ts.isSpreadElement(el) && !ts.isOmittedExpression(el)) next = el;
    }
    if (!next) return `${table}.${path} isn't written out in the file`;
    e = next;
  }
  const lit = unwrap(e);
  const neg = ts.isPrefixUnaryExpression(lit) && lit.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(lit.operand);
  if (!ts.isNumericLiteral(lit) && !neg) return `${table}.${path} is worked out from other values, not a number`;
  return { start: lit.getStart(sf), end: lit.getEnd(), text: lit.getText(sf) };
}

function numberOf(text: string): number {
  const t = text.replace(/_/g, '');
  return t.startsWith('-') ? -Number(t.slice(1)) : Number(t);
}

/** The literal to write: hex colours stay hex (six digits), other numbers in their shortest exact decimal. */
export function formatLiteral(v: number, before: string, colour: boolean): string {
  if (colour || /^0x/i.test(before)) {
    const hex = Math.round(v).toString(16).padStart(6, '0');
    return `0x${/[A-F]/.test(before) ? hex.toUpperCase() : hex}`;
  }
  const s = String(v);
  if (!/e/i.test(s)) return s;
  return v.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
}

function lineAt(text: string, pos: number): [number, number, number] {
  const start = text.lastIndexOf('\n', pos - 1) + 1;
  const endNl = text.indexOf('\n', pos);
  const end = endNl < 0 ? text.length : endNl;
  return [text.slice(0, start).split('\n').length, start, end];
}

interface Edit {
  change: SaveChange;
  at: Found;
  after: string;
}

/** Reads the files, checks every change and works out the edits; writes nothing. */
function plan(req: SaveRequest, root: string): { preview: SavePreview; byFile: Map<string, { text: string; edits: Edit[] }> } {
  const kinds = new Map(listTunables().map((e) => [e.key, e]));
  const conflicts: SaveConflict[] = [];
  const refused: SavePreview['refused'] = [];
  const byFile = new Map<string, { text: string; edits: Edit[] }>();
  const parsed = new Map<string, ts.SourceFile>();
  const seen = new Set<string>();
  for (const c of req.changes) {
    // Two edits to one literal would overlap and corrupt it.
    if (seen.has(c.key)) {
      refused.push({ key: c.key, reason: 'listed twice' });
      continue;
    }
    seen.add(c.key);
    const meta = kinds.get(c.key);
    if (!meta || meta.group !== 'look' || !placementOf(c.key)) {
      refused.push({ key: c.key, reason: 'not a Characters value' });
      continue;
    }
    if (!meta.tunable) {
      refused.push({ key: c.key, reason: 'read-only' });
      continue;
    }
    if (!Number.isFinite(c.to)) {
      refused.push({ key: c.key, reason: 'not a number' });
      continue;
    }
    if ((meta.kind === 'int' || meta.kind === 'color') && !Number.isInteger(c.to)) {
      refused.push({ key: c.key, reason: 'not a whole number' });
      continue;
    }
    if (meta.kind === 'color' && (c.to & 0xffffff) !== c.to) {
      refused.push({ key: c.key, reason: 'not a colour' });
      continue;
    }
    const at = locate(c.key);
    const rel = `src/config/${at.module}.ts`;
    let file = byFile.get(rel);
    if (!file) {
      file = { text: readFileSync(join(root, rel), 'utf8'), edits: [] };
      byFile.set(rel, file);
      parsed.set(rel, ts.createSourceFile(rel, file.text, ts.ScriptTarget.Latest, true));
    }
    const sf = parsed.get(rel);
    const found = sf ? find(sf, at.table, at.path) : 'unreadable';
    if (typeof found === 'string') {
      refused.push({ key: c.key, reason: found });
      continue;
    }
    const onDisk = numberOf(found.text);
    if (onDisk !== c.from) {
      conflicts.push({ key: c.key, expected: c.from, found: onDisk });
      continue;
    }
    if (c.to === onDisk) continue;
    file.edits.push({ change: c, at: found, after: formatLiteral(c.to, found.text, meta.kind === 'color') });
  }
  const files: SaveFile[] = [];
  for (const [path, f] of byFile) {
    if (f.edits.length === 0) continue;
    const byLine = new Map<number, Edit[]>();
    for (const e of f.edits) {
      const line = lineAt(f.text, e.at.start)[0];
      byLine.set(line, [...(byLine.get(line) ?? []), e]);
    }
    const lines: SaveLine[] = [...byLine].sort((a, b) => a[0] - b[0]).map(([line, edits]) => {
      const [, s, end] = lineAt(f.text, edits[0]?.at.start ?? 0);
      const before = f.text.slice(s, end);
      let after = before;
      for (const e of [...edits].sort((a, b) => b.at.start - a.at.start)) after = after.slice(0, e.at.start - s) + e.after + after.slice(e.at.end - s);
      return { key: edits.map((e) => e.change.key).join(', '), line, before, after };
    });
    files.push({ path, lines });
  }
  return { preview: { ok: conflicts.length === 0 && refused.length === 0, files, conflicts, refused }, byFile };
}

/** What a save would change, without writing. */
export function previewSave(req: SaveRequest, o: SaveOptions): SavePreview {
  return plan(req, o.root).preview;
}

/** Checks, then writes every edit (all or nothing): on any conflict or refusal no file changes. */
export function save(req: SaveRequest, o: SaveOptions): SaveResult {
  const { preview, byFile } = plan(req, o.root);
  if (!preview.ok || o.dryRun) return { ...preview, written: false };
  for (const [rel, f] of byFile) {
    if (f.edits.length === 0) continue;
    let text = f.text;
    for (const e of [...f.edits].sort((a, b) => b.at.start - a.at.start)) text = text.slice(0, e.at.start) + e.after + text.slice(e.at.end);
    const abs = join(o.root, rel);
    const tmp = `${abs}.studio-save`;
    writeFileSync(tmp, text);
    renameSync(tmp, abs);
  }
  return { ...preview, written: true };
}
