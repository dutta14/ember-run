import { For, onMount, Show, type JSX } from 'solid-js';
import { t, type TextKey } from '../copy';
import type { QualitySetting } from '../render/types';
import type { AppState, GameActions, VolumeKind } from './store';

export type DisplaySettings = Pick<AppState, 'quality' | 'autoTier'>;
export type SoundState = Pick<
  AppState,
  'sound' | 'volMaster' | 'volEffects' | 'volAmbience' | 'volMusic' | 'soundUnavailable' | 'vibration' | 'vibrationSupported' | 'touch'
>;
export type SoundActions = Pick<GameActions, 'setSound' | 'setVolume' | 'volumeTick' | 'setVibration'>;
export type SoundActionName = keyof SoundActions;

interface SettingsViewProps {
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
  onBack(): void;
  /** M3 Sound group (omitted = not shown). */
  sound?: { state: SoundState; actions: SoundActions };
}

/** Order (M3.5 copy §1): Master, Music, Effects, Ambience. */
const VOLUMES: readonly { kind: VolumeKind; key: 'volMaster' | 'volMusic' | 'volEffects' | 'volAmbience'; label: TextKey; desc: TextKey }[] = [
  { kind: 'master', key: 'volMaster', label: 'settings.volume.master', desc: 'settings.volume.master.desc' },
  { kind: 'music', key: 'volMusic', label: 'settings.volume.music', desc: 'settings.volume.music.desc' },
  { kind: 'effects', key: 'volEffects', label: 'settings.volume.effects', desc: 'settings.volume.effects.desc' },
  { kind: 'ambience', key: 'volAmbience', label: 'settings.volume.ambience', desc: 'settings.volume.ambience.desc' },
];

const VOL_STEP = 5;
const VOL_PAGE = 20;

/** Keys that step a volume slider (handled explicitly so every browser steps the same). */
function steppedValue(key: string, v: number): number | null {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return v - VOL_STEP;
    case 'ArrowRight':
    case 'ArrowUp':
      return v + VOL_STEP;
    case 'PageDown':
      return v - VOL_PAGE;
    case 'PageUp':
      return v + VOL_PAGE;
    case 'Home':
      return 0;
    case 'End':
      return 100;
    default:
      return null;
  }
}

function VolumeSlider(props: { id: string; kind: VolumeKind; value: number; label: TextKey; desc: TextKey; muted: boolean; actions: SoundActions }): JSX.Element {
  const inputId = (): string => `${props.id}-vol-${props.kind}`;
  const valuetext = (): string =>
    props.value === 0 ? t('settings.volume.valuetextZero') : t('settings.volume.valuetext', { pct: props.value });
  return (
    <div class="pause-slider" data-muted={props.muted ? 'true' : 'false'}>
      <div class="pause-slider-head">
        <label id={`${inputId()}-label`} for={inputId()} class="pause-setting-label">
          {t(props.label)}
        </label>
        <output class="pause-slider-value" for={inputId()} aria-hidden="true">
          {t('settings.volume.value', { pct: props.value })}
        </output>
      </div>
      <input
        id={inputId()}
        type="range"
        class="ui-range"
        min="0"
        max="100"
        step={VOL_STEP}
        value={props.value}
        aria-valuetext={valuetext()}
        aria-describedby={`${inputId()}-desc`}
        style={{ '--fill': `${props.value}%` }}
        onKeyDown={(e) => {
          const next = steppedValue(e.key, props.value);
          if (next === null) return;
          e.preventDefault();
          e.stopPropagation();
          const v = Math.max(0, Math.min(100, next));
          if (v === props.value) return;
          props.actions.setVolume(props.kind, v, true);
          if (!props.muted) props.actions.volumeTick(props.kind, v);
        }}
        onInput={(e) => props.actions.setVolume(props.kind, Number(e.currentTarget.value), false)}
        onChange={(e) => props.actions.setVolume(props.kind, Number(e.currentTarget.value), true)}
      />
      <span id={`${inputId()}-desc`} class="pause-setting-desc pause-slider-desc">
        {t(props.desc)}
      </span>
    </div>
  );
}

