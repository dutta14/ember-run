import { Show, type JSX } from 'solid-js';
import { ANIMALS, type Animal, type StateId } from '../../../src/studio-api/index';
import { t } from '../copy';
import { useStudio } from '../context';
import { Icon } from '../icons';
import { animalName, stateName } from '../store';
import { RadioGroup } from './RadioGroup';

const SILHOUETTE: Record<Animal, () => JSX.Element> = {
  fox: () => (
    <>
      <ellipse cx="28" cy="24" rx="14" ry="7" />
      <path d="M38 19L50 21L57 25L48 28L39 27Z" />
      <path d="M42 20L44 12L47 20ZM46 20L49 13L51 21Z" />
      <rect x="18" y="27" width="3" height="13" />
      <rect x="23" y="27" width="3" height="13" />
      <rect x="32" y="27" width="3" height="13" />
      <rect x="36" y="27" width="3" height="13" />
      <path d="M15 22Q3 19 1 30Q10 28 16 26Z" />
    </>
  ),
  rabbit: () => (
    <>
      <ellipse cx="26" cy="29" rx="13" ry="9" />
      <circle cx="40" cy="22" r="6" />
      <ellipse cx="38" cy="10" rx="2.4" ry="8" transform="rotate(-12 38 10)" />
      <ellipse cx="42" cy="10" rx="2.4" ry="8" transform="rotate(8 42 10)" />
      <circle cx="13" cy="26" r="3" />
      <ellipse cx="30" cy="38" rx="9" ry="2.5" />
    </>
  ),
  deer: () => (
    <>
      <ellipse cx="26" cy="18" rx="13" ry="6" />
      <path d="M34 16L40 5L44 7L38 20Z" />
      <path d="M40 3L51 6L43 10Z" />
      <path d="M41 4L40 0L43 3Z" />
      <rect x="16" y="22" width="2" height="18" />
      <rect x="20" y="22" width="2" height="18" />
      <rect x="32" y="22" width="2" height="18" />
      <rect x="35" y="22" width="2" height="18" />
      <path d="M13 15L10 13L13 18Z" />
    </>
  ),
  owlet: () => (
    <>
      <ellipse cx="30" cy="25" rx="11" ry="13" />
      <path d="M21 15L23 7L27 13ZM33 13L37 7L39 15Z" />
      <path d="M19 22Q14 30 20 36L22 26Z" />
      <path d="M41 22Q46 30 40 36L38 26Z" />
      <rect x="26" y="37" width="2" height="3" />
      <rect x="32" y="37" width="2" height="3" />
    </>
  ),
  parentOwl: () => (
    <>
      <ellipse cx="30" cy="20" rx="6" ry="10" />
      <path d="M25 11L26 5L29 10ZM31 10L34 5L35 11Z" />
      <path d="M25 17Q12 8 2 12Q10 16 13 22Q18 21 25 24Z" />
      <path d="M35 17Q48 8 58 12Q50 16 47 22Q42 21 35 24Z" />
      <path d="M26 29L30 35L34 29Z" />
      <rect x="27" y="35" width="2" height="4" />
      <rect x="31" y="35" width="2" height="4" />
    </>
  ),
};

/** The left panel (design-spec §5.1–5.2): the animal picker (Picker slot) and its states (List slot). */
export function LeftPanel(): JSX.Element {
  const s = useStudio();
  const stateIds = (): StateId[] => s.stateList().map((x) => x.id);
  const loops = (id: StateId): boolean => s.stateList().find((x) => x.id === id)?.loop ?? true;

  return (
    <section class="st-panel st-panel--left" aria-label={t('studio.panel.left')} hidden={!s.view.leftOpen} data-zone>
      <div class="st-slot st-slot--picker">
        <div class="st-slot__header">
          <h2 class="st-slot__title" id="st-picker-title">
            {t('studio.picker.title')}
          </h2>
          <span class="st-slot__count">{ANIMALS.length}</span>
          <span class="st-slot__spacer" />
          <button
            type="button"
            class="st-iconbtn"
            aria-label={t('studio.panel.left.hide')}
            title={t('studio.panel.left.hide')}
            aria-expanded="true"
            onClick={() => s.setView('leftOpen', false)}
          >
            <Icon name="panelLeft" />
          </button>
        </div>
        <div class="st-slot__body">
          <RadioGroup
            items={ANIMALS}
            selected={s.view.animal}
            onSelect={(a) => s.pickAnimal(a)}
            labelledby="st-picker-title"
            class="st-choicelist st-picker"
            itemClass="st-choice st-choice--main"
            zoneLand
            itemLabel={(a) => t('studio.picker.item.sr', { animal: animalName(a), n: s.changedCount(a) })}
            render={(a) => (
              <>
                <svg class="st-choice__icon" viewBox="0 0 60 40" fill="currentColor" aria-hidden="true">
                  {SILHOUETTE[a]()}
                </svg>
                <span class="st-choice__name">{animalName(a)}</span>
                <Show when={s.changedCount(a) > 0}>
                  <span class="st-badge">
                    <span class="st-dot" aria-hidden="true" />
                    {s.changedCount(a)}
                  </span>
                </Show>
              </>
            )}
          />
        </div>
      </div>
      <div class="st-slot st-slot--list">
        <div class="st-slot__header">
          <h2 class="st-slot__title" id="st-states-title">
            {t('studio.states.title')}
          </h2>
          <Show when={s.view.animal}>
            <span class="st-slot__count">{stateIds().length}</span>
          </Show>
        </div>
        <div class="st-slot__body">
          <Show when={s.view.animal} fallback={<p class="st-empty st-empty--line">{t('studio.states.empty')}</p>}>
            <RadioGroup
              items={stateIds()}
              selected={s.view.state}
              onSelect={(id) => s.pickState(id)}
              labelledby="st-states-title"
              class="st-choicelist"
              itemClass="st-choice"
              itemLabel={(id) => t('studio.state.item.sr', { state: stateName(id), kind: t(loops(id) ? 'studio.state.mark.loop' : 'studio.state.mark.once') })}
              render={(id) => (
                <>
                  <span class="st-choice__name">{stateName(id)}</span>
                  <span class="st-choice__mark" aria-hidden="true">
                    <Icon name={loops(id) ? 'loop' : 'once'} />
                    {t(loops(id) ? 'studio.state.mark.loop' : 'studio.state.mark.once')}
                  </span>
                </>
              )}
            />
          </Show>
        </div>
      </div>
    </section>
  );
}
