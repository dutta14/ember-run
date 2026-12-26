import type { Mesh, Object3D, WebGLRenderer } from 'three';
import type { Tier } from '../../../content/contract';
import type { ContentEntry } from '../../../content/schema';
import type { ContentFacts } from '../../diagnostics';
import type { DebugAsset } from '../../types';
import type { Display } from '../display';
import type { Frame } from '../frame';
import { applyMood } from '../look';
import type { LookMood } from '../look/types';
import { FOX_BONE } from '../species/fox';
import { createPose, FoxGaitDriver, QuadrupedBinding } from './bindQuadruped';
import type { ContentLoader } from './loader';
import { ContentSlot } from './slot';
import type { ContentHandle, ContentInstance } from './types';

/** Placement (pm-spec 22, 22a): the first instance this far ahead of the fox, then one every `STEP` m. */
const AHEAD = 3;
const STEP = 1.5;
/** With `?count=`, every other instance stands this far behind the fox's lane. */
const LANE_BACK = 0.9;
/** The placed gait never drops below a trot, so a preview animates while the fox stands still. */
const PREVIEW_V = 2.5;
/** Sample the drawn colour every this many frames, from a centre box at most `RGB_CAP` device px square. */
const RGB_EVERY = 10;
const RGB_CAP = 16;
const DEFAULT_HEIGHT = 0.77;
const DEG = Math.PI / 180;

interface Placed {
  readonly inst: ContentInstance;
  readonly rig: QuadrupedBinding | null;
  readonly gait: FoxGaitDriver;
}

function inScene(o: Object3D): boolean {
  let p: Object3D | null = o;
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
  for (const c of o.children) if (hasVisibleMesh(c)) return true;
  return false;
}

const drawn = (p: Placed): boolean => reached(p.inst.root) && hasVisibleMesh(p.inst.root);

/**
 * `?debug=1&asset=<id>` (architecture K6): draws an entry's instances on the ground ahead of the fox, lit by the real
 * scene, and reports what it drew for the debug hook. Skinned quadrupeds run today's fox gait through
 * `QuadrupedBinding`, each instance at its own phase. Reads the world, never writes it. Debug-only: it ships in the
 * diagnostics chunk.
 */
export class DebugPlace {
  private readonly slot: ContentSlot;
  private readonly entry: ContentEntry | undefined;
  private readonly placed: Placed[] = [];
  private readonly pose = createPose();
  private readonly px = new Uint8Array(RGB_CAP * RGB_CAP * 4);
  private readonly rgb: [number, number, number] = [0, 0, 0];
  private shown: ContentHandle | null = null;
  private everShown = false;
  private play = false;
  private missing = 0;
  private readonly mood: LookMood = { n: 0, s: 0, soak: 0, bgL: null, dt: 0 };
  private frame = 0;

  constructor(
    private readonly loader: ContentLoader,
    private readonly asset: DebugAsset,
    private readonly parent: Object3D,
  ) {
    this.slot = new ContentSlot(loader, asset.id);
    this.entry = loader.registry.get(asset.id);
  }

  update(f: Frame, foxX: number, foxV: number, laneZ: number, scale: number, ground: { heightAt(x: number): number }, tier: Tier): void {
    this.play = !f.title;
    this.slot.request(tier);
    if (this.slot.current !== this.shown) this.install(this.slot.current);
    const h = this.shown;
    if (!h) return;
    const lanes = this.asset.count !== undefined;
    const v = Math.max(Math.abs(foxV), PREVIEW_V);
    const calm = f.flags.reducedMotion ? 0.5 : 1;
    let feet = 0;
    for (let i = 0; i < this.placed.length; i++) {
      const p = this.placed[i];
      if (!p) continue;
      const x = foxX + AHEAD + STEP * i;
      const y = ground.heightAt(x);
      if (i === 0) feet = y;
      p.inst.root.visible = !f.title;
      p.inst.root.position.set(x, y, laneZ - (lanes && i % 2 === 1 ? LANE_BACK : 0));
      p.inst.root.scale.setScalar(scale);
      p.inst.root.rotation.y = i * (this.asset.turn ?? 0) * DEG;
      if (!p.rig) continue;
      p.gait.sample(this.pose, v, scale, f.dt, calm);
      p.rig.apply(this.pose);
    }
    const m = this.mood;
    m.n = f.n;
    m.s = f.title ? 0 : f.weather.smoke;
    m.dt = f.dt;
    applyMood(h.look, m);
    h.look.uniforms.uErFeet.value.set(feet, scale);
  }

