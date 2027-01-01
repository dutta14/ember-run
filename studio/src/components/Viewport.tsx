import { For, Show, createEffect, createSignal, on, onCleanup, onMount, type JSX } from 'solid-js';
import { createStage, defaultOrbit, disposeStage, type Orbit, type Stage } from '../../../src/studio-api/index';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { animalName, stateName } from '../store';

const ORBIT_STEP = 15;
const ORBIT_STEP_BIG = 45;
const ZOOM_STEP = 1.1;
const DRAG_DEG_PER_PX = 0.4;

export const lightName = (id: string): string => t(`studio.light.${id === 'fire' ? 'fireLit' : id}` as CopyKey);
export const tierName = (id: string): string => t(`studio.tier.${id}` as CopyKey);

/**
 * The 3D view (design-spec §5.6): one pane, or Saved and Now side by side with compare on, all in step (time, state,
 * camera, light, tier). Each pane owns one stage from the studio API; one animation-frame loop drives them all.
 */
export function Viewport(): JSX.Element {
  const s = useStudio();
  const [orbit, setOrbit] = createSignal<Orbit>(defaultOrbit());
  const stages = new Set<Stage>();
  let box!: HTMLDivElement;
  let raf = 0;
  let last = 0;

  function frame(ts: number): void {
    const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
    last = ts;
    s.tick(dt);
    // Compare frames both panes as Saved is framed, so a size change shows as a size difference (S1.1 decision 14).
    const saved = [...stages].find((st) => st.mode === 'saved');
    for (const st of stages) {
      if (st.mode === 'live') st.holdFrameSize(saved ? saved.frameSize : null);
      if (Math.abs(st.time() - s.view.time) > 1e-6) st.setTime(s.view.time);
      st.render();
    }
    raf = requestAnimationFrame(frame);
  }
  onMount(() => (raf = requestAnimationFrame(frame)));
  onCleanup(() => cancelAnimationFrame(raf));

  function turn(o: Partial<Orbit>): void {
    const next = { ...orbit(), ...o };
    let applied = next;
    for (const st of stages) applied = st.applyCamera(next);
    setOrbit(applied);
  }
  const resetView = (): void => {
    for (const st of stages) st.reframe();
    turn(defaultOrbit());
  };
  createEffect(on(s.viewResets, resetView, { defer: true }));

  function onKeyDown(e: KeyboardEvent): void {
    if (e.target !== box || e.metaKey || e.ctrlKey || e.altKey) return;
    const step = e.shiftKey ? ORBIT_STEP_BIG : ORBIT_STEP;
    const o = orbit();
    const map: Record<string, () => void> = {
      ArrowLeft: () => turn({ yaw: o.yaw - step }),
      ArrowRight: () => turn({ yaw: o.yaw + step }),
      ArrowUp: () => turn({ pitch: o.pitch + step }),
      ArrowDown: () => turn({ pitch: o.pitch - step }),
      '+': () => turn({ zoom: o.zoom / ZOOM_STEP }),
      '=': () => turn({ zoom: o.zoom / ZOOM_STEP }),
      '-': () => turn({ zoom: o.zoom * ZOOM_STEP }),
      '0': () => s.resetView(),
    };
    const fn = map[e.key];
    if (!fn) return;
    e.preventDefault();
    e.stopPropagation();
    fn();
  }

  let drag: { x: number; y: number; o: Orbit } | null = null;
  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !(e.target instanceof HTMLCanvasElement)) return;
    drag = { x: e.clientX, y: e.clientY, o: orbit() };
    box.setPointerCapture?.(e.pointerId);
    box.classList.add('st-viewport--orbiting');
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (!drag) return;
    turn({ yaw: drag.o.yaw + (e.clientX - drag.x) * DRAG_DEG_PER_PX, pitch: drag.o.pitch + (e.clientY - drag.y) * DRAG_DEG_PER_PX });
  };
  const onPointerUp = (): void => {
    drag = null;
    box.classList.remove('st-viewport--orbiting');
  };
  const onWheel = (e: WheelEvent): void => {
    if (!s.view.animal) return;
    e.preventDefault();
    turn({ zoom: orbit().zoom * (e.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP) });
  };

  const name = (): string => {
    const a = s.view.animal;
    if (!a) return t('studio.viewport.empty.title');
    const vars = { animal: animalName(a), state: stateName(s.view.state), light: lightName(s.view.light), tier: tierName(s.view.tier) };
    return t(s.view.compare ? 'studio.viewport.name.compare.sr' : 'studio.viewport.name.sr', vars);
  };

  const panes = (): ('saved' | 'live')[] => (s.view.compare ? ['saved', 'live'] : ['live']);

  return (
    <div
      ref={box}
      id="st-viewport"
      class={`st-viewport ${s.view.animal ? '' : 'st-viewport--center'}`}
      role="group"
      aria-roledescription={t('studio.viewport.role.sr')}
      aria-label={name()}
      aria-describedby="st-viewport-keys"
      tabindex="0"
      data-zone
      data-zone-land
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onDblClick={(e) => e.target instanceof HTMLCanvasElement && s.resetView()}
    >
      <Show
        when={s.view.animal}
        fallback={
          <div class="st-viewport__center">
            <div class="st-empty st-empty--viewport">
              <p class="st-empty__title">{t('studio.viewport.empty.title')}</p>
              <p class="st-empty__body">{t('studio.viewport.empty.body')}</p>
              <button
                type="button"
                class="st-btn st-btn--primary st-empty__action"
                onClick={() => document.querySelector<HTMLElement>('.st-picker [role="radio"][tabindex="0"]')?.focus()}
              >
                {t('studio.viewport.empty.action')}
              </button>
            </div>
          </div>
        }
      >
        <For each={panes()}>{(mode) => <Pane mode={mode} stages={stages} orbit={orbit} />}</For>
        <Show when={s.view.compare && s.view.animal && s.changedCount(s.view.animal) === 0}>
          <span class="st-chip st-chip--match">{t('studio.compare.match')}</span>
        </Show>
        <Show when={s.view.reducedPause}>
          <span class="st-chip st-chip--rm">{t('studio.viewport.reducedMotion')}</span>
        </Show>
      </Show>
      <span class="st-chip st-chip--keys" aria-hidden="true">
        {t('studio.viewport.keys')}
      </span>
      <span class="st-sr" id="st-viewport-keys">
        {t('studio.viewport.keys.sr')}
      </span>
      <Toasts />
    </div>
  );
}

