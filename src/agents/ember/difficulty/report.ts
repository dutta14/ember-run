import { DIFFICULTY, END_HEAT_TARGETS, STAGE_TARGETS, targetText, TOKENS, VARIETY_TARGETS, type Target, type Unit, type ValueKey } from './definitions';
import { STAGE_COUNT } from './stage';
import type { Spread3 } from './stats';
import { REFERENCE, varietyValue, type EndHeatSummary, type PolicySummary, type RowVerdict, type Stat, type Summary, type Verdict } from './summary';

/**
 * The report as tables of display strings (PM §4), built from `SUMMARY.json` alone. `report.md` and `report.html`
 * both render this one model, so they can't disagree on a number (PM criterion 38).
 */
export interface Row {
  readonly header: string;
  readonly cells: readonly string[];
  /** A row header that starts a group, such as "Reported, no target". */
  readonly group?: string;
}

export interface Table {
  readonly caption: string;
  /** Leading cells (after the row header) that are words, left-aligned; the rest are numbers. */
  readonly textCols?: number;
  readonly head: readonly string[];
  readonly rows: readonly Row[];
}

export interface CurveLine {
  readonly policy: string;
  /** Share alive (%) at every `CURVE_STEP_S`. */
  readonly points: readonly number[];
}

export interface ReportModel {
  readonly title: string;
  readonly header: string;
  readonly provisional: string;
  readonly errors: string | null;
  readonly sits: { readonly counts: string; readonly gaps: readonly string[] };
  readonly survival: Table;
  readonly curve: {
    readonly title: string;
    readonly summary: string;
    readonly lines: readonly CurveLine[];
    readonly reference: string;
    readonly targets: readonly { readonly atS: number; readonly min: number; readonly max: number }[];
    readonly data: Table;
  };
  readonly entry: Table;
  readonly stages: readonly { readonly heading: string; readonly table: Table }[];
  readonly bands: Table;
  readonly endHeat: Table;
  readonly variety: Table;
  readonly openings: readonly Table[];
  readonly legend: readonly { readonly term: string; readonly text: string }[];
  readonly personas: Table;
  readonly definitions: readonly { readonly term: string; readonly text: string }[];
  readonly links: readonly string[];
}

export const STAGE_HEADINGS = ['The first minute (0–60 s)', 'Minutes 2–5 (60–300 s)', 'Minutes 5–10 (300–600 s)', 'Minute 10 on (600 s to the cap)'];
const STAGE_SHORT = ['The first minute', 'Minutes 2–5', 'Minutes 5–10', 'Minute 10 on'];
const PERSONAS = ['cautious', 'greedy', 'fast'];
const VARIETY_POLICIES = [REFERENCE, 'random', 'baseline'];

export const VERDICT_TEXT: Readonly<Record<Verdict, string>> = {
  within: '✓ within',
  above: '▲ above',
  below: '▼ below',
  tooFew: `n < ${DIFFICULTY.MIN_ENTRANTS}`,
  noData: '— no data',
};
const VERDICT_NAME: Readonly<Record<Verdict, string>> = { within: 'within', above: 'above', below: 'below', tooFew: 'too few runs', noData: 'no data' };

const SUFFIX: Readonly<Partial<Record<Unit, string>>> = { pct: ' %' };

/** A number at its unit's display precision (PM §4): true minus sign, "—" for no value. */
export function fmt(v: number | null | undefined, unit: Unit, suffix = true): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const s = v.toFixed(DIFFICULTY.DIGITS[unit]);
  const signed = /^-0(\.0*)?$/.test(s) ? s.slice(1) : s.replace('-', '−');
  return signed + (suffix ? (SUFFIX[unit] ?? '') : '');
}

const count = (n: number, of: number): string => `${n} of ${of}`;
const share = (n: number, of: number): string => (of === 0 ? '—' : fmt((n / of) * DIFFICULTY.PCT, 'pct'));
const s3 = (x: Spread3, unit: Unit): string =>
  x.median === null ? '—' : `${fmt(x.median, unit)} (${fmt(x.p10, unit)}–${fmt(x.p90, unit)})`;

