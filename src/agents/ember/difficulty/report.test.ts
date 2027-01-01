import { DIFFICULTY, STAGE_TARGETS } from './definitions';
import { renderHtml } from './html';
import { fmt, renderMarkdown, reportModel, VERDICT_TEXT } from './report';
import { summarize } from './summary';
import { measureRun, type SweepRecord } from './sweep';

const SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);
const summary = summarize(SEEDS.flatMap((seed) => ['autopilot', 'baseline', 'random'].map((p) => measureRun(seed, p, 'abc1234', 900))));
const model = reportModel(JSON.parse(JSON.stringify(summary)));
const md = renderMarkdown(model);
const html = renderHtml(model);
const IDS = new Set(STAGE_TARGETS.flat().map((t) => t.id));

const unescape = (s: string): string => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
const mdRows = (): string[][] =>
  md
    .split('\n')
    .filter((l) => l.startsWith('| '))
    .map((l) => l.slice(2, -2).split(' | '))
    .filter(([id]) => id !== undefined && IDS.has(id));
const htmlRows = (): string[][] =>
  [...html.matchAll(/<tr><th scope="row">([^<]*)<\/th>(.*?)<\/tr>/g)]
    .map((m) => [m[1] ?? '', ...[...(m[2] ?? '').matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((c) => unescape(c[1] ?? ''))])
    .filter(([id]) => id !== undefined && IDS.has(id));

describe('the report (PM §4, criteria 38–42)', () => {
  it('shows every target row with the same values and verdicts in report.md and report.html', () => {
    const rows = mdRows();
    expect(rows.length).toBeGreaterThanOrEqual(STAGE_TARGETS.flat().length);
    expect(htmlRows()).toEqual(rows);
  });

  it('shows end-of-run heat per policy with an All stages row, and its target and verdict, in both formats', () => {
    expect(model.endHeat.rows.filter((r) => r.cells[0] === 'All stages').map((r) => r.header)).toEqual(['autopilot', 'baseline', 'random', 'Target (autopilot)', 'Verdict (autopilot)']);
    expect(model.endHeat.rows.at(-2)?.cells).toContain('warnS ≥ 3');
    expect(md).toContain('## Heat at the end of a run');
    expect(html).toContain('<h2>Heat at the end of a run</h2>');
  });

  it('names the build, seeds, cap, policies and definitions in one header line, with no date or time', () => {
    expect(model.header).toBe(`Build abc1234 · seeds 1–21 (21) · cap 15 min · policies autopilot, baseline, random · definitions ${summary.definitions}`);
    expect(md).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/);
  });

  it('labels the verdict counts by who they judge, naming the row judged on the baseline (decision 54)', () => {
    const rows = summary.verdicts.stages.flat().length + summary.verdicts.endHeat.length + summary.verdicts.variety.length;
    expect(model.sits.counts).toMatch(new RegExp(`^Verdicts on ${rows} target rows, judged on autopilot except idle60 \\(baseline\\): within \\d+ · `));
    expect(md).toContain(`${model.sits.counts}.`);
    expect(md).not.toContain('Autopilot verdicts');
  });

  it('formats numbers once at output with a true minus and a dash for no value', () => {
    expect(fmt(-1.25, 'ratio')).toBe('−1.25');
    expect(fmt(12.345, 'pct')).toBe('12.3 %');
    expect(fmt(null, 'm')).toBe('—');
    expect(fmt(201.6, 'm')).toBe('202');
  });

  it('is one self-contained page: no script, no external request, light and dark colours', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<script|<link|@import|url\(|https?:\/\//i);
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain('<html lang="en">');
  });

  it('describes the survival chart for screen readers and keeps its data in a table', () => {
    expect(html).toMatch(/<svg role="img"[^>]*aria-describedby="curve-desc"/);
    expect(html).toContain('<title id="curve-title">Share of runs alive over time, by policy</title>');
    expect(html).toMatch(/<figcaption id="curve-desc">Autopilot: \d+ % alive at 300 s, \d+ % at 600 s; targets 75–95 % and 30–60 %\./);
    expect(html).toContain('<details><summary>Show the data</summary>');
    expect((html.match(/<polyline /g) ?? []).length).toBe(summary.policies.length);
    expect(html).toMatch(/<polyline class="line ref"(?![\s\S]*<polyline)/);
  });

  it('gives every table a caption and scoped headers', () => {
    const tables = (html.match(/<table>/g) ?? []).length;
    expect((html.match(/<caption>/g) ?? []).length).toBe(tables);
    expect(html).not.toMatch(/<th>/);
  });

  it('shows an error banner naming the runs that threw', () => {
    const bad = summarize([...SEEDS.map((seed) => measureRun(seed, 'autopilot', 'abc1234', 60)), measureRun(3, 'nope', 'abc1234', 60)]);
    const page = renderHtml(reportModel(bad));
    expect(page).toMatch(/role="alert"><strong>Errors:<\/strong> 1 run threw and is left out: seed 3 \(nope\): unknown policy/);
    expect(renderMarkdown(reportModel(bad))).toContain('1 run threw and is left out: seed 3 (nope): unknown policy');
  });
});

