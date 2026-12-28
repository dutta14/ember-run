import { createEffect, createMemo, createSignal, For, onCleanup, Show, untrack, type Accessor, type JSX } from 'solid-js';
import { UI } from '../config/ui/hud';
import { Icon } from './icons';
import { KbdText } from './KbdText';
import type { HintItem, ToastItem } from './store';
import { mergeRows, stackItems, TOAST_EXIT_MS, type StackItem } from './toastRows';

interface Row {
  readonly key: string;
  readonly item: Accessor<StackItem>;
  readonly setItem: (i: StackItem) => void;
  readonly leaving: Accessor<boolean>;
  readonly setLeaving: (v: boolean) => void;
}

function makeRow(i: StackItem): Row {
  const [item, setItem] = createSignal(i);
  const [leaving, setLeaving] = createSignal(false);
  return { key: i.key, item, setItem, leaving, setLeaving };
}

/**
 * U2: the HUD's one toast stack (max `UI.MAX_TOASTS` rows). The tutorial hint is its top row.
 * Rows keep their DOM node while their text updates (merges) and fade out before they are removed.
 * Decorative: the Announcer speaks hints and toasts.
 */
export function ToastStack(props: { hint: HintItem | null; toasts: readonly ToastItem[] }): JSX.Element {
  const items = createMemo(() => stackItems(props.hint, props.toasts, UI.MAX_TOASTS));
  const [rows, setRows] = createSignal<Row[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  createEffect(() => {
    const next = items();
    const prev = untrack(rows);
    const byKey = new Map(prev.map((r) => [r.key, r]));
    const live = next.map((i) => {
      const r = byKey.get(i.key);
      if (!r) return makeRow(i);
      r.setItem(i);
      if (r.leaving()) {
        r.setLeaving(false);
        clearTimeout(timers.get(r.key));
        timers.delete(r.key);
      }
      return r;
    });
    const { rows: merged, left } = mergeRows(prev, live, (r) => untrack(r.leaving));
    for (const r of left) {
      r.setLeaving(true);
      timers.set(
        r.key,
        setTimeout(() => {
          timers.delete(r.key);
          setRows((rs) => rs.filter((x) => x !== r));
        }, TOAST_EXIT_MS),
      );
    }
    setRows(merged);
  });
  onCleanup(() => timers.forEach((t) => clearTimeout(t)));

  return (
    <div class="hud-toasts" aria-hidden="true">
      <For each={rows()}>
        {(row) => {
          const it = row.item;
          return (
            <Show
              when={it().role === 'toast' ? (it() as Extract<StackItem, { role: 'toast' }>) : null}
              fallback={
                <p class="hud-toast hud-hint" data-key={row.key} data-hint={(it() as Extract<StackItem, { role: 'hint' }>).id} data-leaving={row.leaving() || undefined}>
                  <KbdText text={it().text} />
                </p>
              }
            >
              {(toast) => (
                <p class="hud-toast" data-key={row.key} data-kind={toast().type} data-tone={toast().kind} data-leaving={row.leaving() || undefined}>
                  <Icon name={toast().icon} size={16} />
                  <span>{toast().text}</span>
                </p>
              )}
            </Show>
          );
        }}
      </For>
    </div>
  );
}
