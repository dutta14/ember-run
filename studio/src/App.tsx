import { Show, createEffect, createSignal, onCleanup, onMount, type JSX } from 'solid-js';
import { t, type CopyKey } from './copy';
import { useStudio } from './context';
import { cycleZone, isTyping } from './focus';
import { Icon } from './icons';
import { PANEL } from './store';
import { Dialogs, LiveRegions } from './components/Dialogs';
import { LeftPanel } from './components/LeftPanel';
import { Switcher, ExampleWorkspace } from './components/Switcher';
import { Timeline } from './components/Timeline';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { TuningPanel } from './components/TuningPanel';
import { Viewport } from './components/Viewport';

type Side = 'left' | 'right';

/** The studio shell (design-spec §4): top bar, switcher, narrow note, and the Characters body; dialogs sit outside it. */
export function App(): JSX.Element {
  const s = useStudio();
  const [opener, setOpener] = createSignal<HTMLElement | null>(null);
  const [noteClosed, setNoteClosed] = createSignal(false);
  const [drawer, setDrawer] = createSignal<'closed' | 'left' | 'tuning'>('closed');

  // Remember what opened a dialog so focus can go back to it (S0 R2 #5).
  let wasOpen = false;
  createEffect(() => {
    const open = s.dialog() !== null;
    if (open && !wasOpen) setOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    wasOpen = open;
  });

  createEffect(() => {
    const ws = t(`studio.ws.${s.view.workspace}` as CopyKey);
    document.title = t(s.changedCount() > 0 ? 'studio.app.title.unsaved' : 'studio.app.title', { workspace: ws });
  });

  createEffect(() => {
    document.documentElement.dataset.drawer = drawer();
  });

  onMount(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      if (s.changedCount() === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('keydown', onKeyDown);
    });
  });

  const openKeys = (): void => {
    s.setSummaryOpen(false);
    s.setDialog({ kind: 'keys' });
  };

  function onKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const inDialog = s.dialog() !== null;

    if (mod && !e.altKey) {
      if (key === 'z' && !e.shiftKey && !isTyping(e.target)) return run(e, () => !inDialog && s.undo());
      if (((key === 'z' && e.shiftKey) || (key === 'y' && e.ctrlKey)) && !isTyping(e.target)) return run(e, () => !inDialog && s.redo());
      if (key === 's') return run(e, () => !inDialog && void s.openSave());
      if (key === '\\') return run(e, () => togglePanels());
      return;
    }
    if (e.key === 'F6') return run(e, () => !inDialog && cycleZone(e.shiftKey ? -1 : 1));
    if (inDialog || e.altKey || mod || !s.view.singleKeys || isTyping(e.target)) return;
    if (s.view.workspace !== 'characters') return;
    // Keys that the focused control already uses keep their meaning there.
    const target = e.target instanceof HTMLElement ? e.target : null;
    const onControl = !!target?.closest('button, [role="slider"], input, select, summary, a');
    switch (e.key) {
      case ' ':
        if (onControl || !s.view.animal) return;
        return run(e, () => s.setPlaying(!s.view.playing));
      case ',':
        return s.view.animal ? run(e, () => s.step(-1)) : undefined;
      case '.':
        return s.view.animal ? run(e, () => s.step(1)) : undefined;
      case '[':
        return run(e, () => s.shiftSpeed(-1));
      case ']':
        return run(e, () => s.shiftSpeed(1));
      case 'l':
      case 'L':
        return run(e, () => s.setViewKept('loop', !s.view.loop));
      case 'c':
      case 'C':
        return s.view.animal ? run(e, () => s.toggleCompare()) : undefined;
      case '/':
        return run(e, () => {
          s.setView('rightOpen', true);
          queueMicrotask(() => document.querySelector<HTMLInputElement>('[data-search]')?.focus());
        });
      case '?':
        return run(e, openKeys);
      default:
        return;
    }
  }

  function run(e: KeyboardEvent, fn: () => unknown): void {
    e.preventDefault();
    fn();
  }

  function togglePanels(): void {
    const show = !(s.view.leftOpen || s.view.rightOpen);
    s.setView({ leftOpen: show, rightOpen: show });
  }

  return (
    <>
      <div
        class="st-app"
        inert={s.dialog() !== null ? true : undefined}
        aria-hidden={s.dialog() !== null ? 'true' : undefined}
        style={{ '--st-left-w': `${s.view.leftW}px`, '--st-right-w': `${s.view.rightW}px` }}
      >
        <a class="st-skip" href="#st-viewport">
          {t('studio.app.skip')}
        </a>
        <TopBar onKeys={openKeys} />
        <Switcher />
        <Show when={!noteClosed()}>
          <div class="st-note st-note--narrow" role="note">
            <Icon name="info" />
            <span class="st-note__text">{t('studio.narrow.note')}</span>
            <button type="button" class="st-iconbtn" aria-label={t('studio.narrow.close')} onClick={() => setNoteClosed(true)}>
              <Icon name="close" />
            </button>
          </div>
        </Show>
        <Show when={s.view.workspace === 'characters'} fallback={<ExampleWorkspace workspace={s.view.workspace} />}>
          <div class="st-body">
            <h1 class="st-sr">{t('studio.app.h1.sr')}</h1>
            <NarrowStrip side="left" drawer={drawer()} onToggle={() => setDrawer(drawer() === 'left' ? 'closed' : 'left')} />
            <WideStrip side="left" />
            <LeftPanel />
            <Resizer side="left" />
            <main class="st-centre">
              <Toolbar />
              <Viewport />
              <Timeline />
            </main>
            <Resizer side="right" />
            <TuningPanel />
            <WideStrip side="right" />
            <NarrowStrip side="right" drawer={drawer()} onToggle={() => setDrawer(drawer() === 'tuning' ? 'closed' : 'tuning')} />
          </div>
        </Show>
      </div>
      <Dialogs opener={opener} />
      <LiveRegions />
    </>
  );
}

