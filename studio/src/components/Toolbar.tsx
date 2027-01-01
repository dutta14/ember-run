import type { JSX } from 'solid-js';
import { LIGHT_IDS, TIERS } from '../../../src/studio-api/index';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { Icon } from '../icons';
import { RadioGroup } from './RadioGroup';
import { lightName, tierName } from './Viewport';

/** The viewport toolbar (design-spec §5.5): Light and Quality presets, Compare, Reset view. */
export function Toolbar(): JSX.Element {
  const s = useStudio();
  const off = (): boolean => !s.view.animal;
  return (
    <div class="st-toolbar" role="toolbar" aria-label={t('studio.toolbar.label.sr')} aria-describedby="st-presets-note">
      <span class="st-sr" id="st-presets-note">
        {t('studio.presets.note.sr')}
      </span>
      <span class="st-toolbar__group">
        <span class="st-toolbar__label" id="st-light-label">
          {t('studio.light.label')}
        </span>
        <RadioGroup
          items={LIGHT_IDS}
          selected={s.view.light}
          onSelect={(l) => s.setViewKept('light', l)}
          labelledby="st-light-label"
          class="st-segmented"
          itemClass="st-segmented__opt"
          disabled={off()}
          disabledTip={t('studio.presets.disabled.tip')}
          render={(l) => lightName(l)}
        />
      </span>
      <span class="st-toolbar__group">
        <span class="st-toolbar__label" id="st-tier-label">
          {t('studio.tier.label')}
        </span>
        <RadioGroup
          items={TIERS}
          selected={s.view.tier}
          onSelect={(tier) => s.setViewKept('tier', tier)}
          labelledby="st-tier-label"
          class="st-segmented"
          itemClass="st-segmented__opt"
          disabled={off()}
          disabledTip={t('studio.presets.disabled.tip')}
          itemTitle={(tier) => t(`studio.tier.${tier}.tip` as CopyKey)}
          render={(tier) => tierName(tier)}
        />
      </span>
      <span class="st-toolbar__spacer" />
      <button
        type="button"
        class="st-toggle"
        aria-pressed={s.view.gameReduced ? 'true' : 'false'}
        aria-disabled={off() ? 'true' : undefined}
        title={off() ? t('studio.presets.disabled.tip') : t('studio.gameReduced.tip')}
        onClick={() => !off() && s.toggleGameReduced()}
      >
        {t('studio.gameReduced.button')}
      </button>
      <button
        type="button"
        class="st-toggle"
        aria-pressed={s.view.compare ? 'true' : 'false'}
        aria-disabled={off() ? 'true' : undefined}
        title={off() ? t('studio.presets.disabled.tip') : t('studio.compare.tip')}
        aria-keyshortcuts="C"
        onClick={() => !off() && s.toggleCompare()}
      >
        <Icon name="compare" />
        {t('studio.compare.button')}
      </button>
      <button
        type="button"
        class="st-iconbtn st-iconbtn--28"
        aria-label={t('studio.keys.resetView')}
        title={`${t('studio.keys.resetView')} (0)`}
        aria-disabled={off() ? 'true' : undefined}
        onClick={() => !off() && s.resetView()}
      >
        <Icon name="target" />
      </button>
    </div>
  );
}
