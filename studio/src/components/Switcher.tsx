import { For, Show, type JSX } from 'solid-js';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { WORKSPACES, type Workspace } from '../store';

/**
 * The workspace switcher (design-spec §4.2). Characters is the only workspace built in S1; the later ones are listed
 * as examples so their place is learned, and open S0's example page (the same slots, each slot's empty state).
 */
export function Switcher(): JSX.Element {
  const s = useStudio();
  const go = (w: Workspace) => (e: MouseEvent) => {
    e.preventDefault();
    s.setView('workspace', w);
  };
  return (
    <nav class="st-switcher" aria-label={t('studio.switcher.label.sr')}>
      <ul>
        <For each={WORKSPACES}>
          {(w) => (
            <li>
              <a
                class={`st-tab ${w === 'characters' ? '' : 'st-tab--example'}`}
                href={`#${w}`}
                aria-current={s.view.workspace === w ? 'page' : undefined}
                title={w === 'characters' ? undefined : t('studio.switcher.example.tip')}
                onClick={go(w)}
              >
                {t(`studio.ws.${w}` as CopyKey)}
                <Show when={w !== 'characters'}>
                  {' '}
                  <span class="st-tag">{t('studio.switcher.example')}</span>
                </Show>
                <Show when={w === 'characters' && s.changedCount() > 0}>
                  <span class="st-badge">
                    <span class="st-dot" aria-hidden="true" />
                    {s.changedCount()}
                  </span>
                  <span class="st-sr">{t('studio.switcher.badge.sr', { n: s.changedCount() })}</span>
                </Show>
              </a>
            </li>
          )}
        </For>
      </ul>
    </nav>
  );
}

/** A later workspace (S0 P-2, P-3): the five slots in place, each with its standard empty state. Nothing is live. */
export function ExampleWorkspace(props: { workspace: Workspace }): JSX.Element {
  const name = (): string => t(`studio.ws.${props.workspace}` as CopyKey);
  const slot = (title: CopyKey, body: string): JSX.Element => (
    <div class="st-empty st-empty--line">
      <span>
        <strong>{t(title)}</strong>: {body}
      </span>
    </div>
  );
  return (
    <div class="st-body">
      <h1 class="st-sr">{name()}</h1>
      <section class="st-panel st-panel--left" aria-label={t('studio.example.slot.picker')} data-zone>
        <div class="st-slot st-slot--picker">
          <div class="st-slot__header">
            <h2 class="st-slot__title">{t('studio.example.slot.picker')}</h2>
          </div>
          <div class="st-slot__body">{slot('studio.example.slot.picker', t('studio.example.banner'))}</div>
        </div>
        <div class="st-slot st-slot--list">
          <div class="st-slot__header">
            <h2 class="st-slot__title">{t('studio.example.slot.list')}</h2>
          </div>
          <div class="st-slot__body">{slot('studio.example.slot.list', t('studio.example.banner'))}</div>
        </div>
      </section>
      <main class="st-centre">
        <div class="st-toolbar" role="toolbar" aria-label={t('studio.toolbar.label.sr')}>
          <span class="st-toolbar__label">{t('studio.example.slot.toolbar')}</span>
        </div>
        <div class="st-viewport st-viewport--center" role="group" aria-roledescription={t('studio.viewport.role.sr')} aria-label={name()} tabindex="0" data-zone>
          <div class="st-viewport__center">
            <div class="st-empty st-empty--viewport">
              <p class="st-empty__title">{name()}</p>
              <p class="st-empty__body">{t('studio.example.banner')}</p>
            </div>
          </div>
        </div>
        <section class="st-timeline st-timeline--empty" aria-label={t('studio.timeline.label.sr')} data-zone>
          <p>{props.workspace === 'captures' ? t('studio.example.captures.timeline') : t('studio.example.banner')}</p>
        </section>
      </main>
      <section class="st-panel st-panel--right" aria-label={t('studio.example.slot.tuning')} data-zone>
        <div class="st-tuning">
          <div class="st-tuning__head">
            <div class="st-slot__header">
              <h2 class="st-slot__title">{t('studio.example.slot.tuning')}</h2>
            </div>
          </div>
          <div class="st-tuning__body">{slot('studio.example.slot.tuning', t('studio.example.banner'))}</div>
        </div>
      </section>
    </div>
  );
}
