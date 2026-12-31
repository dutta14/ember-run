import type { ActorLook } from './types';

type Restorable = { value: unknown };
type Copyable = { clone(): Copyable; copy(x: Copyable): void };

/**
 * A function that puts uniform values back as they are now: numbers and booleans by value, colours, vectors and
 * matrices by copy (a shader keeps holding the same objects). Anything else is left as it is.
 */
export function uniformSnapshot(uniforms: object): () => void {
  const saved: (() => void)[] = [];
  for (const u of Object.values(uniforms) as Restorable[]) {
    const v = u.value;
    if (typeof v === 'number' || typeof v === 'boolean') saved.push(() => (u.value = v));
    else if (v && typeof v === 'object' && 'clone' in v && 'copy' in v) {
      const c = (v as Copyable).clone();
      saved.push(() => (v as Copyable).copy(c));
    }
  }
  return () => {
    for (const f of saved) f();
  };
}

/** A function that puts `look`'s smoothed mood (its fades and uniforms) back as it is now (P19: a reset replays the same frames). */
export function lookSnapshot(look: ActorLook): () => void {
  const { backdropA, backdropOn, backlit, shadowA, smokeK } = look;
  const uniforms = uniformSnapshot(look.uniforms);
  return () => {
    Object.assign(look, { backdropA, backdropOn, backlit, shadowA, smokeK });
    uniforms();
  };
}
