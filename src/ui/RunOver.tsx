import { createSignal, For, onCleanup, onMount, Show, type JSX } from 'solid-js';
import { RUN_OVER, UI } from '../config/ui/hud';
import { formatInt, t } from '../copy';
import type { RunStats } from '../sim/types';
import type { AppState, GameActions } from './store';
import { Icon } from './icons';
import { Objectives } from './Objectives';
import { blockingOverlayOpen, useDialogKeys, useFocusAfterUnblock } from './dialog';

interface RunOverProps {
  state: AppState;
  actions: Pick<GameActions, 'runAgain' | 'quitToTitle' | 'heldKeys'>;
}

interface Copyset {
  heading: string;
  sub: string;
}

/** Headline + subline, picked in the copy doc's priority order. */
export function runOverCopy(stats: RunStats, newBest: boolean): Copyset {
  const sub =
    stats.saved >= 3 ? t('runOver.sub.savedMany') : stats.saved >= 1 ? t('runOver.sub.savedSome') : t('runOver.sub.savedNone');
  if (newBest) return { heading: t('runOver.heading.newBest'), sub };
  if (stats.saved >= 3) return { heading: t('runOver.heading.savedMany', { n: stats.saved }), sub };
  if (stats.saved >= 1) return { heading: t('runOver.heading.savedSome'), sub };
  return { heading: t('runOver.heading.heat'), sub };
}

function CountUp(props: { value: number; delay: number; instant: boolean; suffix?: string }): JSX.Element {
  const [shown, setShown] = createSignal(props.instant ? props.value : 0);
  if (!props.instant && typeof requestAnimationFrame === 'function') {
    let raf = 0;
    const start = performance.now() + props.delay;
    const step = (now: number): void => {
      const u = Math.max(0, Math.min(1, (now - start) / RUN_OVER.COUNT_MS));
      const e = 1 - (1 - u) ** 3;
      setShown(props.value * e);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    onCleanup(() => cancelAnimationFrame(raf));
  } else {
    setShown(props.value);
  }
  return (
    <>
      <span aria-hidden="true">
        {formatInt(shown())}
        {props.suffix ?? ''}
      </span>
      <span class="sr-only">
        {formatInt(props.value)}
        {props.suffix ?? ''}
      </span>
    </>
  );
}

/** End-of-run dialog. Buttons ignore activation for 600 ms and ignore keys held at mount. */
export function RunOver(props: RunOverProps): JSX.Element {
  const [locked, setLocked] = createSignal(true);
  const held = new Set<string>();
  let panel: HTMLDivElement | undefined;
  let againBtn: HTMLButtonElement | undefined;

  onMount(() => {
    for (const k of props.actions.heldKeys()) held.add(k);
    const timer = setTimeout(() => setLocked(false), UI.RUN_OVER_LOCKOUT_MS);
    const up = (e: KeyboardEvent): void => {
      held.delete(e.code);
    };
    window.addEventListener('keyup', up, true);
    onCleanup(() => {
      clearTimeout(timer);
      window.removeEventListener('keyup', up, true);
    });
    queueMicrotask(() => againBtn?.focus());
  });
  // Back from the error screen or the view-lost dialog: Run again has focus again.
  useFocusAfterUnblock(
    () => props.state,
    () => againBtn,
  );

  useDialogKeys(
    () => panel,
    (e) => {
      if (held.has(e.code) || (locked() && (e.key === 'Enter' || e.key === ' '))) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  );

  const guard =
    (fn: () => void) =>
    (e: MouseEvent): void => {
      if (locked()) {
        e.preventDefault();
        return;
      }
      fn();
    };

  const data = () => props.state.runOver;
  const instant = (): boolean => props.state.reducedMotion;

  return (
    <Show when={data()}>
      {(ro) => {
        const c = runOverCopy(ro().stats, ro().newBest);
        const s = ro().stats;
        const rows: { label: string; value: number; suffix?: string; visible: boolean }[] = [
          { label: t('runOver.distance'), value: s.distance, suffix: ' m', visible: true },
          { label: t('runOver.saved'), value: s.saved, visible: true },
          { label: t('runOver.lost'), value: s.ranOff, visible: true },
          { label: t('runOver.protected'), value: s.refugesProtected, visible: true },
          { label: t('runOver.sheltering'), value: s.stillSheltering, visible: s.stillSheltering > 0 },
        ];
        return (
          <div class="runover" inert={blockingOverlayOpen(props.state)} role="dialog" aria-modal="true" aria-labelledby="runover-heading">
            <div class="runover-scrim" aria-hidden="true" />
            <div class="runover-panel" ref={panel}>
              <div class="runover-main">
                <h2 id="runover-heading" class="runover-heading">
                  {c.heading}
                </h2>
                <p class="runover-sub">{c.sub}</p>
                <Show when={s.stillSheltering > 0}>
                  <p class="runover-sub runover-sub--note">{t('runOver.sub.sheltering')}</p>
                </Show>
                <Show when={ro().newBest}>
                  <p class="runover-best">
                    <Icon name="star" size={14} />
                    {t('runOver.newBest')}
                  </p>
                </Show>
                <dl class="runover-stats">
                  <div class="runover-stat runover-stat--score">
                    <dt>{t('runOver.score')}</dt>
                    <dd>
                      <CountUp value={s.score} delay={0} instant={instant()} />
                    </dd>
                  </div>
                  <For each={rows.filter((r) => r.visible)}>
                    {(r, i) => (
                      <div class="runover-stat">
                        <dt>{r.label}</dt>
                        <dd>
                          <CountUp value={r.value} delay={(i() + 1) * RUN_OVER.STAGGER_MS} instant={instant()} suffix={r.suffix} />
                        </dd>
                      </div>
                    )}
                  </For>
                </dl>
              </div>
              <div class="runover-side">
                <Objectives
                  objectives={props.state.objectives}
                  fresh={s.objectivesCompleted}
                  headingId="runover-obj-heading"
                  class="runover-objectives"
                />
                <div class="runover-actions">
                  <button
                    ref={againBtn}
                    type="button"
                    class="btn btn--primary runover-again"
                    aria-disabled={locked()}
                    onClick={guard(() => props.actions.runAgain())}
                  >
                    {t('runOver.again')}
                  </button>
                  <button
                    type="button"
                    class="btn btn--ghost"
                    aria-disabled={locked()}
                    onClick={guard(() => props.actions.quitToTitle())}
                  >
                    {t('runOver.title')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }}
    </Show>
  );
}
