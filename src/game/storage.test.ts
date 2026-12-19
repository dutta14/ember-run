import { describe, expect, it, vi } from 'vitest';
import { parseRecord, SafeStorage, type KeyValueStore } from './storage';

class MapStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
}

const throwing: KeyValueStore = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
};

describe('SafeStorage', () => {
  it('reads back values written to a working backing store', () => {
    const backing = new MapStore();
    const s = new SafeStorage(backing);
    s.set('k', 'v');
    expect(s.available).toBe(true);
    expect(s.get('k')).toBe('v');
    expect(backing.getItem('k')).toBe('v');
  });

  it('falls back to memory and reports unavailable when the backing store throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = new SafeStorage(throwing);
    s.set('k', 'v');
    expect(s.available).toBe(false);
    expect(s.get('k')).toBe('v');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('keeps working in memory when writes start failing mid-session (quota exceeded)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const backing = new MapStore();
    const s = new SafeStorage(backing);
    backing.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(() => s.set('k', 'v')).not.toThrow();
    expect(s.available).toBe(false);
    expect(s.get('k')).toBe('v');
    warn.mockRestore();
  });

  it('warns only once however many storage calls fail', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = new SafeStorage(throwing);
    s.set('a', '1');
    s.get('a');
    s.set('b', '2');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('works without any backing store at all', () => {
    const s = new SafeStorage(null);
    s.set('a', '1');
    expect(s.available).toBe(false);
    expect(s.get('a')).toBe('1');
  });
});

describe('parseRecord', () => {
  it('returns null for invalid JSON, arrays and primitives', () => {
    expect(parseRecord('{nope')).toBeNull();
    expect(parseRecord('[1,2]')).toBeNull();
    expect(parseRecord('42')).toBeNull();
    expect(parseRecord(null)).toBeNull();
  });

  it('returns the object for valid JSON objects', () => {
    expect(parseRecord('{"a":1}')).toEqual({ a: 1 });
  });
});
