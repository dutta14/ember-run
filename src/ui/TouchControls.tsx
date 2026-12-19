import { createSignal, type JSX } from 'solid-js';
import { EMBER, FOX } from '../config';
import { t } from '../copy';
import type { AppState, GameActions } from './store';
import { Icon, type IconName } from './icons';

export interface TouchControlsProps {
  state: AppState;
  actions: Pick<GameActions, 'touchBrake' | 'touchPress'>;
}

type EmberState = 'idle' | 'available' | 'carrying' | 'fading';

function TouchButton(props: {
  cls: string;
  label: string;
  icon: IconName;
  attrs?: Record<string, string | boolean>;
  onDown(id: number): void;
  onUp?(id: number): void;
  style?: JSX.CSSProperties;
}): JSX.Element {
  const [pressed, setPressed] = createSignal(false);
  const release = (e: PointerEvent): void => {
    if (!pressed()) return;
    setPressed(false);
    props.onUp?.(e.pointerId);
  };
  return (
    <button
      type="button"
      tabindex="-1"
      class={`touch-btn ${props.cls}`}
      aria-label={props.label}
      data-pressed={pressed()}
      style={props.style}
      {...props.attrs}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic events in tests have no active pointer */
        }
        setPressed(true);
        props.onDown(e.pointerId);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name={props.icon} size={28} />
      <span class="touch-label" aria-hidden="true">
        {props.label}
      </span>
    </button>
  );
}

/** On-screen Brake / Ember / Dash for touch. Jump is a tap anywhere on the stage. */
export function TouchControls(props: TouchControlsProps): JSX.Element {
  const hud = () => props.state.hud;
  const emberState = (): EmberState => {
    if (hud().carrying) return hud().emberLife <= EMBER.FADING_AT ? 'fading' : 'carrying';
    return hud().emberInReach ? 'available' : 'idle';
  };
  return (
    <div class="touch" data-visible={props.state.touch}>
      <TouchButton
        cls="touch-brake"
        label={t('touch.brake')}
        icon="brake"
        onDown={(id) => props.actions.touchBrake(id, true)}
        onUp={(id) => props.actions.touchBrake(id, false)}
      />
      <TouchButton
        cls="touch-ember"
        label={t('touch.ember')}
        icon="ember"
        attrs={{ 'data-state': emberState() }}
        style={{ '--ember-life': String(hud().carrying ? hud().emberLife / EMBER.LIFE : 0) }}
        onDown={() => props.actions.touchPress('ember')}
      />
      <TouchButton
        cls="touch-dash"
        label={t('touch.dash')}
        icon="dash"
        attrs={{ 'data-low': hud().stamina < FOX.DASH_COST }}
        onDown={() => props.actions.touchPress('dash')}
      />
    </div>
  );
}