/** The measured cell of a row: each part's value, joined as §3.11 joins the targets. */
const valueText = (parts: readonly { readonly v: number | null }[], unit: Unit): string => parts.map((p) => fmt(p.v, unit)).join(' · ');
const nText = (parts: readonly { readonly n: number }[]): string => [...new Set(parts.map((p) => String(p.n)))].join(' · ');

function policyValue(summary: Summary, p: PolicySummary | undefined, s: number, t: Target): string {
  if (!p) return '—';
  const stat = (k: ValueKey): Stat | undefined => {
    if (k === 'spacingMedian' || k === 'spacingP10' || k === 'spacingP90' || k === 'firstRefugeAt') {
      const row = summary.verdicts.stages[s]?.find((r) => r.id === t.id);
      return row?.parts.find((x) => x.value === k);
    }
    return p.stages[s]?.values[k];
  };
  return valueText(t.parts.map((part) => ({ v: stat(part.value)?.v ?? null })), t.unit);
}

const others = (summary: Summary): string[] => summary.policies.filter((p) => p !== REFERENCE);

const REPORTED: readonly { readonly key: ValueKey; readonly label: string; readonly unit: Unit; readonly tail?: boolean }[] = [
  { key: 'chaseSpeed', label: 'Chase speed, fire head net advance (m/s, median per run)', unit: 'speed' },
  { key: 'spots', label: 'Spot fires per run (median)', unit: 'count' },
  { key: 'rubberBands', label: 'Rubber-band ignitions per run (median)', unit: 'count' },
  { key: 'noFire', label: 'No-fire seconds (all runs)', unit: 'count' },
  { key: 'quietTail', label: 'Quiet tail, last decision to the run\'s end (s): median · longest', unit: 's', tail: true },
];

function stageTable(summary: Summary, s: number): Table {
  const ref = summary.byPolicy[REFERENCE];
  const rest = others(summary);
  const stage = ref?.stages[s];
  const rows: Row[] = (STAGE_TARGETS[s] ?? []).map((t, i) => {
    const v = summary.verdicts.stages[s]?.[i] as RowVerdict;
    const judged = t.policy ? ` (${t.policy})` : '';
    return {
      header: t.id,
      cells: [
        t.metric.replaceAll('`', ''),
        targetText(t),
        valueText(v.parts, t.unit) + judged,
        VERDICT_TEXT[v.verdict],
        nText(v.parts),
        ...rest.map((p) => policyValue(summary, summary.byPolicy[p], s, t)),
      ],
    };
  });
  const targetIds = new Set((STAGE_TARGETS[s] ?? []).flatMap((t) => t.parts.map((x) => x.value)));
  const reported = REPORTED.filter((r) => !targetIds.has(r.key)).map((r, i): Row => {
    const cell = (p: PolicySummary | undefined): string => {
      const st = p?.stages[s]?.values[r.key];
      return r.tail ? `${fmt(st?.v, r.unit)} · ${fmt(st?.max, r.unit)}` : fmt(st?.v, r.unit);
    };
    const st = ref?.stages[s]?.values[r.key];
    return {
      header: r.key,
      group: i === 0 ? 'Reported, no target' : undefined,
      cells: [r.label, '—', cell(ref), '', String(st?.n ?? 0), ...rest.map((p) => cell(summary.byPolicy[p]))],
    };
  });
  const n = stage?.entrants ?? 0;
  const runs = ref?.runs ?? 0;
  const caption =
    n === 0
      ? `${STAGE_HEADINGS[s]}: no run reached ${DIFFICULTY.STAGE_STARTS[s]} s (0 of ${runs} ${REFERENCE} runs)`
      : `${STAGE_HEADINGS[s]}: ${count(n, runs)} ${REFERENCE} runs entered; distance at entry ${s3(stage?.entry ?? { median: null, p10: null, p90: null, n: 0 }, 'm')} m`;
  return { caption, textCols: 2, head: ['ID', 'Metric', 'Target', REFERENCE, 'Verdict', 'n', ...rest], rows: [...rows, ...reported] };
}

