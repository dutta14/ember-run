/** Minimal key/value storage the game persists through. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Wraps `localStorage` so the game never throws when storage is missing,
 * blocked (private mode) or full. Falls back to in-memory values and reports
 * `available = false` so the title can show the storage warning.
 */
export class SafeStorage {
  available: boolean;
  private readonly memory = new Map<string, string>();
  private readonly backing: KeyValueStore | null;
  private warned = false;

  constructor(backing: KeyValueStore | null | undefined = SafeStorage.detect()) {
    this.backing = backing ?? null;
    this.available = this.backing !== null && this.probe();
  }

  static detect(): KeyValueStore | null {
    try {
      return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch {
      return null;
    }
  }

  private probe(): boolean {
    try {
      const k = '__emberrun_probe__';
      this.backing?.setItem(k, '1');
      return this.backing?.getItem(k) === '1';
    } catch (err) {
      this.warnOnce(err);
      return false;
    }
  }

  private warnOnce(err: unknown): void {
    if (this.warned) return;
    this.warned = true;
    console.warn('Ember Run: storage unavailable, progress will last for this visit only.', err);
  }

  get(key: string): string | null {
    if (this.available && this.backing) {
      try {
        return this.backing.getItem(key);
      } catch (err) {
        this.available = false;
        this.warnOnce(err);
      }
    }
    return this.memory.get(key) ?? null;
  }

  set(key: string, value: string): void {
    this.memory.set(key, value);
    if (!this.available || !this.backing) return;
    try {
      this.backing.setItem(key, value);
    } catch (err) {
      this.available = false;
      this.warnOnce(err);
    }
  }
}

/** Parse JSON into a plain object, or null when invalid. */
export function parseRecord(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
