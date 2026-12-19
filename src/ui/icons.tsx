import { For, Show, type JSX } from 'solid-js';
import { ICONS, type IconName } from '../iconPaths';

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  class?: string;
  strokeWidth?: number;
}

/** Decorative inline SVG icon. Always hidden from assistive tech: meaning lives in adjacent text or labels. */
export function Icon(props: IconProps): JSX.Element {
  const def = () => ICONS[props.name];
  return (
    <svg
      class={props.class ? `icon ${props.class}` : 'icon'}
      width={props.size ?? 18}
      height={props.size ?? 18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={props.strokeWidth ?? 2}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <Show when={'fills' in def()}>
        <For each={(def() as { fills?: readonly string[] }).fills ?? []}>{(d) => <path d={d} fill="currentColor" stroke="none" />}</For>
      </Show>
      <For each={def().paths}>{(d) => <path d={d} />}</For>
    </svg>
  );
}
