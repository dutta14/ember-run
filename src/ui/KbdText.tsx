import { For, type JSX } from 'solid-js';

const KEY_TOKEN = /(Space|Shift|Esc|→|←|\bE\b|\bM\b)/;
const IS_KEY = /^(Space|Shift|Esc|→|←|E|M)$/;

/** Render copy with key names wrapped in `<kbd>` (keycap look). Text stays identical for screen readers. */
export function KbdText(props: { text: string }): JSX.Element {
  const parts = (): string[] => props.text.split(KEY_TOKEN).filter((p) => p !== '');
  return (
    <For each={parts()}>
      {(p) => (IS_KEY.test(p) ? <kbd class="hud-kbd">{p}</kbd> : p)}
    </For>
  );
}
