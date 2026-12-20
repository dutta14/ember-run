import { For, onMount, Show, type JSX } from 'solid-js';
import { t, type TextKey } from '../copy';
import type { QualitySetting, RendererKind } from '../render/types';
import type { AppState } from './store';

export type DisplaySettings = Pick<AppState, 'quality' | 'view' | 'rendererKind' | 'autoTier' | 'webgl2'>;

export interface SettingsViewProps {
  headingId: string;
  reducedMotion: boolean;
  /** Stored choice; null = following the OS. */
  reducedMotionSetting: boolean | null;
  reducedFlash: boolean;
  note: string | null;
  onReducedMotion(v: boolean): void;
  onReducedFlash(v: boolean): void;
  display: DisplaySettings;
  onQuality(q: QualitySetting): void;
  onView(v: RendererKind): void;
  onBack(): void;
}

const QUALITY_OPTIONS: readonly { value: QualitySetting; label: TextKey; desc: TextKey }[] = [
  { value: 'auto', label: 'settings.graphics.auto', desc: 'settings.graphics.auto.desc' },
  { value: 'high', label: 'settings.graphics.high', desc: 'settings.graphics.high.desc' },
  { value: 'medium', label: 'settings.graphics.medium', desc: 'settings.graphics.medium.desc' },
  { value: 'low', label: 'settings.graphics.low', desc: 'settings.graphics.low.desc' },
];

const TIER_LABEL: Record<'high' | 'medium' | 'low', TextKey> = {
  high: 'settings.graphics.high',
  medium: 'settings.graphics.medium',
  low: 'settings.graphics.low',
};

/** Graphics (3D quality) and View (3D / 2D) radio groups. */
function DisplaySettingsGroups(props: { id: string; d: DisplaySettings; onQuality(q: QualitySetting): void; onView(v: RendererKind): void }): JSX.Element {
  const on2d = (): boolean => props.d.rendererKind === '2d';
  const currentView = (): RendererKind => props.d.view ?? props.d.rendererKind ?? (props.d.webgl2 ? '3d' : '2d');
  return (
    <>
      <fieldset class="pause-settings pause-settings--radio" aria-describedby={`${props.id}-gfx-desc`} aria-disabled={on2d() ? 'true' : undefined}>
        <legend class="pause-settings-legend">{t('settings.graphics')}</legend>
        <p id={`${props.id}-gfx-desc`} class="pause-settings-desc">
          {on2d() ? t('settings.graphics.only3d') : t('settings.graphics.desc')}
        </p>
        <For each={QUALITY_OPTIONS}>
          {(o) => (
            <label class="pause-setting pause-setting--radio">
              <input
                type="radio"
                name={`${props.id}-quality`}
                value={o.value}
                checked={props.d.quality === o.value}
                // Under 2D the levels stay focusable (aria-disabled, not native disabled) so
                // keyboard and screen-reader users reach them and hear why they don't apply.
                aria-disabled={on2d() ? 'true' : undefined}
                aria-labelledby={`${props.id}-q-${o.value}`}
                aria-describedby={on2d() ? `${props.id}-gfx-desc` : `${props.id}-q-${o.value}-desc`}
                onClick={(e) => {
                  // Inert while aria-disabled: cancel the click (mouse, Space and arrow keys), then
                  // re-assert the stored level in case the engine doesn't restore it.
                  if (!on2d()) return;
                  e.preventDefault();
                  const group = e.currentTarget.closest('fieldset');
                  queueMicrotask(() => {
                    for (const r of group?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []) r.checked = r.value === props.d.quality;
                  });
                }}
                onChange={() => {
                  if (!on2d()) props.onQuality(o.value);
                }}
              />
              <span class="pause-setting-text">
                <span id={`${props.id}-q-${o.value}`} class="pause-setting-label">
                  {t(o.label)}
                </span>
                <span id={`${props.id}-q-${o.value}-desc`} class="pause-setting-desc">
                  {t(o.desc)}
                  <Show when={o.value === 'auto' && props.d.quality === 'auto' && props.d.rendererKind === '3d' && props.d.autoTier}>
                    {(tier) => (
                      <span class="pause-setting-source">
                        <span aria-hidden="true">{t('settings.graphics.autoNow', { tier: t(TIER_LABEL[tier()]) })}</span>
                        <span class="sr-only">{t('settings.graphics.autoNow.sr', { tier: t(TIER_LABEL[tier()]) })}</span>
                      </span>
                    )}
                  </Show>
                </span>
              </span>
            </label>
          )}
        </For>
        <p class="pause-settings-desc">{t('settings.graphics.comfort')}</p>
      </fieldset>
      <fieldset class="pause-settings pause-settings--radio" aria-describedby={`${props.id}-view-desc`}>
        <legend class="pause-settings-legend">{t('settings.view')}</legend>
        <p id={`${props.id}-view-desc`} class="pause-settings-desc">
          {t('settings.view.next')}
        </p>
        <label class="pause-setting pause-setting--radio">
          <input
            type="radio"
            name={`${props.id}-view`}
            value="3d"
            checked={currentView() === '3d'}
            disabled={!props.d.webgl2}
            aria-labelledby={`${props.id}-v3`}
            aria-describedby={`${props.id}-v3-desc`}
            onChange={() => props.onView('3d')}
          />
          <span class="pause-setting-text">
            <span id={`${props.id}-v3`} class="pause-setting-label">
              {t('settings.view.3d')}
            </span>
            <span id={`${props.id}-v3-desc`} class="pause-setting-desc">
              {props.d.webgl2 ? t('settings.view.3d.desc') : t('settings.view.3dUnavailable')}
            </span>
          </span>
        </label>
        <label class="pause-setting pause-setting--radio">
          <input
            type="radio"
            name={`${props.id}-view`}
            value="2d"
            checked={currentView() === '2d'}
            aria-labelledby={`${props.id}-v2`}
            aria-describedby={`${props.id}-v2-desc`}
            onChange={() => props.onView('2d')}
          />
          <span class="pause-setting-text">
            <span id={`${props.id}-v2`} class="pause-setting-label">
              {t('settings.view.2d')}
            </span>
            <span id={`${props.id}-v2-desc`} class="pause-setting-desc">
              {t('settings.view.2d.desc')}
            </span>
          </span>
        </label>
      </fieldset>
    </>
  );
}

