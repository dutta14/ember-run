import { UI } from '../config/ui/hud';
import type { IconName } from './icons';
import type { HintItem, ToastItem, ToastKind } from './store';

/** One row of the HUD's single toast stack (fidelity audit U2): the tooltip hint or a toast. */
export type StackItem =
  | { readonly key: string; readonly role: 'hint'; readonly id: string; readonly text: string }
  | { readonly key: string; readonly role: 'toast'; readonly type: string; readonly kind: ToastKind; readonly icon: IconName; readonly text: string };

/** Exit fade (ms); the entry is `--dur-short` in hud.css. */
export const TOAST_EXIT_MS = UI.TOAST_EXIT_MS;

/**
 * The stack, top to bottom: the hint first (it is the top item), then the newest toasts, never more
 * than `max` rows in all. Older toasts drop off first; their order among themselves is kept.
 */
export function stackItems(hint: HintItem | null, toasts: readonly ToastItem[], max: number): StackItem[] {
  const out: StackItem[] = [];
  if (hint && max > 0) out.push({ key: `h:${hint.id}`, role: 'hint', id: hint.id, text: hint.text });
  const room = Math.max(0, max - out.length);
  for (const t of room > 0 ? toasts.slice(-room) : []) out.push({ key: `t:${t.id}`, role: 'toast', type: t.type, kind: t.kind, icon: t.icon, text: t.text });
  return out;
}

/**
 * Merge the next rows into the rendered rows: rows that left stay at their old place (flagged
 * `leaving`) until their exit fade ends, so the stack never jumps under a fading row.
 */
export function mergeRows<R extends { readonly key: string }>(prev: readonly R[], next: readonly R[], isLeaving: (r: R) => boolean): { rows: R[]; left: R[] } {
  const nextKeys = new Set(next.map((r) => r.key));
  const rows = [...next];
  const left: R[] = [];
  prev.forEach((r, i) => {
    if (nextKeys.has(r.key)) return;
    if (!isLeaving(r)) left.push(r);
    rows.splice(Math.min(i, rows.length), 0, r);
  });
  return { rows, left };
}