function survivalTable(summary: Summary): Table {
  const ends = DIFFICULTY.SURVIVAL_AT;
  const alive = STAGE_TARGETS.map((ts) => ts.find((t) => t.parts[0]?.value === 'alive' && !t.policy));
  const target: Row = { header: `Target (${REFERENCE})`, cells: [...alive.map((t) => (t ? targetText(t) : '—')), '—', '—'] };
  const rows = summary.policies.map((p): Row => {
    const x = summary.byPolicy[p] as PolicySummary;
    return {
      header: p,
      cells: [
        ...ends.map((_, i) => `${share(x.alive[i] ?? 0, x.runs)} (${count(x.alive[i] ?? 0, x.runs)})`),
        fmt(x.medianEnd, 's'),
        `heat ${x.causes.heat} · cap ${x.causes.cap} · other ${x.causes.other}`,
      ],
    };
  });
  return {
    caption: `Runs alive at each stage's end, of ${summary.seeds.count} seeds per policy`,
    textCols: 0,
    head: ['Policy', ...ends.map((b) => `Alive at ${b} s`), 'Median end (s)', 'End causes'],
    rows: [target, ...rows],
  };
}

function curveModel(summary: Summary): ReportModel['curve'] {
  const lines = summary.policies.map((p) => {
    const x = summary.byPolicy[p] as PolicySummary;
    return { policy: p, points: x.curve.map((n) => (x.runs === 0 ? 0 : (n / x.runs) * DIFFICULTY.PCT)) };
  });
  const step = DIFFICULTY.CURVE_TABLE_STEP_S / DIFFICULTY.CURVE_STEP_S;
  const times = (lines[0]?.points ?? []).map((_, i) => i * DIFFICULTY.CURVE_STEP_S).filter((_, i) => i % step === 0);
  const targets = STAGE_TARGETS.flatMap((ts, s) => {
    const t = ts.find((x) => x.parts[0]?.value === 'alive' && !x.policy)?.parts[0];
    return t ? [{ atS: DIFFICULTY.SURVIVAL_AT[s] ?? 0, min: t.min ?? 0, max: t.max ?? DIFFICULTY.PCT }] : [];
  });
  const ref = summary.byPolicy[REFERENCE];
  const at = (i: number): string => (ref && ref.runs > 0 ? `${Math.round(((ref.alive[i] ?? 0) / ref.runs) * DIFFICULTY.PCT)} %` : '—');
  const t300 = STAGE_TARGETS[1]?.find((t) => t.id === 'alive300');
  const t600 = STAGE_TARGETS[2]?.find((t) => t.id === 'alive600');
  return {
    title: 'Share of runs alive over time, by policy',
    summary: `Autopilot: ${at(1)} alive at ${DIFFICULTY.SURVIVAL_AT[1]} s, ${at(2)} at ${DIFFICULTY.SURVIVAL_AT[2]} s; targets ${t300 ? targetText(t300) : '—'} and ${t600 ? targetText(t600) : '—'}.`,
    lines,
    reference: REFERENCE,
    targets,
    data: {
      caption: 'Share of runs alive (%), every 60 s',
      head: ['Time (s)', ...lines.map((l) => l.policy)],
      rows: times.map((t) => ({ header: String(t), cells: lines.map((l) => fmt(l.points[t / DIFFICULTY.CURVE_STEP_S], 'pct')) })),
    },
  };
}

function entryTable(summary: Summary): Table {
  return {
    caption: 'Distance at each stage\'s entry (m): median (p10–p90), over the runs that entered it',
    head: ['Policy', ...STAGE_SHORT],
    rows: summary.policies.map((p) => ({ header: p, cells: (summary.byPolicy[p]?.stages ?? []).map((s) => s3(s.entry, 'm')) })),
  };
}

