import { For, Show, createEffect, createMemo, on, onCleanup, type JSX } from 'solid-js';
import { ANIMALS, PARTS, SECTIONS, type Animal, type Part, type Tunable } from '../../../src/studio-api/index';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { Icon } from '../icons';
import { animalName, configGroup } from '../store';
import { Highlight, Row } from './Row';

interface Group {
  id: string;
  name: string;
  mono: boolean;
  parts: { part: Part | null; rows: Tunable[] }[];
  total: number;
}

const matches = (m: Tunable, q: string): boolean => {
  if (!q) return true;
  return m.label.toLowerCase().includes(q) || m.key.toLowerCase().includes(q);
};

const SEARCH_ANNOUNCE_MS = 500;

/** The tuning panel (design-spec §5.3): search, filters, sections → parts → rows, and its empty states. */
export function TuningPanel(): JSX.Element {
  const s = useStudio();
  let search!: HTMLInputElement;
  const q = (): string => s.view.query.trim().toLowerCase();
  const all = (): Tunable[] => (s.view.animal ? s.byAnimal[s.view.animal] : []);
  const shown = createMemo(() => all().filter((m) => matches(m, q()) && (!s.view.changedOnly || s.isChanged(m.key))));

  const groups = createMemo((): Group[] => {
    const rows = shown();
    if (s.view.arrange === 'config') {
      const by = new Map<string, Tunable[]>();
      for (const m of rows) {
        const g = configGroup(m.key);
        by.set(g, [...(by.get(g) ?? []), m]);
      }
      return [...by.entries()].map(([g, list]) => ({ id: g, name: g, mono: true, parts: [{ part: null, rows: list }], total: list.length }));
    }
    return SECTIONS.map((sec) => {
      const inSec = rows.filter((m) => m.section === sec);
      const parts = PARTS.map((p) => ({ part: p, rows: inSec.filter((m) => m.part === p) })).filter((p) => p.rows.length > 0);
      return { id: sec, name: t(`studio.section.${sec}` as CopyKey), mono: false, parts, total: inSec.length };
    }).filter((g) => g.total > 0);
  });

  const openKey = (g: string): string => `${s.view.animal ?? ''}:${g}`;
  const isOpen = (g: Group): boolean => (q() ? g.total > 0 : !!s.view.open[openKey(g.id)]);

  const othersWithMatches = (): { a: Animal; n: number }[] =>
    ANIMALS.filter((a) => a !== s.view.animal)
      .map((a) => ({ a, n: s.byAnimal[a].filter((m) => matches(m, q())).length }))
      .filter((x) => x.n > 0);

  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    on(
      () => [q(), shown().length] as const,
      ([query, n]) => {
        clearTimeout(timer);
        if (!query) return;
        timer = setTimeout(() => s.announce(n ? t('studio.live.search', { shown: n, total: all().length }) : t('studio.live.searchNone')), SEARCH_ANNOUNCE_MS);
      },
      { defer: true },
    ),
  );
  onCleanup(() => clearTimeout(timer));

  const clearSearch = (): void => {
    s.setView('query', '');
    search?.focus();
  };

  return (
    <section class="st-panel st-panel--right" aria-labelledby="st-tuning-title" hidden={!s.view.rightOpen} data-zone>
      <div class="st-tuning">
        <div class="st-tuning__head">
          <div class="st-slot__header">
            <h2 class="st-slot__title" id="st-tuning-title">
              {t('studio.tuning.title')}
              <Show when={s.view.animal}>
                {(a) => (
                  <>
                    {' ·'} <span class="st-tuning__title-animal">{animalName(a())}</span>
                  </>
                )}
              </Show>
            </h2>
            <Show when={s.view.animal}>
              <span class="st-slot__count">{t('studio.tuning.count', { n: all().length })}</span>
            </Show>
            <span class="st-slot__spacer" />
            <button
              type="button"
              class="st-iconbtn"
              aria-label={t('studio.panel.right.hide')}
              title={t('studio.panel.right.hide')}
              aria-expanded="true"
              onClick={() => s.setView('rightOpen', false)}
            >
              <Icon name="panelRight" />
            </button>
          </div>
          <form class="st-search" role="search" onSubmit={(e) => e.preventDefault()}>
            <div class="st-search__field">
              <Icon name="search" class="st-search__icon" />
              <label class="st-sr" for="st-search">
                {t('studio.tuning.search.label.sr')}
              </label>
              <input
                ref={search}
                class="st-search__input"
                id="st-search"
                type="search"
                placeholder={t('studio.tuning.search.placeholder')}
                value={s.view.query}
                disabled={!s.view.animal}
                aria-keyshortcuts="/"
                data-zone-land
                data-search
                onInput={(e) => s.setView('query', e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && s.view.query) {
                    e.preventDefault();
                    e.stopPropagation();
                    s.setView('query', '');
                  }
                }}
              />
              <Show when={s.view.query}>
                <button
                  type="button"
                  class="st-iconbtn st-search__clear"
                  aria-label={t('studio.tuning.search.clear')}
                  title={t('studio.tuning.search.clear.tip')}
                  onClick={clearSearch}
                >
                  <Icon name="close" />
                </button>
              </Show>
            </div>
          </form>
          <p class="st-search__count">{q() && s.view.animal ? t('studio.tuning.search.count', { shown: shown().length, total: all().length }) : ''}</p>
          <div class="st-filters">
            <label class="st-check">
              <input
                type="checkbox"
                checked={s.view.changedOnly}
                disabled={!s.view.animal}
                onChange={(e) => s.setView('changedOnly', e.currentTarget.checked)}
              />
              {t('studio.tuning.changedOnly')}
            </label>
            <label class="st-filters__arrange">
              {t('studio.tuning.arrange.label')}
              <select
                class="st-select"
                disabled={!s.view.animal}
                value={s.view.arrange}
                onChange={(e) => s.setViewKept('arrange', e.currentTarget.value === 'config' ? 'config' : 'part')}
              >
                <option value="part">{t('studio.tuning.arrange.part')}</option>
                <option value="config">{t('studio.tuning.arrange.config')}</option>
              </select>
            </label>
          </div>
          <Show when={s.view.animal && all().some((m) => m.provisional)}>
            <div class="st-note st-note--provisional">
              <span class="st-note__glyph" aria-hidden="true">
                ≈
              </span>
              <span class="st-note__text">{t('studio.tuning.provisional.note')}</span>
              <details class="st-note__more">
                <summary class="st-link" aria-label={t('studio.tuning.provisional.about.sr')}>
                  {t('studio.tuning.provisional.about')}
                </summary>
                <p>{t('studio.tuning.provisional.more')}</p>
              </details>
            </div>
          </Show>
        </div>
        <div class="st-tuning__body">
          <Show
            when={s.view.animal}
            fallback={
              <div class="st-empty">
                <p class="st-empty__title">{t('studio.tuning.empty.title')}</p>
                <p class="st-empty__body">{t('studio.tuning.empty.body')}</p>
              </div>
            }
          >
            <Show when={groups().length === 0 && q()}>
              <div class="st-empty">
                <Icon name="search" class="st-empty__icon" />
                <p class="st-empty__title">{t('studio.tuning.searchNone.title', { query: s.view.query.trim() })}</p>
                <p class="st-empty__body">{t('studio.tuning.searchNone.body')}</p>
                <button type="button" class="st-btn st-empty__action" onClick={clearSearch}>
                  {t('studio.tuning.searchNone.action')}
                </button>
                <Show when={othersWithMatches().length > 0}>
                  <p class="st-empty__body">{t('studio.tuning.searchNone.others')}</p>
                  <ul>
                    <For each={othersWithMatches()}>
                      {(o) => (
                        <li>
                          <button type="button" class="st-link" onClick={() => s.pickAnimal(o.a)}>
                            {t('studio.tuning.searchNone.otherLink', { animal: animalName(o.a), n: o.n })}
                          </button>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </div>
            </Show>
            <Show when={groups().length === 0 && !q() && s.view.changedOnly}>
              <div class="st-empty">
                <p class="st-empty__title">{t('studio.tuning.changedNone.title')}</p>
                <p class="st-empty__body">{t('studio.tuning.changedNone.body')}</p>
                <button type="button" class="st-btn st-empty__action" onClick={() => s.setView('changedOnly', false)}>
                  {t('studio.tuning.changedNone.action')}
                </button>
              </div>
            </Show>
            <For each={groups()}>
              {(g) => (
                <SectionBlock
                  g={g}
                  open={isOpen(g)}
                  onToggle={() => s.setView('open', openKey(g.id), !isOpen(g))}
                  query={q()}
                  showKey={s.view.arrange === 'config'}
                />
              )}
            </For>
          </Show>
        </div>
        <p class="st-tuning__footer">{t('studio.tuning.footer')}</p>
      </div>
    </section>
  );
}

