import { createEffect, createSignal, For, on, onCleanup, onMount, Show, type JSX } from 'solid-js';
import { LEVEL_1_OBJECTIVES } from '../config/rules/world';
import { formatInt, t } from '../copy';
import type { AppState, GameActions } from './store';
import { Icon } from './icons';
import { KbdText } from './KbdText';
import { Objectives } from './Objectives';
import { SettingsView, type SoundActionName } from './Settings';
import { blockingOverlayOpen, useDialogKeys, useFocusAfterUnblock } from './dialog';
import { EmberLogo } from './EmberLogo';
import { Flyout } from './Flyout';
import { ScrollCue } from './ScrollCue';

interface TitleScreenProps {
  state: AppState;
  actions: Pick<GameActions, 'play' | 'openTitleSettings' | 'setReducedMotion' | 'setReducedFlash' | 'setQuality' | SoundActionName>;
}

type FlyoutId = 'howto' | 'goals';

/** Flyouts become a bottom sheet below this width or height (design spec §4.2, decision 6). */
const SHEET_QUERY = '(max-width: 479px), (max-height: 479px)';

function useMedia(query: string): () => boolean {
  const mql = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
  const [matches, setMatches] = createSignal(mql?.matches ?? false);
  if (mql) {
    const onChange = (): void => {
      setMatches(mql.matches);
    };
    mql.addEventListener('change', onChange);
    onCleanup(() => mql.removeEventListener('change', onChange));
  }
  return matches;
}

const isStartKey = (e: KeyboardEvent): boolean => e.key === 'Enter' || e.key === ' ' || e.code === 'Space';

/**
 * Minimal centred title over the live idle scene (M3.6): ember logo, wordmark, a "Press Enter to
 * play" prompt, and a quiet row of How to play · Settings · Goals (flyouts), plus the best score.
 */