function bandsTable(summary: Summary): Table {
  return {
    caption: 'Terrain refuge spacing, edge to edge (m), per 500 m band of the earlier refuge; the same for every policy',
    head: ['Band (m)', 'Pairs', 'Median', 'p10', 'p90'],
    rows: summary.spacing.bands.map((b) => ({
      header: `${b.fromM}–${b.fromM + DIFFICULTY.BAND_M}`,
      cells: [String(b.n), fmt(b.median, 'm'), fmt(b.p10, 'm'), fmt(b.p90, 'm')],
    })),
  };
}

/** Heat deaths by the stage they happened in, then over all of them, per policy (decision 46b). */
function endHeatTable(summary: Summary): Table {
  const cells = (e: EndHeatSummary): string[] => {
    const w = e.values.warnS;
    return [
      String(e.deaths),
      fmt(e.values.heatMean?.v, 'heat'),
      fmt(e.values.heatP90?.v, 'heat'),
      fmt(e.values.heatWarn?.v, 'pct'),
      fmt(w?.v, 's'),
      `${fmt(w?.p10, 's')}–${fmt(w?.p90, 's')}`,
    ];
  };
  const rows = summary.policies.flatMap((p): Row[] => {
    const e = summary.byPolicy[p]?.endHeat;
    if (!e) return [];
    const byStage = e.stages.flatMap((st, s): Row[] => (st.deaths === 0 ? [] : [{ header: p, cells: [STAGE_SHORT[s] ?? '', ...cells(st)] }]));
    return [...byStage, { header: p, cells: ['All stages', ...cells(e.all)] }];
  });
  const targets = END_HEAT_TARGETS.map((t, i): Row[] => {
    const v = summary.verdicts.endHeat[i];
    const text = `${t.id} ${targetText(t)}`;
    return [
      { header: `Target (${REFERENCE})`, group: 'Judged', cells: ['All stages', '', '', '', '', text, ''] },
      { header: `Verdict (${REFERENCE})`, cells: ['All stages', '', '', '', '', v ? VERDICT_TEXT[v.verdict] : '—', ''] },
    ];
  });
  return {
    caption: `Runs that end in heat: the fox's heat over their last ${DIFFICULTY.END_HEAT_S} s, by the stage they ended in`,
    textCols: 1,
    head: ['Policy', 'Ended in', 'Heat deaths', 'Mean heat', 'p90 heat', 'At or above warning', 'Warning time (s), median', 'p10–p90'],
    rows: [...rows, ...targets.flat()],
  };
}

function varietyTable(summary: Summary): Table {
  const ps = VARIETY_POLICIES.filter((p) => summary.byPolicy[p]);
  const target: Row = { header: `Target (${REFERENCE})`, cells: ['—', ...VARIETY_TARGETS.map(targetText), '—'] };
  const verdicts = summary.verdicts.variety;
  const verdictRow: Row = { header: `Verdict (${REFERENCE})`, cells: ['', ...verdicts.map((v) => VERDICT_TEXT[v.verdict]), ''] };
  const rows = ps.map((p): Row => {
    const v = (summary.byPolicy[p] as PolicySummary).variety;
    return { header: p, cells: [String(v.n), ...VARIETY_TARGETS.map((t) => fmt(varietyValue(v, t.parts[0]?.value ?? 'modal'), t.unit)), String(v.short)] };
  });
  return {
    caption: `Decision variety over each policy's first-${DIFFICULTY.VARIETY_PREFIX} openings (first ${DIFFICULTY.VARIETY_WINDOW_S} s)`,
    head: ['Policy', 'N', 'Modal share', 'Distinct share', 'Entropy', 'Edit distance', `Fewer than ${DIFFICULTY.VARIETY_PREFIX}`],
    rows: [target, ...rows, verdictRow],
  };
}

