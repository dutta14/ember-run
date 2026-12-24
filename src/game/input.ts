import type { Input } from '../sim/types';

export type InputMode = 'kbd' | 'touch';

/**
 * M96-13: the prompt and controls mode before any input. A coarse primary pointer starts on touch text;
 * width never decides. After that, the first key or touch switches it (`InputController.setMode`).
 */
export function initialInputMode(mm?: (q: string) => { matches: boolean }): InputMode {
  const query = mm ?? (typeof matchMedia === 'function' ? (q: string) => matchMedia(q) : null);
  return query?.('(pointer: coarse)').matches ? 'touch' : 'kbd';
}
type Edge = 'jump' | 'dash' | 'ember';

const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const DASH_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const EMBER_KEYS = new Set(['KeyE']);
const PAUSE_KEYS = new Set(['Escape', 'KeyP']);

/** Keys the game owns; the browser default (scrolling, etc.) is suppressed for them during play. */
export function isGameKey(code: string): boolean {
  return (
    RIGHT_KEYS.has(code) ||
    LEFT_KEYS.has(code) ||
    JUMP_KEYS.has(code) ||
    DASH_KEYS.has(code) ||
    EMBER_KEYS.has(code)
  );
}

export function isPauseKey(code: string): boolean {
  return PAUSE_KEYS.has(code);
}

/**
 * Merges keyboard, mouse and touch into the sim's `Input`. Presses are
 * edge-triggered and latched until the next `sample()`, so every physical press
 * reaches exactly one sim step. OS key-repeat is ignored.
 */
export class InputController {
  private readonly keys = new Set<string>();
  private readonly jumpPointers = new Set<number>();
  private readonly brakePointers = new Set<number>();
  private readonly edges = { jump: false, dash: false, ember: false };
  private readonly out: Input = {
    right: false,
    left: false,
    jumpHeld: false,
    jumpPressed: false,
    dashPressed: false,
    emberPressed: false,
  };
  mode: InputMode = initialInputMode();
  onModeChange: ((m: InputMode) => void) | null = null;

  /** Switch the prompt/controls mode (e.g. any touch on the page, not just the stage). */
  setMode(m: InputMode): void {
    if (this.mode === m) return;
    this.mode = m;
    this.onModeChange?.(m);
  }

  /** Returns true when the key is a game key (caller may preventDefault). */
  keyDown(code: string, repeat: boolean): boolean {
    if (!isGameKey(code)) return false;
    this.setMode('kbd');
    if (repeat || this.keys.has(code)) {
      this.keys.add(code);
      return true;
    }
    this.keys.add(code);
    if (JUMP_KEYS.has(code)) this.edges.jump = true;
    else if (DASH_KEYS.has(code)) this.edges.dash = true;
    else if (EMBER_KEYS.has(code)) this.edges.ember = true;
    return true;
  }

  keyUp(code: string): void {
    this.keys.delete(code);
  }

  /** Codes currently held (used by the run-over lockout to ignore keys held at mount). */
  heldKeys(): ReadonlySet<string> {
    return new Set(this.keys);
  }

  press(edge: Edge, mode: InputMode = 'touch'): void {
    this.setMode(mode);
    this.edges[edge] = true;
  }

  jumpPointerDown(id: number, mode: InputMode): void {
    this.setMode(mode);
    if (!this.jumpPointers.has(id)) this.edges.jump = true;
    this.jumpPointers.add(id);
  }

  jumpPointerUp(id: number): void {
    this.jumpPointers.delete(id);
  }

  brakePointer(id: number, down: boolean): void {
    if (down) {
      this.setMode('touch');
      this.brakePointers.add(id);
    } else this.brakePointers.delete(id);
  }

  private anyKey(set: ReadonlySet<string>): boolean {
    for (const k of set) if (this.keys.has(k)) return true;
    return false;
  }

  /** Build the input for one sim step and consume the latched presses. The returned object is reused. */
  sample(): Readonly<Input> {
    const right = this.anyKey(RIGHT_KEYS);
    const left = this.anyKey(LEFT_KEYS) || this.brakePointers.size > 0;
    // Holding both directions counts as neither: the fox just auto-runs.
    this.out.right = right && !left;
    this.out.left = left && !right;
    this.out.jumpHeld = this.anyKey(JUMP_KEYS) || this.jumpPointers.size > 0;
    this.out.jumpPressed = this.edges.jump;
    this.out.dashPressed = this.edges.dash;
    this.out.emberPressed = this.edges.ember;
    this.discardEdges();
    return this.out;
  }

  /** Drop presses made while not playing so they never queue into the next step. */
  discardEdges(): void {
    this.edges.jump = false;
    this.edges.dash = false;
    this.edges.ember = false;
  }

  /** Release everything (window blur / tab hidden). */
  clear(): void {
    this.keys.clear();
    this.jumpPointers.clear();
    this.brakePointers.clear();
    this.discardEdges();
  }
}
