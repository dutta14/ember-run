import { STAGE_TARGETS } from './definitions';
import { renderHtml } from './html';
import { fmt, renderMarkdown, reportModel } from './report';
import { summarize } from './summary';
import { measureRun } from './sweep';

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