/** One pane: a canvas and the stage drawing it. */
function Pane(props: { mode: 'saved' | 'live'; stages: Set<Stage>; orbit: () => Orbit }): JSX.Element {
  const s = useStudio();
  let canvas!: HTMLCanvasElement;
  let pane!: HTMLDivElement;
  const [stage, setStage] = createSignal<Stage | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal(false);
  let disposed = false;

  async function start(): Promise<void> {
    setError(false);
    setLoading(true);
    const a = s.view.animal;
    if (!a) return;
    s.announce(t('studio.live.loading', { animal: animalName(a) }));
    try {
      const st = await createStage(canvas, {
        mode: props.mode,
        animal: a,
        state: s.view.state,
        light: s.view.light,
        tier: s.view.tier,
        reducedMotion: s.view.gameReduced,
        pixelRatio: Math.min(2, window.devicePixelRatio || 1),
      });
      if (disposed) {
        disposeStage(st);
        return;
      }
      st.applyCamera(props.orbit());
      st.setTime(s.view.time);
      const r = pane.getBoundingClientRect();
      st.resize(Math.max(1, r.width), Math.max(1, r.height));
      props.stages.add(st);
      setStage(st);
      s.announce(t('studio.live.loaded', { animal: animalName(a) }));
    } catch {
      setError(true);
      s.announce(t('studio.viewport.error.title', { animal: animalName(a) }), true);
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    void start();
    const ro = new ResizeObserver(([entry]) => {
      const st = stage();
      if (!st || !entry) return;
      st.resize(Math.max(1, entry.contentRect.width), Math.max(1, entry.contentRect.height));
    });
    ro.observe(pane);
    onCleanup(() => ro.disconnect());
  });

  onCleanup(() => {
    disposed = true;
    const st = stage();
    if (st) {
      props.stages.delete(st);
      disposeStage(st);
    }
  });

  createEffect(
    on([() => s.view.animal, () => s.view.state], ([a, st]) => {
      const sg = stage();
      if (!sg || !a) return;
      sg.setAnimal(a);
      sg.setState(st);
    }),
  );
  createEffect(on(() => s.view.light, (l) => stage()?.applyLight(l)));
  createEffect(on(() => s.view.gameReduced, (r) => stage()?.applyReducedMotion(r), { defer: true }));
  createEffect(
    on(
      () => s.view.tier,
      (tier) => {
        const sg = stage();
        if (!sg) return;
        setLoading(true);
        void sg.applyTier(tier).finally(() => setLoading(false));
      },
      { defer: true },
    ),
  );

  const label = (): string => t(props.mode === 'saved' ? 'studio.compare.pane.saved' : 'studio.compare.pane.now');
  const labelSr = (): string => t(props.mode === 'saved' ? 'studio.compare.pane.saved.sr' : 'studio.compare.pane.now.sr');

  return (
    <div
      ref={pane}
      class={`st-pane ${s.view.compare ? 'st-pane--compare' : ''} ${loading() ? 'st-pane--loading' : ''}`}
      role="img"
      aria-label={s.view.compare ? labelSr() : undefined}
      data-pane={props.mode}
    >
      <canvas ref={canvas} class="st-pane__canvas" aria-hidden="true" />
      <Show when={s.view.compare}>
        <span class="st-chip st-chip--label" aria-hidden="true">
          {label()}
        </span>
      </Show>
      <Show when={loading()}>
        <span class="st-pane__bar" aria-hidden="true" />
        <span class="st-pane__loading">{t('studio.viewport.loading', { animal: animalName(s.view.animal ?? 'fox') })}</span>
      </Show>
      <Show when={error()}>
        <div class="st-viewport__center">
          <div class="st-error st-error--viewport" role="alert">
            <p class="st-empty__title">{t('studio.viewport.error.title', { animal: animalName(s.view.animal ?? 'fox') })}</p>
            <p class="st-empty__body">{t('studio.viewport.error.body')}</p>
            <button type="button" class="st-btn st-btn--primary st-empty__action" onClick={() => void start()}>
              {t('studio.viewport.error.action')}
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
}

/** Toasts (design-spec §6.9): bottom-right of the viewport, newest last, max 3; 6 s (10 s with an action), paused on hover or focus. */
function Toasts(): JSX.Element {
  const s = useStudio();
  return (
    <div class="st-toasts" role="region" aria-label={t('studio.toasts.label.sr')} data-zone onPointerDown={(e) => e.stopPropagation()}>
      <For each={s.toasts}>{(toast) => <ToastItem id={toast.id} text={toast.text} tone={toast.tone} action={toast.action} />}</For>
    </div>
  );
}

function ToastItem(props: { id: number; text: string; tone: 'info' | 'success' | 'danger'; action?: { label: string; run: () => void } }): JSX.Element {
  const s = useStudio();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const life = props.action ? 10_000 : 6_000;
  const startTimer = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => s.dismissToast(props.id), life);
  };
  const stopTimer = (): void => clearTimeout(timer);
  onMount(startTimer);
  onCleanup(stopTimer);
  return (
    <div class="st-toast" onPointerEnter={stopTimer} onPointerLeave={startTimer} onFocusIn={stopTimer} onFocusOut={startTimer}>
      <span class="st-toast__text">{props.text}</span>
      <Show when={props.action}>
        {(a) => (
          <button
            type="button"
            class="st-link"
            onClick={() => {
              a().run();
              s.dismissToast(props.id);
            }}
          >
            {a().label}
          </button>
        )}
      </Show>
      <button type="button" class="st-iconbtn" aria-label={t('studio.toast.dismiss')} onClick={() => s.dismissToast(props.id)}>
        <svg class="st-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}
