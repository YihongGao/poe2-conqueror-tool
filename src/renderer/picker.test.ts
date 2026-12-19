import { describe, expect, it } from 'vitest';
import { clampCount } from './picker';

describe('clampCount', () => {
  it('takes an enemy stack of thousands as typed', () => {
    expect(clampCount(3818)).toBe(3818);
  });
  it('keeps a count a whole number of at least 1', () => {
    expect([clampCount(0), clampCount(-5), clampCount(12.6), clampCount(Number.NaN)]).toEqual([1, 1, 13, 1]);
  });
});
