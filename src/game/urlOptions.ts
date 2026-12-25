export interface UrlOptions {
  /** Fixed seed from `?seed=`, or null for a fresh random seed every run. */
  seed: number | null;
  debug: boolean;
  /** `?feel=0`: the M2-feel arm of the A/B playtest (no juice, audio, haptics or movement tuning). */
  feel?: boolean;
  /** `?debug=1&catchup=1`: the sim keeps real time at very low frame rates (E2E on software WebGL). */
  catchup?: boolean;
}

/** Parse `?seed=` (coerced to uint32; NaN → random), `?debug=1`, `?feel=0` and `?catchup=1` (debug only). */
export function parseUrlOptions(search: string): UrlOptions {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed: number | null = null;
  if (raw !== null && raw.trim() !== '') {
    const v = Number(raw);
    if (Number.isFinite(v)) seed = v >>> 0;
  }
  const debug = p.get('debug') === '1';
  return {
    seed,
    debug,
    ...(p.get('feel') === '0' ? { feel: false } : {}),
    ...(debug && p.get('catchup') === '1' ? { catchup: true } : {}),
  };
}
