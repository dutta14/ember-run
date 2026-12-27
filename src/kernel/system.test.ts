import { describe, expect, it } from 'vitest';
import { runSystems, type System } from './system';

const logger = (id: string): System<string[]> => ({ id, step: (log, dt) => void log.push(`${id} ${dt}`) });

describe('runSystems', () => {
  it('steps every system once, in list order, with the ctx and dt', () => {
    const log: string[] = [];
    runSystems([logger('a'), logger('b'), logger('c')], log, 0.5);
    expect(log).toEqual(['a 0.5', 'b 0.5', 'c 0.5']);
  });

  it('does nothing for an empty list', () => {
    const log: string[] = [];
    runSystems([], log, 1);
    expect(log).toEqual([]);
  });
});
