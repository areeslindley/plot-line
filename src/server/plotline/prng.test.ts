import { describe, expect, it } from 'vitest';
import { hashString, mulberry32, rngFor, shuffle } from './prng';

describe('prng', () => {
  it('hashes strings deterministically', () => {
    expect(hashString('2026-12-07')).toBe(hashString('2026-12-07'));
    expect(hashString('2026-12-07')).not.toBe(hashString('2026-12-08'));
  });

  it('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('shuffle keeps every item', () => {
    const items = [1, 2, 3, 4, 5, 6, 7];
    expect(shuffle(rngFor('x'), items).sort()).toEqual(items);
  });
});
