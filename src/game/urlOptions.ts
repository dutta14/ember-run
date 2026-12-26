import type { DebugAsset } from '../render/types';

/** `?count=` bounds (pm-spec 22a). */
const COUNT_MIN = 1;
const COUNT_MAX = 24;

export interface UrlOptions {
  /** Fixed seed from `?seed=`, or null for a fresh random seed every run. */
  seed: number | null;
  debug: boolean;
  /** `?feel=0`: the M2-feel arm of the A/B playtest (no juice, audio, haptics or movement tuning). */
  feel?: boolean;
  /** `?debug=1&catchup=1`: the sim keeps real time at very low frame rates (E2E on software WebGL). */
  catchup?: boolean;
  /** `?debug=1&asset=<id>[&count=n][&turn=deg]`: place a content entry ahead of the fox (pm-spec 21, 22a). */
  asset?: DebugAsset;
}

/** `?count=` with `?asset=`: an integer clamped to 1..24 (one warning when it had to change); undefined when absent. */
function parseCount(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const v = raw.trim() === '' ? NaN : Number(raw);
  const n = Number.isFinite(v) ? Math.min(COUNT_MAX, Math.max(COUNT_MIN, Math.round(v))) : 2;
  if (n !== v) console.warn(`?count=${raw} is not an integer ${COUNT_MIN}–${COUNT_MAX}; placing ${n}`);
  return n;
}

/** `?turn=` with `?asset=`: a finite yaw step in degrees; anything else is ignored. */
function parseTurn(raw: string | null): number | undefined {
  const v = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(v) ? v : undefined;
}

/** Parse `?seed=` (coerced to uint32; NaN → random), `?debug=1`, `?feel=0`, and (debug only) `?catchup=1`, `?asset=`, `?count=` and `?turn=`. */
export function parseUrlOptions(search: string): UrlOptions {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed: number | null = null;
  if (raw !== null && raw.trim() !== '') {
    const v = Number(raw);
    if (Number.isFinite(v)) seed = v >>> 0;
  }
  const debug = p.get('debug') === '1';
  const id = debug ? p.get('asset') : null;
  const count = id ? parseCount(p.get('count')) : undefined;
  const turn = id ? parseTurn(p.get('turn')) : undefined;
  return {
    seed,
    debug,
    ...(p.get('feel') === '0' ? { feel: false } : {}),
    ...(debug && p.get('catchup') === '1' ? { catchup: true } : {}),
    ...(id ? { asset: { id, ...(count === undefined ? {} : { count }), ...(turn === undefined ? {} : { turn }) } } : {}),
  };
}
