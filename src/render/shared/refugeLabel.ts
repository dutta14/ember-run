import { t, type TextKey } from '../../copy';
import type { Refuge } from '../../sim/refuges';
import type { RefugeKind } from '../../sim/types';

const NAME_KEY: Record<RefugeKind, TextKey> = {
  stream: 'refuge.stream.name',
  rock: 'refuge.rock.name',
  meadow: 'refuge.meadow.name',
};

/** Terrain refuges are numbered along the run; a player-made meadow is just named (copy.md §5). */
const NUMBERED: Record<RefugeKind, boolean> = { stream: true, rock: true, meadow: false };

/** The inset label for a sheltering/resolved refuge: "{name} {n} · …" (copy.md §8). */
export function insetLabel(ref: Refuge, danger: number): string {
  const key: TextKey =
    ref.state === 'banked' ? 'inset.banked' : ref.state === 'failed' ? 'inset.failed' : danger >= 0.6 ? 'inset.danger' : 'inset.sheltering';
  const kind = ref.def.kind;
  const n = NUMBERED[kind] ? String(ref.def.id + 1) : '';
  return t(key, { name: t(NAME_KEY[kind]), n, count: ref.count }).replace(/\s{2,}/g, ' ');
}
