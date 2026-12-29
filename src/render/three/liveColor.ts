import { Color } from 'three';

/**
 * A colour read from config where it's used (decision 28), so S1's live edits show: one `Color` per site, re-set only
 * when the hex (or the optional `scale`) changes, so a per-frame read never allocates. Equal to `new Color(hex)` (then
 * `.multiplyScalar(scale)`) for the same inputs.
 */
export function liveColor(hex: () => number, scale?: () => number): () => Color {
  const c = new Color();
  let h = NaN;
  let k = NaN;
  return () => {
    const nh = hex();
    const nk = scale ? scale() : 1;
    if (nh !== h || nk !== k) {
      h = nh;
      k = nk;
      c.setHex(nh);
      if (scale) c.multiplyScalar(nk);
    }
    return c;
  };
}