function openingTables(summary: Summary): Table[] {
  return VARIETY_POLICIES.filter((p) => summary.byPolicy[p]).map((p) => {
    const v = (summary.byPolicy[p] as PolicySummary).variety;
    return {
      caption: `Most common openings: ${p}`,
      textCols: 1,
      head: ['Rank', 'Opening', 'Seeds', 'Share'],
      rows: v.top.map((o, i) => ({ header: String(i + 1), cells: [o.prefix === '' ? '(none)' : o.prefix.split(' ').join(' → '), String(o.count), share(o.count, v.n)] })),
    };
  });
}

function personasTable(summary: Summary): Table {
  const ps = [REFERENCE, ...PERSONAS].filter((p) => summary.byPolicy[p]);
  const perStage = (x: PolicySummary, k: ValueKey, unit: Unit): string[] => x.stages.map((s) => fmt(s.values[k]?.v, unit));
  return {
    caption: 'R4 personas against the reference player (medians per run unless noted)',
    head: [
      'Policy', 'Alive at 300 s', 'Alive at 600 s', 'Median end (s)', 'Distance (m)', 'Animals saved', 'Refuges protected',
      ...STAGE_SHORT.map((s) => `Spread, ${s} (m/s)`), ...STAGE_SHORT.map((s) => `Heat mean, ${s}`), ...STAGE_SHORT.map((s) => `Gap median, ${s} (s)`),
    ],
    rows: ps.map((p): Row => {
      const x = summary.byPolicy[p] as PolicySummary;
      return {
        header: p,
        cells: [
          share(x.alive[1] ?? 0, x.runs), share(x.alive[2] ?? 0, x.runs), fmt(x.medianEnd, 's'),
          fmt(x.distance.median, 'm'), fmt(x.saved.median, 'count'), fmt(x.refugesProtected.median, 'count'),
          ...perStage(x, 'spread', 'speed'), ...perStage(x, 'heatMean', 'heat'), ...perStage(x, 'gapMedian', 's'),
        ],
      };
    }),
  };
}

const TOKEN_LEGEND: readonly { readonly term: string; readonly text: string }[] = [
  { term: 'stream, rock', text: 'A terrain refuge comes into view (35 m ahead). Meadows are made by the player and never count.' },
  { term: '+worth', text: `Followers in line plus a carried ember reach ${DIFFICULTY.WORTH_K}: the refuge is worth a backburn.` },
  { term: '+pressed', text: 'The fire gap is smaller than the distance to the refuge: the fire is closer behind than the refuge is ahead.' },
  { term: 'animal', text: 'A rabbit or deer not yet following comes into view and could join the line.' },
  { term: 'owlet', text: 'An owlet calls from behind. It slows the fox when carried, so the type carries the cost.' },
  { term: 'ember', text: 'A drift comes into view with the mouth empty and an idle terrain refuge within 119 m ahead of it (ember life × cruise).' },
];

