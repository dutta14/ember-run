/**
 * M9.7 guard: E2E specs never read changing game state in one await and assert on it in another (CONTRIBUTING,
 * "Tests"). The game runs in real time in the page, so a one-shot read can be stale by the time it is asserted
 * or acted on. This catches the pattern's mechanical forms; the rest is review.
 */
const SOURCES = import.meta.glob<string>('../e2e/*.ts', { query: '?raw', import: 'default', eager: true });

/** Locator reads that return once, with no retry. */
const ONE_SHOT = /^\??\.\s*(?:isVisible|isHidden|isEnabled|isDisabled|isChecked|isEditable|count|textContent|innerText|innerHTML|inputValue|getAttribute|allTextContents|allInnerTexts|boundingBox)\s*\(/;

/**
 * Reviewed exemptions: a hit is allowed only with a `// settled: <reason>` comment on its line or the line above,
 * whose reason starts with one of these (per file). A new exemption means editing this list, which gets reviewed.
 */
const EXEMPT: readonly { file: string; reason: string }[] = [
  { file: 'e2e/m3-feel.spec.ts', reason: 'a quiet-period detector, not a sleep' },
  { file: 'e2e/m3-feel.spec.ts', reason: 'restarts the 300 ms quiet window' },
  { file: 'e2e/m36-title.spec.ts', reason: 'the favicon link is static markup' },
];

/** A `// settled:` comment with a real reason (16+ characters), capturing the reason. */
const SETTLED = /\/\/\s*settled:\s*(\S.{15,})$/;

interface Rule {
  find: (code: string) => number[];
  why: string;
  justifiable: boolean;
  /** A one-shot read inside an `expect.poll(...)` callback is re-read until it holds: allowed. */
  pollable?: boolean;
}

/** `code` with comments and string/template contents blanked to spaces (newlines kept), so offsets and lines match. */
function blank(src: string): string {
  let out = '';
  let i = 0;
  const keepNl = (s: string): string => s.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const c = src[i]!;
    const two = src.slice(i, i + 2);
    let end = -1;
    if (two === '//') end = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
    else if (two === '/*') end = src.indexOf('*/', i + 2) === -1 ? src.length : src.indexOf('*/', i + 2) + 2;
    if (end >= 0) {
      out += keepNl(src.slice(i, end));
      i = end;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      // Quotes end at the line; templates can span lines.
      while (j < src.length && src[j] !== c && (c === '`' || src[j] !== '\n')) j += src[j] === '\\' ? 2 : 1;
      out += c + keepNl(src.slice(i + 1, j)) + (src[j] === c ? c : '');
      i = src[j] === c ? j + 1 : j;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/**
 * Offset of the first one-shot locator read called at the top level of the expression starting at `from` (not
 * inside an `evaluate(...)` callback or any other argument), or -1. The expression ends at a top-level `,` or `;`,
 * or at the `)` that closes its enclosing call.
 */
function topLevelOneShot(code: string, from: number): number {
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i]!;
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (--depth < 0) return -1;
    } else if (depth === 0 && (c === ',' || c === ';')) return -1;
    else if (depth === 0 && (c === '.' || c === '?') && ONE_SHOT.test(code.slice(i, i + 40))) return i;
  }
  return -1;
}

const each = (re: RegExp, code: string, at: (m: RegExpExecArray) => number): number[] => {
  const out: number[] = [];
  for (const m of code.matchAll(new RegExp(re.source, 'g'))) {
    const o = at(m as RegExpExecArray);
    if (o >= 0) out.push(o);
  }
  return out;
};

