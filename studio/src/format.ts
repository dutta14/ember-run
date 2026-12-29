import type { Tunable } from '../../src/studio-api/index';

/**
 * How a value reads on screen (copy.md §1.2–1.3, design-spec §5.4.1): radians show as degrees, the step sets the
 * decimals, minus is U+2212, colours are #RRGGBB. Everything here works in display units; `toStored` goes back.
 */

const MINUS = '\u2212';

type ShownTunable = Pick<Tunable, 'kind' | 'unit' | 'range' | 'step'>;

const isAngle = (t: ShownTunable): boolean => t.unit === 'rad';

/** The unit as shown (radians become °). */
export function shownUnit(t: ShownTunable): string {
  if (isAngle(t)) return '°';
  return t.unit ?? '';
}

export function toShown(t: ShownTunable, v: number): number {
  return isAngle(t) ? (v * 180) / Math.PI : v;
}

export function toStored(t: ShownTunable, v: number): number {
  return isAngle(t) ? (v * Math.PI) / 180 : v;
}

/** Usual range in display units, or null when there is none. */
export function shownRange(t: ShownTunable): readonly [number, number] | null {
  if (!t.range) return null;
  return [toShown(t, t.range[0]), toShown(t, t.range[1])];
}

/** Slider step in display units: the entry's, else the power of ten at or below (max − min) / 200; degrees 0.1. */
export function shownStep(t: ShownTunable): number {
  if (t.kind === 'int') return 1;
  if (t.step !== undefined) return isAngle(t) ? 0.1 : t.step;
  if (isAngle(t) || t.unit === '°') return 0.1;
  const r = shownRange(t);
  if (!r || r[1] <= r[0]) return 0.001;
  // `Number('1e-4')`, not `10 ** -4`, which is 0.00009999999999999999.
  return Number(`1e${Math.floor(Math.log10((r[1] - r[0]) / 200))}`);
}

