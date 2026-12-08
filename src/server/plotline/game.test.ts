import { describe, expect, it } from 'vitest';
import { fakeRedis } from './fakeRedis';
import {
  accuracyMarks,
  currentStreak,
  getExistingResult,
  keys,
  nextChartAt,
  nextStreak,
  publicDayFor,
  recapText,
  shareText,
  submitForecast,
} from './game';
import { generateDay } from './generator';
import { scoreForecast } from './scoring';

const NOW = new Date('2026-12-08T15:30:00Z');
const DATE = '2026-12-08';
const day = generateDay(DATE);
const mid = Math.round((day.domain[0] + day.domain[1]) / 2);
const flat = (v: number) => Array(6).fill(v) as number[];

let n = 0;
const submit = (
  redis: ReturnType<typeof fakeRedis>,
  userId: string | undefined,
  forecast: unknown,
  now = NOW
) =>
  submitForecast(redis, {
    userId,
    body: { forecast },
    now,
    nonce: `nonce-${n++}`,
  });

describe('submitForecast', () => {
  it('scores, stores and returns the truth only after submit', async () => {
    const redis = fakeRedis();
    const out = await submit(redis, 't2_a', flat(mid));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.result.truth).toEqual(day.truth);
    expect(out.result.score).toBe(
      scoreForecast(flat(mid), day.truth, day.history)
    );
    expect(out.result.botScore).toBe(
      scoreForecast(day.bot, day.truth, day.history)
    );
    expect(out.result.players).toBe(1);
    expect(out.result.percentile).toBeNull();
    expect(out.result.crowd).toEqual(flat(mid));
    expect(out.result.streak).toEqual({ count: 1, best: 1 });
  });

  it('rejects a replay and returns the original result', async () => {
    const redis = fakeRedis();
    await submit(redis, 't2_a', flat(mid));
    const again = await submit(redis, 't2_a', flat(mid + 1));
    expect(again.ok).toBe(false);
    if (again.ok || again.code !== 'already_played')
      throw new Error('expected replay rejection');
    expect(again.result.forecast).toEqual(flat(mid));
    expect(await redis.zCard(keys.plays(DATE))).toBe(1);
    expect((await redis.hGetAll(keys.crowd(DATE))).n).toBe('1');
  });

  it('requires a login', async () => {
    const out = await submit(fakeRedis(), undefined, flat(mid));
    expect(out).toMatchObject({ ok: false, code: 'not_logged_in' });
  });

  it.each([
    ['missing', undefined],
    ['short', [1, 2, 3]],
    ['out of range', flat(day.domain[1] + 1)],
    ['strings', ['1', '2', '3', '4', '5', '6']],
  ])(
    'rejects a %s forecast without storing anything',
    async (_name, forecast) => {
      const redis = fakeRedis();
      const out = await submit(redis, 't2_a', forecast);
      expect(out).toMatchObject({ ok: false, code: 'invalid_forecast' });
      expect(redis.dump().size).toBe(0);
    }
  );

  it('rejects a body that is not an object', async () => {
    const out = await submitForecast(fakeRedis(), {
      userId: 't2_a',
      body: 'x',
      now: NOW,
      nonce: 'n',
    });
    expect(out).toMatchObject({ ok: false, code: 'invalid_forecast' });
  });

  it('averages the crowd and ranks players by percentile', async () => {
    const redis = fakeRedis();
    const perfect = await submit(redis, 't2_best', day.truth);
    const far = await submit(redis, 't2_far', flat(day.domain[0]));
    const middle = await submit(redis, 't2_mid', flat(mid));
    if (!perfect.ok || !far.ok || !middle.ok) throw new Error('submit failed');
    expect(middle.result.players).toBe(3);
    expect(middle.result.crowd).toEqual(
      day.truth.map((t) => Math.round((t + day.domain[0] + mid) / 3))
    );
    // Percentiles are live: re-read each player's result now that all three have played.
    const best = await getExistingResult(redis, DATE, 't2_best');
    expect(best?.score).toBe(100);
    expect(best?.percentile).toBe(100);
    const worst = await getExistingResult(redis, DATE, 't2_far');
    expect(worst?.percentile).toBe(0);
  });
});

