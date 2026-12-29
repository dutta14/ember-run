import type { JSX } from 'solid-js';

/** The design spec's icon set (functions: a Solid node can only sit in one place) (§3.6): inline SVG, 16×16, 1.5 px stroke, currentColor, hidden from screen readers. */

const PATHS = {
  chevronDown: () => <path d="M4.5 6.5L8 10l3.5-3.5" />,
  chevronRight: () => <path d="M6 3.5L10.5 8 6 12.5" />,
  undo: () => <path d="M5 4L2 7l3 3M2.5 7H10a3.5 3.5 0 010 7H7" />,
  redo: () => <path d="M11 4l3 3-3 3M13.5 7H6a3.5 3.5 0 000 7h3" />,
  keyboard: () => (
    <>
      <rect x="1.5" y="4" width="13" height="8" rx="1.5" />
      <path d="M4 7h1M7 7h2M11 7h1M5 9.5h6" />
    </>
  ),
  check: () => <path d="M3 8.5l3.2 3L13 4.5" />,
  alert: () => (
    <>
      <path d="M8 2L15 14H1z" />
      <path d="M8 6.5v3.5M8 12v.5" />
    </>
  ),
  reset: () => <path d="M3 8a5 5 0 105-5H5M5 1v4h4" />,
  alertCircle: () => (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M8 4.5V9M8 11v.5" />
    </>
  ),
  info: () => (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M8 7.5V11M8 5v.5" />
    </>
  ),
  close: () => <path d="M4 4l8 8M12 4l-8 8" />,
  panelLeft: () => (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M6 2.5v11" />
    </>
  ),
  panelRight: () => (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M10 2.5v11" />
    </>
  ),
  loop: () => <path d="M3 7a4 4 0 014-4h5M10 1l2 2-2 2M13 9a4 4 0 01-4 4H4M6 15l-2-2 2-2" />,
  once: () => <path d="M2 8h9M8 5l3 3-3 3M13.5 3v10" />,
  compare: () => (
    <>
      <rect x="1.5" y="3" width="5.5" height="10" rx="1" />
      <rect x="9" y="3" width="5.5" height="10" rx="1" />
    </>
  ),
  target: () => (
    <>
      <circle cx="8" cy="8" r="5" />
      <circle cx="8" cy="8" r="1.5" />
      <path d="M8 1v2M8 13v2M1 8h2M13 8h2" />
    </>
  ),
  stepBack: () => (
    <>
      <path d="M4 3v10" />
      <path d="M13 3L6 8l7 5z" fill="currentColor" stroke="none" />
    </>
  ),
  stepForward: () => (
    <>
      <path d="M12 3v10" />
      <path d="M3 3l7 5-7 5z" fill="currentColor" stroke="none" />
    </>
  ),
  play: () => <path d="M5 3l8 5-8 5z" fill="currentColor" stroke="none" />,
  pause: () => <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" fill="currentColor" stroke="none" />,
  search: () => (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </>
  ),
  link: () => <path d="M7 9a3 3 0 004 0l2-2a3 3 0 00-4-4l-1 1M9 7a3 3 0 00-4 0L3 9a3 3 0 004 4l1-1" />,
  lock: () => (
    <>
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5 7V5a3 3 0 016 0v2" />
    </>
  ),
  copy: () => (
    <>
      <rect x="5" y="5" width="8.5" height="8.5" rx="1" />
      <path d="M3 10.5V3.5A1 1 0 014 2.5h6.5" />
    </>
  ),
} satisfies Record<string, () => JSX.Element>;

type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName; class?: string }): JSX.Element {
  return (
    <svg
      class={`st-icon ${props.class ?? ''}`}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {PATHS[props.name]()}
    </svg>
  );
}
