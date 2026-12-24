import { describe, expect, it, vi } from 'vitest';
import { initialInputMode, InputController, isGameKey, isPauseKey } from './input';

describe('InputController', () => {
  it('delivers a jump press to exactly one sample', () => {
    const i = new InputController();
    i.keyDown('Space', false);
    expect(i.sample().jumpPressed).toBe(true);
    expect(i.sample().jumpPressed).toBe(false);
    expect(i.sample().jumpHeld).toBe(true);
  });

  it('ignores OS key repeat for edge-triggered presses', () => {
    const i = new InputController();
    i.keyDown('ShiftLeft', false);
    i.sample();
    i.keyDown('ShiftLeft', true);
    expect(i.sample().dashPressed).toBe(false);
  });

  it('keeps a quick tap that is released before the next sample', () => {
    const i = new InputController();
    i.keyDown('KeyE', false);
    i.keyUp('KeyE');
    expect(i.sample().emberPressed).toBe(true);
  });

  it('combines a touch brake and a keyboard jump in the same sample', () => {
    const i = new InputController();
    i.brakePointer(1, true);
    i.keyDown('Space', false);
    const s = i.sample();
    expect(s.left).toBe(true);
    expect(s.jumpPressed).toBe(true);
  });

  it('treats holding both directions as neither', () => {
    const i = new InputController();
    i.keyDown('ArrowRight', false);
    i.keyDown('ArrowLeft', false);
    const s = i.sample();
    expect(s.right).toBe(false);
    expect(s.left).toBe(false);
  });

  it('brakes while a touch brake pointer is held and switches to touch mode', () => {
    const i = new InputController();
    const onMode = vi.fn();
    i.onModeChange = onMode;
    i.brakePointer(1, true);
    expect(i.sample().left).toBe(true);
    expect(onMode).toHaveBeenCalledWith('touch');
    i.brakePointer(1, false);
    expect(i.sample().left).toBe(false);
  });

  it('reports held key codes for the run-over lockout', () => {
    const i = new InputController();
    i.keyDown('Space', false);
    expect([...i.heldKeys()]).toEqual(['Space']);
  });

  it('classifies game and pause keys', () => {
    expect(isGameKey('KeyD')).toBe(true);
    expect(isGameKey('Tab')).toBe(false);
    expect(isPauseKey('Escape')).toBe(true);
    expect(isPauseKey('KeyP')).toBe(true);
  });
});

describe('InputController mode', () => {
  it('starts on touch text for a coarse primary pointer and on keys otherwise (M96-13)', () => {
    const coarse = (q: string) => ({ matches: q === '(pointer: coarse)' });
    expect(initialInputMode(coarse)).toBe('touch');
    expect(initialInputMode(() => ({ matches: false }))).toBe('kbd');
  });

  it('switches back to keyboard prompts when a game key is pressed after touch', () => {
    const i = new InputController();
    i.setMode('touch');
    i.keyDown('ArrowRight', false);
    expect(i.mode).toBe('kbd');
  });
});
