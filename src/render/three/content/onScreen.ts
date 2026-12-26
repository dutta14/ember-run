import type { Mesh, Object3D } from 'three';

/** `o` hangs under a scene (its root is one). */
export function inScene(o: Object3D): boolean {
  let p: Object3D = o;
  while (p.parent) p = p.parent;
  return (p as Object3D & { isScene?: boolean }).isScene === true;
}

/** `o` and every ancestor are visible, up to a scene: what the renderer's visible traversal reaches. */
function reached(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return inScene(o);
}

/** A visible mesh at or under `o` (visibility inherited), so a reached root actually puts triangles on screen. */
function hasVisibleMesh(o: Object3D): boolean {
  if (!o.visible) return false;
  if ((o as Mesh).isMesh) return true;
  const cs = o.children;
  for (let i = 0; i < cs.length; i++) if (hasVisibleMesh(cs[i] as Object3D)) return true;
  return false;
}

/**
 * The renderer draws `o` this frame: it is reached from a scene and carries a visible mesh. What `content.drawn`'s
 * copies and missing frames count (M9 criterion 39f); allocation-free, so it can run every frame.
 */
export function onScreen(o: Object3D): boolean {
  return reached(o) && hasVisibleMesh(o);
}

/** One copy at `root` (`ContentUse`): drawn when on screen, wanted while visible (the fox leaves at a run's end). */
export function rootUse(root: Object3D): { count: () => number; wanted: () => number } {
  return { count: () => (onScreen(root) ? 1 : 0), wanted: () => (root.visible ? 1 : 0) };
}
