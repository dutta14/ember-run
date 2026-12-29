import { For, type JSX } from 'solid-js';

/**
 * A single-choice group with a roving tabindex (design-spec §8 "Lists"): one Tab stop, arrows move and select,
 * Home/End jump. With nothing selected the first item takes the Tab stop.
 */
export function RadioGroup<T extends string | number>(props: {
  items: readonly T[];
  selected: T | null;
  onSelect: (v: T) => void;
  labelledby?: string;
  label?: string;
  class: string;
  itemClass: string;
  /** Item content. */
  render: (v: T) => JSX.Element;
  itemLabel?: (v: T) => string | undefined;
  itemTitle?: (v: T) => string | undefined;
  disabled?: boolean;
  disabledTip?: string;
  zoneLand?: boolean;
}): JSX.Element {
  let box!: HTMLDivElement;
  const stop = (v: T, i: number): boolean => (props.selected === null || !props.items.includes(props.selected) ? i === 0 : v === props.selected);

  function onKeyDown(e: KeyboardEvent): void {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key) || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (props.disabled) return;
    const n = props.items.length;
    const at = Math.max(0, props.selected === null ? -1 : props.items.indexOf(props.selected));
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? (at + 1) % n : (at - 1 + n) % n;
    const v = props.items[next];
    if (v === undefined) return;
    props.onSelect(v);
    queueMicrotask(() => box.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus());
  }

  return (
    <div
      ref={box}
      class={props.class}
      role="radiogroup"
      aria-labelledby={props.labelledby}
      aria-label={props.label}
      onKeyDown={onKeyDown}
      data-zone-land={props.zoneLand ? '' : undefined}
    >
      <For each={props.items}>
        {(v, i) => (
          <button
            type="button"
            role="radio"
            class={props.itemClass}
            aria-checked={props.selected === v ? 'true' : 'false'}
            aria-label={props.itemLabel?.(v)}
            aria-disabled={props.disabled ? 'true' : undefined}
            title={props.disabled ? props.disabledTip : props.itemTitle?.(v)}
            tabindex={stop(v, i()) ? 0 : -1}
            onClick={() => !props.disabled && props.onSelect(v)}
          >
            {props.render(v)}
          </button>
        )}
      </For>
    </div>
  );
}
