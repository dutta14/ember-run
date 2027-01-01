import { DIFFICULTY } from './definitions';
import type { ReportModel, Row, Table } from './report';
import { VERDICT_TEXT } from './report';

/**
 * `report.html`: one self-contained page (PM §4, criterion 42): inline CSS and SVG, no script, no external request,
 * no web font; light and dark colour sets, every text pair at least 4.5:1 and rules and lines at least 3:1.
 */
const CSS = `
:root { color-scheme: light dark; --text: #1a1a1a; --bg: #ffffff; --muted: #4d4d4d; --rule: #767676; --accent: #a3321a; --band: #f2f2f2; }
@media (prefers-color-scheme: dark) { :root { --text: #e8e8e8; --bg: #121212; --muted: #b8b8b8; --rule: #8c8c8c; --accent: #ff9b85; --band: #1e1e1e; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1rem 4rem; }
h1 { font-size: 1.6rem; line-height: 1.25; margin: 0 0 .5rem; }
h2 { font-size: 1.25rem; margin: 2.5rem 0 .75rem; padding-top: .75rem; border-top: 1px solid var(--rule); }
p, li, dd { max-width: 70ch; }
.meta { color: var(--muted); }
.banner { border: 2px solid var(--accent); padding: .75rem 1rem; overflow-wrap: anywhere; white-space: pre-line; }
.scroll { overflow-x: auto; margin: 0 0 1.5rem; }
.scroll:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; }
table { border-collapse: collapse; font-size: .9rem; }
caption { text-align: left; font-weight: 600; padding: 0 0 .5rem; }
th, td { padding: .35rem .6rem; border-bottom: 1px solid var(--rule); vertical-align: top; }
thead th { text-align: right; white-space: nowrap; }
thead th:first-child, th[scope="row"], th[scope="rowgroup"], td.text, thead th.text { text-align: left; }
td { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
td.text { white-space: normal; min-width: 14rem; }
th[scope="rowgroup"] { background: var(--band); font-style: italic; }
.off { color: var(--accent); font-weight: 600; }
figure { margin: 0 0 1rem; }
svg { width: 100%; height: auto; max-width: 48rem; display: block; color: var(--text); }
svg text { fill: var(--text); font: 12px system-ui, sans-serif; }
svg .axis, svg .stage { stroke: var(--rule); }
svg .stage { stroke-dasharray: 4 4; }
svg .line { fill: none; stroke: var(--text); stroke-width: 1.5; }
svg .line.ref { stroke-width: 3.5; }
svg .target { stroke: var(--accent); stroke-linecap: butt; }
details { margin: 0 0 1.5rem; }
summary { cursor: pointer; }
dt { font-weight: 600; margin-top: .75rem; }
dd { margin-left: 0; overflow-wrap: anywhere; }
code { font-size: .9em; }
`;

const DASHES = ['', '8 4', '2 4', '12 4 2 4', '4 6', '16 6', '6 2'];

const esc = (s: string): string => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const OFF = new Set([VERDICT_TEXT.above, VERDICT_TEXT.below]);

function row(r: Row, textCols: number): string {
  const cells = r.cells.map((c, i) => `<td${i < textCols ? ' class="text"' : OFF.has(c) ? ' class="off"' : ''}>${esc(c)}</td>`).join('');
  return `<tr><th scope="row">${esc(r.header)}</th>${cells}</tr>`;
}

function table(t: Table): string {
  const tc = t.textCols ?? 0;
  const head = t.head.map((h, i) => `<th scope="col"${i > 0 && i <= tc ? ' class="text"' : ''}>${esc(h)}</th>`).join('');
  const body = t.rows
    .map((r) => (r.group ? `<tr><th scope="rowgroup" colspan="${t.head.length}">${esc(r.group)}</th></tr>` : '') + row(r, tc))
    .join('\n');
  return `<div class="scroll" role="region" aria-label="${esc(t.caption)}" tabindex="0"><table><caption>${esc(t.caption)}</caption><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table></div>`;
}

const n1 = (x: number): string => x.toFixed(1);

