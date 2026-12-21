/**
 * The icon grid (fidelity audit U4): every glyph is drawn on one 20-unit grid with a 2-unit
 * safe margin (live area 2..18), a 1.75-unit round-capped, round-joined stroke, and optional
 * small fills for eyes and dots. At 20 px that is a 1.75 px stroke; smaller sizes scale with it.
 * Shared by the DOM UI (`ui/icons.tsx`) and the 3D world markers (`render/three/overlay.ts`). No Pixi, no Solid.
 */
export const ICON_GRID = { size: 20, stroke: 1.75, inset: 2 } as const;

export interface IconDef {
  /** Stroked paths. */
  paths: readonly string[];
  /** Filled paths (drawn with currentColor). */
  fills?: readonly string[];
}

export const ICONS = {
  flame: { paths: ['M10 2.5c.83 2.92 4.17 4.58 4.17 8.33a4.17 4.17 0 0 1-8.33 0c0-2 1-3.17 2-4.17.25 1.33.83 2.17 1.75 2.58C9.17 7.33 9.33 4.67 10 2.5z'] },
  flameAlert: {
    paths: ['M8.33 2.5c.83 2.92 4.17 4.58 4.17 8.33a4.17 4.17 0 0 1-8.33 0c0-2 1-3.17 2-4.17.25 1.33.83 2.17 1.75 2.58C7.5 7.33 7.67 4.67 8.33 2.5z', 'M16.67 4.17V10', 'M16.67 13.33v.42'],
  },
  // U4 redraw: the stream/water drop, with a small inner glint so it reads as water, not a pin.
  droplet: { paths: ['M10 2.5s5 5.2 5 9.2a5 5 0 0 1-10 0c0-4 5-9.2 5-9.2z', 'M7.9 12.2a2.2 2.2 0 0 0 1.7 2.1'] },
  // M4 refuge kinds (design-spec §7 pill glyphs)
  rock: { paths: ['M2.5 15.83l2.92-6.67 3.33-2.5 3.75 1.25 2.5 2.92 2.5 5z', 'M8.75 6.67l.83 4.16 2.92-2.91'] },
  meadow: { paths: ['M2.5 15.83h15', 'M5.83 15.83c0-2.5.84-4.16 1.67-5', 'M10 15.83c0-3.33 0-5.83.83-7.5', 'M14.17 15.83c0-2.5-.84-4.16-1.67-5'] },
  // U4 redraw: a sitting rabbit in profile, facing right (one outline for head and body, two long ears, a tail puff).
  rabbit: {
    paths: [
      'M12.9 6.1c-.9-1.6-1.2-3.3-.6-3.7.7-.4 1.9 1.1 2.3 3.3',
      'M14.9 6c.7-1.5 1.7-2.5 2.3-2.1.6.4.1 1.8-.9 3',
      'M11 8.6c.3-1.5 1.5-2.6 3-2.6 1.8 0 3 1.2 3 2.6 0 1.1-.8 1.9-2.1 2.2l-.6.2 1.1 2.3c.5 1.1-.2 2.2-1.4 2.2H6.1C4.9 15.5 4 14.6 4 13.4 4 10.6 7 8.6 11 8.6z',
      'M4.3 11.6c-1-.1-1.7.5-1.6 1.4',
    ],
    fills: ['M14.85 8.2a.75.75 0 1 1 0 .01z'],
  },
  check: { paths: ['M4.17 10.42l3.75 3.75 7.91-7.92'] },
  checkCircle: { paths: ['M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z', 'M6.67 10.42l2.5 2.5 4.16-5'] },
  circle: { paths: ['M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z'] },
  // U4 redraw: lighter bulbs and a sand pile, so it reads as an hourglass, not a bow tie.
  hourglass: {
    paths: ['M5.5 2.5h9', 'M5.5 17.5h9', 'M6.75 2.5c0 4 6.5 4.6 6.5 7.5s-6.5 3.5-6.5 7.5', 'M13.25 2.5c0 4-6.5 4.6-6.5 7.5s6.5 3.5 6.5 7.5'],
    fills: ['M8 16.4h4L10 14.2z'],
  },
  arrowAway: { paths: ['M5 15L15 5', 'M7.5 5H15v7.5'] },
  // U4 redraw: two gust lines with curls, with even spacing for the 1.75 stroke.
  windArrow: { paths: ['M2.5 7.5H12a2.5 2.5 0 1 0-2.5-2.5', 'M2.5 12.5H15a2.5 2.5 0 1 1-2.5 2.5', 'M2.5 10h4'] },
  chevron: { paths: ['M7.5 5l5 5-5 5'] },
  chevronLeft: { paths: ['M12.5 5l-5 5 5 5'] },
  star: { paths: ['M10 2.5l2.25 4.67 5.08.75-3.67 3.58.83 5.08L10 14.17l-4.5 2.41.83-5.08-3.66-3.58 5.08-.75z'] },
  ember: { paths: ['M10 2.5l2.5 7.5-2.5 7.5-2.5-7.5z'], fills: ['M10 2.5l2.5 7.5-2.5 7.5-2.5-7.5z'] },
  pause: { paths: ['M7.5 4.17v11.66', 'M12.5 4.17v11.66'] },
  dash: { paths: ['M4.17 5l5 5-5 5', 'M10 5l5 5-5 5'] },
  brake: { paths: ['M11.67 5l-5 5 5 5', 'M15 4.17v11.66'] },
  smoke: { paths: ['M5.83 15h8.34a3.33 3.33 0 0 0 .41-6.67 4.58 4.58 0 0 0-8.83 1.25A2.75 2.75 0 0 0 5.83 15z'] },
  phone: { paths: ['M6.67 2.5h6.66a.83.83 0 0 1 .84.83v13.34a.83.83 0 0 1-.84.83H6.67a.83.83 0 0 1-.84-.83V3.33a.83.83 0 0 1 .84-.83z', 'M9.17 15h1.66'] },
  bolt: { paths: ['M10.83 2.5l-6.66 9.17h5l-.84 5.83 6.67-9.17h-5z'] },
  sound: { paths: ['M3.33 7.92h2.92L10 4.58v10.84l-3.75-3.34H3.33z', 'M12.92 7.5a3.33 3.33 0 0 1 0 5', 'M15 5.42a6.25 6.25 0 0 1 0 9.16'] },
  soundOff: { paths: ['M3.33 7.92h2.92L10 4.58v10.84l-3.75-3.34H3.33z', 'M13.33 7.92l4.17 4.16', 'M17.5 7.92l-4.17 4.16'] },
  close: { paths: ['M5 5l10 10', 'M15 5L5 15'] },
  alert: { paths: ['M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z', 'M10 6.25v5', 'M10 13.75v.42'] },
  // M4 T1 followers (design §7). U4 redraw: a deer in profile (one body-neck-head outline, branched antlers, a hind hock).
  deer: {
    paths: [
      'M4 9.6c2.4-.6 5-.7 8.1-.6l1.4-2.9c.3-.6.9-.9 1.6-.7l1.6.8c.5.3.4 1-.2 1.1l-1.7.3-1.2 3.4c-.4 1-1.2 1.4-2.2 1.4H6c-1.3 0-2.2-1-2-2.8z',
      'M4 9.6l-1.3-.9',
      'M6.1 12.4l.5 2.2-.8 2.7',
      'M11.4 12.4l.3 4.9',
      'M14.4 5.5l-1.1-2.8', 'M13.9 4.2l-1.6-.3',
      'M15.6 5.6l1.1-2.9', 'M16.2 4.1l1.4-.5',
    ],
  },
  // U4 redraw: an owlet as one feathered egg with ear tufts, big eyes and a beak (no inner ring).
  owlet: {
    paths: [
      'M5.2 9.6 4.6 4.6l3 1.8c.8-.4 1.6-.5 2.4-.5s1.6.1 2.4.5l3-1.8-.6 5c.6 1 .9 2.1.9 3.2 0 2.9-2.5 4.9-5.7 4.9s-5.7-2-5.7-4.9c0-1.1.3-2.2.9-3.2z',
      'M9.2 11.6 10 12.8l.8-1.2',
    ],
    fills: ['M7.9 9.3a1.15 1.15 0 1 1 0 .01z', 'M12.1 9.3a1.15 1.15 0 1 1 0 .01z'],
  },
} as const satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;
