import { For, Match, Show, Switch, createMemo, type JSX } from 'solid-js';
import type { SaveConflict } from '../../../src/studio-api/index';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { formatRange, formatValue, outOfRange } from '../format';
import { Icon } from '../icons';
import { animalName, type ConflictChoice, type DialogState } from '../store';
import { Modal } from './Modal';

const isMac = (): boolean => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const modKey = (): string => (isMac() ? '⌘' : 'Ctrl');

/** Focus target when a dialog's opener has gone: the Save… button (design-spec §6.4). */
const saveButton = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-save-button]');

/** Every modal the studio opens, one at a time, from `studio.dialog()`. */
export function Dialogs(props: { opener: () => HTMLElement | null }): JSX.Element {
  const s = useStudio();
  return (
    <Switch>
      <Match when={narrow(s.dialog(), 'preview')}>{(d) => <PreviewDialog d={d()} opener={props.opener()} />}</Match>
      <Match when={narrow(s.dialog(), 'conflict')}>{(d) => <ConflictDialog d={d()} opener={props.opener()} />}</Match>
      <Match when={narrow(s.dialog(), 'unreachable')}>{(d) => <UnreachableDialog d={d()} opener={props.opener()} />}</Match>
      <Match when={narrow(s.dialog(), 'unknown')}>{(d) => <UnknownDialog d={d()} opener={props.opener()} />}</Match>
      <Match when={narrow(s.dialog(), 'discard')}>{(d) => <DiscardDialog d={d()} opener={props.opener()} />}</Match>
      <Match when={narrow(s.dialog(), 'keys')}>
        <KeysSheet opener={props.opener()} />
      </Match>
    </Switch>
  );
}

function narrow<K extends DialogState['kind']>(d: DialogState | null, kind: K): Extract<DialogState, { kind: K }> | false {
  return d?.kind === kind ? (d as Extract<DialogState, { kind: K }>) : false;
}