const RULES: readonly Rule[] = [
  {
    // `expect(await x.count())`, `expect.soft(\n  await x.getAttribute('y') ?? '',`, `expect(await x.count() + 1)`.
    find: (code) => each(/expect(?:\.soft)?\(\s*await\s+/, code, (m) => topLevelOneShot(code, m.index + m[0].length)),
    why: 'asserts a one-shot locator read; use a retrying assertion (await expect(locator).toBeVisible() / toHaveCount() / toHaveText() / toHaveAttribute()), expect.poll, or read in one page.evaluate',
    justifiable: false,
    pollable: true,
  },
  {
    // `const n = await x.count();` then asserted or acted on later; `const box = (await x.boundingBox())!`.
    find: (code) => each(/\b(?:const|let)\s+\w+\s*=\s*\(?\s*await\s+/, code, (m) => topLevelOneShot(code, m.index + m[0].length)),
    why: "stores a one-shot locator read to assert or act on later; poll it (expect.poll) or read in one page.evaluate, or say why the state can't change in a `// settled:` comment (and list it in EXEMPT)",
    justifiable: true,
    pollable: true,
  },
  {
    find: (code) => each(/\bwaitForTimeout\s*\(/, code, (m) => m.index),
    why: 'sleeps for wall-clock time; wait on settled state instead (expect.poll, until(), nextFrames(), fastForwardUntil(..., { pause: true }))',
    justifiable: false,
  },
  {
    // A bare or `window.`/`globalThis.` timer; not Playwright's `test.setTimeout(` / `testInfo.setTimeout(`.
    find: (code) =>
      each(/(?:^|[^.\w$])(?:setTimeout|setInterval)\s*\(|\b(?:window|globalThis)\.(?:setTimeout|setInterval)\s*\(/, code, (m) => m.index + m[0].search(/set(?:Timeout|Interval)|window|globalThis/)),
    why: "waits on wall-clock time; wait on settled state (expect.poll, until(), nextFrames()) or say why it's settled in a `// settled:` comment on this or the previous line (and list it in EXEMPT)",
    justifiable: true,
  },
];

/** [start, end) of every `expect.poll(...)` call's arguments. */
function pollSpans(code: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of code.matchAll(/\bexpect\s*\.\s*poll\s*\(/g)) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    for (; i < code.length && depth > 0; i++) {
      if ('([{'.includes(code[i]!)) depth++;
      else if (')]}'.includes(code[i]!)) depth--;
    }
    out.push([start, i]);
  }
  return out;
}

const lineOf = (code: string, offset: number): number => code.slice(0, offset).split('\n').length;

/** Reason of a `// settled:` comment on line `n` (1-based) or the line above, if it's an exemption listed for `file`. */
function exemption(file: string, lines: string[], n: number, exempt: readonly { file: string; reason: string }[]): string | null {
  for (const line of [lines[n - 1] ?? '', lines[n - 2] ?? '']) {
    const reason = SETTLED.exec(line)?.[1];
    const hit = reason && exempt.find((e) => e.file === file && reason.startsWith(e.reason));
    if (hit) return hit.reason;
  }
  return null;
}

/** Every banned read in `files` as "file:line: why", and the exemptions used. */
function scan(files: Record<string, string>, exempt = EXEMPT): { violations: string[]; used: Set<string> } {
  const violations: string[] = [];
  const used = new Set<string>();
  for (const [path, src] of Object.entries(files)) {
    const file = path.replace(/^(\.\.\/)+/, '');
    const code = blank(src);
    const lines = src.split('\n');
    const hits: [number, string][] = [];
    const polls = pollSpans(code);
    for (const rule of RULES) {
      for (const offset of rule.find(code)) {
        if (rule.pollable && polls.some(([a, b]) => offset >= a && offset < b)) continue;
        const n = lineOf(code, offset);
        const ok = rule.justifiable ? exemption(file, lines, n, exempt) : null;
        if (ok) used.add(`${file}|${ok}`);
        else hits.push([n, rule.why]);
      }
    }
    hits.sort((a, b) => a[0] - b[0]).forEach(([n, why]) => violations.push(`${file}:${n}: ${why}`));
  }
  return { violations, used };
}

describe('E2E read guard (M9.7)', () => {
  const why = (n: number): string => RULES[n]!.why;

  it('scans every E2E spec and the helpers', () => {
    const files = Object.keys(SOURCES);
    expect(files.filter((f) => f.endsWith('.spec.ts')).length).toBeGreaterThanOrEqual(20);
    expect(files).toContain('../e2e/helpers.ts');
  });

  it('no spec asserts or stores a one-shot locator read or waits on wall-clock time', () => {
    expect(scan(SOURCES).violations).toEqual([]);
  });

  it('every listed exemption is still in use', () => {
    const { used } = scan(SOURCES);
    expect(EXEMPT.filter((e) => !used.has(`${e.file}|${e.reason}`))).toEqual([]);
  });

  it('names the file and line of each one-shot read and sleep, including wrapped and trailing forms', () => {
    const planted = {
      '../e2e/x.spec.ts': [
        /* 1 */ 'expect(await page.locator(".a").isVisible()).toBe(true);',
        /* 2 */ "expect(await row.getAttribute('data-x'), 'msg').toBe('1');",
        /* 3 */ 'expect(',
        /* 4 */ '  await items.count(),',
        /* 5 */ "  'wrapped',",
        /* 6 */ ').toBe(3);',
        /* 7 */ "expect(await x.textContent() ?? '').toBe('a');",
        /* 8 */ 'expect(await x.count() + 1).toBe(2);',
        /* 9 */ 'expect.soft(await x.innerText()).toBe("a");',
        /* 10 */ 'expect(await panel.boundingBox()).not.toBeNull();',
        /* 11 */ 'const box = (await panel.boundingBox())!;',
        /* 12 */ 'let shown = await page.locator(".b").isVisible();',
        /* 13 */ 'await page.waitForTimeout(500);',
        /* 14 */ 'await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));',
        /* 15 */ 'window.setTimeout(done, 50);',
        /* 16 */ 'const id = setInterval(tick, 16);',
        /* 17 */ '// settled: too short',
        /* 18 */ 'setTimeout(done, 300);',
        /* 19 */ '// settled: a long enough reason, but not in the reviewed exemptions list',
        /* 20 */ 'setTimeout(done, 300);',
      ].join('\n'),
    };
    expect(scan(planted, []).violations).toEqual([
      `e2e/x.spec.ts:1: ${why(0)}`,
      `e2e/x.spec.ts:2: ${why(0)}`,
      `e2e/x.spec.ts:4: ${why(0)}`,
      `e2e/x.spec.ts:7: ${why(0)}`,
      `e2e/x.spec.ts:8: ${why(0)}`,
      `e2e/x.spec.ts:9: ${why(0)}`,
      `e2e/x.spec.ts:10: ${why(0)}`,
      `e2e/x.spec.ts:11: ${why(1)}`,
      `e2e/x.spec.ts:12: ${why(1)}`,
      `e2e/x.spec.ts:13: ${why(2)}`,
      `e2e/x.spec.ts:14: ${why(3)}`,
      `e2e/x.spec.ts:15: ${why(3)}`,
      `e2e/x.spec.ts:16: ${why(3)}`,
      `e2e/x.spec.ts:18: ${why(3)}`,
      `e2e/x.spec.ts:20: ${why(3)}`,
    ]);
  });

  it('allows retrying assertions, one-snapshot evaluates, test timeouts, comments, strings and listed exemptions', () => {
    const fine = {
      '../e2e/y.spec.ts': [
        "await expect(page.locator('.a')).toBeVisible();",
        'await expect(panel).not.toContainText(/grab/i, { useInnerText: true });',
        // Reads inside one page snapshot.
        "expect(await col.evaluate((el) => el.getAttribute('aria-hidden'))).toBe('true');",
        "expect(await page.evaluate(() => document.querySelector('.a')!.getAttribute('x')), 'm').toBe('1');",
        "expect(await col.evaluate((el) => (el as HTMLElement).inert || el.getAttribute('aria-hidden') === 'true')).toBe(true);",
        'const n = await page.evaluate(() => document.querySelectorAll(".a").length);',
        'await expect.poll(async () => (await panel.boundingBox())?.x).toBeGreaterThan(0);',
        'await expect',
        '  .poll(async () => {',
        '    const box = (await panel.boundingBox())!;',
        '    expect(await panel.isVisible()).toBe(true);',
        '    return box.y;',
        '  })',
        '  .toBe(0);',
        'test.setTimeout(120_000);',
        'test.info().setTimeout(60_000);',
        'testInfo.setTimeout(60_000);',
        '// never waitForTimeout(…) or setTimeout( in a comment',
        '/** nor expect(await x.count()) in a doc comment */',
        "const s = 'expect(await x.count()) and setTimeout( in a string';",
        '// settled: a long enough reason that is listed for this file',
        'let t = setTimeout(done, 300);',
        't = setTimeout(done, 300); // settled: a long enough reason that is listed for this file',
      ].join('\n'),
    };
    const exempt = [{ file: 'e2e/y.spec.ts', reason: 'a long enough reason' }];
    expect(scan(fine, exempt).violations).toEqual([]);
  });
});
