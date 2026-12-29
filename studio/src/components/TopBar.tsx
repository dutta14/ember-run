import { For, Show, createMemo, onCleanup, onMount, type JSX } from 'solid-js';
import type { Animal } from '../../../src/studio-api/index';
import { t } from '../copy';
import { useStudio } from '../context';
import { formatValue, outOfRange, formatRange } from '../format';
import { Icon } from '../icons';
import { animalName } from '../store';

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/** The top bar (design-spec §4.1, §6.2): name, save state + summary, undo and redo, Save…, shortcuts. */
export function TopBar(props: { onKeys: () => void }): JSX.Element {
  const s = useStudio();
  const n = (): number => s.changedCount();
  const nothing = (): boolean => n() === 0;
  const saving = (): boolean => s.saveState() === 'saving';
  let stateBtn!: HTMLButtonElement;

  const stateLabel = (): string => {
    switch (s.saveState()) {
      case 'saving':
        return t('studio.savestate.saving');
      case 'saved':
        return t('studio.savestate.saved');
      case 'failed':
        return t('studio.savestate.failed');
      default:
        return nothing() ? t('studio.savestate.allSaved') : t('studio.savestate.unsaved', { n: n() });
    }
  };
  const stateClass = (): string => {
    const st = s.saveState();
    if (st === 'failed') return 'st-savestate--failed';
    if (st === 'saved') return 'st-savestate--saved';
    if (st === 'saving') return 'st-savestate--saving';
    return nothing() ? '' : 'st-savestate--unsaved';
  };

  const saveTip = (): string =>
    saving() ? t('studio.save.button.tip.busy') : nothing() ? t('studio.save.button.tip.none') : t('studio.save.button.tip', { keys: `${MOD}S` });

  return (
    <header class="st-topbar" role="banner" data-zone>
      <p class="st-topbar__name">{t('studio.app.name')}</p>
      <div class="st-topbar__savewrap">
        <button
          ref={stateBtn}
          type="button"
          class={`st-savestate ${stateClass()}`}
          aria-haspopup="dialog"
          aria-expanded={s.summaryOpen() ? 'true' : 'false'}
          aria-describedby="st-savehint"
          aria-disabled={saving() ? 'true' : undefined}
          data-zone-land
          onClick={() => !saving() && s.setSummaryOpen(!s.summaryOpen())}
        >
          <Show when={s.saveState() === 'failed'} fallback={<Show when={!nothing() && s.saveState() === 'idle'} fallback={<Show when={!saving()}><Icon name="check" /></Show>}><span class="st-dot" aria-hidden="true" /></Show>}>
            <Icon name="alert" />
          </Show>
          <span>{stateLabel()}</span>
          <Show when={saving()}>
            <span class="st-savestate__bar" aria-hidden="true" />
          </Show>
        </button>
        <span class="st-sr" id="st-savehint">
          {nothing() ? t('studio.savestate.hint.empty') : t('studio.savestate.hint')}
        </span>
        <Show when={s.summaryOpen()}>
          <Summary anchor={stateBtn} onClose={() => s.setSummaryOpen(false)} />
        </Show>
      </div>
      <span class="st-topbar__spacer" />
      <div class="st-topbar__history" role="group" aria-label={t('studio.history.group.sr')}>
        <button
          type="button"
          class="st-iconbtn st-iconbtn--main"
          aria-label={s.undoLabel() ?? t('studio.undo.none')}
          title={saving() ? t('studio.save.button.tip.busy') : s.undoLabel() ? `${s.undoLabel()} (${MOD}Z)` : t('studio.undo.none')}
          aria-keyshortcuts="Meta+Z Control+Z"
          aria-disabled={!s.undoLabel() || saving() ? 'true' : undefined}
          onClick={() => s.undo()}
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          class="st-iconbtn st-iconbtn--main"
          aria-label={s.redoLabel() ?? t('studio.redo.none')}
          title={saving() ? t('studio.save.button.tip.busy') : s.redoLabel() ? `${s.redoLabel()} (${MOD}⇧Z)` : t('studio.redo.none')}
          aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z Control+Y"
          aria-disabled={!s.redoLabel() || saving() ? 'true' : undefined}
          onClick={() => s.redo()}
        >
          <Icon name="redo" />
        </button>
      </div>
      <button
        type="button"
        class="st-btn st-btn--primary st-btn--main st-topbar__save"
        aria-keyshortcuts="Meta+S Control+S"
        title={saveTip()}
        aria-disabled={nothing() || saving() ? 'true' : undefined}
        data-save-button
        onClick={() => !nothing() && void s.openSave()}
      >
        {t('studio.save.button')}
      </button>
      <button
        type="button"
        class="st-iconbtn st-iconbtn--32"
        aria-label={t('studio.keys.open')}
        title={t('studio.keys.open.tip')}
        aria-keyshortcuts="Shift+?"
        onClick={() => props.onKeys()}
      >
        <Icon name="keyboard" />
      </button>
    </header>
  );
}