function SectionBlock(props: { g: Group; open: boolean; onToggle: () => void; query: string; showKey: boolean }): JSX.Element {
  const s = useStudio();
  const regionId = (): string => `sec-${props.g.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const unsaved = (rows: Tunable[]): number => rows.filter((m) => s.isChanged(m.key)).length;
  const allRows = (): Tunable[] => props.g.parts.flatMap((p) => p.rows);
  return (
    <div class="st-section">
      <h3 class="st-section__h">
        <button
          type="button"
          class="st-section__btn"
          aria-expanded={props.open ? 'true' : 'false'}
          aria-controls={regionId()}
          aria-label={t('studio.section.header.sr', { section: props.g.name, n: props.g.total, c: unsaved(allRows()) })}
          onClick={() => props.onToggle()}
        >
          <Icon name={props.open ? 'chevronDown' : 'chevronRight'} class="st-section__chev" />
          <span class={`st-section__name ${props.g.mono ? 'st-section__name--mono' : ''}`}>
            {props.g.mono ? <Highlight text={props.g.name} query={props.query} /> : props.g.name}
          </span>
          <span class="st-section__count">
            {props.query ? t('studio.section.matches', { n: props.g.total }) : t('studio.section.count', { n: props.g.total })}
          </span>
          <Show when={unsaved(allRows()) > 0}>
            <span class="st-badge">
              <span class="st-dot" aria-hidden="true" />
              {unsaved(allRows())}
            </span>
          </Show>
        </button>
      </h3>
      <Show when={props.open}>
        <div class="st-section__region" role="region" id={regionId()} aria-label={props.g.name}>
          <Show when={props.g.id === 'other'}>
            <p class="st-tuning__note">{t('studio.tuning.otherNote')}</p>
          </Show>
          <For each={props.g.parts}>
            {(p) => (
              <>
                <Show when={p.part}>
                  {(part) => (
                    <h4 class="st-part">
                      {t(`studio.part.${part()}` as CopyKey)}
                      <span class="st-part__count">{p.rows.length}</span>
                      <Show when={unsaved(p.rows) > 0}>
                        <span class="st-badge">
                          <span class="st-dot" aria-hidden="true" />
                          {unsaved(p.rows)}
                        </span>
                      </Show>
                    </h4>
                  )}
                </Show>
                <div class="st-rows">
                  <For each={p.rows}>{(m) => <Row m={m} query={props.query} showKey={props.showKey} />}</For>
                </div>
              </>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
