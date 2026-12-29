/**
 * Plain labels (S1 decision 7, copy.md §3, AC 107): every value the Characters workspace shows has a label a person
 * wrote, not one made from its code name. `machineLabel` names the rule a label breaks, or returns null.
 */
import { describe, expect, it } from 'vitest';
import { ANIMALS, tunables, type Tunable } from './registry';

const MAX_LABEL = 54;
const MAX_NOTE = 100;
const ANIMAL_NAMES = ['fox', 'rabbit', 'deer', 'owlet', 'parent owl'];
/** Proper names allowed a capital mid-label (copy.md §3.1 rule 4). */
const NAMES = new Set(['Fox', 'Owlet']);
/** Code words copy.md §3.1 rule 3 bans as whole words. */
const CODE_WORDS = ['update', 'ctor', 'set', 'tau', 'k', 'n', 'w', 'lo', 'hi', 'seg', 'amp', 'len', 'x', 'y', 'z', 'min values', 'max values', 'pow', 'col'];
/** Unit words that belong in `unit`, not the label (rule 2). */
const UNIT_WORDS = ['s', 'm', 'ms', 'deg', 'rad', 'hz', 'px', '°'];

/** The label the registry would make from the key alone: path words split on camelCase, list indexes as "#n". */
function autoLabel(key: string): string {
  const path = key.split('.').slice(1);
  const words = path
    .map((p) => (/^\d+$/.test(p) ? `#${Number(p) + 1}` : p.replace(/_/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2')))
    .join(' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function machineLabel(key: string, label: string): string | null {
  const lower = label.toLowerCase();
  if (/#\d/.test(label)) return 'has a # number';
  if (/[a-z][A-Z]/.test(label)) return 'has a camelCase word';
  if (/[A-Za-z]\d\b/.test(label)) return 'has a numbered code word';
  if (/\([^)]*\)/.test(label)) return 'has a bracketed aside (a unit or code)';
  for (const w of CODE_WORDS) if (new RegExp(`(^|[\\s,:])${w}($|[\\s,:])`, 'i').test(label)) return `has the code word "${w}"`;
  for (const u of UNIT_WORDS) if (lower.endsWith(` ${u}`)) return `ends in the unit "${u}"`;
  for (const a of ANIMAL_NAMES) if (lower === a || lower.startsWith(`${a} `)) return 'starts with the animal name';
  const caps = label.slice(1).match(/\b[A-Z][a-z]*/g) ?? [];
  if (label.charAt(0) !== label.charAt(0).toUpperCase() || caps.some((c) => !NAMES.has(c))) return 'is not sentence case';
  const auto = autoLabel(key);
  if (label === auto && (auto.includes(' ') || /\d/.test(auto))) return 'is the label made from its key';
  if (label.length > MAX_LABEL) return `is longer than ${MAX_LABEL} characters`;
  return null;
}

function shown(): Tunable[] {
  const byKey = new Map<string, Tunable>();
  for (const a of ANIMALS) for (const t of tunables(a)) byKey.set(t.key, t);
  return [...byKey.values()];
}

describe('plain labels', () => {
  const all = shown();

  it('covers the whole Characters set', () => {
    expect(all.length).toBeGreaterThan(350);
  });

  it('gives every value the Characters workspace shows a written label', () => {
    const bad = all.flatMap((t) => {
      const why = machineLabel(t.key, t.label);
      return why ? [`${t.key}: "${t.label}" ${why}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('keeps every help line to one short line', () => {
    const long = all.filter((t) => (t.note?.length ?? 0) > MAX_NOTE).map((t) => `${t.key} (${t.note?.length})`);
    expect(long).toEqual([]);
  });

  it('flags the machine labels the rules name', () => {
    expect(machineLabel('foxLook.BODY.0', 'Body #1')).toBe('has a # number');
    expect(machineLabel('foxAnim.update.flick2', 'Update flick2')).toBe('has a numbered code word');
    expect(machineLabel('foxAnim.update.lookT', 'Fox idle look-back delay (s)')).toBe('has a bracketed aside (a unit or code)');
    expect(machineLabel('owletLook.ARM', 'Arm len')).toBe('has the code word "len"');
    expect(machineLabel('deerPose.hockDeg', 'Hock bend deg')).toBe('ends in the unit "deg"');
    expect(machineLabel('rabbitColors.earIn', 'Rabbit inner ear')).toBe('starts with the animal name');
    expect(machineLabel('palette.FIXED.foxCream', 'Fixed fox cream')).toBe('is the label made from its key');
    expect(machineLabel('foxAnim.update.lookT', 'Wait before looking back')).toBeNull();
    expect(machineLabel('followerMotion.rabbit.lanes.2', 'Side position of rabbit 3 in the group')).toBeNull();
  });
});