describe('the report at the edges (QA, PM §4–5, criteria 38–42)', () => {
  const errorRecord = (seed: number, policy: string, error: string): SweepRecord => ({ recordVersion: DIFFICULTY.RECORD_VERSION, seed, policy, build: 'abc1234', definitions: summary.definitions, error });

  it('prints the empty last stage with a caption saying no run reached 600 s, no data in every value, and survival judged below', () => {
    const t = model.stages[3]?.table;
    expect(t?.caption).toBe('Minute 10 on (600 s to the cap): no run reached 600 s (0 of 21 autopilot runs)');
    const ids = new Set(STAGE_TARGETS[3]?.map((x) => x.id));
    const targets = (t?.rows ?? []).filter((r) => ids.has(r.header) && !r.group && r.cells[1] !== '—');
    expect(targets.filter((r) => r.header !== 'aliveCap').map((r) => r.cells[3])).toEqual(targets.slice(0, -1).map(() => VERDICT_TEXT.noData));
    expect(targets.find((r) => r.header === 'aliveCap')?.cells.slice(2, 4)).toEqual(['0.0 %', '▼ below']);
    expect(html).toContain('<h2>Minute 10 on (600 s to the cap)</h2>');
  });

  it('renders the same pages from SUMMARY.json’s round trip as from the summary itself', () => {
    const direct = reportModel(summary);
    expect(renderHtml(direct)).toBe(html);
    expect(renderMarkdown(direct)).toBe(md);
  });

  it('escapes markup in an error message and a policy name in report.html', () => {
    const page = renderHtml(reportModel(summarize([...SEEDS.map((seed) => measureRun(seed, 'autopilot', 'abc1234', 60)), errorRecord(3, '<b>x</b>', 'bad <script>alert(1)</script> & "q"')])));
    expect(page).not.toMatch(/<script|<b>x/);
    expect(page).toContain('bad &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
    expect(page).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('escapes a pipe in a policy name so every report.md table row keeps its columns', () => {
    const page = renderMarkdown(reportModel(summarize([...SEEDS.map((seed) => measureRun(seed, 'autopilot', 'abc1234', 60)), errorRecord(3, 'a|b', 'x')])));
    const cols = (l: string): number => l.split(/(?<!\\)\|/).length;
    const tables = page.split('\n\n').map((b) => b.split('\n').filter((l) => l.startsWith('| '))).filter((ls) => ls.length > 0);
    expect(page).toContain('a\\|b');
    for (const ls of tables) expect(ls.map(cols)).toEqual(ls.map(() => cols(ls[0] ?? '')));
  });

  /** QA bug, fixed in decision 52: a line break in an error used to end the quote mid-message. */
  it('keeps a multi-line error message inside report.md’s Errors quote', () => {
    const page = renderMarkdown(reportModel(summarize([measureRun(1, 'autopilot', 'abc1234', 60), errorRecord(3, 'autopilot2', 'first line\nsecond line')])));
    const start = page.split('\n').findIndex((l) => l.startsWith('> **Errors:**'));
    expect(page.split('\n')[start + 1]?.startsWith('>')).toBe(true);
  });

  it('gives every header cell a scope and every body row a row header, inside a focusable scroll region', () => {
    const tables = html.match(/<table>[\s\S]*?<\/table>/g) ?? [];
    expect(tables.length).toBeGreaterThan(10);
    for (const t of tables) {
      const head = t.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? '';
      expect(head.match(/<th(?=[ >])(?! scope="col")/g)).toBeNull();
      const body = t.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
      for (const tr of body.match(/<tr>.*?<\/tr>/g) ?? []) expect(tr).toMatch(/^<tr><th scope="(row|rowgroup)"/);
    }
    expect((html.match(/<div class="scroll" role="region" aria-label="[^"]+" tabindex="0"><table>/g) ?? []).length).toBe(tables.length);
  });

  it('never shows a verdict by colour alone: every coloured cell carries its symbol and word', () => {
    const off = [...html.matchAll(/<td class="off">([^<]*)<\/td>/g)].map((m) => m[1]);
    expect(off.length).toBeGreaterThan(0);
    expect(off.filter((v) => v !== VERDICT_TEXT.above && v !== VERDICT_TEXT.below)).toEqual([]);
    expect(html).not.toMatch(/<td[^>]*>(within|above|below)<\/td>/);
  });

  it('fits a 390 px screen: a viewport meta, a capped column, and wide tables scrolling inside their own box', () => {
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toMatch(/main \{ max-width: 72rem;/);
    expect(html).toMatch(/\.scroll \{ overflow-x: auto;/);
  });

  /** QA bug, fixed in decision 52: an unbroken error token (a long path) used to widen the page at 390 px. */
  it('wraps a long unbroken error message in the banner rather than widening the page', () => {
    expect(html).toMatch(/\.banner \{[^}]*overflow-wrap: (anywhere|break-word)/);
  });

  it('meets WCAG AA contrast in both colour schemes: text 4.5:1, rules and chart marks 3:1', () => {
    const lum = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
    };
    const ratio = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const sets = [...html.matchAll(/:root \{ color-scheme: light dark;([^}]*)\}|:root \{([^}]*)\}/g)].map((m) => Object.fromEntries([...(m[1] ?? m[2] ?? '').matchAll(/--(\w+): (#[0-9a-f]{6})/g)].map((v) => [v[1], v[2]])) as Record<string, string>);
    expect(sets).toHaveLength(2);
    for (const c of sets) {
      for (const fg of ['text', 'muted', 'accent']) expect(ratio(c[fg] ?? '', c.bg ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.text ?? '', c.band ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.rule ?? '', c.bg ?? '')).toBeGreaterThanOrEqual(3);
    }
  });
});
