/**
 * M9.7 guard: E2E specs never read changing game state in one await and assert on it in another (CONTRIBUTING,
 * "Tests"). The game runs in real time in the page, so a one-shot read can be stale by the time it is asserted
 * or acted on. This catches the pattern's mechanical forms; the rest is review.
 */
const SOURCES = import.meta.glob<string>('../e2e/*.ts', { query: '?raw', import: 'default', eager: true });

/** Locator reads that return once, with no retry. */
const ONE_SHOT = 'isVisible|isHidden|isEnabled|isDisabled|isChecked|isEditable|count|textContent|innerText|innerHTML|inputValue|getAttribute|allTextContents|allInnerTexts';

interface Rule {
  re: RegExp;
  why: string;
  /** A `// settled:` comment on the same or the previous line says why the wait is on settled state. */
  justifiable: boolean;
}

const RULES: readonly Rule[] = [
  {
    // The read is the whole asserted value: `expect(await x.count()).toBe(…)`, `expect(await x.getAttribute('y'), 'msg')`.
    re: new RegExp(`expect\\(\\s*await\\s+[^;]*?\\.(?:${ONE_SHOT})\\([^()]*\\)\\s*[,)]`),
    why: 'asserts a one-shot locator read; use a retrying assertion (await expect(locator).toBeVisible() / toHaveCount() / toHaveText() / toHaveAttribute()), or expect.poll',
    justifiable: false,
  },
  {
    re: /\bwaitForTimeout\s*\(/,
    why: 'sleeps for wall-clock time; wait on settled state instead (expect.poll, until(), nextFrames(), fastForwardUntil(..., { pause: true }))',
    justifiable: false,
  },
  {
    // `setTimeout(` or `window.setTimeout(`, but not Playwright's `test.setTimeout(`.
    re: /(?<!\btest\.)\bsetTimeout\s*\(/,
    why: "waits on wall-clock time; wait on settled state (expect.poll, until(), nextFrames()) or say why it's settled in a `// settled:` comment on this or the previous line",
    justifiable: true,
  },
];

const SETTLED = /\/\/\s*settled:/;

/** Code on a line, without a trailing `// comment` (a `//` after whitespace, so URLs in strings stay). */
const code = (line: string): string => {
  const t = line.trimStart();
  if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return '';
  return line.replace(/(^|\s)\/\/.*$/, '');
};

/** Every banned line in `files`, as "file:line: why". */
function violations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    const lines = src.split('\n');
    lines.forEach((line, i) => {
      const c = code(line);
      for (const rule of RULES) {
        if (!rule.re.test(c)) continue;
        if (rule.justifiable && (SETTLED.test(line) || SETTLED.test(lines[i - 1] ?? ''))) continue;
        out.push(`${file.replace(/^(\.\.\/)+/, '')}:${i + 1}: ${rule.why}`);
      }
    });
  }
  return out;
}

describe('E2E read guard (M9.7)', () => {
  it('scans every E2E spec and the helpers', () => {
    const files = Object.keys(SOURCES);
    expect(files.filter((f) => f.endsWith('.spec.ts')).length).toBeGreaterThanOrEqual(20);
    expect(files).toContain('../e2e/helpers.ts');
  });

  it('no spec asserts a one-shot locator read or waits on wall-clock time', () => {
    expect(violations(SOURCES)).toEqual([]);
  });

  it('names the file and line of each one-shot assertion and sleep', () => {
    const planted = {
      '../e2e/x.spec.ts': [
        'expect(await page.locator(".a").isVisible()).toBe(true);',
        "expect(await row.getAttribute('data-x'), 'msg').toBe('1');",
        'expect(await items.count()).toBe(3);',
        "expect(await panel.innerText()).not.toMatch(/grab/i);",
        'await page.waitForTimeout(500);',
        'await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));',
        'window.setTimeout(done, 50);',
      ].join('\n'),
    };
    const why = (n: number): string => RULES[n]!.why;
    expect(violations(planted)).toEqual([
      `e2e/x.spec.ts:1: ${why(0)}`,
      `e2e/x.spec.ts:2: ${why(0)}`,
      `e2e/x.spec.ts:3: ${why(0)}`,
      `e2e/x.spec.ts:4: ${why(0)}`,
      `e2e/x.spec.ts:5: ${why(1)}`,
      `e2e/x.spec.ts:6: ${why(2)}`,
      `e2e/x.spec.ts:7: ${why(2)}`,
    ]);
  });

  it('allows retrying assertions, one-snapshot evaluates, test timeouts, comments and justified waits', () => {
    const fine = {
      '../e2e/y.spec.ts': [
        "await expect(page.locator('.a')).toBeVisible();",
        "await expect(panel).not.toContainText(/grab/i, { useInnerText: true });",
        // A read inside one page snapshot, compared in the page.
        "expect(await col.evaluate((el) => el.inert || el.getAttribute('aria-hidden') === 'true')).toBe(true);",
        'test.setTimeout(120_000);',
        '// never waitForTimeout(…): wait on state',
        ' * or setTimeout( in a doc comment',
        '// settled: a quiet-period detector; each mutation restarts it',
        'let t = setTimeout(done, 300);',
        't = setTimeout(done, 300); // settled: restarts the quiet window',
      ].join('\n'),
    };
    expect(violations(fine)).toEqual([]);
  });
});