function decimals(step: number): number {
  if (step >= 1) return 0;
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

/** `v` on the step's decimal grid, so a nudge writes 0.043 and not 0.043000000000000003. */
function snap(v: number, step: number): number {
  return Number(v.toFixed(decimals(step)));
}

/**
 * Where a key press moves a stored value: one step, ten with Shift (or Page keys), a tenth with Alt (never on a whole
 * number), landing on that grid; `clamp` keeps it inside the usual range (the slider), else it may leave it (the field).
 */
export function nudge(t: ShownTunable, v: number, dir: 1 | -1, by: 'step' | 'ten' | 'fine', clamp: boolean): number {
  const step = shownStep(t);
  const size = by === 'ten' ? step * 10 : by === 'fine' && t.kind !== 'int' ? step / 10 : step;
  let next = toShown(t, v) + dir * size;
  const r = shownRange(t);
  if (clamp && r) next = Math.min(r[1], Math.max(r[0], next));
  return toStored(t, snap(next, Math.min(size, step)));
}

/** A number with the step's decimals and a true minus. */
function formatNumber(v: number, dp: number): string {
  const s = Math.abs(v) < 0.5 * 10 ** -dp ? (0).toFixed(dp) : v.toFixed(dp);
  return s.startsWith('-') ? MINUS + s.slice(1) : s;
}

const NO_SPACE = new Set(['°', '×', '%']);

function withUnit(n: string, unit: string): string {
  if (!unit) return n;
  return NO_SPACE.has(unit) ? `${n}${unit}` : `${n} ${unit}`;
}

export function hex(v: number): string {
  return `#${(Math.round(v) & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
}

/**
 * The step's decimals, plus one while the value sits off the step grid (an Alt fine step, or a value saved that way),
 * so a fine step always shows (S1 decision 29).
 */
function shownDecimals(t: ShownTunable, shown: number): number {
  const step = shownStep(t);
  const dp = decimals(step);
  if (t.kind === 'int') return dp;
  const off = Math.abs(shown - snap(shown, step)) > 1e-9 * Math.max(1, Math.abs(shown));
  return off ? Math.min(6, dp + 1) : dp;
}

/** The number in the field (no unit). */
export function fieldText(t: ShownTunable, v: number): string {
  if (t.kind === 'color') return hex(v);
  const shown = toShown(t, v);
  return formatNumber(shown, shownDecimals(t, shown));
}

/** A stored value as text with its unit: "12.0°", "0.35 s", "#A0522D". */
export function formatValue(t: ShownTunable, v: number): string {
  if (t.kind === 'color') return hex(v);
  return withUnit(fieldText(t, v), shownUnit(t));
}

/** Every unit the studio shows, as a screen reader should say it (a test checks the Characters set has no gaps). */
const SPOKEN: Readonly<Record<string, string>> = {
  '°': 'degrees',
  s: 'seconds',
  m: 'metres',
  'm/s': 'metres a second',
  'm/s²': 'metres a second squared',
  px: 'pixels',
  Hz: 'times a second',
  '×': 'times',
  '%': 'percent',
};

/** What a screen reader says for a stored value ("12.0 degrees"). */
export function spokenValue(t: ShownTunable, v: number): string {
  if (t.kind === 'color') return hex(v);
  const n = fieldText(t, v).replace(MINUS, 'minus ');
  const unit = SPOKEN[shownUnit(t)] ?? shownUnit(t);
  return unit ? `${n} ${unit}` : n;
}

/** "0–30°", "0.15–0.60 s"; with a negative end "−0.28 to −0.07" (degrees repeat their sign each side). */
export function formatRange(t: ShownTunable): string {
  const r = shownRange(t);
  if (!r) return '';
  const dp = decimals(shownStep(t));
  const unit = shownUnit(t);
  const a = formatNumber(r[0], dp);
  const b = formatNumber(r[1], dp);
  if (r[0] < 0 || r[1] < 0) {
    if (unit === '°') return `${a}° to ${b}°`;
    return withUnit(`${a} to ${b}`, unit);
  }
  return withUnit(`${a}–${b}`, unit);
}

export function spokenRange(t: ShownTunable): string {
  const r = shownRange(t);
  if (!r) return '';
  const dp = decimals(shownStep(t));
  const unit = SPOKEN[shownUnit(t)] ?? shownUnit(t);
  const say = (n: number): string => formatNumber(n, dp).replace(MINUS, 'minus ');
  return `${say(r[0])} to ${say(r[1])}${unit ? ` ${unit}` : ''}`;
}

/** Stored value outside the usual range (by more than rounding). */
export function outOfRange(t: ShownTunable, v: number): boolean {
  if (!t.range) return false;
  const eps = 1e-9 * Math.max(1, Math.abs(t.range[1] - t.range[0]));
  return v < t.range[0] - eps || v > t.range[1] + eps;
}

export type ParseError = 'number' | 'comma' | 'int' | 'hex' | 'empty';
type Parsed = { ok: true; value: number } | { ok: false; error: ParseError };

/** Typed text to a stored value. Accepts "-" or "−"; a comma decimal and fractions of whole numbers are their own errors. */
export function parseEntry(t: ShownTunable, text: string): Parsed {
  const s = text.trim();
  if (!s) return { ok: false, error: 'empty' };
  if (t.kind === 'color') {
    const m = /^#?([0-9a-f]{6})$/i.exec(s) ?? /^#([0-9a-f]{3})$/i.exec(s);
    const hex = m?.[1]?.length === 3 ? [...m[1]].map((c) => c + c).join('') : m?.[1];
    return hex ? { ok: true, value: parseInt(hex, 16) } : { ok: false, error: 'hex' };
  }
  const plain = s.replace(MINUS, '-').replace(/[°]$/, '').trim();
  if (/^-?\d*,\d+$/.test(plain)) return { ok: false, error: 'comma' };
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(plain)) return { ok: false, error: 'number' };
  const n = Number(plain);
  if (!Number.isFinite(n)) return { ok: false, error: 'number' };
  if (t.kind === 'int' && !Number.isInteger(n)) return { ok: false, error: 'int' };
  return { ok: true, value: toStored(t, n) };
}

/** Timeline times: always two decimals. */
export function formatTime(s: number): string {
  return Math.max(0, s).toFixed(2);
}
