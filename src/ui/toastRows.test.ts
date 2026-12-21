import { describe, expect, it } from 'vitest';
import { mergeRows, stackItems } from './toastRows';
import type { ToastItem } from './store';

const toast = (id: number, text = `t${id}`): ToastItem => ({ id, type: 'x', kind: 'info', icon: 'ember', text });

describe('toast stack (U2)', () => {
  it('shows at most two rows, keeping the newest toasts in arrival order', () => {
    expect(stackItems(null, [toast(1), toast(2), toast(3)], 2).map((r) => r.key)).toEqual(['t:2', 't:3']);
  });

  it('puts the hint on top and leaves room for only the newest toast', () => {
    const rows = stackItems({ id: 'dash', text: 'Shift to dash' }, [toast(1), toast(2)], 2);
    expect(rows.map((r) => r.role)).toEqual(['hint', 'toast']);
    expect(rows.map((r) => r.key)).toEqual(['h:dash', 't:2']);
  });

  it('shows the hint alone when there are no toasts, and nothing when both are empty', () => {
    expect(stackItems({ id: 'jump', text: 'Space' }, [], 2)).toHaveLength(1);
    expect(stackItems(null, [], 2)).toEqual([]);
  });

  it('keeps a row that left in its old place, flagged once, so the stack does not jump while it fades', () => {
    const a = { key: 'a' };
    const b = { key: 'b' };
    const c = { key: 'c' };
    const first = mergeRows([a, b], [b, c], () => false);
    expect(first.rows).toEqual([a, b, c]);
    expect(first.left).toEqual([a]);
    const again = mergeRows(first.rows, [b, c], (r) => r === a);
    expect(again.rows).toEqual([a, b, c]);
    expect(again.left).toEqual([]);
  });
});
