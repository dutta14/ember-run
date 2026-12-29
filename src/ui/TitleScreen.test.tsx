import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { LEVEL_1_OBJECTIVES } from '../config/rules/world';
import { t } from '../copy';
import { TitleScreen } from './TitleScreen';
import { createAppStore, type AppState } from './store';

function renderTitle(overrides: Partial<AppState> = {}) {
  const [state, setState] = createAppStore(overrides);
  const actions = {
    play: vi.fn(),
    openTitleSettings: vi.fn((open: boolean) => setState('titleSettingsOpen', open)),
    setReducedMotion: vi.fn(),
    setReducedFlash: vi.fn(),
    setQuality: vi.fn(),
    setView: vi.fn(),
    setSound: vi.fn(),
    setVolume: vi.fn(),
    volumeTick: vi.fn(),
    setVibration: vi.fn(),
  };
  const r = render(() => <TitleScreen state={state} actions={actions} />);
  return { state, setState, actions, unmount: r.unmount };
}

const prompt = (): HTMLElement => screen.getByRole('button', { name: t('title.prompt.kbd') });
const howToLink = (): HTMLElement => screen.getByRole('button', { name: t('title.howTo') });
const goalsLink = (): HTMLElement => screen.getByRole('button', { name: /^Goals,/ });
const howToPanel = (): HTMLElement => document.getElementById('title-howto')!;
const goalsPanel = (): HTMLElement => document.getElementById('title-goals')!;
const pressOnBody = (init: KeyboardEventInit): void => {
  (document.activeElement as HTMLElement | null)?.blur();
  fireEvent.keyDown(document.body, init);
};
const enter = { key: 'Enter', code: 'Enter' };

afterEach(() => vi.unstubAllGlobals());