/** M3 Sound (and Vibration) group: switch, four volume sliders (M3.5 adds Music), then Vibration on touch devices. */
function SoundSettingsGroup(props: { id: string; state: SoundState; actions: SoundActions }): JSX.Element {
  const legend = (): string => (props.state.vibrationSupported ? t('settings.soundVibration') : t('settings.sound'));
  return (
    <fieldset class="pause-settings pause-settings--sound" aria-describedby={props.state.soundUnavailable ? `${props.id}-snd-na` : undefined}>
      <legend class="pause-settings-legend">{legend()}</legend>
      <Show
        when={!props.state.soundUnavailable}
        fallback={
          <p id={`${props.id}-snd-na`} class="pause-settings-desc">
            <span aria-hidden="true">{t('settings.sound.unavailable')}</span>
            <span class="sr-only">{t('settings.sound.unavailable.sr')}</span>
          </p>
        }
      >
        <label class="pause-setting pause-setting--switch">
          <span class="pause-setting-text">
            <span id={`${props.id}-snd`} class="pause-setting-label">
              {t('settings.sound.on')}
            </span>
            <span id={`${props.id}-snd-desc`} class="pause-setting-desc">
              {props.state.touch ? t('settings.sound.on.desc.touch') : t('settings.sound.on.desc.kbd')}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="ui-switch"
            data-sound="own"
            checked={props.state.sound}
            aria-labelledby={`${props.id}-snd`}
            aria-describedby={`${props.id}-snd-desc`}
            onChange={(e) => props.actions.setSound(e.currentTarget.checked)}
          />
        </label>
        <For each={VOLUMES}>
          {(v) => (
            <VolumeSlider
              id={props.id}
              kind={v.kind}
              value={props.state[v.key]}
              label={v.label}
              desc={v.desc}
              muted={!props.state.sound}
              actions={props.actions}
            />
          )}
        </For>
        <p class="pause-settings-desc pause-sound-note" aria-live="polite">
          {props.state.sound ? '' : t('settings.sound.offNote')}
        </p>
      </Show>
      <Show when={props.state.vibrationSupported}>
        <label class="pause-setting pause-setting--switch">
          <span class="pause-setting-text">
            <span id={`${props.id}-vib`} class="pause-setting-label">
              {t('settings.vibration')}
            </span>
            <span id={`${props.id}-vib-desc`} class="pause-setting-desc">
              {t('settings.vibration.desc')}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="ui-switch"
            checked={props.state.vibration}
            aria-labelledby={`${props.id}-vib`}
            aria-describedby={`${props.id}-vib-desc`}
            onChange={(e) => props.actions.setVibration(e.currentTarget.checked)}
          />
        </label>
      </Show>
    </fieldset>
  );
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

/** The Graphics radio group: Auto, High, Medium, Low (Auto shows the level it is using now). */
function GraphicsSettingsGroup(props: { id: string; d: DisplaySettings; onQuality(q: QualitySetting): void }): JSX.Element {
  return (
    <fieldset class="pause-settings pause-settings--radio" aria-describedby={`${props.id}-gfx-desc`}>
      <legend class="pause-settings-legend">{t('settings.graphics')}</legend>
      <p id={`${props.id}-gfx-desc`} class="pause-settings-desc">
        {t('settings.graphics.desc')}
      </p>
      <For each={QUALITY_OPTIONS}>
        {(o) => (
          <label class="pause-setting pause-setting--radio">
            <input
              type="radio"
              name={`${props.id}-quality`}
              value={o.value}
              checked={props.d.quality === o.value}
              aria-labelledby={`${props.id}-q-${o.value}`}
              aria-describedby={`${props.id}-q-${o.value}-desc`}
              onChange={() => props.onQuality(o.value)}
            />
            <span class="pause-setting-text">
              <span id={`${props.id}-q-${o.value}`} class="pause-setting-label">
                {t(o.label)}
              </span>
              <span id={`${props.id}-q-${o.value}-desc`} class="pause-setting-desc">
                {t(o.desc)}
                <Show when={o.value === 'auto' && props.d.quality === 'auto' && props.d.autoTier}>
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
      <Show when={props.sound}>{(snd) => <SoundSettingsGroup id={props.headingId} state={snd().state} actions={snd().actions} />}</Show>
      <GraphicsSettingsGroup id={props.headingId} d={props.display} onQuality={(q) => props.onQuality(q)} />
      <p class="pause-setting-note">
        {props.note ?? ''}
      </p>
      <button type="button" class="btn btn--ghost btn--block" onClick={() => props.onBack()}>
        {t('settings.back')}
      </button>
    </div>
  );
}