/** M4.5 U6 fix: 24 ember motes, 2–4 px, α 0.6–0.9, rising 96 px at 12 px/s (8 s), seeded so frames are stable. */
const MOTES = Array.from({ length: 24 }, (_, i) => {
  const r = (k: number): number => {
    const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return { x: Math.round((r(1) - 0.5) * 150), dx: Math.round((r(2) - 0.5) * 40), s: 2 + Math.round(r(3) * 4) / 2, a: 0.6 + Math.round(r(4) * 30) / 100, d: 8, t: (i * 8) / 24 + r(5) * 0.3 };
});

export function TitleScreen(props: TitleScreenProps): JSX.Element {
  let root: HTMLElement | undefined;
  let col: HTMLDivElement | undefined;
  let prompt: HTMLButtonElement | undefined;
  let panelPlay: HTMLButtonElement | undefined;
  let settingsBtn: HTMLButtonElement | undefined;
  const triggers: Partial<Record<FlyoutId, HTMLButtonElement>> = {};
  const panels: Partial<Record<FlyoutId, HTMLElement>> = {};

  const [open, setOpen] = createSignal<FlyoutId | null>(props.state.firstLaunch ? 'howto' : null);
  const sheet = useMedia(SHEET_QUERY);
  const touch = (): boolean => props.state.input === 'touch';
  const pending = (): boolean => props.state.playPending;
  /** A modal (title Settings, rotate, error, view lost) owns the keyboard. */
  const modalOpen = (): boolean =>
    props.state.titleSettingsOpen || props.state.rotate || blockingOverlayOpen(props.state);
  // Back from the error screen or the view-lost dialog: the prompt (or the open Settings' first control) has focus again.
  useFocusAfterUnblock(
    () => props.state,
    () =>
      props.state.titleSettingsOpen
        ? (root?.querySelector<HTMLElement>('.pause--title .pause-panel button, .pause--title .pause-panel input') ?? undefined)
        : prompt,
  );

  const goalsDone = (): number => LEVEL_1_OBJECTIVES.filter((o) => props.state.objectives[o.id]).length;
  const goalsTotal = LEVEL_1_OBJECTIVES.length;
  const goalsComplete = (): boolean => goalsDone() === goalsTotal;

  const close = (returnFocus: boolean): void => {
    const id = open();
    if (!id) return;
    setOpen(null);
    if (returnFocus) triggers[id]?.focus();
  };

  /**
   * The sheet hides its trigger, so focus moves to the sheet heading (design spec §4.2). M96-13: the ring
   * shows only for a keyboard open; a pointer open or first launch focuses it quietly.
   */
  const focusHeading = (id: FlyoutId, keyboard: boolean): void => {
    const h = panels[id]?.querySelector<HTMLElement>('h2');
    if (!h) return;
    h.tabIndex = -1;
    if (keyboard) delete h.dataset.quiet;
    else {
      h.dataset.quiet = '';
      h.addEventListener('blur', () => delete h.dataset.quiet, { once: true });
    }
    const opts: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: keyboard };
    h.focus(opts);
  };

  const toggle = (id: FlyoutId, keyboard: boolean): void => {
    if (pending()) return;
    if (open() === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    if (sheet()) queueMicrotask(() => focusHeading(id, keyboard));
  };

  const start = (): void => {
    if (pending()) return;
    props.actions.play();
  };

  /** The How to play footer prompt: first-time players can start straight from the panel (M3.6 decision 14). */
  const startFromPanel = (): void => {
    if (pending()) return;
    setOpen(null);
    start();
  };

  const openSettings = (): void => {
    if (pending()) return;
    setOpen(null);
    props.actions.openTitleSettings(true);
  };

  const closeSettings = (): void => {
    props.actions.openTitleSettings(false);
    queueMicrotask(() => settingsBtn?.focus());
  };

  // A pending run closes any flyout; the links are disabled until the run starts.
  createEffect(on(pending, (p) => p && setOpen(null), { defer: true }));

  onMount(() => {
    // The title prompt is hidden while How to play is open (U6), so a first visit focuses the panel's own play button.
    // M96-13: no ring on first launch; the next key press shows it (focus-visible heuristics).
    const quiet: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: false };
    queueMicrotask(() => (open() === 'howto' ? panelPlay : prompt)?.focus(quiet));

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || modalOpen()) return;
      if (e.key === 'Escape') {
        if (open()) {
          e.preventDefault();
          close(true);
        }
        return;
      }
      if (!isStartKey(e)) return;
      const active = document.activeElement;
      const onPrompt = active === prompt;
      const modified = e.ctrlKey || e.metaKey || e.altKey;
      if (e.repeat || modified || e.isComposing) {
        // Stop a held or modified key from re-activating the prompt natively.
        if (onPrompt) e.preventDefault();
        return;
      }
      // On the prompt the native button press starts the run (decision 4); elsewhere Enter belongs to the focused control.
      if (onPrompt) return;
      const neutral = !active || active === document.body || active === document.documentElement || active === root || active === col;
      // How to play open: Enter from the page, the hidden prompt or the panel's heading plays, like its footer button.
      const inHowtoText = open() === 'howto' && (active === prompt || (active instanceof HTMLHeadingElement && !!panels.howto?.contains(active)));
      if ((neutral || inHowtoText) && open() === 'howto' && !pending()) {
        e.preventDefault();
        startFromPanel();
        return;
      }
      if (!neutral || open() || pending()) return;
      e.preventDefault();
      start();
    };

    // Outside clicks close the open flyout. Focus goes back to the trigger only if it was inside the flyout.
    let focusWasInside = false;
    const inside = (id: FlyoutId, target: EventTarget | null): boolean =>
      target instanceof Node && (panels[id]?.contains(target) === true || triggers[id]?.contains(target) === true);
    const onPointerDown = (): void => {
      const id = open();
      focusWasInside = !!id && !!panels[id]?.contains(document.activeElement);
    };
    const onClick = (e: MouseEvent): void => {
      const id = open();
      if (!id || inside(id, e.target)) return;
      close(focusWasInside);
      focusWasInside = false;
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
    });
  });

  const triggerProps = (id: FlyoutId) => ({
    ref: (el: HTMLButtonElement) => (triggers[id] = el),
    type: 'button' as const,
    class: 'title-link',
    'aria-expanded': open() === id,
    'aria-controls': `title-${id}`,
    'aria-disabled': pending() ? ('true' as const) : undefined,
    // A keyboard-activated click has no pointer detail.
    onClick: (e: MouseEvent) => toggle(id, e.detail === 0),
  });

  const controls = (): string => (touch() ? t('title.controls.touch') : t('title.controls.kbd'));

  return (
    <main
      ref={root}
      class="title"
      inert={blockingOverlayOpen(props.state)}
      aria-labelledby="title-name"
      data-flyout={open() ?? undefined}
      data-settings={props.state.titleSettingsOpen ? 'open' : undefined}
    >
      <div class="title-scrim" aria-hidden="true" />
      <div ref={col} class="title-col" inert={props.state.titleSettingsOpen}>
        <span class="title-motes" aria-hidden="true">
          <For each={MOTES}>
            {(m) => <i style={{ '--x': `${m.x}px`, '--dx': `${m.dx}px`, '--s': `${m.s}px`, '--a': m.a, 'animation-duration': `${m.d}s`, 'animation-delay': `${-m.t}s` }} />}
          </For>
        </span>
        <EmberLogo class="title-logo" />
        <h1 id="title-name" class="title-name">
          {t('title.name')}
        </h1>
        <span class="title-rule" aria-hidden="true" />
        <p class="title-tagline">{t('title.tagline')}</p>

        <button
          ref={prompt}
          type="button"
          class="title-prompt"
          aria-busy={pending() ? 'true' : undefined}
          onClick={start}
        >
          <span class="title-prompt-label">
            {pending() ? t('loading.view3d') : touch() ? t('title.prompt.touch') : t('title.prompt.kbd')}
          </span>
        </button>

        <ul class="title-links" role="list">
          <li class="title-link-item">
            <button {...triggerProps('howto')}>{t('title.howTo')}</button>
            <Flyout
              id="title-howto"
              class="title-flyout--howto"
              ref={(el) => (panels.howto = el)}
              open={open() === 'howto'}
              sheet={sheet()}
              labelledBy="title-howto-heading"
              closeLabel={t('title.howTo.close')}
              onClose={() => close(true)}
            >
              <h2 id="title-howto-heading" class="title-flyout-heading">
                {t('title.howToHeading')}
              </h2>
              <ol class="title-howto-list">
                <For each={[t('title.howTo.1'), t('title.howTo.2'), t('title.howTo.3'), t('title.howTo.4')]}>{(s) => <li>{s}</li>}</For>
              </ol>
              <h3 class="title-flyout-subheading">{t('title.controlsHeading')}</h3>
              <ul class="title-controls-list" aria-hidden="true">
                <For each={controls().split(' · ')}>
                  {(c) => (
                    <li>
                      <KbdText text={c} />
                    </li>
                  )}
                </For>
              </ul>
              <p class="sr-only">{touch() ? t('title.controls.touch.sr') : t('title.controls.kbd.sr')}</p>
              <div class="title-flyout-footer">
                <button ref={panelPlay} type="button" class="title-prompt title-flyout-play" aria-busy={pending() ? 'true' : undefined} onClick={startFromPanel}>
                  <span class="title-prompt-label">{touch() ? t('title.prompt.touch') : t('title.prompt.kbd')}</span>
                  <span class="sr-only">{t('title.howTo.play.sr')}</span>
                </button>
              </div>
            </Flyout>
          </li>
          <li class="title-link-item">
            <button
              ref={settingsBtn}
              type="button"
              class="title-link"
              aria-haspopup="dialog"
              aria-disabled={pending() ? 'true' : undefined}
              onClick={openSettings}
            >
              {t('title.settings')}
            </button>
          </li>
          <li class="title-link-item">
            <button
              {...triggerProps('goals')}
              aria-label={t('title.goals.progress.sr', { done: goalsDone(), total: goalsTotal })}
              data-complete={goalsComplete()}
            >
              {t('title.goals')}{' '}
              <span class="title-link-count">
                <Show when={goalsComplete()}>
                  <Icon name="star" size={14} class="title-link-star" />
                </Show>
                {t('title.goals.progress', { done: goalsDone(), total: goalsTotal })}
              </span>
            </button>
            <Flyout
              id="title-goals"
              class="title-flyout--goals"
              ref={(el) => (panels.goals = el)}
              open={open() === 'goals'}
              sheet={sheet()}
              labelledBy="obj-heading"
              closeLabel={t('title.goals.close')}
              onClose={() => close(true)}
            >
              <Objectives objectives={props.state.objectives} headingId="obj-heading" class="title-goals-obj" />
            </Flyout>
          </li>
        </ul>

        <Show when={props.state.bestScore > 0}>
          <p class="title-best">
            {t('title.best', { score: '' }).trim()} <span class="title-best-num">{formatInt(props.state.bestScore)}</span>
          </p>
        </Show>
      </div>
      <Show when={sheet() && open() !== null}>
        <div
          class="title-sheet-backdrop"
          aria-hidden="true"
          onClick={(e) => {
            // Swallow the tap so it can't fall through to the prompt and start a run.
            e.preventDefault();
            e.stopPropagation();
            close(true);
          }}
        />
      </Show>
      <Show when={!props.state.storageOk}>
        <p class="title-storage" role="note">
          <Icon name="alert" size={16} />
          {t('title.storageWarning')}
        </p>
      </Show>
      <Show when={props.state.titleSettingsOpen}>
        <TitleSettingsDialog state={props.state} actions={props.actions} onClose={closeSettings} />
      </Show>
    </main>
  );
}

function TitleSettingsDialog(props: {
  state: AppState;
  actions: TitleScreenProps['actions'];
  onClose(): void;
}): JSX.Element {
  let panel: HTMLDivElement | undefined;
  useDialogKeys(
    () => panel,
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        props.onClose();
      }
    },
  );
  return (
    <div class="pause pause--title" role="dialog" aria-modal="true" aria-labelledby="settings-heading">
      <div class="pause-scrim" aria-hidden="true" onClick={() => props.onClose()} />
      <div class="pause-panel" ref={panel}>
        <SettingsView
          headingId="settings-heading"
          reducedMotion={props.state.reducedMotion}
          reducedMotionSetting={props.state.reducedMotionSetting}
          reducedFlash={props.state.reducedFlash}
          note={props.state.settingsNote}
          onReducedMotion={(v) => props.actions.setReducedMotion(v)}
          onReducedFlash={(v) => props.actions.setReducedFlash(v)}
          display={props.state}
          onQuality={(q) => props.actions.setQuality(q)}
          sound={{ state: props.state, actions: props.actions }}
          onBack={() => props.onClose()}
        />
        <ScrollCue />
      </div>
    </div>
  );
}