describe('TitleScreen', () => {
  it('shows the game name as the page heading', () => {
    renderTitle();
    expect(screen.getByRole('heading', { level: 1, name: t('title.name') })).toBeInTheDocument();
  });

  it('shows the logo, wordmark, rule, tagline, prompt, link row and best score in order, and nothing else', () => {
    renderTitle({ firstLaunch: false, bestScore: 4151 });
    const col = document.querySelector('.title-col')!;
    const order = Array.from(col.children).map((el) => el.className.split(' ').find((c) => c.startsWith('title-')));
    expect(order).toEqual(['title-motes', 'title-logo', 'title-name', 'title-rule', 'title-tagline', 'title-prompt', 'title-links', 'title-best']);
    expect(screen.queryByText(t('title.controls.kbd.sr'))).not.toBeVisible();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
  });

  it('hides the ember logo and the rule from assistive tech and keeps the logo out of the tab order', () => {
    renderTitle();
    const logo = document.querySelector('.title-logo')!;
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo.querySelector('svg')).toHaveAttribute('focusable', 'false');
    expect(document.querySelector('.title-rule')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.title-motes')).toHaveAttribute('aria-hidden', 'true');
  });

  it('gives each ember logo its own gradient ids', () => {
    renderTitle();
    renderTitle();
    const ids = Array.from(document.querySelectorAll('.title-logo linearGradient')).map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('labels the prompt "Press Enter to play" for keyboard players', () => {
    renderTitle({ input: 'kbd' });
    expect(prompt().tagName).toBe('BUTTON');
  });

  it('labels the prompt "Tap to play" for touch players and switches live with the input mode', () => {
    const { setState } = renderTitle({ input: 'touch' });
    expect(screen.getByRole('button', { name: t('title.prompt.touch') })).toBeInTheDocument();
    setState('input', 'kbd');
    expect(prompt()).toBeInTheDocument();
  });

  it('moves focus to the play prompt when the title opens', async () => {
    renderTitle({ firstLaunch: false });
    await Promise.resolve();
    expect(prompt()).toHaveFocus();
  });

  it('starts a run when the prompt is clicked', () => {
    const { actions } = renderTitle();
    fireEvent.click(prompt());
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('starts a run once when Enter is pressed with focus on the page body', () => {
    const { actions } = renderTitle({ firstLaunch: false });
    pressOnBody(enter);
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('starts a run when Space is pressed with focus on the page body', () => {
    const { actions } = renderTitle({ firstLaunch: false });
    pressOnBody({ key: ' ', code: 'Space' });
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('never mentions Space in the visible prompt', () => {
    renderTitle();
    expect(prompt()).not.toHaveTextContent(/space/i);
  });

  it('leaves Enter on the focused prompt to the native button press (one play, no double start)', async () => {
    const { actions } = renderTitle();
    await Promise.resolve();
    const ev = fireEvent.keyDown(prompt(), enter);
    expect(ev).toBe(true);
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('ignores a held Enter and swallows its repeats on the prompt', async () => {
    const { actions } = renderTitle({ firstLaunch: false });
    pressOnBody({ ...enter, repeat: true });
    expect(actions.play).not.toHaveBeenCalled();
    prompt().focus();
    expect(fireEvent.keyDown(prompt(), { ...enter, repeat: true })).toBe(false);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }])('ignores Enter with %o', (mod) => {
    const { actions } = renderTitle({ firstLaunch: false });
    pressOnBody({ ...enter, ...mod });
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('lets Enter on a focused link activate the link instead of starting a run', () => {
    const { actions } = renderTitle({ firstLaunch: false });
    howToLink().focus();
    fireEvent.keyDown(howToLink(), enter);
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('ignores Enter from the page body while the Goals flyout is open', () => {
    const { actions } = renderTitle({ firstLaunch: false });
    fireEvent.click(goalsLink());
    pressOnBody(enter);
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('starts a run once and closes How to play when Enter is pressed from the page body with it open', () => {
    const { actions } = renderTitle({ firstLaunch: true });
    pressOnBody(enter);
    expect(actions.play).toHaveBeenCalledTimes(1);
    expect(howToPanel()).not.toBeVisible();
  });

  it('ignores Enter and Space while the settings dialog is open', () => {
    const { actions } = renderTitle({ firstLaunch: false, titleSettingsOpen: true });
    pressOnBody(enter);
    pressOnBody({ key: ' ', code: 'Space' });
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('dims the inert title column while Settings is open and restores it on close (M96-11)', () => {
    const { setState } = renderTitle({ firstLaunch: false, titleSettingsOpen: true });
    const main = document.querySelector('main.title')!;
    expect(main).toHaveAttribute('data-settings', 'open');
    const col = document.querySelector<HTMLElement>('.title-col')!;
    expect(col.inert).toBe(true);
    setState('titleSettingsOpen', false);
    expect(main).not.toHaveAttribute('data-settings');
    expect(col.inert).toBe(false);
  });

  it('removes its key handler when the title unmounts', () => {
    const { actions, unmount } = renderTitle({ firstLaunch: false });
    unmount();
    pressOnBody(enter);
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('shows the loading label, marks the prompt busy and never plays twice while a run is pending', () => {
    const { actions, setState } = renderTitle({ firstLaunch: true });
    fireEvent.click(prompt());
    setState('playPending', true);
    const busy = screen.getByRole('button', { name: t('loading.view3d') });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(busy);
    pressOnBody(enter);
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('closes flyouts and disables the links while a run is pending', () => {
    const { actions, setState } = renderTitle({ firstLaunch: true });
    setState('playPending', true);
    expect(howToPanel()).not.toBeVisible();
    for (const link of [howToLink(), screen.getByRole('button', { name: t('title.settings') }), goalsLink()]) {
      expect(link).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(link);
    }
    expect(howToPanel()).not.toBeVisible();
    expect(actions.openTitleSettings).not.toHaveBeenCalled();
  });

  it('wires How to play to its flyout with aria-expanded and aria-controls', () => {
    renderTitle({ firstLaunch: false });
    expect(howToLink()).toHaveAttribute('aria-controls', 'title-howto');
    expect(howToLink()).toHaveAttribute('aria-expanded', 'false');
    expect(howToPanel()).not.toBeVisible();
    fireEvent.click(howToLink());
    expect(howToLink()).toHaveAttribute('aria-expanded', 'true');
    expect(howToPanel()).toBeVisible();
    fireEvent.click(howToLink());
    expect(howToPanel()).not.toBeVisible();
  });

  it('puts the four steps and the keyboard controls inside the How to play flyout', () => {
    renderTitle({ firstLaunch: true, input: 'kbd' });
    const panel = howToPanel();
    expect(panel).toHaveAccessibleName(t('title.howToHeading'));
    const steps = panel.querySelectorAll('ol li');
    expect(Array.from(steps, (li) => li.textContent)).toEqual([1, 2, 3, 4].map((n) => t(`title.howTo.${n}` as 'title.howTo.1')));
    expect(screen.getByRole('heading', { level: 3, name: t('title.controlsHeading') })).toBeInTheDocument();
    expect(panel.querySelector('.title-controls-list')).toHaveAttribute('aria-hidden', 'true');
    expect(panel.querySelectorAll('.title-controls-list li')).toHaveLength(t('title.controls.kbd').split(' · ').length);
    expect(panel).toHaveTextContent(t('title.controls.kbd.sr'));
  });

  it('shows the touch controls in the flyout for touch players', () => {
    renderTitle({ firstLaunch: true, input: 'touch' });
    expect(howToPanel()).toHaveTextContent(t('title.controls.touch.sr'));
    expect(howToPanel()).not.toHaveTextContent(t('title.controls.kbd.sr'));
  });

  it('opens How to play on first launch with focus on its own play button (the title prompt is hidden behind it)', async () => {
    renderTitle({ firstLaunch: true });
    await Promise.resolve();
    expect(howToPanel()).toBeVisible();
    expect(screen.getByRole('button', { name: t('title.prompt.kbd') + t('title.howTo.play.sr') })).toHaveFocus();
  });

  it('closes the first-launch How to play with Escape, returns focus to its trigger and does not start a run', async () => {
    const { actions } = renderTitle({ firstLaunch: true });
    await Promise.resolve();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape', code: 'Escape' });
    expect(howToPanel()).not.toBeVisible();
    expect(howToLink()).toHaveFocus();
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('starts a run from the play prompt inside the first-launch How to play panel and closes the panel', () => {
    const { actions } = renderTitle();
    const panelPlay = screen.getByRole('button', { name: t('title.prompt.kbd') + t('title.howTo.play.sr') });
    expect(howToPanel()).toContainElement(panelPlay);
    fireEvent.click(panelPlay);
    expect(actions.play).toHaveBeenCalledTimes(1);
    expect(howToPanel()).not.toBeVisible();
  });

  it('keeps How to play closed for returning players', () => {
    renderTitle({ firstLaunch: false });
    expect(howToLink()).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes a flyout with Escape and returns focus to its trigger', () => {
    renderTitle({ firstLaunch: false });
    fireEvent.click(howToLink());
    screen.getByRole('button', { name: t('title.howTo.close') }).focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape', code: 'Escape' });
    expect(howToPanel()).not.toBeVisible();
    expect(howToLink()).toHaveFocus();
  });

  it('closes How to play from its close button and returns focus to the trigger', () => {
    renderTitle({ firstLaunch: true });
    fireEvent.click(screen.getByRole('button', { name: t('title.howTo.close') }));
    expect(howToPanel()).not.toBeVisible();
    expect(howToLink()).toHaveFocus();
  });

  it('closes a flyout on an outside click, moving focus to the trigger only if it was inside', () => {
    renderTitle({ firstLaunch: false });
    fireEvent.click(howToLink());
    const close = screen.getByRole('button', { name: t('title.howTo.close') });
    close.focus();
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(howToPanel()).not.toBeVisible();
    expect(howToLink()).toHaveFocus();
  });

  it('keeps only one flyout open at a time, and Settings closes any open flyout', () => {
    renderTitle({ firstLaunch: true });
    fireEvent.click(goalsLink());
    expect(goalsPanel()).toBeVisible();
    expect(howToPanel()).not.toBeVisible();
    fireEvent.click(howToLink());
    expect(howToPanel()).toBeVisible();
    expect(goalsPanel()).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: t('title.settings') }));
    expect(howToPanel()).not.toBeVisible();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows goal progress as "Goals n/total" with a spelled-out accessible name', () => {
    const total = LEVEL_1_OBJECTIVES.length;
    renderTitle({ objectives: { save3InRun: true, backburnRefuge: false, reach800: true } });
    const link = goalsLink();
    expect(link).toHaveTextContent(`Goals 2/${total}`);
    expect(link).toHaveAccessibleName(`Goals, 2 of ${total} done`);
    expect(link).toHaveAttribute('data-complete', 'false');
  });

  it('shows Goals 0/3 in the normal colour when nothing is done', () => {
    renderTitle({ objectives: { save3InRun: false, backburnRefuge: false, reach800: false } });
    expect(goalsLink()).toHaveAccessibleName('Goals, 0 of 3 done');
    expect(goalsLink()).toHaveAttribute('data-complete', 'false');
  });

  it('marks Goals complete with a decorative star when every goal is done', () => {
    renderTitle({ objectives: { save3InRun: true, backburnRefuge: true, reach800: true } });
    expect(goalsLink()).toHaveAttribute('data-complete', 'true');
    expect(goalsLink()).toHaveAccessibleName('Goals, 3 of 3 done');
    expect(goalsLink().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('opens the Goals flyout with the level objectives and closes it from its close button', () => {
    renderTitle({ firstLaunch: false });
    expect(goalsLink()).toHaveAttribute('aria-controls', 'title-goals');
    fireEvent.click(goalsLink());
    expect(goalsLink()).toHaveAttribute('aria-expanded', 'true');
    expect(goalsPanel()).toHaveAccessibleName(t('title.objectivesHeading'));
    expect(screen.getByText(t('obj.save3InRun'))).toBeVisible();
    expect(screen.getByText(t('obj.backburnRefuge'))).toBeVisible();
    expect(screen.getByText(t('obj.reach800'))).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: t('title.goals.close') }));
    expect(goalsPanel()).not.toBeVisible();
    expect(goalsLink()).toHaveFocus();
  });

  it('orders the flyouts right after their triggers for Tab', () => {
    renderTitle({ firstLaunch: false });
    const focusables = Array.from(document.querySelectorAll('.title-col button')).map(
      (b) => b.getAttribute('aria-label') ?? b.textContent,
    );
    expect(focusables).toEqual([
      t('title.prompt.kbd'),
      t('title.howTo'),
      t('title.howTo.close'),
      t('title.prompt.kbd') + t('title.howTo.play.sr'),
      t('title.settings'),
      'Goals, 0 of 3 done',
      t('title.goals.close'),
    ]);
  });

  it('moves focus to the sheet heading when a trigger opens a flyout on a small screen', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderTitle({ firstLaunch: false });
    fireEvent.click(howToLink());
    expect(howToPanel()).toHaveAttribute('data-layout', 'sheet');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: t('title.howToHeading') })).toHaveFocus());
  });

  it('focuses the sheet heading quietly when a tap opens it, and with the ring when the keyboard does (M96-13)', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderTitle({ firstLaunch: false });
    const heading = (): HTMLElement => screen.getByRole('heading', { level: 2, name: t('title.howToHeading') });
    fireEvent.click(howToLink(), { detail: 1 });
    await waitFor(() => expect(heading()).toHaveFocus());
    expect(heading()).toHaveAttribute('data-quiet');
    fireEvent.click(howToLink(), { detail: 1 });
    fireEvent.click(howToLink(), { detail: 0 });
    await waitFor(() => expect(heading()).toHaveFocus());
    expect(heading()).not.toHaveAttribute('data-quiet');
  });

  it('lists touch controls with no key caps when the input mode starts on touch (M96-13)', () => {
    renderTitle({ firstLaunch: true, input: 'touch' });
    const list = howToPanel().querySelector('.title-controls-list')!;
    expect(list.querySelectorAll('kbd')).toHaveLength(0);
    expect(list.querySelectorAll('li')).toHaveLength(t('title.controls.touch').split(' · ').length);
    expect(screen.getAllByRole('button', { name: new RegExp(`^${t('title.prompt.touch')}`) }).length).toBeGreaterThan(0);
  });

  it('closes the sheet from its backdrop without starting a run', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { actions } = renderTitle({ firstLaunch: true });
    fireEvent.click(document.querySelector('.title-sheet-backdrop')!);
    expect(howToPanel()).not.toBeVisible();
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('shows the best score only once one exists', () => {
    const { setState } = renderTitle({ bestScore: 0 });
    expect(document.querySelector('.title-best')).toBeNull();
    setState('bestScore', 1234);
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it('warns when progress cannot be saved', () => {
    renderTitle({ storageOk: false });
    expect(screen.getByRole('note')).toHaveTextContent(t('title.storageWarning'));
  });

  it('opens a settings dialog and closes it with Escape, returning focus to Settings', async () => {
    const { actions } = renderTitle();
    const settings = screen.getByRole('button', { name: t('title.settings') });
    fireEvent.click(settings);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: t('settings.reducedMotion') })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(actions.openTitleSettings).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(settings).toHaveFocus());
  });

  it('undims the title column and returns focus to Settings when the Back button closes Settings (M96-11)', async () => {
    renderTitle({ firstLaunch: false });
    const settings = screen.getByRole('button', { name: t('title.settings') });
    fireEvent.click(settings);
    fireEvent.click(screen.getByRole('button', { name: t('settings.back') }));
    expect(document.querySelector('main.title')).not.toHaveAttribute('data-settings');
    expect(document.querySelector<HTMLElement>('.title-col')!.inert).toBe(false);
    await waitFor(() => expect(settings).toHaveFocus());
  });

  it('undims the title column and returns focus to Settings when the scrim is clicked (M96-11)', async () => {
    renderTitle({ firstLaunch: false });
    const settings = screen.getByRole('button', { name: t('title.settings') });
    fireEvent.click(settings);
    fireEvent.click(document.querySelector('.pause-scrim')!);
    expect(document.querySelector('main.title')).not.toHaveAttribute('data-settings');
    await waitFor(() => expect(settings).toHaveFocus());
  });

  it('puts a decorative scroll cue at the end of the title Settings panel (M96-11)', () => {
    renderTitle({ titleSettingsOpen: true });
    const panel = screen.getByRole('dialog', { name: t('settings.heading') }).querySelector('.pause-panel')!;
    const cue = panel.lastElementChild!;
    expect(cue).toHaveClass('scroll-cue');
    expect(cue).toHaveAttribute('aria-hidden', 'true');
    expect(cue.querySelector('button, a, [tabindex]')).toBeNull();
    expect(panel).toHaveAttribute('data-more');
  });

  it('shows the keyboard controls and Enter prompt when the input mode starts on keys (M96-13)', () => {
    renderTitle({ firstLaunch: true, input: 'kbd' });
    expect(howToPanel().querySelectorAll('.title-controls-list kbd').length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: new RegExp(`^${t('title.prompt.touch')}`) })).toHaveLength(0);
  });

  it('saves a reduced flashing choice from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true });
    fireEvent.click(screen.getByRole('checkbox', { name: t('settings.reducedFlash') }));
    expect(actions.setReducedFlash).toHaveBeenCalledWith(true);
  });
  it('saves a graphics quality chosen from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '3d' });
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${t('settings.graphics.low')}`) }));
    expect(actions.setQuality).toHaveBeenCalledWith('low');
  });

  it('switches to the 2D view from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '3d' });
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${t('settings.view.2d')}`) }));
    expect(actions.setView).toHaveBeenCalledWith('2d');
  });

  it('disables the 3D view and explains why when the device has no WebGL2', () => {
    renderTitle({ titleSettingsOpen: true, webgl2: false, rendererKind: '2d' });
    expect(screen.getByRole('radio', { name: new RegExp(`^${t('settings.view.3d')}`) })).toBeDisabled();
    expect(screen.getByText(t('settings.view.3dUnavailable'))).toBeInTheDocument();
  });

  it('marks graphics levels aria-disabled while playing in the 2D view', () => {
    renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '2d' });
    expect(screen.getByRole('radio', { name: new RegExp(`^${t('settings.graphics.high')}`) })).toHaveAttribute('aria-disabled', 'true');
  });
});
