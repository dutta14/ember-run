import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@solidjs/testing-library';
import { Row } from './Row';
import { makeStudio, renderWith } from '../test/harness';
import type { Studio } from '../store';

let end: (() => void) | undefined;
afterEach(() => end?.());

function setup(key: string, query = ''): { s: Studio; row: HTMLElement } {
  const h = makeStudio();
  end = h.dispose;
  h.s.pickAnimal('fox');
  const m = h.s.meta.get(key);
  if (!m) throw new Error(`no ${key}`);
  const { container } = renderWith(h.s, () => <Row m={m} query={query} showKey={false} />);
  const row = container.querySelector<HTMLElement>(`[data-key="${key}"]`);
  if (!row) throw new Error('no row');
  return { s: h.s, row };
}

describe('Row', () => {
  it('shows a slider and a number field with the unit and the provisional mark for a first-guess range', () => {
    const { row } = setup('foxLook.FOX_TAIL_SEG');
    expect(within(row).getByRole('slider', { name: 'Tail segment length' })).toBeInTheDocument();
    expect(within(row).getByRole('textbox')).toHaveValue('0.0420');
    expect(row.querySelector('.st-mark--provisional')).toHaveTextContent('≈');
  });

  it('shows radians as degrees', () => {
    const { row } = setup('poseQuadruped.FOLD.hind');
    // 1.25 rad is 71.6197°: between 0.1° steps, so one more decimal shows (S1 decision 29).
    expect(within(row).getByRole('textbox')).toHaveValue('71.62');
    expect(row.querySelector('.st-row__unit')).toHaveTextContent('°');
  });

  it('marks a changed value, says what was saved, and resets to it', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    expect(within(row).queryByRole('button', { name: /Reset/ })).toBeNull();
    s.commit('foxLook.FOX_TAIL_SEG', 0.042, 0.05);
    expect(within(row).getByText('Unsaved')).toBeInTheDocument();
    expect(within(row).getByText('Saved 0.0420')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Reset Tail segment length to saved, 0.0420' }));
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.042);
    expect(within(row).queryByText('Unsaved')).toBeNull();
  });

  it('flags a value outside the usual range', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    s.commit('foxLook.FOX_TAIL_SEG', 0.042, 0.2);
    expect(within(row).getByText(/Outside the usual range \(0\.021/)).toBeInTheDocument();
  });

  it('shows a read-only value as text with its note and no controls', () => {
    const { row } = setup('actorArt.MOTION.fox.nod');
    expect(within(row).queryByRole('slider')).toBeNull();
    expect(within(row).queryByRole('textbox')).toBeNull();
    expect(within(row).getByText('Read-only')).toBeInTheDocument();
    expect(within(row).getByText('How far the body tips nose-down and up as it runs.')).toBeInTheDocument();
  });

  it('lists the other animals a shared value also changes', () => {
    const { row } = setup('actorArt.MOTION.fox.crouchMax');
    expect(within(row).getByText('Also changes: Owlet')).toBeInTheDocument();
  });

  it('shows a colour as a hex field', () => {
    const { row } = setup('foxColors.dorsal');
    expect(within(row).getByRole('textbox')).toHaveValue('#C4602A');
  });

  it('commits a typed value as one undo step and refuses a comma decimal', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    const field = within(row).getByRole('textbox');
    fireEvent.focus(field);
    fireEvent.input(field, { target: { value: '0,05' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.042);
    expect(within(row).getByText('Use a dot for decimals, like 0.35')).toBeInTheDocument();
    fireEvent.input(field, { target: { value: '0.05' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.05);
    expect(s.undoLabel()).toBe('Undo: Fox, Tail segment length');
  });

  it('lands a Shift+Arrow nudge on the step grid (what the save writes)', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    fireEvent.keyDown(within(row).getByRole('slider'), { key: 'ArrowRight', shiftKey: true });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.043);
  });

  it('moves Shift+Arrow ten steps from a value off the ten-step grid', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    s.commit('foxLook.FOX_TAIL_SEG', 0.042, 0.0421);
    fireEvent.keyDown(within(row).getByRole('slider'), { key: 'ArrowRight', shiftKey: true });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.0431);
  });

  it('moves PageUp and PageDown ten steps', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    const slider = within(row).getByRole('slider');
    fireEvent.keyDown(slider, { key: 'PageUp' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.043);
    fireEvent.keyDown(slider, { key: 'PageDown' });
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.041);
  });

  it('shows an Alt fine step with one more decimal', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    fireEvent.keyDown(within(row).getByRole('slider'), { key: 'ArrowRight', altKey: true });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.04201);
    expect(within(row).getByRole('textbox')).toHaveValue('0.04201');
  });

  it('nudges from the number field with ↑ and ↓ (Shift ten steps, Alt a tenth), one undo step for the burst', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    const field = within(row).getByRole('textbox');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.0421);
    fireEvent.keyDown(field, { key: 'ArrowUp', shiftKey: true });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.0431);
    fireEvent.keyDown(field, { key: 'ArrowDown', altKey: true });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.04309);
    expect(field).toHaveValue('0.04309');
    s.undo();
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.042);
  });

  it('applies typed text before a field nudge, and nudges a value past its usual range', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    const field = within(row).getByRole('textbox');
    fireEvent.input(field, { target: { value: '0.084' } });
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.0841);
  });

  it('never puts a fraction in a whole number with Alt+Arrow', () => {
    const key = 'foxAnim.update.n2';
    const { s, row } = setup(key);
    fireEvent.keyDown(within(row).getByRole('slider'), { key: 'ArrowRight', altKey: true });
    expect(Number.isInteger(s.values.live[key])).toBe(true);
  });

  it('makes two quick slider drags two undo steps', () => {
    const { s, row } = setup('foxLook.FOX_TAIL_SEG');
    const slider = within(row).getByRole('slider');
    const drag = (to: string): void => {
      fireEvent.pointerDown(slider);
      fireEvent.input(slider, { target: { value: to } });
      fireEvent.pointerUp(slider);
      fireEvent.change(slider, { target: { value: to } });
    };
    drag('0.05');
    drag('0.06');
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.06);
    s.undo();
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.05);
  });

  it('highlights the search match in the label', () => {
    const { row } = setup('foxLook.FOX_TAIL_SEG', 'tail');
    expect(row.querySelector('mark')).toHaveTextContent('Tail');
  });

  it('shows the config key in the details', () => {
    const { row } = setup('foxLook.FOX_TAIL_SEG');
    fireEvent.click(within(row).getByRole('button', { name: 'Details for Tail segment length' }));
    expect(screen.getByText('foxLook.FOX_TAIL_SEG')).toBeInTheDocument();
  });
});
