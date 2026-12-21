/**
 * Icon path data on a 24-unit grid, drawn with a 2-unit round stroke.
 * Shared by the DOM UI (`ui/icons.tsx`) and the Pixi world markers. No Pixi, no Solid.
 */
export interface IconDef {
  /** Stroked paths. */
  paths: readonly string[];
  /** Filled paths (drawn with currentColor). */
  fills?: readonly string[];
}

export const ICONS = {
  flame: { paths: ['M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-5 .3 1.6 1 2.6 2.1 3.1C11 8.8 11.2 5.6 12 3z'] },
  flameAlert: {
    paths: ['M10 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-5 .3 1.6 1 2.6 2.1 3.1C9 8.8 9.2 5.6 10 3z', 'M20 5v7', 'M20 16v.5'],
  },
  droplet: { paths: ['M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'] },
  // M4 refuge kinds (design-spec §7 pill glyphs)
  rock: { paths: ['M3 19l3.5-8 4-3 4.5 1.5 3 3.5L21 19z', 'M10.5 8l1 5 3.5-3.5'] },
  meadow: { paths: ['M3 19h18', 'M7 19c0-3 1-5 2-6', 'M12 19c0-4 0-7 1-9', 'M17 19c0-3-1-5-2-6'] },
  rabbit: {
    paths: ['M5 18h9a5 5 0 0 0 4-8l-1-1V4.5a1.5 1.5 0 0 0-3 0V8', 'M14 8.5V5a1.5 1.5 0 0 0-3 0v4', 'M11 10.5c-3 0-6 2-6 5.5', 'M4 15.5h.01'],
  },
  check: { paths: ['M5 12.5l4.5 4.5L19 7.5'] },
  checkCircle: { paths: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M8 12.5l3 3 5-6'] },
  circle: { paths: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z'] },
  hourglass: { paths: ['M7 3h10', 'M7 21h10', 'M8 3c0 5 8 5 8 9s-8 4-8 9', 'M16 3c0 5-8 5-8 9s8 4 8 9'] },
  arrowAway: { paths: ['M6 18L18 6', 'M9 6h9v9'] },
  windArrow: { paths: ['M3 9h11a3 3 0 1 0-3-3', 'M3 15h15a3 3 0 1 1-3 3'] },
  chevron: { paths: ['M9 6l6 6-6 6'] },
  chevronLeft: { paths: ['M15 6l-6 6 6 6'] },
  star: { paths: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'] },
  ember: { paths: ['M12 3l3 9-3 9-3-9z'], fills: ['M12 3l3 9-3 9-3-9z'] },
  pause: { paths: ['M9 5v14', 'M15 5v14'] },
  dash: { paths: ['M5 6l6 6-6 6', 'M12 6l6 6-6 6'] },
  brake: { paths: ['M14 6l-6 6 6 6', 'M18 5v14'] },
  smoke: { paths: ['M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z'] },
  phone: { paths: ['M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M11 18h2'] },
  bolt: { paths: ['M13 3L5 14h6l-1 7 8-11h-6z'] },
  sound: { paths: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M15.5 9a4 4 0 0 1 0 6', 'M18 6.5a7.5 7.5 0 0 1 0 11'] },
  soundOff: { paths: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M16 9.5l5 5', 'M21 9.5l-5 5'] },
  close: { paths: ['M6 6l12 12', 'M18 6 6 18'] },
  alert: { paths: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M12 7.5v6', 'M12 16.5v.5'] },
  // M4 T1 followers (design §7)
  deer: { paths: ['M5 20v-7a2.5 2.5 0 0 1 2.5-2.5H14', 'M14 10.5 16 6', 'M16 6h3.5l-1.5 2.5', 'M15.5 5.5 14.5 3', 'M17.5 5.5 18.5 3', 'M9 13v7', 'M13 13v7', 'M5 13l-1.5-1'] },
  owlet: {
    paths: ['M12 5a6 6 0 0 1 6 6v3a6 6 0 0 1-12 0v-3a6 6 0 0 1 6-6z', 'M7.5 7 6 3.5', 'M16.5 7 18 3.5', 'M10 21v-1', 'M14 21v-1'],
    fills: ['M9.5 10.3a1.3 1.3 0 1 1 0 .01z', 'M14.5 10.3a1.3 1.3 0 1 1 0 .01z'],
  },
} as const satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;
