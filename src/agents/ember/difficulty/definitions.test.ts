import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { definitionsHash, END_HEAT_TARGETS, STAGE_TARGETS, targetText, VARIETY_TARGETS, type Target } from './definitions';

const DOC = readFileSync(join(__dirname, '../../../../docs/design/systems.md'), 'utf8');

/** §3.11's tables in order: each row's ID, metric and target cells. */
function docTables(): { id: string; metric: string; target: string }[][] {
  const section = DOC.slice(DOC.indexOf('## 3.11 Difficulty curve'), DOC.indexOf('\n## ', DOC.indexOf('## 3.11 Difficulty curve') + 1));
  return section
    .split('\n### ')
    .slice(1)
    .map((block) =>
      block
        .split('\n')
        .filter((l) => l.startsWith('| `'))
        .map((l) => {
          const [id = '', metric = '', target = ''] = l.split(' | ').map((c) => c.replace(/^\| /, '').trim());
          return { id: id.replaceAll('`', ''), metric, target };
        }),
    );
}

const codeRow = (t: Target): { id: string; metric: string; target: string } => ({ id: t.id, metric: t.metric, target: targetText(t) });

describe('targets in code agree with systems.md §3.11 (decision 26)', () => {
  it('has the four stage tables, the heat-death table and the variety table, row for row: ID, metric and target', () => {
    const tables = docTables();
    expect(tables).toHaveLength(STAGE_TARGETS.length + 2);
    expect(tables.slice(0, STAGE_TARGETS.length)).toEqual(STAGE_TARGETS.map((ts) => ts.map(codeRow)));
    expect(tables.at(-2)).toEqual(END_HEAT_TARGETS.map(codeRow));
    expect(tables.at(-1)).toEqual(VARIETY_TARGETS.map(codeRow));
  });

  it('writes targets the way the doc does', () => {
    const [first] = STAGE_TARGETS;
    const text = (id: string): string => targetText(first?.find((t) => t.id === id) as Target);
    expect([text('spread'), text('gap'), text('heatWarn'), text('alive60'), text('chase')]).toEqual(['2.5–5.5', '30–80 · ≥ 15', '≤ 0.5 %', '≥ 99 %', '0.40–0.80']);
  });

  it('names the definitions by a stable hash (bump RECORD_VERSION with any change that alters records)', () => {
    expect(definitionsHash()).toMatch(/^[0-9a-f]{8}$/);
    expect(definitionsHash()).toBe(definitionsHash());
  });
});
