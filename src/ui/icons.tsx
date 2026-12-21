import { For, type JSX } from 'solid-js';
import { ICON_GRID, ICONS, type IconName } from '../iconPaths';

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  class?: string;
  strokeWidth?: number;
}

const VIEWBOX = `0 0 ${ICON_GRID.size} ${ICON_GRID.size}`;

/** Decorative inline SVG icon on the U4 grid. Always hidden from assistive tech: meaning lives in adjacent text or labels. */
export function Icon(props: IconProps): JSX.Element {
  const def = () => ICONS[props.name];
  return (
    <svg
      class={props.class ? `icon ${props.class}` : 'icon'}
      width={props.size ?? 18}
      height={props.size ?? 18}
      viewBox={VIEWBOX}
      fill="none"
      stroke="currentColor"
      stroke-width={props.strokeWidth ?? ICON_GRID.stroke}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <For each={'fills' in def() ? (def() as { fills: readonly string[] }).fills : []}>{(d) => <path d={d} fill="currentColor" stroke="none" />}</For>
      <For each={def().paths}>{(d) => <path d={d} />}</For>
    </svg>
  );
}
