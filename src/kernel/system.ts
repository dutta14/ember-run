/** One step of a game's simulation, run at a fixed position in its system list. */
export interface System<C> {
  readonly id: string;
  step(ctx: C, dt: number): void;
}

/** Run every system once, in list order. A plain indexed loop: no iterator, closure or array per call. */
export function runSystems<C>(systems: readonly System<C>[], ctx: C, dt: number): void {
  for (let i = 0; i < systems.length; i++) (systems[i] as System<C>).step(ctx, dt);
}
