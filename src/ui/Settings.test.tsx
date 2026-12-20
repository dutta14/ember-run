import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@solidjs/testing-library';
import { t } from '../copy';
import { SettingsView, type DisplaySettings } from './Settings';
import { TitleScreen } from './TitleScreen';
import { createAppStore, type AppState } from './store';

function renderSettings(display: Partial<DisplaySettings> = {}) {
  const props = {
    onReducedMotion: vi.fn(),
    onReducedFlash: vi.fn(),
    onQuality: vi.fn(),
    onView: vi.fn(),
    onBack: vi.fn(),
  };
  const d: DisplaySettings = { quality: 'auto', view: null, rendererKind: '3d', autoTier: 'high', webgl2: true, ...display };
  render(() => (
    <SettingsView headingId="s" reducedMotion={false} reducedMotionSetting={null} reducedFlash={false} note={null} display={d} {...props} />
  ));
  return props;
}

const graphics = () => screen.getByRole('group', { name: t('settings.graphics') });
const viewGroup = () => screen.getByRole('group', { name: t('settings.view') });

describe('Settings: Graphics and View', () => {
  it('offers Auto, High, Medium and Low in that order as one radio group', () => {
    renderSettings();
    const radios = within(graphics()).getAllByRole('radio');
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['auto', 'high', 'medium', 'low']);
    expect(new Set(radios.map((r) => (r as HTMLInputElement).name)).size).toBe(1);
  });

  it('describes the Graphics group and each level', () => {
    renderSettings();
    expect(graphics()).toHaveAccessibleDescription(t('settings.graphics.desc'));
    expect(within(graphics()).getByRole('radio', { name: t('settings.graphics.medium') })).toHaveAccessibleDescription(
      t('settings.graphics.medium.desc'),
    );
  });

  it('checks the stored quality level', () => {
    renderSettings({ quality: 'medium' });
    expect(within(graphics()).getByRole('radio', { name: t('settings.graphics.medium') })).toBeChecked();
  });

  it('shows the tier Auto is using while the 3D view runs', () => {
    renderSettings({ quality: 'auto', autoTier: 'medium' });
    expect(screen.getByText(t('settings.graphics.autoNow', { tier: t('settings.graphics.medium') }))).toBeInTheDocument();
    expect(screen.getByText(t('settings.graphics.autoNow.sr', { tier: t('settings.graphics.medium') }))).toBeInTheDocument();
  });

  it('hides the live tier when a fixed level is chosen', () => {
    renderSettings({ quality: 'high', autoTier: 'high' });
    expect(screen.queryByText(t('settings.graphics.autoNow', { tier: t('settings.graphics.high') }))).not.toBeInTheDocument();
  });

  it('hides the live tier while the 2D view runs', () => {
    renderSettings({ quality: 'auto', rendererKind: '2d', autoTier: 'high' });
    expect(screen.queryByText(t('settings.graphics.autoNow', { tier: t('settings.graphics.high') }))).not.toBeInTheDocument();
  });

  it('reports the chosen level when a quality radio is picked', () => {
    const props = renderSettings();
    fireEvent.click(within(graphics()).getByRole('radio', { name: t('settings.graphics.low') }));
    expect(props.onQuality).toHaveBeenCalledWith('low');
  });

  it('marks every level aria-disabled but keeps it focusable and explained while the 2D view runs', () => {
    renderSettings({ quality: 'high', rendererKind: '2d' });
    const radios = within(graphics()).getAllByRole('radio');
    for (const r of radios) {
      expect(r).not.toHaveAttribute('disabled');
      expect(r).toHaveAttribute('aria-disabled', 'true');
      expect(r).toHaveAccessibleDescription(t('settings.graphics.only3d'));
    }
    expect(graphics()).toHaveAccessibleDescription(t('settings.graphics.only3d'));
    const low = within(graphics()).getByRole('radio', { name: t('settings.graphics.low') });
    low.focus();
    expect(low).toHaveFocus();
    expect(within(graphics()).getByRole('radio', { name: t('settings.graphics.high') })).toBeChecked();
  });

  it('ignores picking a level while the 2D view runs and keeps the stored choice checked', async () => {
    const props = renderSettings({ quality: 'high', rendererKind: '2d' });
    const low = within(graphics()).getByRole('radio', { name: t('settings.graphics.low') });
    fireEvent.click(low);
    await Promise.resolve();
    expect(props.onQuality).not.toHaveBeenCalled();
    expect(low).not.toBeChecked();
    expect(within(graphics()).getByRole('radio', { name: t('settings.graphics.high') })).toBeChecked();
  });

  it('keeps graphics levels enabled while the 3D view runs', () => {
    renderSettings({ rendererKind: '3d' });
    for (const r of within(graphics()).getAllByRole('radio')) {
      expect(r).toBeEnabled();
      expect(r).not.toHaveAttribute('aria-disabled');
    }
  });

  it('tells the player that a View change starts with the next run', () => {
    renderSettings();
    expect(viewGroup()).toHaveAccessibleDescription(t('settings.view.next'));
  });

  it('checks the running view when no view was chosen', () => {
    renderSettings({ view: null, rendererKind: '2d' });
    expect(within(viewGroup()).getByRole('radio', { name: t('settings.view.2d') })).toBeChecked();
  });

  it('checks 2D and disables 3D with an explanation on a device without WebGL2', () => {
    renderSettings({ view: null, rendererKind: null, webgl2: false });
    const three = within(viewGroup()).getByRole('radio', { name: t('settings.view.3d') });
    expect(three).toBeDisabled();
    expect(three).toHaveAccessibleDescription(t('settings.view.3dUnavailable'));
    expect(within(viewGroup()).getByRole('radio', { name: t('settings.view.2d') })).toBeChecked();
  });

  it('reports the chosen view when a View radio is picked', () => {
    const props = renderSettings({ view: '3d' });
    fireEvent.click(within(viewGroup()).getByRole('radio', { name: t('settings.view.2d') }));
    expect(props.onView).toHaveBeenCalledWith('2d');
  });

  it('places Graphics and View after Reduced flashing and before Back in focus order', () => {
    renderSettings();
    const focusables = Array.from(document.querySelectorAll<HTMLElement>('input, button'));
    const flash = screen.getByRole('checkbox', { name: t('settings.reducedFlash') });
    const firstQuality = within(graphics()).getAllByRole('radio')[0];
    const lastView = within(viewGroup()).getAllByRole('radio')[1];
    const back = screen.getByRole('button', { name: t('settings.back') });
    const idx = (el: HTMLElement | undefined) => focusables.indexOf(el as HTMLElement);
    expect(idx(flash)).toBeLessThan(idx(firstQuality));
    expect(idx(firstQuality)).toBeLessThan(idx(lastView));
    expect(idx(lastView)).toBeLessThan(idx(back));
  });
});