function chart(m: ReportModel['curve']): string {
  const C = DIFFICULTY.CHART;
  const capS = DIFFICULTY.SURVIVAL_AT.at(-1) ?? 0;
  const plotW = C.W - C.LEFT - C.RIGHT;
  const plotH = C.H - C.TOP - C.BOTTOM;
  const x = (s: number): number => C.LEFT + (s / capS) * plotW;
  const y = (p: number): number => C.TOP + (1 - p / DIFFICULTY.PCT) * plotH;
  const parts: string[] = [];
  for (let p = 0; p <= DIFFICULTY.PCT; p += C.TICK_PCT) {
    parts.push(`<line class="axis" x1="${C.LEFT}" x2="${C.LEFT + plotW}" y1="${n1(y(p))}" y2="${n1(y(p))}" stroke-opacity="${p === 0 ? 1 : 0.35}"/>`);
    parts.push(`<text x="${C.LEFT - C.LABEL_GAP}" y="${n1(y(p) + C.TEXT_DY)}" text-anchor="end">${p} %</text>`);
  }
  for (const s of [0, ...DIFFICULTY.STAGE_STARTS.slice(1), capS]) {
    parts.push(`<text x="${n1(x(s))}" y="${C.H - C.BOTTOM / 2}" text-anchor="middle">${s} s</text>`);
  }
  const stageNames = ['2–5 min', '5–10 min', '10+ min'];
  DIFFICULTY.STAGE_STARTS.slice(1).forEach((s, i) => {
    parts.push(`<line class="stage" x1="${n1(x(s))}" x2="${n1(x(s))}" y1="${C.TOP}" y2="${C.TOP + plotH}"/>`);
    parts.push(`<text x="${n1(x(s) + C.TEXT_DY)}" y="${C.TOP + C.LABEL_H}">${stageNames[i] ?? ''}</text>`);
  });
  for (const t of m.targets) {
    parts.push(`<line class="target" stroke-width="${C.TARGET_W}" x1="${n1(x(t.atS))}" x2="${n1(x(t.atS))}" y1="${n1(y(t.max))}" y2="${n1(y(t.min))}"><title>Target at ${t.atS} s: ${t.min}–${t.max} %</title></line>`);
  }
  const ordered = [...m.lines.filter((l) => l.policy !== m.reference), ...m.lines.filter((l) => l.policy === m.reference)];
  const labels = ordered.map((l) => ({ policy: l.policy, y: y(l.points.at(-1) ?? 0) })).sort((a, b) => a.y - b.y || (a.policy < b.policy ? -1 : 1));
  for (let i = labels.length - 2; i >= 0; i--) {
    const a = labels[i];
    const b = labels[i + 1];
    if (a && b && b.y - a.y < C.LABEL_H) a.y = b.y - C.LABEL_H;
  }
  for (const l of ordered) {
    const i = m.lines.indexOf(l);
    const pts = l.points.map((p, k) => `${n1(x(k * DIFFICULTY.CURVE_STEP_S))},${n1(y(p))}`).join(' ');
    const dash = DASHES[i % DASHES.length] ?? '';
    parts.push(`<polyline class="line${l.policy === m.reference ? ' ref' : ''}"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${pts}"/>`);
  }
  for (const lab of labels) parts.push(`<text x="${C.LEFT + plotW + C.LABEL_GAP}" y="${n1(lab.y + C.TEXT_DY)}">${esc(lab.policy)}</text>`);
  return [
    `<figure><svg role="img" viewBox="0 0 ${C.W} ${C.H}" aria-labelledby="curve-title" aria-describedby="curve-desc">`,
    `<title id="curve-title">${esc(m.title)}</title>`,
    ...parts,
    '</svg>',
    `<figcaption id="curve-desc">${esc(m.summary)} Lines are told apart by dash pattern and the label at each line's end; autopilot is the thick solid line. Bars mark the survival targets.</figcaption></figure>`,
  ].join('\n');
}

const dl = (items: readonly { readonly term: string; readonly text: string }[]): string =>
  `<dl>${items.map((d) => `<dt>${esc(d.term)}</dt><dd>${esc(d.text)}</dd>`).join('\n')}</dl>`;

export function renderHtml(m: ReportModel): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(m.title)}</title>`,
    `<style>${CSS}</style>`,
    '</head>',
    '<body><main>',
    `<h1>${esc(m.title)}</h1>`,
    `<p class="meta">${esc(m.header)}</p>`,
    `<p>${esc(m.provisional)}</p>`,
    m.errors ? `<p class="banner" role="alert"><strong>Errors:</strong> ${esc(m.errors)}</p>` : '',
    '<h2>Where the build sits</h2>',
    `<p>${esc(m.sits.counts)}.</p>`,
    m.sits.gaps.length ? `<ul>${m.sits.gaps.map((g) => `<li>${esc(g)}</li>`).join('\n')}</ul>` : '',
    '<h2>How long runs last</h2>',
    table(m.survival),
    chart(m.curve),
    `<details><summary>Show the data</summary>${table(m.curve.data)}</details>`,
    table(m.entry),
    ...m.stages.flatMap((s) => [`<h2>${esc(s.heading)}</h2>`, table(s.table)]),
    '<h2>Refuge spacing by distance</h2>',
    table(m.bands),
    '<h2>Heat at the end of a run</h2>',
    table(m.endHeat),
    '<h2>Decision variety (first 300 s)</h2>',
    table(m.variety),
    '<h3>Most common openings</h3>',
    ...m.openings.map(table),
    '<h3>Token legend</h3>',
    dl(m.legend),
    '<h2>How play style moves the curve</h2>',
    table(m.personas),
    '<h2>How each number is measured</h2>',
    dl(m.definitions),
    `<ul>${m.links.map((l) => `<li><code>${esc(l)}</code></li>`).join('\n')}</ul>`,
    '</main></body>',
    '</html>',
  ]
    .filter((line) => line !== '')
    .join('\n')
    .concat('\n');
}