const openOf = (s: ReturnType<typeof useStudio>, side: Side): boolean => (side === 'left' ? s.view.leftOpen : s.view.rightOpen);

/** The 36px strip a hidden panel leaves behind (design-spec §4.3): a Show button, the panel name, its unsaved badge. */
function WideStrip(props: { side: Side }): JSX.Element {
  const s = useStudio();
  const n = (): number => (props.side === 'right' && s.view.animal ? s.changedCount(s.view.animal) : s.changedCount());
  const label = (): string => t(props.side === 'left' ? 'studio.panel.left' : 'studio.panel.right');
  const show = (): string => t(props.side === 'left' ? 'studio.panel.left.show' : 'studio.panel.right.show');
  return (
    <div class="st-strip" data-zone hidden={openOf(s, props.side)}>
      <button
        type="button"
        class="st-iconbtn"
        aria-label={show()}
        title={show()}
        aria-expanded="false"
        data-zone-land
        onClick={() => s.setView(props.side === 'left' ? 'leftOpen' : 'rightOpen', true)}
      >
        <Icon name={props.side === 'left' ? 'panelLeft' : 'panelRight'} />
      </button>
      <span class="st-strip__label" aria-hidden="true">
        {label()}
      </span>
      <Show when={n() > 0}>
        <span class="st-badge">
          <span class="st-dot" aria-hidden="true" />
          {n()}
          <span class="st-sr">{t('studio.panel.strip.badge.sr', { n: n() })}</span>
        </span>
      </Show>
    </div>
  );
}

/** Under 1024px wide, panels become drawers opened one at a time from these strips. */
function NarrowStrip(props: { side: Side; drawer: 'closed' | 'left' | 'tuning'; onToggle: () => void }): JSX.Element {
  const open = (): boolean => (props.side === 'left' ? props.drawer === 'left' : props.drawer === 'tuning');
  const text = (): string =>
    t(props.side === 'left' ? (open() ? 'studio.panel.left.hide' : 'studio.panel.left.show') : open() ? 'studio.panel.right.hide' : 'studio.panel.right.show');
  return (
    <div class={`st-strip st-strip--narrow st-strip--narrow-${props.side}`} data-zone>
      <button type="button" class="st-iconbtn" aria-label={text()} title={text()} aria-expanded={open() ? 'true' : 'false'} onClick={() => props.onToggle()}>
        <Icon name={props.side === 'left' ? 'panelLeft' : 'panelRight'} />
      </button>
      <span class="st-strip__label" aria-hidden="true">
        {t(props.side === 'left' ? 'studio.panel.left' : 'studio.panel.right')}
      </span>
    </div>
  );
}

const RESIZE_STEP = 10;
const RESIZE_BIG = 40;

/** A panel edge (design-spec §4.3): drag, arrows (Shift for bigger), Home/End, double-click resets. */
function Resizer(props: { side: Side }): JSX.Element {
  const s = useStudio();
  const lim = (): (typeof PANEL)[Side] => PANEL[props.side];
  const w = (): number => (props.side === 'left' ? s.view.leftW : s.view.rightW);
  const set = (v: number): void => {
    const c = Math.round(Math.min(lim().max, Math.max(lim().min, v)));
    s.setViewKept(props.side === 'left' ? 'leftW' : 'rightW', c);
  };
  const [drag, setDrag] = createSignal<{ x: number; w: number } | null>(null);
  // Dragging the right panel's edge leftwards widens it.
  const sign = (): number => (props.side === 'left' ? 1 : -1);

  return (
    <div
      class={`st-resizer ${drag() ? 'st-resizer--drag' : ''}`}
      role="separator"
      aria-orientation="vertical"
      tabindex="0"
      aria-label={t(props.side === 'left' ? 'studio.panel.resize.left.sr' : 'studio.panel.resize.right.sr')}
      aria-valuenow={w()}
      aria-valuemin={lim().min}
      aria-valuemax={lim().max}
      aria-valuetext={t('studio.panel.resize.valuetext.sr', { n: w() })}
      title={t('studio.panel.resize.tip')}
      hidden={!openOf(s, props.side)}
      onDblClick={() => set(lim().def)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        setDrag({ x: e.clientX, w: w() });
      }}
      onPointerMove={(e) => {
        const d = drag();
        if (d) set(d.w + sign() * (e.clientX - d.x));
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        const by = e.shiftKey ? RESIZE_BIG : RESIZE_STEP;
        const map: Record<string, () => number> = {
          ArrowLeft: () => w() - sign() * by,
          ArrowRight: () => w() + sign() * by,
          Home: () => lim().min,
          End: () => lim().max,
        };
        const fn = map[e.key];
        if (!fn) return;
        e.preventDefault();
        set(fn());
      }}
    />
  );
}