const DEFINITIONS: readonly { readonly term: string; readonly text: string }[] = [
  { term: 'Run and stages', text: 'One seed under one policy, capped at 54,000 steps (15 min). Stages are [0, 60), [60, 300), [300, 600) and [600, 900] s; a step at a boundary belongs to the later stage. Stage values are over the runs alive at the stage\'s start.' },
  { term: 'Survival', text: 'Alive at b if the run\'s last step came after b, or it reached the cap. A run ending exactly at b is not alive at b.' },
  { term: 'Fire head', text: 'wildFrontX: the rightmost column burning as wildfire. Backburns never count.' },
  { term: 'Spread speed', text: 'Per whole second, the head\'s advance. Seconds with an advance above FIRE.ROS_CAP, a spot fire or a rubber-band ignition are jumps, excluded; seconds with no wild fire are excluded and counted. Mean per run, with at least 10 seconds counted; the target is on the median run.' },
  { term: 'Chase ratio and speed', text: 'The head\'s net advance over the stage ÷ the fox\'s own (ratio), or ÷ the time lived in it (m/s). No value when the run lived under 10 s in the stage, the fox didn\'t advance, or there was no wild fire at either end.' },
  { term: 'Fire gap', text: 'fox.x − wildFrontX per step: median and p10 per run, over steps with wild fire; the target is on the median run.' },
  { term: 'Heat', text: 'fox.heat every step, pooled over every lived step in the stage: mean, p90 (readings rounded to 0.001), and the share of steps at or above FOX.HEAT_WARN.' },
  { term: 'End-of-run heat', text: `Runs that end in heat only, by the stage they ended in: fox.heat over the last ${DIFFICULTY.END_HEAT_S} s of lived steps (fewer if the run was shorter), pooled like stage heat. Warning time: from the first step of the last unbroken stretch at or above FOX.HEAT_WARN to the last step, per run; 0 if the last step was below it. The target is on the median run over all stages; fewer than ${DIFFICULTY.MIN_ENTRANTS} heat deaths gets no verdict.` },
  { term: 'Decisions', text: 'An option arriving: an entity\'s first step within 35 m ahead of the fox, once per id. Arrivals on one step are one moment; a gap is between consecutive moments, in the later moment\'s stage, pooled. Per minute: arrivals ÷ minutes lived, pooled. The quiet tail is from the last moment to the run\'s end.' },
  { term: 'First arrivals', text: 'Time of the first animal, ember and terrain refuge arrival in the first minute, per run. allThree: the share of seeds with all three.' },
  { term: 'Refuge spacing', text: 'next.x0 − prev.x1 over consecutive stream and rock refuges generated up to the furthest any policy reached on the seed, pooled. A pair is in the stage in which the autopilot fox first reached the earlier refuge.' },
  { term: 'Variety', text: 'Each seed\'s arrival tokens before 300 s; the first six are its opening. Modal and distinct shares, Shannon entropy ÷ log2(min(N, 11^6)), and mean pairwise edit distance.' },
  { term: 'Verdicts', text: `Bounds are inclusive and compared at display precision. Fewer than ${DIFFICULTY.MIN_ENTRANTS} entrants, or values, gets no verdict, except survival.` },
];

/** Names who the verdict counts judge: the reference, except rows that name another policy (idle60: baseline). */
function verdictsLead(rows: readonly RowVerdict[]): string {
  const named = rows.filter((r) => r.policy !== REFERENCE).map((r) => `${r.id} (${r.policy})`);
  return `Verdicts on ${rows.length} target rows, judged on ${REFERENCE}${named.length > 0 ? ` except ${named.join(', ')}` : ''}`;
}