describe('getExistingResult', () => {
  it('is null for a new or logged-out player', async () => {
    const redis = fakeRedis();
    expect(await getExistingResult(redis, DATE, 't2_a')).toBeNull();
    expect(await getExistingResult(redis, DATE, undefined)).toBeNull();
  });
});

describe('streaks', () => {
  it('counts consecutive UTC days and resets after a gap', () => {
    let s = { last: '', count: 0, best: 0 };
    s = nextStreak(s, '2026-12-07');
    s = nextStreak(s, '2026-12-08');
    expect(s).toEqual({ last: '2026-12-08', count: 2, best: 2 });
    expect(nextStreak(s, '2026-12-08')).toEqual(s);
    s = nextStreak(s, '2026-12-10');
    expect(s).toEqual({ last: '2026-12-10', count: 1, best: 2 });
  });

  it('carries over between days through submit', async () => {
    const redis = fakeRedis();
    await submit(redis, 't2_a', flat(mid), new Date('2026-12-07T23:59:00Z'));
    const d2 = generateDay('2026-12-08');
    const out = await submit(
      redis,
      't2_a',
      flat(Math.round((d2.domain[0] + d2.domain[1]) / 2))
    );
    expect(out.ok && out.result.streak).toEqual({ count: 2, best: 2 });
  });
});

describe('public payload', () => {
  it('has no truth, bot or event', () => {
    const pub = publicDayFor(DATE) as Record<string, unknown>;
    for (const k of ['truth', 'bot', 'event', 'debug', 'templateId'])
      expect(pub).not.toHaveProperty(k);
  });

  it('next chart is the following 00:00 UTC', () => {
    expect(nextChartAt(NOW)).toBe('2026-12-09T00:00:00.000Z');
  });
});

describe('currentStreak', () => {
  it('is alive yesterday, broken after a gap, zero when logged out', async () => {
    const redis = fakeRedis();
    await redis.hSet(keys.streak('t2_a'), {
      last: '2026-12-07',
      count: '4',
      best: '6',
    });
    expect(await currentStreak(redis, 't2_a', '2026-12-08')).toEqual({
      count: 4,
      best: 6,
    });
    expect(await currentStreak(redis, 't2_a', '2026-12-09')).toEqual({
      count: 0,
      best: 6,
    });
    expect(await currentStreak(redis, undefined, '2026-12-08')).toEqual({
      count: 0,
      best: 0,
    });
  });
});

describe('share and recap text', () => {
  it('accuracy marks are spoiler-free symbols, one per slot', async () => {
    expect(accuracyMarks(day.truth, day.truth, day.history)).toBe('●●●●●●');
    const marks = accuracyMarks(flat(day.domain[0]), day.truth, day.history);
    expect(marks).toMatch(/^[●◐○]{6}$/);
  });

  it('share text has the score and no true values', async () => {
    const redis = fakeRedis();
    const out = await submit(redis, 't2_a', flat(mid));
    if (!out.ok) throw new Error('submit failed');
    const text = shareText(out.result, 2);
    expect(text).toContain(`${out.result.score}/100`);
    expect(text).toContain('No. 2');
    for (const v of day.truth) expect(text).not.toMatch(new RegExp(`\\b${v}\\b(?!/100)`));
  });

  it('recap covers an empty day and a played day', async () => {
    const redis = fakeRedis();
    expect(await recapText(redis, DATE, 2)).toContain('Nobody forecast it');
    await submit(redis, 't2_best', day.truth);
    await submit(redis, 't2_far', flat(day.domain[0]));
    const text = (await recapText(redis, DATE, 2)) ?? '';
    expect(text).toContain('1 of 2 forecasters beat the bot');
    expect(text).toContain('The best score was 100');
    expect(text).toContain(String(day.truth[0]));
  });
});