  /** A restart: a load still in flight is stale; what's drawn stays until its replacement installs. */
  reset(): void {
    this.slot.reset();
  }

  /**
   * On the finished frame: a play frame after the first install where the scene graph just drawn reached no placed
   * mesh counts as missing (pm-spec 33g). Then, every `RGB_EVERY` frames, the mean colour of a box in the middle of
   * the first instance.
   */
  sense(gl: WebGLRenderer, display: Display): void {
    if (this.everShown && this.play && !this.placed.some(drawn)) this.missing++;
    const first = this.placed[0]?.inst.root;
    if (!first?.visible || ++this.frame % RGB_EVERY !== 0) return;
    const ctx = gl.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(ctx instanceof WebGL2RenderingContext)) return;
    const { x, y, z } = first.position;
    display.project(x, y, z);
    const cx = display.v.x;
    const feet = display.v.y;
    display.project(x, y + (this.entry?.heightM ?? DEFAULT_HEIGHT) * first.scale.y, z);
    const k = gl.domElement.width / Math.max(1, display.w);
    const H = gl.domElement.height;
    const side = Math.min(RGB_CAP, Math.max(1, Math.round(((feet - display.v.y) / 3) * k)));
    const px = Math.round(cx * k - side / 2);
    const py = H - Math.round(((feet + display.v.y) / 2) * k + side / 2);
    if (px < 0 || py < 0 || px + side > gl.domElement.width || py + side > H) return;
    ctx.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
    ctx.readPixels(px, py, side, side, ctx.RGBA, ctx.UNSIGNED_BYTE, this.px);
    const n = side * side;
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += this.px[i * 4 + c] ?? 0;
      this.rgb[c] = Math.round(sum / n);
    }
  }

  /** The debug hook's `content` block (pm-spec §4). */
  facts(): ContentFacts {
    const { loader, shown: h } = this;
    const first = this.placed[0]?.inst;
    const sockets: Record<string, boolean> = {};
    for (const s of this.entry?.sockets ?? []) {
      const o = first?.sockets.get(s);
      sockets[s] = !!o && inScene(o);
    }
    return {
      preloaded: [...loader.preloaded],
      gltfLoaded: loader.gltfLoaded,
      errors: [...loader.errors],
      placed: h
        ? {
            id: h.id,
            kind: h.kind,
            tier: h.tier,
            triangles: h.stats.triangles,
            bones: h.stats.bones,
            sockets,
            rgb: [...this.rgb],
            missingFrames: this.missing,
            instances: this.placed.map(({ inst, rig }) => ({ x: inst.root.position.x, visible: inst.root.visible && inScene(inst.root), sampleBoneZ: rig?.bendOf(FOX_BONE.leg) ?? null })),
          }
        : null,
    };
  }

  dispose(): void {
    this.install(null);
    this.slot.reset();
  }

  /** Swap every instance to `h` in one frame (never an empty frame between tiers), then free the old handle. */
  private install(h: ContentHandle | null): void {
    for (const { inst } of this.placed) {
      this.parent.remove(inst.root);
      inst.dispose();
    }
    this.placed.length = 0;
    const old = this.shown;
    this.shown = h;
    if (old && old !== h) this.loader.drop(old);
    if (!h) return;
    this.everShown = true;
    const n = this.asset.count ?? 2;
    const quadruped = this.entry?.motion === 'skinned' && this.entry.skeleton === 'quadruped';
    for (let i = 0; i < n; i++) {
      const inst = h.instantiate();
      this.parent.add(inst.root);
      const rig = quadruped ? new QuadrupedBinding(inst.root) : null;
      this.placed.push({ inst, rig: rig?.ok ? rig : null, gait: new FoxGaitDriver(i / n) });
    }
  }
}