/** Builds the report from a summary; pure, so md and html can't drift. */
export function reportModel(summary: Summary): ReportModel {
  const all = summary.verdicts.stages.flatMap((rows, s) => rows.map((r) => ({ r, s: STAGE_SHORT[s] ?? '', t: STAGE_TARGETS[s]?.find((t) => t.id === r.id) })));
  const endHeat = summary.verdicts.endHeat.map((r) => ({ r, s: 'Heat deaths', t: END_HEAT_TARGETS.find((t) => t.id === r.id) }));
  const withVariety = [...all, ...endHeat, ...summary.verdicts.variety.map((r) => ({ r, s: 'Variety', t: VARIETY_TARGETS.find((t) => t.id === r.id) }))];
  const tally = (v: Verdict): number => withVariety.filter((x) => x.r.verdict === v).length;
  const gaps = withVariety
    .filter((x) => x.r.verdict === 'above' || x.r.verdict === 'below')
    .slice(0, DIFFICULTY.HEADLINE_GAPS)
    .map((x) => (x.t ? `${x.s}, ${x.t.id} (${x.t.metric.replaceAll('`', '')}): ${valueText(x.r.parts, x.t.unit)} vs ${targetText(x.t)}` : x.r.id));
  const { seeds } = summary;
  const errs = summary.errors;
  return {
    title: 'Ember Run difficulty curve: sweep report',
    header: `Build ${summary.build} · seeds ${seeds.first}–${seeds.last} (${seeds.count}) · cap ${summary.capS / DIFFICULTY.MINUTE_S} min · policies ${summary.policies.join(', ')} · definitions ${summary.definitions}`,
    provisional: 'Targets are provisional until the owner approves them (M13 decision 14).',
    errors: errs.length === 0 ? null : `${errs.length} run${errs.length === 1 ? '' : 's'} threw and ${errs.length === 1 ? 'is' : 'are'} left out: ${errs.map((e) => `seed ${e.seed} (${e.policy}): ${e.error}`).join('; ')}`,
    sits: {
      counts: `${verdictsLead(withVariety.map((x) => x.r))}: ${(['within', 'above', 'below', 'tooFew', 'noData'] as const).map((v) => `${VERDICT_NAME[v]} ${tally(v)}`).join(' · ')}`,
      gaps,
    },
    survival: survivalTable(summary),
    curve: curveModel(summary),
    entry: entryTable(summary),
    stages: Array.from({ length: STAGE_COUNT }, (_, s) => ({ heading: STAGE_HEADINGS[s] ?? '', table: stageTable(summary, s) })),
    bands: bandsTable(summary),
    endHeat: endHeatTable(summary),
    variety: varietyTable(summary),
    openings: openingTables(summary),
    legend: [...TOKEN_LEGEND, { term: 'Alphabet', text: TOKENS.join(', ') }],
    personas: personasTable(summary),
    definitions: [
      ...DEFINITIONS,
      { term: 'Definitions object', text: JSON.stringify({ ...DIFFICULTY, CHART: undefined, FNV: undefined }) },
    ],
    links: ['docs/design/systems.md §3.11 (the targets)', 'docs/milestones/m13/pm-spec.md (criteria and layout)', 'docs/milestones/m13/architecture.md §3 (definitions)'],
  };
}

/** Markdown table lines. */
function mdTable(t: Table, head0?: string): string[] {
  const esc = (s: string): string => s.replaceAll('|', '\\|');
  const head = head0 === undefined ? t.head : [head0, ...t.head.slice(1)];
  return [
    `*${esc(t.caption)}*`,
    '',
    `| ${head.map(esc).join(' | ')} |`,
    `| ${head.map((_, i) => (i <= (t.textCols ?? 0) ? '---' : '---:')).join(' | ')} |`,
    ...t.rows.flatMap((r) => [
      ...(r.group ? [`| **${esc(r.group)}** |${' |'.repeat(head.length - 1)}`] : []),
      `| ${[r.header, ...r.cells].map(esc).join(' | ')} |`,
    ]),
    '',
  ];
}

/** `report.md`: the same tables as the HTML; the curve as its 60 s data table. */
export function renderMarkdown(m: ReportModel): string {
  const lines = [
    `# ${m.title}`,
    '',
    m.header,
    '',
    m.provisional,
    '',
    ...(m.errors ? [`> **Errors:** ${m.errors.split(/\r?\n/).join('  \n> ')}`, ''] : []),
    '## Where the build sits',
    '',
    `${m.sits.counts}.`,
    '',
    ...m.sits.gaps.map((g) => `- ${g}`),
    '',
    '## How long runs last',
    '',
    ...mdTable(m.survival),
    m.curve.summary,
    '',
    ...mdTable(m.curve.data),
    ...mdTable(m.entry),
    ...m.stages.flatMap((s) => [`## ${s.heading}`, '', ...mdTable(s.table)]),
    '## Refuge spacing by distance',
    '',
    ...mdTable(m.bands),
    '## Heat at the end of a run',
    '',
    ...mdTable(m.endHeat),
    '## Decision variety (first 300 s)',
    '',
    ...mdTable(m.variety),
    ...m.openings.flatMap((t) => mdTable(t)),
    ...m.legend.map((l) => `- **${l.term}:** ${l.text}`),
    '',
    '## How play style moves the curve',
    '',
    ...mdTable(m.personas),
    '## How each number is measured',
    '',
    ...m.definitions.map((d) => `- **${d.term}:** ${d.text}`),
    '',
    ...m.links.map((l) => `- ${l}`),
    '',
  ];
  return lines.join('\n');
}
