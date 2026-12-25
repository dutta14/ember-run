import type { AppStore } from '../ui/store';
import type { FrameClock } from './frameClock';
import type { GameAudio } from './gameAudio';
import { isGameKey, isPauseKey, type InputController, type InputMode } from './input';
import type { RendererHost } from './rendererHost';
import type { EventRouter } from './router';
import type { SettingsSession } from './settings';

/** What the bindings drive in the rest of the controller. */
interface BindingDeps {
  store: AppStore;
  input: InputController;
  audio: GameAudio;
  session: SettingsSession;
  view: RendererHost;
  clock: FrameClock;
  router: EventRouter;
  pause(): void;
  autoPause(): void;
}

/**
 * The browser around the game: window, document and media-query listeners (and their teardown),
 * key routing, touch detection and the rotate-your-phone prompt.
 */
export class BrowserBindings {
  private readonly coarse: MediaQueryList | null;
  private readonly cleanup: (() => void)[] = [];

  constructor(private readonly d: BindingDeps) {
    this.coarse = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  }

  bind(): void {
    const d = this.d;
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void): void => {
      window.addEventListener(type, fn);
      this.cleanup.push(() => window.removeEventListener(type, fn));
    };
    on('keydown', this.onKeyDown);
    on('keyup', (e) => d.input.keyUp(e.code));
    // Any touch anywhere (e.g. tapping Play) switches prompts and shows the touch controls.
    on('pointerdown', (e) => {
      d.audio.unlock();
      if (e.pointerType === 'mouse') return;
      this.markTouch();
      d.input.setMode('touch');
    });
    // ui.click for menu buttons, checkboxes and radios (controls with their own sound opt out).
    on('click', (e) => {
      const el = e.target instanceof Element ? e.target.closest('button, input[type="checkbox"], input[type="radio"]') : null;
      if (el && !el.closest('[data-sound="own"]')) d.audio.click();
    });
    on('blur', () => d.autoPause());
    on('resize', () => this.checkRotate());
    on('orientationchange', () => this.checkRotate());
    const onVis = (): void => {
      const hidden = document.visibilityState === 'hidden';
      if (hidden) {
        d.autoPause();
        d.router.stopHaptics();
      }
      d.audio.setHidden(hidden);
    };
    document.addEventListener('visibilitychange', onVis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVis));
    const mql = d.session.mql;
    if (mql) {
      const onMq = (): void => d.session.applyFlags(d.view.renderer);
      mql.addEventListener?.('change', onMq);
      this.cleanup.push(() => mql.removeEventListener?.('change', onMq));
    }
    this.checkRotate();
  }

  unbind(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup.length = 0;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const d = this.d;
    d.audio.unlock();
    if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat) d.audio.toggle(d.clock.now());
      return;
    }
    // The title consumes its own start key (preventDefault); don't also feed it to the run it just started.
    if (e.defaultPrevented) return;
    const screen = d.store[0].screen;
    if (screen === 'playing' && !d.store[0].rotate) {
      if (isPauseKey(e.code)) {
        if (!e.repeat) {
          e.preventDefault();
          d.pause();
        }
        return;
      }
      if (d.input.keyDown(e.code, e.repeat)) e.preventDefault();
      return;
    }
    // Outside play, still track held keys (the run-over lockout needs them) but never act on them.
    if (isGameKey(e.code)) d.input.keyDown(e.code, e.repeat);
  };

  /** A touch button press; only while playing. */
  touchPress(button: 'dash' | 'ember'): void {
    if (this.d.store[0].screen !== 'playing') return;
    this.d.input.press(button, 'touch');
  }

  /** A pointer on the stage jumps; a press only counts while playing, a release always does. */
  stagePointer(pointerId: number, down: boolean, mode: InputMode): void {
    if (down) {
      if (this.d.store[0].screen !== 'playing') return;
      this.d.input.jumpPointerDown(pointerId, mode);
    } else this.d.input.jumpPointerUp(pointerId);
  }

  markTouch(): void {
    const [state, set] = this.d.store;
    if (!state.touch) set('touch', true);
    this.checkRotate();
  }

  private checkRotate(): void {
    const [state, set] = this.d.store;
    const portrait = window.innerWidth < window.innerHeight;
    const rotate = (state.touch || (this.coarse?.matches ?? false)) && portrait;
    if (rotate !== state.rotate) set('rotate', rotate);
    if (rotate && state.screen === 'playing') this.d.input.clear();
  }
}
