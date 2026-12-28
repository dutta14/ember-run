/**
 * M9.97 (architecture §4): meta for every numeric leaf of a config table, declared in `<module>.meta.ts` beside it.
 * Only the registry and tests import meta, so player bundles never carry labels (guard in layering.guard.test.ts).
 */

type Join<K extends string, P extends string> = P extends '' ? K : `${K}.${P}`;

/** The paths to a value's numeric leaves, through nested objects and tuple or array indices; '' for a bare number. */
export type LeafPaths<T> = Paths<T, []>;

/** `D` counts the depth, so a pathological type stops at eight levels rather than recursing without bound. */
type Paths<T, D extends readonly 0[]> = D['length'] extends 8
  ? never
  : T extends number
    ? ''
    : T extends readonly unknown[]
      ? number extends T['length']
        ? Join<`${number}`, Paths<T[number], [...D, 0]>>
        : { [K in keyof T & `${number}`]: Join<K, Paths<T[K], [...D, 0]>> }[keyof T & `${number}`]
      : T extends object
        ? { [K in keyof T & string]: Join<K, Paths<T[K], [...D, 0]>> }[keyof T & string]
        : never;

export type MetaKind = 'number' | 'int' | 'color';

/** What a meta file declares for one leaf. */
export interface MetaInput {
  /** Plain words, sentence case. */
  label: string;
  kind?: MetaKind;
  unit?: string;
  /** [min, max]; none for colours. Today's value lies inside (decision 4). */
  range?: readonly [number, number];
  step?: number;
  /** Default true at M9.97 (decision 4): ranges are the rule's, not yet tuned by eye. */
  provisional?: boolean;
  /** Default true; false for a computed value or one kept in config only because several modules share it. */
  tunable?: boolean;
  /** Why a leaf is read-only, or what it is derived from. */
  note?: string;
}

export interface Meta {
  label: string;
  kind: MetaKind;
  unit?: string;
  range?: readonly [number, number];
  step?: number;
  provisional: boolean;
  tunable: boolean;
  note?: string;
}

export interface TableMeta {
  /** Key prefix, declared (not derived from the file), unique across the registry. */
  readonly prefix: string;
  /** By leaf path ('' for a bare number). */
  readonly leaves: Readonly<Record<string, Meta>>;
}

/** Meta for every numeric leaf of `T`, keyed by its path: a missing, extra or misspelt key is a type error. */
export function defineMeta<T>(prefix: string, leaves: { readonly [P in LeafPaths<T>]: MetaInput }): TableMeta {
  const out: Record<string, Meta> = {};
  const declared: object = leaves;
  for (const [path, m] of Object.entries(declared as Record<string, MetaInput>)) out[path] = { ...m, kind: m.kind ?? 'number', provisional: m.provisional ?? true, tunable: m.tunable ?? true };
  return { prefix, leaves: out };
}
