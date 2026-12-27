/**
 * Carry slots. Every helper works in place on the game's own fields and arrays and allocates nothing, so a game keeps
 * its state shape (and anything that hashes it) while sharing the rules: one item in the hand, a bounded ordered
 * list of riders on the back, and a capped line of followers in join order.
 */

/** One carried item, or null. A game's state that carries one thing is a `HandSlot` (Ember Run's `EmberState`). */
export interface HandSlot<T> {
  carried: T | null;
}

/** Put `item` in an empty hand. Fails, leaving the held item untouched, when the hand is full. */
export function take<T>(slot: HandSlot<T>, item: T): boolean {
  if (slot.carried !== null) return false;
  slot.carried = item;
  return true;
}

/**
 * Let go of the held item if the game `accepted` the drop (it ran its own drop rule first). Returns the item, or null
 * when the hand is empty or the drop was refused; a refused drop doesn't consume the item.
 */
export function drop<T>(slot: HandSlot<T>, accepted: boolean): T | null {
  const item = slot.carried;
  if (item === null || !accepted) return null;
  slot.carried = null;
  return item;
}

/** Ids riding on the carrier, in pickup order. Bounded by a capacity the game supplies to `join`. */
export type BackSlot = number[];

/** Ids following the carrier, front first (join order). Capped by the game; actors iterate their own arrays. */
export type Line = number[];

/** Append `id` (pickup or join order kept). Fails, changing nothing, when `ids` already holds `capacity`. */
export function join(ids: BackSlot | Line, id: number, capacity: number): boolean {
  if (ids.length >= capacity) return false;
  ids.push(id);
  return true;
}

/** Remove `id`, keeping the others' order. Fails, changing nothing, when `id` isn't there. */
export function leave(ids: BackSlot | Line, id: number): boolean {
  const i = ids.indexOf(id);
  if (i < 0) return false;
  for (let j = i + 1; j < ids.length; j++) ids[j - 1] = ids[j] as number;
  ids.length--;
  return true;
}
