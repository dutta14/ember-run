import { createMemo, For, Show, type JSX } from 'solid-js';
import { EMBER, FOX, OWLET } from '../config';
import { formatInt, plural, t } from '../copy';
import type { AppState, GameActions } from './store';
import { Icon } from './icons';
import { Meter } from './Meter';
import { KbdText } from './KbdText';
import { speciesGroups, speciesList } from './speciesList';
import { SPECIES } from '../sim/species';
import { REFUGE_PILLS } from './refugePill';

const FIRE_HIDDEN_GAP = 90;
/**
 * M4 A2 left-edge caller marker: shown once the caller is likely off screen (the HUD has no camera, so by
 * distance; the fox sits left of centre and ~10 m behind it is the left edge on a phone) or hidden by smoke.
 */
const CALLER_MARKER_M = 10;
const FIRE_NEAR_GAP = 20;
const STREAM_NEAR = 40;

export interface HudProps {
  state: AppState;
  actions: Pick<GameActions, 'pause'>;
}

const pct = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 100);

/** In-run heads-up display. Only the Pause button is focusable. */
export function Hud(props: HudProps): JSX.Element {
  const hud = () => props.state.hud;
  const heatPct = createMemo(() => pct(hud().heat));
  const staminaPct = createMemo(() => pct(hud().stamina));
  const emberSecs = createMemo(() => Math.max(0, Math.ceil(hud().emberLife)));
  const heatWarn = (): boolean => hud().heat >= FOX.HEAT_WARN;
  const staminaLow = (): boolean => hud().stamina < FOX.DASH_COST;
  const emberFading = (): boolean => hud().emberLife <= EMBER.FADING_AT;
  const gap = (): number => Math.max(0, Math.round(hud().fireGap));
  const closing = (): boolean => !hud().fireHeld && gap() < FIRE_NEAR_GAP;
  const callerDist = (): number => Math.round(hud().callerBehind?.dist ?? 0);
  // Keyed on the species only, so the plate doesn't re-enter as the distance ticks.
  const callerMark = createMemo(() => {
    const c = hud().callerBehind;
    return c && c.dist <= OWLET.ANNOUNCE_WITHIN && (c.dist >= CALLER_MARKER_M || hud().smoky) ? c.species : null;
  });
  const windN = (): number => Math.round(hud().wind * 10) / 10;
  const windChevrons = (): number => (hud().wind < 2.5 ? 1 : hud().wind < 4.5 ? 2 : 3);
  /** M4 A10: the wind row's label and sr text follow the shift's phase (copy keys are per kind). */
  const windLabel = (): string => {
    const w = hud().windTrend;
    if (!w) return t('hud.wind', { n: windN() });
    return w.phase === 'warning' ? t(`hud.windWarn.${w.kind}`) : t(`hud.wind.${w.kind}`, { n: windN() });
  };
  const refugePill = createMemo(() => REFUGE_PILLS[hud().nextRefugeKind ?? 'stream']);
  const windSr = (): string => {
    const w = hud().windTrend;
    if (!w) return t('hud.wind.sr', { n: windN() });
    return w.phase === 'warning' ? t(`announce.windWarn.${w.kind}`) : t(`hud.wind.${w.kind}.sr`, { n: windN() });
  };

  const heatText = (): string => {
    const p = heatPct();
    if (hud().soaked) return t('hud.heat.valuetextSoaked', { pct: p });
    return heatWarn() ? t('hud.heat.valuetextWarn', { pct: p }) : t('hud.heat.valuetext', { pct: p });
  };
  const staminaText = (): string => {
    const p = staminaPct();
    if (staminaLow()) return t('hud.stamina.valuetextLow', { pct: p });
    if (hud().smoky) return t('hud.stamina.valuetextSmoke', { pct: p });
    return t('hud.stamina.valuetext', { pct: p });
  };
  const emberText = (): string =>
    emberFading()
      ? t('hud.ember.valuetextFading', { secs: emberSecs() })
      : t('hud.ember.valuetext', { secs: emberSecs() });

  return (
    <section class="hud" aria-label={t('a11y.hud')}>
      <div class="hud-tl hud-plate">
        <Meter
          id="heat"
          label={t('hud.heat')}
          icon={heatWarn() ? 'flameAlert' : 'flame'}
          value={hud().heat}
          display={`${heatPct()}%`}
          valueText={heatText()}
          now={heatPct()}
          state={heatWarn() && !hud().soaked ? 'warn' : 'normal'}
        />
        <Meter
          id="stamina"
          label={t('hud.stamina')}
          icon="bolt"
          value={hud().stamina}
          display={`${staminaPct()}%`}
          valueText={staminaText()}
          now={staminaPct()}
          state={staminaLow() ? 'low' : 'normal'}
          tick={FOX.DASH_COST}
          pulseKey={hud().staminaPulse}
          extra={
            <Show when={hud().smoky}>
              <Icon name="smoke" size={14} class="hud-meter-extra" />
            </Show>
          }
        />
        <Show when={hud().carrying}>
          <Meter
            id="ember"
            label={t('hud.ember')}
            icon="ember"
            value={hud().emberLife / EMBER.LIFE}
            display={`${emberSecs()}s`}
            valueText={emberText()}
            now={pct(hud().emberLife / EMBER.LIFE)}
            state={emberFading() ? 'fading' : 'normal'}
          />
        </Show>
        <Show when={hud().soaked}>
          <p class="hud-chip hud-chip--soaked">
            <Icon name="droplet" size={14} />
            {t('hud.soaked')}
          </p>
        </Show>
      </div>

      <div class="hud-tc">
        <p class="hud-distance">
          <span aria-hidden="true">{t('hud.distance', { n: formatInt(hud().distance) })}</span>
          <span class="sr-only">{t('hud.distance.sr', { n: formatInt(hud().distance) })}</span>
        </p>
        <p class="hud-score">
          <span aria-hidden="true">{t('hud.score', { n: formatInt(hud().score) })}</span>
          <span class="sr-only">{t('hud.score.sr', { n: formatInt(hud().score) })}</span>
          <Show when={hud().scorePop} keyed>
            {(pop) => (
              <span class="hud-score-pop" aria-hidden="true" data-id={pop.id}>
                +{formatInt(pop.points)}
              </span>
            )}
          </Show>
        </p>
      </div>

      <div class="hud-tr">
        <button
          type="button"
          class="hud-pause"
          aria-label={t('hud.pause')}
          data-sound="own"
          onClick={() => props.actions.pause()}
        >
          <Icon name="pause" size={20} />
        </button>
        <div class="hud-plate hud-stats">
          <p class="hud-stat hud-following" data-count={hud().following}>
            <span class="hud-glyphs" aria-hidden="true">
              <For each={speciesGroups(hud().followingBy)}>
                {(g) => (
                  <span class="hud-group" data-species={g.species}>
                    <Icon name={SPECIES[g.species].icon} size={16} />
                    <Show when={g.n > 1}>
                      <span class="hud-group-n">×{g.n}</span>
                    </Show>
                  </span>
                )}
              </For>
              <Show when={hud().following === 0}>
                <Icon name="rabbit" size={16} class="hud-glyph--empty" />
              </Show>
            </span>
            <span aria-hidden="true">{t('hud.following', { n: hud().following })}</span>
            <span class="sr-only">{t('hud.following.sr', { list: speciesList(hud().followingBy, 'sr') })}</span>
            <Show when={speciesGroups(hud().carriedBy).length > 0}>
              <span class="hud-carried" role="img" aria-label={t('hud.carried.sr', { list: speciesList(hud().carriedBy, 'sr') })}>
                <For each={speciesGroups(hud().carriedBy)}>
                  {(g) => (
                    <>
                      <Icon name={SPECIES[g.species].icon} size={14} />
                      <Show when={g.n > 1}>
                        <span class="hud-carried-n" aria-hidden="true">×{g.n}</span>
                      </Show>
                    </>
                  )}
                </For>
              </span>
            </Show>
          </p>
          <p class="hud-stat hud-saved">
            <Icon name="checkCircle" size={16} />
            <span aria-hidden="true">{t('hud.saved', { n: hud().saved })}</span>
            <span class="sr-only">{plural('hud.saved.sr', hud().saved)}</span>
          </p>
          <p class="hud-stat hud-wind" data-trend={hud().windTrend?.kind} data-phase={hud().windTrend?.phase}>
            <span class="hud-chevrons" aria-hidden="true" data-n={windChevrons()}>
              <For each={[0, 1, 2]}>{(i) => <Icon name="chevron" size={12} class={i < windChevrons() ? 'on' : 'off'} />}</For>
            </span>
            <span aria-hidden="true">{windLabel()}</span>
            <span class="sr-only">{windSr()}</span>
          </p>
          <Show when={hud().nextRefuge !== null}>
            <p
              class="hud-stat hud-stream hud-refuge"
              data-kind={refugePill().kind}
              data-near={hud().carrying && (hud().nextRefuge ?? Infinity) <= STREAM_NEAR}
            >
              <Icon name={refugePill().icon} size={16} />
              <span aria-hidden="true">{t(refugePill().label, { n: Math.round(hud().nextRefuge ?? 0) })}</span>
              <span class="sr-only">{t(refugePill().sr, { n: Math.round(hud().nextRefuge ?? 0) })}</span>
            </p>
          </Show>
        </div>
      </div>

      <Show when={gap() <= FIRE_HIDDEN_GAP}>
        <div
          class="hud-fire"
          role="img"
          aria-label={t(hud().fireHeld ? 'hud.fireGapHeld.sr' : 'hud.fireGap.sr', { n: gap() })}
          data-near={closing()}
        >
          <Show when={closing()}>
            <span class="hud-fire-chevrons" aria-hidden="true">
              <Icon name="chevronLeft" size={14} />
              <Icon name="chevronLeft" size={14} />
            </span>
          </Show>
          <Icon name="flame" size={16} />
          <span aria-hidden="true">{t(hud().fireHeld ? 'hud.fireGapHeld' : 'hud.fireGap', { n: gap() })}</span>
        </div>
      </Show>

      <Show when={callerMark()} keyed>
        {(sp) => (
          <div class="hud-plate hud-caller" role="img" aria-label={t('hud.caller.behind.sr', { name: t(`name.${sp}`), n: callerDist() })}>
            <Icon name="chevronLeft" size={14} />
            <Icon name={SPECIES[sp].icon} size={16} />
            <span aria-hidden="true">{t('hud.caller.behind', { name: t(`name.${sp}`), n: callerDist() })}</span>
          </div>
        )}
      </Show>

      <div class="hud-hint-slot">
        <Show when={props.state.hint} keyed>
          {(h) => (
            <p class="hud-hint" data-hint={h.id}>
              <KbdText text={h.text} />
            </p>
          )}
        </Show>
      </div>

      <div class="hud-toasts" aria-hidden="true">
        <For each={props.state.toasts}>
          {(toast) => (
            <p class="hud-toast" data-kind={toast.type} data-tone={toast.kind}>
              <Icon name={toast.icon} size={16} />
              <span>{toast.text}</span>
            </p>
          )}
        </For>
      </div>
    </section>
  );
}
