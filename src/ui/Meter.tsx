import { createMemo, Show, type JSX } from 'solid-js';
import { Icon, type IconName } from './icons';

export type MeterState = 'normal' | 'warn' | 'low' | 'fading';

export interface MeterProps {
  /** Stable id prefix, e.g. `heat`. */
  id: string;
  label: string;
  icon: IconName;
  /** 0..1 fill. */
  value: number;
  /** Visible numeric value (aria-hidden). */
  display: string;
  /** Accessible value text (already localised). */
  valueText: string;
  /** aria-valuenow (0..100 integer). */
  now: number;
  state?: MeterState;
  /** Extra glyph after the label (e.g. smoke). */
  extra?: JSX.Element;
  /** Show a threshold tick at this fraction. */
  tick?: number;
  /** Changing this value restarts the one-shot pulse animation. */
  pulseKey?: number;
}

/** One HUD meter row: icon, label, `role="meter"` track and value. */
export function Meter(props: MeterProps): JSX.Element {
  const labelId = (): string => `hud-${props.id}-label`;
  const scale = createMemo(() => Math.max(0, Math.min(1, props.value)));
  return (
    <div class={`hud-meter hud-meter--${props.id}`} data-state={props.state ?? 'normal'}>
      <Icon name={props.icon} size={18} class="hud-meter-icon" />
      <span class="hud-meter-label" id={labelId()}>
        {props.label}
        {props.extra}
      </span>
      <div
        class="hud-meter-track"
        role="meter"
        aria-labelledby={labelId()}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={props.now}
        aria-valuetext={props.valueText}
      >
        <div class="hud-meter-fill" style={{ transform: `scaleX(${scale()})` }} />
        <Show when={props.pulseKey} keyed>
          {(k) => <span class="hud-meter-pulse" data-key={k} aria-hidden="true" />}
        </Show>
        <Show when={props.tick !== undefined}>
          <span class="hud-meter-tick" style={{ left: `${(props.tick ?? 0) * 100}%` }} aria-hidden="true" />
        </Show>
      </div>
      <span class="hud-meter-value" aria-hidden="true">
        {props.display}
      </span>
    </div>
  );
}
