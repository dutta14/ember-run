import './overlay.css';
import { t, type TextKey } from '../../copy';
import type { Refuge } from '../../sim/refuges';
import { cssHex, FIXED, lerp3 } from '../shared/palette';
import { insetLabel } from '../shared/refugeLabel';

const NS = 'http://www.w3.org/2000/svg';
const POOL = 6;

const ICONS: Record<'idle' | 'sheltering' | 'banked' | 'failed', string> = {
  idle: 'M0 -8 C7.2 -0.8 5.6 6.4 0 6.4 C-5.6 6.4 -7.2 -0.8 0 -8 Z',
  sheltering: 'M-4.8 -8 L4.8 -8 L-4.8 8 L4.8 8 Z',
  banked: 'M-6 0 L-1.6 4.8 L6.4 -4.8',
  failed: 'M-4.8 4.8 L4.8 -4.8 M-0.8 -4.8 L4.8 -4.8 L4.8 0.8',
};

interface Marker {
  root: HTMLDivElement;
  path: SVGPathElement;
  pill: HTMLSpanElement;
  state: string;
  label: string;
  hot: boolean;
}

export interface MarkerInput {
  refuge: Refuge;
  /** Screen position (CSS px) of the anchor, or null when behind the camera. */
  x: number;
  y: number;
  danger: number;
  bankAge: number;
  failAge: number;
}

/**
 * DOM layer over the 3D canvas (aria-hidden; the Announcer owns screen-reader output):
 * refuge marker plates and the inset frame + label. DOM text stays crisp at any DPR and
 * reuses the M1 HUD tokens directly.
 */
export class Overlay {
  readonly root = document.createElement('div');
  private readonly markers: Marker[] = [];
  private readonly inset = document.createElement('div');
  private readonly insetLabel = document.createElement('div');
  private insetText = '';
  private insetState = '';
  /** §4.1b: world-space "Firebreak" label over the first wide-enough backburned gap. */
  private readonly fb = new FloatLabel('world.firebreak');
  /** M4 copy.md §5: one-time "Burnt ground" label over a meadow when it qualifies. */
  private readonly meadow = new FloatLabel('world.meadow');

  constructor(host: HTMLElement) {
    this.root.className = 'er3d-overlay';
    this.root.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < POOL; i++) {
      const root = document.createElement('div');
      root.className = 'er3d-marker';
      root.style.display = 'none';
      const plate = document.createElement('div');
      plate.className = 'er3d-plate';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '-10 -10 20 20');
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', cssHex(FIXED.plateInk));
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
      const flame = document.createElement('span');
      flame.className = 'er3d-flame';
      flame.innerHTML = `<svg viewBox="-6 -6 12 12" width="9" height="9"><path d="M0 -5 Q5 0 2.5 4 L-2.5 4 Q-5 0 0 -5 Z" fill="${cssHex(FIXED.dangerRing)}"/></svg>`;
      plate.append(svg, flame);
      const pill = document.createElement('span');
      pill.className = 'er3d-pill';
      root.append(plate, pill);
      this.root.appendChild(root);
      this.markers.push({ root, path, pill, state: '', label: '', hot: false });
    }
    this.inset.className = 'er3d-inset';
    this.inset.style.display = 'none';
    this.insetLabel.className = 'er3d-inset-label';
    this.inset.appendChild(this.insetLabel);
    this.root.appendChild(this.inset);
    this.root.append(this.fb.el, this.meadow.el);
    host.appendChild(this.root);
  }

  /** Place marker `i`; call `endMarkers(n)` after the last one. */
  marker(i: number, m: MarkerInput, uiScale: number): void {
    const mk = this.markers[i];
    if (!mk) return;
    const r = m.refuge;
    const state = r.state;
    if (mk.state !== state) {
      mk.state = state;
      mk.root.dataset.state = state;
      mk.path.setAttribute('d', ICONS[state]);
    }
    const hot = state === 'sheltering' && m.danger >= 0.7;
    if (hot !== mk.hot) {
      mk.hot = hot;
      mk.root.dataset.hot = hot ? '1' : '0';
    }
    const label = state === 'sheltering' ? String(r.count) : state === 'banked' ? `${t('world.refuge.safe')} ${r.count}` : '';
    if (label !== mk.label) {
      mk.label = label;
      mk.pill.textContent = label;
    }
    if (state === 'sheltering') mk.root.style.setProperty('--er-ring', cssHex(lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, m.danger)));
    else mk.root.style.removeProperty('--er-ring');
    let sc = Math.max(0.8, uiScale);
    let op = 1;
    if (state === 'banked') {
      if (m.bankAge < 0.3) sc *= 1 + 0.2 * Math.sin((m.bankAge / 0.3) * Math.PI);
      else if (m.bankAge > 4) {
        sc *= 0.7;
        op = 0.6;
      }
    } else if (state === 'failed' && m.failAge > 3) op = 0.5;
    mk.root.style.display = '';
    mk.root.style.opacity = String(op);
    mk.root.style.transform = `translate(${(m.x - 15).toFixed(1)}px, ${(m.y - 15).toFixed(1)}px) scale(${sc.toFixed(3)})`;
  }

  endMarkers(n: number): void {
    for (let i = n; i < POOL; i++) {
      const mk = this.markers[i];
      if (mk && mk.root.style.display !== 'none') mk.root.style.display = 'none';
    }
  }

  get markerCap(): number {
    return POOL;
  }

  /** Inset frame + label (rect in CSS px); `a` is the fade 0..1. */
  setInset(visible: boolean, x: number, y: number, w: number, h: number, a: number, ref: Refuge | null, danger: number, reducedMotion: boolean): void {
    const el = this.inset;
    if (!visible || !ref || a <= 0.001) {
      if (el.style.display !== 'none') el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.opacity = a.toFixed(3);
    el.style.transform = reducedMotion ? '' : `scale(${(0.96 + 0.04 * a).toFixed(4)})`;
    const state = ref.state;
    if (state !== this.insetState) {
      this.insetState = state;
      el.dataset.state = state;
    }
    const ring = state === 'sheltering' ? lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, danger) : state === 'failed' ? FIXED.failedRing : FIXED.coolRing;
    el.style.setProperty('--er-ring', cssHex(ring));
    const text = insetLabel(ref, danger);
    if (text !== this.insetText) {
      this.insetText = text;
      this.insetLabel.textContent = text;
    }
  }

  /** Place the Firebreak label (CSS px, centred above the gap); `a` 0 hides it. */
  firebreak(x: number, y: number, a: number, uiScale: number): void {
    this.fb.place(x, y, a, uiScale);
  }

  /** Place the "Burnt ground" label (CSS px, centred above the meadow); `a` 0 hides it. */
  meadowLabel(x: number, y: number, a: number, uiScale: number): void {
    this.meadow.place(x, y, a, uiScale);
  }

  dispose(): void {
    this.root.remove();
  }
}

/** A calm world-space plate label (firebreak, burnt ground) that fades in and out. */
class FloatLabel {
  readonly el = document.createElement('div');
  private on = false;

  constructor(key: TextKey) {
    this.el.className = 'er3d-firebreak';
    this.el.dataset.key = key;
    this.el.style.display = 'none';
    this.el.textContent = t(key);
  }

  place(x: number, y: number, a: number, uiScale: number): void {
    const el = this.el;
    if (a <= 0.001) {
      if (this.on) {
        this.on = false;
        el.style.display = 'none';
      }
      return;
    }
    if (!this.on) {
      this.on = true;
      el.style.display = '';
    }
    el.style.opacity = a.toFixed(3);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.85, uiScale).toFixed(3)})`;
  }
}