/** Comfort settings, shared by the Title dialog and the Pause view swap. */
export function SettingsView(props: SettingsViewProps): JSX.Element {
  let first: HTMLInputElement | undefined;
  onMount(() => queueMicrotask(() => first?.focus()));
  return (
    <div class="pause-view pause-view--settings">
      <h2 id={props.headingId} class="pause-heading">
        {t('settings.heading')}
      </h2>
      <fieldset class="pause-settings">
        <legend class="sr-only">{t('a11y.comfort')}</legend>
        <label class="pause-setting">
          <input
            ref={first}
            type="checkbox"
            checked={props.reducedMotion}
            aria-labelledby={`${props.headingId}-rm`}
            aria-describedby={`${props.headingId}-rm-desc`}
            onChange={(e) => props.onReducedMotion(e.currentTarget.checked)}
          />
          <span class="pause-setting-text">
            <span id={`${props.headingId}-rm`} class="pause-setting-label">
              {t('settings.reducedMotion')}
            </span>
            <span id={`${props.headingId}-rm-desc`} class="pause-setting-desc">
              {t('settings.reducedMotion.desc')}
              <Show when={props.reducedMotionSetting === null}>
                {' '}
                <span class="pause-setting-source">{t('settings.osDefault')}</span>
              </Show>
            </span>
          </span>
        </label>
        <label class="pause-setting">
          <input
            type="checkbox"
            checked={props.reducedFlash}
            aria-labelledby={`${props.headingId}-rf`}
            aria-describedby={`${props.headingId}-rf-desc`}
            onChange={(e) => props.onReducedFlash(e.currentTarget.checked)}
          />
          <span class="pause-setting-text">
            <span id={`${props.headingId}-rf`} class="pause-setting-label">
              {t('settings.reducedFlash')}
            </span>
            <span id={`${props.headingId}-rf-desc`} class="pause-setting-desc">
              {t('settings.reducedFlash.desc')}
            </span>
          </span>
        </label>
      </fieldset>
      <DisplaySettingsGroups id={props.headingId} d={props.display} onQuality={(q) => props.onQuality(q)} onView={(v) => props.onView(v)} />
      <p class="pause-setting-note">
        {props.note ?? ''}
      </p>
      <button type="button" class="btn btn--ghost btn--block" onClick={() => props.onBack()}>
        {t('settings.back')}
      </button>
    </div>
  );
}
