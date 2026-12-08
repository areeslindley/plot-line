import { describe, expect, it } from 'vitest';
import {
  HORIZON,
  meanAbsError,
  scoreForecast,
  seasonalNaive,
  stdDev,
  validateForecast,
} from './scoring';

const history = [10, 20, 30, 40, 12, 22, 32, 42, 14, 24, 34, 44];

describe('scoreForecast', () => {
  it('is 100 for a perfect forecast', () => {
    const truth = [1, 2, 3, 4, 5, 6];
    expect(scoreForecast(truth, truth, history)).toBe(100);
  });

  it('falls as error grows and stays within 0..100', () => {
    const truth = [20, 20, 20, 20, 20, 20];
    let last = 101;
    for (const off of [0, 1, 5, 10, 50, 1e6]) {
      const s = scoreForecast(
        truth.map((v) => v + off),
        truth,
        history
      );
      expect(s).toBeLessThan(last);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
      last = s;
    }
  });

  it('matches the formula round(100 * exp(-k * MAE / sigma))', () => {
    const truth = [20, 20, 20, 20, 20, 20];
    const f = truth.map((v) => v + 5);
    const expected = Math.round(100 * Math.exp((-1 * 5) / stdDev(history)));
    expect(scoreForecast(f, truth, history, 1)).toBe(expected);
  });

  it('treats over and under forecasts symmetrically', () => {
    const truth = [20, 20, 20, 20, 20, 20];
    expect(
      scoreForecast(
        truth.map((v) => v + 7),
        truth,
        history
      )
    ).toBe(
      scoreForecast(
        truth.map((v) => v - 7),
        truth,
        history
      )
    );
  });

  it('survives a flat history (sigma = 0)', () => {
    const flat = Array(12).fill(5);
    const s = scoreForecast([5, 5, 5, 5, 5, 6], [5, 5, 5, 5, 5, 5], flat);
    expect(Number.isFinite(s)).toBe(true);
  });
});

describe('meanAbsError', () => {
  it('computes MAE and rejects mismatched lengths', () => {
    expect(meanAbsError([1, 2, 3], [2, 2, 5])).toBeCloseTo(1);
    expect(() => meanAbsError([1], [1, 2])).toThrow();
  });
});

describe('seasonalNaive (the bot)', () => {
  it('repeats the last cycle for period 4', () => {
    expect(seasonalNaive(history, 4)).toEqual([14, 24, 34, 44, 14, 24]);
  });

  it('repeats the last 7 values for period 7', () => {
    expect(seasonalNaive(history, 7)).toEqual(history.slice(5, 11));
  });

  it('uses last year for period 12', () => {
    expect(seasonalNaive(history, 12)).toEqual(history.slice(0, 6));
  });

  it('is scored with the same function as players', () => {
    const truth = [16, 26, 36, 46, 16, 26];
    const bot = seasonalNaive(history, 4);
    const sigma = stdDev(history);
    expect(scoreForecast(bot, truth, history, 1)).toBe(
      Math.round(100 * Math.exp(-2 / sigma))
    );
  });
});

describe('validateForecast', () => {
  const domain: [number, number] = [0, 100];

  it('accepts six in-range numbers and rounds them', () => {
    const r = validateForecast([1.4, 2.6, 3, 4, 5, 99.9], domain);
    expect(r).toEqual({ ok: true, forecast: [1, 3, 3, 4, 5, 100] });
  });

  it.each([
    ['not an array', 'nope'],
    ['an object', { 0: 1 }],
    ['null', null],
    ['too short', [1, 2, 3]],
    ['too long', [1, 2, 3, 4, 5, 6, 7]],
    ['a string inside', [1, 2, '3', 4, 5, 6]],
    ['NaN', [1, 2, Number.NaN, 4, 5, 6]],
    ['Infinity', [1, 2, Number.POSITIVE_INFINITY, 4, 5, 6]],
    ['below the chart', [1, 2, -1, 4, 5, 6]],
    ['above the chart', [1, 2, 101, 4, 5, 6]],
  ])('rejects %s', (_name, input) => {
    expect(validateForecast(input, domain).ok).toBe(false);
  });

  it('requires exactly HORIZON values', () => {
    expect(HORIZON).toBe(6);
  });
});
