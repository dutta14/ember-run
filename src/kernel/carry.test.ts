import { describe, expect, it } from 'vitest';
import { drop, join, leave, take, type BackSlot, type HandSlot, type Line } from './carry';

describe('HandSlot', () => {
  it('takes an item into an empty hand', () => {
    const hand: HandSlot<string> = { carried: null };
    expect(take(hand, 'ember')).toBe(true);
    expect(hand.carried).toBe('ember');
  });

  it('refuses to take into a full hand and keeps the held item', () => {
    const hand: HandSlot<string> = { carried: 'ember' };
    expect(take(hand, 'other')).toBe(false);
    expect(hand.carried).toBe('ember');
  });

  it('yields the item and empties the hand on an accepted drop', () => {
    const held = { life: 3 };
    const hand: HandSlot<typeof held> = { carried: held };
    expect(drop(hand, true)).toBe(held);
    expect(hand.carried).toBeNull();
  });

  it('fails a refused drop without consuming the item', () => {
    const held = { life: 3 };
    const hand: HandSlot<typeof held> = { carried: held };
    expect(drop(hand, false)).toBeNull();
    expect(hand.carried).toBe(held);
  });

  it('fails a drop from an empty hand', () => {
    const hand: HandSlot<string> = { carried: null };
    expect(drop(hand, true)).toBeNull();
    expect(hand.carried).toBeNull();
  });
});

describe('BackSlot', () => {
  it('keeps riders in pickup order, refuses one past capacity and keeps order when one leaves', () => {
    const back: BackSlot = [];
    expect(join(back, 1, 2)).toBe(true);
    expect(join(back, 2, 2)).toBe(true);
    expect(join(back, 3, 2)).toBe(false);
    expect(back).toEqual([1, 2]);
    expect(leave(back, 1)).toBe(true);
    expect(back).toEqual([2]);
  });
});

describe('Line', () => {
  it('joins at the back and leaves from the middle in place, keeping join order', () => {
    const line: Line = [];
    for (const id of [4, 7, 9, 2]) join(line, id, 10);
    const same = line;
    expect(leave(line, 7)).toBe(true);
    expect(line).toBe(same);
    expect(line).toEqual([4, 9, 2]);
    expect(leave(line, 2)).toBe(true);
    expect(line).toEqual([4, 9]);
  });

  it('changes nothing when the line is at its cap or the id is not in it', () => {
    const line: Line = [1, 2];
    expect(join(line, 3, 2)).toBe(false);
    expect(leave(line, 5)).toBe(false);
    expect(line).toEqual([1, 2]);
  });
});