function PreviewDialog(props: { d: Extract<DialogState, { kind: 'preview' }>; opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  const n = (): number => props.d.changes.length;
  return (
    <Modal labelledby="st-dlg-title" busy={props.d.busy} onEscape={() => s.closeDialog()} opener={props.opener} fallback={saveButton}>
      <h2 class="st-dialog__title" id="st-dlg-title">
        {t('studio.save.title', { n: n() })}
      </h2>
      <div class="st-dialog__scroll">
        <p class="st-dialog__body">{t('studio.save.intro')}</p>
        <table class="st-table">
          <caption class="st-sr">{t('studio.save.table.caption.sr')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('studio.save.col.animal')}</th>
              <th scope="col">{t('studio.save.col.value')}</th>
              <th scope="col">{t('studio.save.col.change')}</th>
            </tr>
          </thead>
          <tbody>
            <For each={props.d.changes}>
              {(c) => {
                const m = s.meta.get(c.key);
                if (!m) return null;
                const who = m.animals.length > 1 ? t('studio.summary.shared') : animalName(m.animals[0] ?? 'fox');
                return (
                  <tr>
                    <td>{who}</td>
                    <td>
                      {m.label}
                      <Show when={outOfRange(m, c.to)}>
                        <span class="st-table__sub st-mark--range">
                          <Icon name="alert" />
                          {t('studio.row.outOfRange', { range: formatRange(m) })}
                        </span>
                      </Show>
                    </td>
                    <td class="st-mono">{t('studio.summary.change', { saved: formatValue(m, c.from), now: formatValue(m, c.to) })}</td>
                  </tr>
                );
              }}
            </For>
          </tbody>
        </table>
        <details class="st-code">
          <summary>{t('studio.save.code')}</summary>
          <p class="st-code__owner">{t('studio.save.code.owner')}</p>
          <For each={props.d.preview.files}>
            {(f) => (
              <For each={f.lines}>
                {(l) => (
                  <div class="st-diff">
                    <span class="st-diff__key">
                      {f.path}:{l.line} · {l.key}
                    </span>
                    <span class="st-diff__del">{`−  ${l.before.trim()}`}</span>
                    <span class="st-diff__add">{`+  ${l.after.trim()}`}</span>
                  </div>
                )}
              </For>
            )}
          </For>
        </details>
      </div>
      <div class="st-dialog__actions">
        <button type="button" class="st-btn" disabled={props.d.busy} onClick={() => s.closeDialog()}>
          {t('studio.save.keepEditing')}
        </button>
        <button type="button" class="st-btn st-btn--primary" data-autofocus aria-disabled={props.d.busy ? 'true' : undefined} onClick={() => void s.confirmSave()}>
          {props.d.busy ? t('studio.save.saving') : t('studio.save.confirm', { n: n() })}
        </button>
      </div>
    </Modal>
  );
}

function ConflictDialog(props: { d: Extract<DialogState, { kind: 'conflict' }>; opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  const waiting = (): number => props.d.conflicts.filter((c) => !props.d.choices[c.key]).length;
  const others = createMemo(() => {
    const ids = new Set(props.d.conflicts.map((c) => c.key));
    return s.changedKeys().filter((k) => !ids.has(k));
  });
  return (
    <Modal labelledby="st-dlg-title" onEscape={() => s.closeDialog()} opener={props.opener} fallback={saveButton}>
      <h2 class="st-dialog__title" id="st-dlg-title">
        <Icon name="alert" />
        {t('studio.conflict.title')}
      </h2>
      <div class="st-dialog__scroll">
        <p class="st-dialog__body">{t('studio.conflict.intro', { n: props.d.conflicts.length })}</p>
        <div class="st-conflict__all">
          <button type="button" class="st-btn st-btn--sm" data-autofocus onClick={() => s.chooseAllConflicts('mine')}>
            {t('studio.conflict.keepMineAll')}
          </button>
          <button type="button" class="st-btn st-btn--sm" onClick={() => s.chooseAllConflicts('file')}>
            {t('studio.conflict.useFileAll')}
          </button>
        </div>
        <table class="st-table">
          <thead>
            <tr>
              <th scope="col">{t('studio.conflict.col.value')}</th>
              <th scope="col">{t('studio.conflict.col.loaded')}</th>
              <th scope="col">{t('studio.conflict.col.disk')}</th>
              <th scope="col">{t('studio.conflict.col.yours')}</th>
              <th scope="col">{t('studio.conflict.col.choice')}</th>
            </tr>
          </thead>
          <tbody>
            <For each={props.d.conflicts}>{(c) => <ConflictRow c={c} choice={props.d.choices[c.key]} />}</For>
          </tbody>
        </table>
        <p class="st-conflict__help">{t('studio.conflict.useFile.note')}</p>
        <Show when={others().length > 0}>
          <details class="st-others">
            <summary>{t('studio.conflict.others', { n: others().length })}</summary>
            <ul class="st-plain-list">
              <For each={others()}>{(k) => <li>{s.meta.get(k)?.label ?? k}</li>}</For>
            </ul>
          </details>
        </Show>
      </div>
      <div class="st-dialog__actions">
        <button type="button" class="st-btn" onClick={() => s.closeDialog()}>
          {t('studio.conflict.keepEditing')}
        </button>
        <button
          type="button"
          class="st-btn st-btn--primary"
          aria-disabled={waiting() > 0 ? 'true' : undefined}
          onClick={() => waiting() === 0 && void s.resolveConflicts()}
        >
          {waiting() > 0 ? t('studio.conflict.back.waiting', { n: waiting() }) : t('studio.conflict.back')}
        </button>
      </div>
    </Modal>
  );
}

function ConflictRow(props: { c: SaveConflict; choice: ConflictChoice | undefined }): JSX.Element {
  const s = useStudio();
  const m = s.meta.get(props.c.key);
  const label = m?.label ?? props.c.key;
  const show = (v: number | null): string => (v === null ? '—' : m ? formatValue(m, v) : String(v));
  const opts: ConflictChoice[] = props.c.found === null ? ['mine'] : ['mine', 'file'];
  let group!: HTMLSpanElement;
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const at = opts.indexOf(props.choice ?? 'mine');
    const next = opts[(at + 1) % opts.length] ?? 'mine';
    s.chooseConflict(props.c.key, next);
    queueMicrotask(() => group.querySelectorAll<HTMLElement>('[role="radio"]')[opts.indexOf(next)]?.focus());
  };
  return (
    <tr>
      <td>{label}</td>
      <td class="st-mono">{show(props.c.expected)}</td>
      <td class="st-mono">{show(props.c.found)}</td>
      <td class="st-mono">{show(s.values.live[props.c.key] ?? null)}</td>
      <td>
        <span ref={group} class="st-radio-group" role="radiogroup" aria-label={t('studio.conflict.choice.sr', { label })} onKeyDown={onKeyDown}>
          <For each={opts}>
            {(o, i) => (
              <button
                type="button"
                role="radio"
                class="st-radio"
                aria-checked={props.choice === o ? 'true' : 'false'}
                tabindex={props.choice === o || (!props.choice && i() === 0) ? 0 : -1}
                onClick={() => s.chooseConflict(props.c.key, o)}
              >
                {t(o === 'mine' ? 'studio.conflict.keepMine' : 'studio.conflict.useFile')}
              </button>
            )}
          </For>
        </span>
      </td>
    </tr>
  );
}

function UnreachableDialog(props: { d: Extract<DialogState, { kind: 'unreachable' }>; opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  const [cmd, rest] = t('studio.unreachable.owner.hint').split('`').filter(Boolean);
  return (
    <Modal role="alertdialog" class="st-dialog--narrow" labelledby="st-dlg-title" describedby="st-dlg-body" busy={props.d.busy} onEscape={() => s.closeDialog()} opener={props.opener} fallback={saveButton}>
      <h2 class="st-dialog__title" id="st-dlg-title">
        <Icon name="alertCircle" />
        {t('studio.unreachable.title')}
      </h2>
      <p class="st-dialog__body" id="st-dlg-body">
        {t('studio.unreachable.body', { n: props.d.n })}
      </p>
      <details class="st-details-owner">
        <summary>{t('studio.unreachable.owner')}</summary>
        <p>
          <code>{cmd}</code>
          {rest}
        </p>
      </details>
      <div class="st-dialog__actions">
        <button type="button" class="st-btn" disabled={props.d.busy} onClick={() => s.closeDialog()}>
          {t('studio.unreachable.keepEditing')}
        </button>
        <button type="button" class="st-btn st-btn--primary" data-autofocus aria-disabled={props.d.busy ? 'true' : undefined} onClick={() => !props.d.busy && void s.retrySave()}>
          {t('studio.unreachable.retry')}
        </button>
      </div>
    </Modal>
  );
}

function UnknownDialog(props: { d: Extract<DialogState, { kind: 'unknown' }>; opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  return (
    <Modal role="alertdialog" class="st-dialog--narrow" labelledby="st-dlg-title" describedby="st-dlg-body" onEscape={() => s.closeDialog()} opener={props.opener} fallback={saveButton}>
      <h2 class="st-dialog__title" id="st-dlg-title">
        <Icon name="alertCircle" />
        {t('studio.unknown.title')}
      </h2>
      <p class="st-dialog__body" id="st-dlg-body">
        {t('studio.unknown.body', { n: props.d.refused.length })}
      </p>
      <ul class="st-plain-list" aria-label={t('studio.unknown.list.sr')}>
        <For each={props.d.refused}>
          {(r) => (
            <li>
              {s.meta.get(r.key)?.label ?? r.key} <code>{r.key}</code>
            </li>
          )}
        </For>
      </ul>
      <div class="st-dialog__actions">
        <button type="button" class="st-btn" data-autofocus onClick={() => s.closeDialog()}>
          {t('studio.unknown.keepEditing')}
        </button>
        <button type="button" class="st-btn st-btn--primary" onClick={() => void s.dropRefused()}>
          {t('studio.unknown.confirm')}
        </button>
      </div>
    </Modal>
  );
}

function DiscardDialog(props: { d: Extract<DialogState, { kind: 'discard' }>; opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  return (
    <Modal role="alertdialog" class="st-dialog--narrow" labelledby="st-dlg-title" describedby="st-dlg-body" onEscape={() => s.closeDialog()} opener={props.opener} fallback={saveButton}>
      <h2 class="st-dialog__title" id="st-dlg-title">
        {t('studio.discard.title', { n: props.d.n })}
      </h2>
      <p class="st-dialog__body" id="st-dlg-body">
        {t('studio.discard.body')}
      </p>
      <div class="st-dialog__actions">
        <button type="button" class="st-btn" data-autofocus onClick={() => s.closeDialog()}>
          {t('studio.discard.keep')}
        </button>
        <button
          type="button"
          class="st-btn st-btn--danger"
          onClick={() => {
            s.setDialog(null);
            s.discardAll();
          }}
        >
          {t('studio.discard.confirm', { n: props.d.n })}
        </button>
      </div>
    </Modal>
  );
}

type KeyRow = [CopyKey, string[]];

function keyZones(): [CopyKey, KeyRow[]][] {
  const mod = modKey();
  return [
    [
      'studio.keys.zone.anywhere',
      [
        ['studio.keys.undo', [mod, 'Z']],
        ['studio.keys.redo', isMac() ? ['⇧', mod, 'Z'] : [mod, 'Y']],
        ['studio.keys.save', [mod, 'S']],
        ['studio.keys.panels', [mod, '\\']],
        ['studio.keys.zones', ['F6']],
        ['studio.keys.escape', ['Esc']],
      ],
    ],
    [
      'studio.keys.zone.playback',
      [
        ['studio.keys.play', ['Space']],
        ['studio.keys.step', [',', '.']],
        ['studio.keys.speed', ['[', ']']],
        ['studio.keys.loop', ['L']],
      ],
    ],
    [
      'studio.keys.zone.view',
      [
        ['studio.keys.compare', ['C']],
        ['studio.keys.search', ['/']],
        ['studio.keys.sheet', ['?']],
      ],
    ],
    [
      'studio.keys.zone.viewport',
      [
        ['studio.keys.orbit', ['←', '→', '↑', '↓']],
        ['studio.keys.zoom', ['+', '−']],
        ['studio.keys.resetView', ['0']],
      ],
    ],
    [
      'studio.keys.zone.values',
      [
        ['studio.keys.nudge', ['←', '→']],
        ['studio.keys.nudgeBig', ['⇧', '←']],
        ['studio.keys.nudgeFine', [isMac() ? '⌥' : 'Alt', '←']],
        ['studio.keys.ends', ['Home', 'End']],
        ['studio.keys.commit', [isMac() ? 'Return' : 'Enter', 'Esc']],
      ],
    ],
    ['studio.keys.zone.lists', [['studio.keys.lists', ['↑', '↓', 'Home', 'End']]]],
  ];
}

function KeysSheet(props: { opener: HTMLElement | null }): JSX.Element {
  const s = useStudio();
  return (
    <Modal class="st-keys" labelledby="st-keys-title" onEscape={() => s.closeDialog()} opener={props.opener}>
      <h2 class="st-dialog__title" id="st-keys-title">
        {t('studio.keys.title')}
      </h2>
      <button type="button" class="st-iconbtn st-dialog__close" aria-label={t('studio.keys.close')} data-autofocus onClick={() => s.closeDialog()}>
        <Icon name="close" />
      </button>
      <div class="st-dialog__scroll">
        <div class="st-keys__grid">
          <For each={keyZones()}>
            {([zone, rows]) => (
              <div class="st-keys__zone">
                <h3>{t(zone)}</h3>
                <dl>
                  <For each={rows}>
                    {([what, keys]) => (
                      <div class="st-keys__row">
                        <dt>{t(what)}</dt>
                        <dd>
                          <For each={keys}>{(k, i) => (i() > 0 ? [' ', <kbd>{k}</kbd>] : <kbd>{k}</kbd>)}</For>
                        </dd>
                      </div>
                    )}
                  </For>
                </dl>
              </div>
            )}
          </For>
        </div>
      </div>
      <div class="st-keys__foot">
        <label class="st-check">
          <input type="checkbox" checked={s.view.singleKeys} onChange={(e) => s.setViewKept('singleKeys', e.currentTarget.checked)} />
          {t('studio.keys.singleKeys')}
        </label>
        <p class="st-keys__help">{t(isMac() ? 'studio.keys.singleKeys.help' : 'studio.keys.singleKeys.help.ctrl')}</p>
      </div>
    </Modal>
  );
}

/** The two live regions (design-spec §7): polite for progress, assertive for failures. Re-keyed so repeats are read. */
export function LiveRegions(): JSX.Element {
  const s = useStudio();
  return (
    <>
      <div class="st-sr" role="status" aria-live="polite" aria-atomic="true" data-live="polite">
        <For each={[s.polite()]}>{(a) => <span data-id={a.id}>{a.text}</span>}</For>
      </div>
      <div class="st-sr" role="alert" aria-live="assertive" aria-atomic="true" data-live="assertive">
        <For each={[s.assertive()]}>{(a) => <span data-id={a.id}>{a.text}</span>}</For>
      </div>
    </>
  );
}
