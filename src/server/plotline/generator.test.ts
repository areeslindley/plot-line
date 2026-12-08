import { describe, expect, it } from 'vitest';
import {
  addDays,
  difficultyFor,
  generateDay,
  KIND_BY_DIFFICULTY,
  NO_REPEAT_DAYS,
  templateIndexFor,
  toPublicDay,
} from './generator';
import { HISTORY_LEN, HORIZON, seasonalNaive } from './scoring';
import { TEMPLATES } from './templates';

const START = '2026-12-07'; // a Monday
const dates = Array.from({ length: 400 }, (_, i) => addDays(START, i));

describe('generateDay', () => {
  it('is deterministic for a date', () => {
    expect(generateDay('2026-12-08')).toEqual(generateDay('2026-12-08'));
  });

  it('differs between dates', () => {
    expect(generateDay('2026-12-08').history).not.toEqual(
      generateDay('2026-12-09').history
    );
  });

  it('rejects malformed dates', () => {
    for (const bad of [
      '2026-13-01',
      '2026-02-30',
      '06/12/2026',
      '',
      '2026-1-1',
    ]) {
      expect(() => generateDay(bad)).toThrow();
    }
  });

  it('produces well-formed days for 400 consecutive dates', () => {
    for (const date of dates) {
      const day = generateDay(date);
      expect(day.history).toHaveLength(HISTORY_LEN);
      expect(day.truth).toHaveLength(HORIZON);
      expect(day.labels).toHaveLength(HISTORY_LEN + HORIZON);
      for (const v of [...day.history, ...day.truth]) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
      // The hidden truth must always be drawable.
      for (const v of day.truth) {
        expect(v).toBeGreaterThanOrEqual(day.domain[0]);
        expect(v).toBeLessThanOrEqual(day.domain[1]);
      }
      expect(day.clue).not.toContain('{at}');
      expect(day.clue.length).toBeGreaterThan(10);
      expect([4, 7, 12]).toContain(day.period);
      expect(day.bot).toEqual(seasonalNaive(day.history, day.period));
    }
  });

  it('puts every event inside the forecast window', () => {
    for (const date of dates) {
      const { event } = generateDay(date);
      if (event.kind === 'none') expect(event.at).toBeNull();
      else {
        expect(event.at).toBeGreaterThanOrEqual(0);
        expect(event.at).toBeLessThan(HORIZON);
      }
    }
  });

  it('names the event slot in the clue, except on Monday and Sunday', () => {
    for (const date of dates.slice(0, 60)) {
      const day = generateDay(date);
      if (day.event.at === null || day.event.kind === 'hint') continue;
      const label = day.labels[HISTORY_LEN + day.event.at] ?? '???';
      expect(day.clue.toLowerCase()).toContain(label.toLowerCase());
    }
  });
});

describe('difficulty by weekday', () => {
  it('runs Monday = 1 to Sunday = 7', () => {
    expect(difficultyFor('2026-12-07')).toBe(1); // Monday
    expect(difficultyFor('2026-12-13')).toBe(7); // Sunday
  });

  it('Monday has no event and Sunday has a hinted break', () => {
    expect(generateDay('2026-12-07').event.kind).toBe('none');
    expect(generateDay('2026-12-13').event.kind).toBe('hint');
    expect(KIND_BY_DIFFICULTY[4]).toBe('levelShift');
  });
});

describe('template rotation', () => {
  it('has at least 15 templates', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(15);
  });

  it(`never repeats a template within ${NO_REPEAT_DAYS} days`, () => {
    const idx = dates.map(templateIndexFor);
    for (let i = 0; i < idx.length; i++) {
      for (let j = Math.max(0, i - NO_REPEAT_DAYS); j < i; j++) {
        expect(idx[j]).not.toBe(idx[i]);
      }
    }
  });

  it('uses every template within 400 days', () => {
    expect(new Set(dates.map(templateIndexFor)).size).toBe(TEMPLATES.length);
  });
});

describe('security: toPublicDay', () => {
  it('never includes the hidden truth or anything derived from it', () => {
    const day = generateDay('2026-12-09');
    const pub = toPublicDay(day);
    expect(Object.keys(pub)).not.toContain('truth');
    expect(Object.keys(pub)).not.toContain('event');
    expect(Object.keys(pub)).not.toContain('debug');
    expect(Object.keys(pub)).not.toContain('bot');
    const json = JSON.stringify(pub);
    expect(json).not.toContain(JSON.stringify(day.truth));
  });
});
