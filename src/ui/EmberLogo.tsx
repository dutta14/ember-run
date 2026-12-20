import { createUniqueId, type JSX } from 'solid-js';

/** Shared with public/favicon.svg (flat fills there). Design spec §3.1. */
export const EMBER_OUTER =
  'M12 2.5c.6 2.9 2.6 4.6 4.3 6.5c1.6 1.8 2.7 3.8 2.7 6.2A7 7 0 0 1 12 22a7 7 0 0 1-7-6.8c0-2.2 1-4 2.5-5.3c.2 1.6.9 2.7 2 3.3c-.4-3.6.6-7.6 2.5-10.7Z';
export const EMBER_CORE = 'M12 12.5c1.4 1.5 2.8 2.9 2.8 4.7A2.8 2.8 0 0 1 12 20a2.8 2.8 0 0 1-2.8-2.8c0-1.6 1.2-3.1 2.8-4.7Z';

/** The small ember mark above the wordmark. Decorative: the `<h1>` carries the name. */
export function EmberLogo(props: { class?: string }): JSX.Element {
  const id = createUniqueId();
  const outer = `ember-outer-${id}`;
  const core = `ember-core-${id}`;
  return (
    <span class={props.class ? `ember-logo ${props.class}` : 'ember-logo'} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" ref={(el) => el.setAttribute('focusable', 'false')}>
        <defs>
          {/* --c-heat → --c-ember → --c-accent: hottest at the base, dawn amber at the tip */}
          <linearGradient id={outer} gradientUnits="userSpaceOnUse" x1="12" y1="22" x2="12" y2="2.5">
            <stop offset="0" stop-color="#ffa057" />
            <stop offset="0.55" stop-color="#ffb36b" />
            <stop offset="1" stop-color="#ffc27a" />
          </linearGradient>
          {/* --c-focus → --c-heat-warn: the inner hot core */}
          <radialGradient id={core} gradientUnits="userSpaceOnUse" cx="12" cy="17.4" r="3.4">
            <stop offset="0" stop-color="#fff3d6" />
            <stop offset="1" stop-color="#ffd089" />
          </radialGradient>
        </defs>
        <path d={EMBER_OUTER} fill={`url(#${outer})`} />
        <path class="ember-core" d={EMBER_CORE} fill={`url(#${core})`} />
      </svg>
    </span>
  );
}