/** The unsaved summary (§6.3): a non-modal dialog under the save state; focus on its title; Escape returns focus. */
function Summary(props: { anchor: HTMLElement; onClose: () => void }): JSX.Element {
  const s = useStudio();
  let box!: HTMLDivElement;
  let title!: HTMLHeadingElement;

  const groups = createMemo(() => {
    const out: { name: string; animal: Animal | null; keys: string[] }[] = [];
    const shared: string[] = [];
    const per = new Map<Animal, string[]>();
    for (const k of s.changedKeys()) {
      const m = s.meta.get(k);
      if (!m) continue;
      if (m.animals.length > 1) shared.push(k);
      else if (m.animals[0]) per.set(m.animals[0], [...(per.get(m.animals[0]) ?? []), k]);
    }
    for (const [a, keys] of per) out.push({ name: animalName(a), animal: a, keys });
    if (shared.length) out.push({ name: t('studio.summary.shared'), animal: null, keys: shared });
    return out;
  });

  const close = (): void => {
    props.onClose();
    props.anchor.focus();
  };

  onMount(() => {
    title.focus();
    const away = (e: PointerEvent): void => {
      const target = e.target as Node;
      if (!box.contains(target) && !props.anchor.contains(target)) props.onClose();
    };
    document.addEventListener('pointerdown', away);
    onCleanup(() => document.removeEventListener('pointerdown', away));
  });

  return (
    <div
      ref={box}
      class="st-popover st-summary"
      role="dialog"
      aria-labelledby="st-summary-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          close();
        }
      }}
    >
      <div class="st-popover__head">
        <h2 ref={title} class="st-popover__title" id="st-summary-title" tabindex="-1">
          {t('studio.summary.title')} <Show when={s.changedCount() > 0}>({s.changedCount()})</Show>
        </h2>
        <button type="button" class="st-iconbtn" aria-label={t('studio.keys.close')} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <Show
        when={s.changedCount() > 0}
        fallback={
          <div class="st-empty">
            <Icon name="check" class="st-empty__icon" />
            <p class="st-empty__title">{t('studio.summary.empty.title')}</p>
            <p class="st-empty__body">{t('studio.summary.empty.body')}</p>
          </div>
        }
      >
        <Show when={s.saveState() === 'failed'}>
          <p class="st-summary__failed">{t('studio.summary.failed.note')}</p>
        </Show>
        <div class="st-summary__body">
          <For each={groups()}>
            {(g) => (
              <section class="st-summary__group">
                <h3>{g.name}</h3>
                <For each={g.keys}>
                  {(key) => {
                    const m = s.meta.get(key);
                    if (!m) return null;
                    const animal = g.animal ?? m.animals[0] ?? 'fox';
                    return (
                      <div class="st-summary__item">
                        <span class="st-summary__label">{m.label}</span>
                        <span class="st-summary__change">
                          <span class="st-old">{formatValue(m, s.values.saved[key] ?? 0)}</span> → {formatValue(m, s.values.live[key] ?? 0)}
                        </span>
                        <Show when={outOfRange(m, s.values.live[key] ?? 0)}>
                          <span class="st-mark--range">
                            <Icon name="alert" />
                            {t('studio.row.outOfRange', { range: formatRange(m) })}
                          </span>
                        </Show>
                        <span class="st-summary__actions">
                          <button
                            type="button"
                            class="st-link"
                            aria-label={t('studio.summary.show.sr', { label: m.label, animal: animalName(animal) })}
                            onClick={() => s.show(key, animal)}
                          >
                            {t('studio.summary.show')}
                          </button>
                          <button
                            type="button"
                            class="st-iconbtn"
                            aria-label={t('studio.row.reset.sr', { label: m.label, 'saved.sr': formatValue(m, s.values.saved[key] ?? 0) })}
                            title={t('studio.summary.reset')}
                            onClick={() => s.reset(key)}
                          >
                            <Icon name="reset" />
                          </button>
                        </span>
                      </div>
                    );
                  }}
                </For>
              </section>
            )}
          </For>
        </div>
        <div class="st-summary__foot">
          <button type="button" class="st-btn st-btn--text-danger" onClick={() => s.setDialog({ kind: 'discard', n: s.changedCount() })}>
            {t('studio.summary.discardAll')}
          </button>
          <button type="button" class="st-btn st-btn--primary" onClick={() => void s.openSave()}>
            {t('studio.summary.save')}
          </button>
        </div>
      </Show>
    </div>
  );
}