describe('TitleScreen: Play while the view loads', () => {
  function renderTitle(overrides: Partial<AppState> = {}) {
    const [state] = createAppStore(overrides);
    const actions = {
      play: vi.fn(),
      openTitleSettings: vi.fn(),
      setReducedMotion: vi.fn(),
      setReducedFlash: vi.fn(),
      setQuality: vi.fn(),
      setView: vi.fn(),
      setSound: vi.fn(),
      setVolume: vi.fn(),
      volumeTick: vi.fn(),
      setVibration: vi.fn(),
    };
    render(() => <TitleScreen state={state} actions={actions} />);
    return actions;
  }

  it('marks the play prompt busy and says the forest is loading while a run waits for the view', () => {
    renderTitle({ playPending: true });
    const play = screen.getByRole('button', { name: t('loading.view3d') });
    expect(play).toHaveAttribute('aria-busy', 'true');
  });

  it('shows a normal, idle play prompt once nothing is waiting', () => {
    renderTitle({ playPending: false });
    expect(screen.getByRole('button', { name: t('title.prompt.kbd') })).not.toHaveAttribute('aria-busy');
  });
});

describe('Settings: Sound', () => {
  function renderSound(state: Partial<import('./Settings').SoundState> = {}) {
    const actions = { setSound: vi.fn(), setVolume: vi.fn(), volumeTick: vi.fn(), setVibration: vi.fn() };
    const s = {
      sound: true,
      volMaster: 80,
      volEffects: 80,
      volAmbience: 60,
      volMusic: 40,
      soundUnavailable: false,
      vibration: true,
      vibrationSupported: false,
      touch: false,
      ...state,
    };
    const d: DisplaySettings = { quality: 'auto', view: null, rendererKind: '3d', autoTier: 'high', webgl2: true };
    render(() => (
      <SettingsView
        headingId="s"
        reducedMotion={false}
        reducedMotionSetting={null}
        reducedFlash={false}
        note={null}
        display={d}
        onReducedMotion={vi.fn()}
        onReducedFlash={vi.fn()}
        onQuality={vi.fn()}
        onView={vi.fn()}
        onBack={vi.fn()}
        sound={{ state: s, actions }}
      />
    ));
    return actions;
  }

  it('shows a Sound switch and four volume sliders with spoken percentages', () => {
    renderSound();
    const group = screen.getByRole('group', { name: t('settings.sound') });
    expect(within(group).getByRole('switch', { name: t('settings.sound.on') })).toBeChecked();
    const sliders = within(group).getAllByRole('slider');
    expect(sliders).toHaveLength(4);
    expect(sliders[0]).toHaveAttribute('aria-valuetext', t('settings.volume.valuetext', { pct: 80 }));
    expect(sliders[3]).toHaveAttribute('aria-valuetext', t('settings.volume.valuetext', { pct: 60 }));
  });

  it('places the Music volume slider right under Master, described as music that plays throughout', () => {
    renderSound();
    const names = screen.getAllByRole('slider').map((s) => s.getAttribute('id'));
    const music = screen.getByRole('slider', { name: t('settings.volume.music') });
    expect(names.indexOf(music.getAttribute('id'))).toBe(1);
    expect(music).toHaveAttribute('aria-valuetext', t('settings.volume.valuetext', { pct: 40 }));
    expect(music).toHaveAccessibleDescription(t('settings.volume.music.desc'));
  });

  it('reads a silent Music volume as 0 percent, silent', () => {
    renderSound({ volMusic: 0 });
    expect(screen.getByRole('slider', { name: t('settings.volume.music') })).toHaveAttribute('aria-valuetext', t('settings.volume.valuetextZero'));
  });

  it('steps the Music volume with the arrow keys and previews it', () => {
    const actions = renderSound();
    fireEvent.keyDown(screen.getByRole('slider', { name: t('settings.volume.music') }), { key: 'ArrowRight' });
    expect(actions.setVolume).toHaveBeenCalledWith('music', 45, true);
    expect(actions.volumeTick).toHaveBeenCalledWith('music', 45);
  });

  it('turns sound off through the switch', () => {
    const actions = renderSound();
    fireEvent.click(screen.getByRole('switch', { name: t('settings.sound.on') }));
    expect(actions.setSound).toHaveBeenCalledWith(false);
  });

  it('steps a volume by 20 with Page Up and plays a tick', () => {
    const actions = renderSound();
    fireEvent.keyDown(screen.getByRole('slider', { name: t('settings.volume.ambience') }), { key: 'PageUp' });
    expect(actions.setVolume).toHaveBeenCalledWith('ambience', 80, true);
    expect(actions.volumeTick).toHaveBeenCalledWith('ambience', 80);
  });

  it('says sliders still save while sound is off', () => {
    renderSound({ sound: false });
    expect(screen.getByText(t('settings.sound.offNote'))).toBeInTheDocument();
  });

  it('explains when the browser cannot play sound instead of showing controls', () => {
    renderSound({ soundUnavailable: true });
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText(t('settings.sound.unavailable'))).toBeInTheDocument();
  });

  it('shows the Vibration switch only on devices that can vibrate', () => {
    renderSound({ vibrationSupported: true });
    expect(screen.getByRole('group', { name: t('settings.soundVibration') })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: t('settings.vibration') })).toBeChecked();
  });
});
