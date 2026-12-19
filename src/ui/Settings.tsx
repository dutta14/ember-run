import { onMount, Show, type JSX } from 'solid-js';
import { t } from '../copy';

export interface SettingsViewProps {
  headingId: string;
  reducedMotion: boolean;
  /** Stored choice; null = following the OS. */
  reducedMotionSetting: boolean | null;
  reducedFlash: boolean;
  note: string | null;
  onReducedMotion(v: boolean): void;
  onReducedFlash(v: boolean): void;
  onBack(): void;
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
      <p class="pause-setting-note">
        {props.note ?? ''}
      </p>
      <button type="button" class="btn btn--ghost btn--block" onClick={() => props.onBack()}>
        {t('settings.back')}
      </button>
    </div>
  );
}
