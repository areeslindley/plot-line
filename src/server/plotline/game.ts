/**
 * Game service: the logic behind GET /api/today and POST /api/submit.
 * Takes a minimal Redis-like interface so it can be unit tested with an
 * in-memory fake. SERVER ONLY.
 */

import type { PlayResult, PublicDay } from '../../shared/plotline';
import { addDays, generateDay, toPublicDay, utcDateString } from './generator';
import {
  HISTORY_LEN,
  HORIZON,
  scoreForecast,
  validateForecast,
} from './scoring';

/** The subset of @devvit/web/server `redis` that the game uses. */
export type RedisLike = {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; expiration?: Date }
  ): Promise<unknown>;
  zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<number>;
  zCard(key: string): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: { by: 'score' | 'lex' | 'rank' }
  ): Promise<{ member: string; score: number }[]>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
};

export const keys = {
  plays: (date: string) => `plays:${date}`,
  forecast: (date: string, userId: string) => `fc:${date}:${userId}`,
  crowd: (date: string) => `crowd:${date}`,
  streak: (userId: string) => `streak:${userId}`,
  post: (date: string) => `post:${date}`,
  shared: (date: string, userId: string) => `shared:${date}:${userId}`,
};

/** Per-day keys are kept for 40 days. */
const DAY_KEY_TTL_S = 40 * 86_400;

export type StoredForecast = {
  forecast: number[];
  score: number;
  nonce: string;
  at: string;
};

export const todayUtc = (now: Date): string => utcDateString(now);

export const nextChartAt = (now: Date): string =>
  new Date(`${addDays(todayUtc(now), 1)}T00:00:00Z`).toISOString();

export const publicDayFor = (date: string): PublicDay =>
  toPublicDay(generateDay(date));

const parseStored = (raw: string | undefined): StoredForecast | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as StoredForecast;
    return Array.isArray(v.forecast) && v.forecast.length === HORIZON
      ? v
      : null;
  } catch {
    return null;
  }
};

const readCrowd = async (redis: RedisLike, date: string) => {
  const h = await redis.hGetAll(keys.crowd(date));
  const n = Number(h.n ?? 0);
  const crowd = Array.from({ length: HORIZON }, (_, i) =>
    n > 0 ? Math.round(Number(h[`sum${i}`] ?? 0) / n) : 0
  );
  return { crowd, n };
};

/** Percentage of OTHER players today with a strictly lower score. */
export const percentileFor = async (
  redis: RedisLike,
  date: string,
  score: number
): Promise<{ percentile: number | null; players: number }> => {
  const players = await redis.zCard(keys.plays(date));
  if (players <= 1) return { percentile: null, players };
  // Scores are integers, so "strictly lower" is the inclusive range 0..score-1.
  const lower =
    score > 0
      ? (await redis.zRange(keys.plays(date), 0, score - 1, { by: 'score' }))
          .length
      : 0;
  return { percentile: Math.round((100 * lower) / (players - 1)), players };
};

const readStreak = async (redis: RedisLike, userId: string) => {
  const h = await redis.hGetAll(keys.streak(userId));
  return {
    last: h.last ?? '',
    count: Number(h.count ?? 0),
    best: Number(h.best ?? 0),
  };
};

export const nextStreak = (
  prev: { last: string; count: number; best: number },
  date: string
): { last: string; count: number; best: number } => {
  if (prev.last === date) return prev;
  const count = prev.last === addDays(date, -1) ? prev.count + 1 : 1;
  return { last: date, count, best: Math.max(prev.best, count) };
};

/**
 * The streak as it stands today, before playing: still alive if the last
 * play was today or yesterday (UTC), otherwise 0. best is all-time.
 */
export const currentStreak = async (
  redis: RedisLike,
  userId: string | undefined,
  date: string
): Promise<{ count: number; best: number }> => {
  if (!userId) return { count: 0, best: 0 };
  const s = await readStreak(redis, userId);
  const alive = s.last === date || s.last === addDays(date, -1);
  return { count: alive ? s.count : 0, best: s.best };
};

/** Build the full result for a player who has played `date`. */
export const buildResult = async (
  redis: RedisLike,
  date: string,
  userId: string,
  stored: StoredForecast
): Promise<PlayResult> => {
  const day = generateDay(date);
  const [{ crowd }, { percentile, players }, streak] = await Promise.all([
    readCrowd(redis, date),
    percentileFor(redis, date, stored.score),
    readStreak(redis, userId),
  ]);
  return {
    date,
    forecast: stored.forecast,
    truth: day.truth,
    bot: day.bot,
    crowd,
    players,
    score: stored.score,
    botScore: scoreForecast(day.bot, day.truth, day.history),
    percentile,
    streak: { count: streak.count, best: streak.best },
  };
};

export const getExistingResult = async (
  redis: RedisLike,
  date: string,
  userId: string | undefined
): Promise<PlayResult | null> => {
  if (!userId) return null;
  const stored = parseStored(await redis.get(keys.forecast(date, userId)));
  return stored ? buildResult(redis, date, userId, stored) : null;
};

export type SubmitOutcome =
  | { ok: true; result: PlayResult }
  | { ok: false; code: 'not_logged_in' | 'invalid_forecast'; message: string }
  | { ok: false; code: 'already_played'; message: string; result: PlayResult };

export const submitForecast = async (
  redis: RedisLike,
  opts: { userId: string | undefined; body: unknown; now: Date; nonce: string }
): Promise<SubmitOutcome> => {
  const { userId, body, now, nonce } = opts;
  if (!userId)
    return {
      ok: false,
      code: 'not_logged_in',
      message: 'Log in to lock in a forecast.',
    };

  const date = todayUtc(now);
  const day = generateDay(date);
  const input =
    typeof body === 'object' && body !== null && 'forecast' in body
      ? (body as { forecast: unknown }).forecast
      : undefined;
  const valid = validateForecast(input, day.domain);
  if (!valid.ok)
    return { ok: false, code: 'invalid_forecast', message: valid.error };

  const score = scoreForecast(valid.forecast, day.truth, day.history);
  const stored: StoredForecast = {
    forecast: valid.forecast,
    score,
    nonce,
    at: now.toISOString(),
  };
  const fcKey = keys.forecast(date, userId);
  const expiration = new Date(now.getTime() + DAY_KEY_TTL_S * 1000);

  // Replay guard: SET NX, then read back. Only the request whose nonce
  // landed is counted, so a double-tap or a second tab can't play twice.
  await redis.set(fcKey, JSON.stringify(stored), { nx: true, expiration });
  const winner = parseStored(await redis.get(fcKey));
  if (!winner || winner.nonce !== nonce) {
    const existing = winner ?? stored;
    return {
      ok: false,
      code: 'already_played',
      message: 'You have already forecast today.',
      result: await buildResult(redis, date, userId, existing),
    };
  }

  await redis.zAdd(keys.plays(date), { member: userId, score });
  for (let i = 0; i < HORIZON; i++) {
    await redis.hIncrBy(keys.crowd(date), `sum${i}`, valid.forecast[i] ?? 0);
  }
  await redis.hIncrBy(keys.crowd(date), 'n', 1);
  await redis.expire(keys.plays(date), DAY_KEY_TTL_S);
  await redis.expire(keys.crowd(date), DAY_KEY_TTL_S);

  const streak = nextStreak(await readStreak(redis, userId), date);
  await redis.hSet(keys.streak(userId), {
    last: streak.last,
    count: String(streak.count),
    best: String(streak.best),
  });

  return { ok: true, result: await buildResult(redis, date, userId, stored) };
};

/** Spoiler-free per-slot accuracy marks: ● within a quarter sigma, ◐ within one, ○ further. */
export const accuracyMarks = (
  forecast: readonly number[],
  truth: readonly number[],
  history: readonly number[]
): string => {
  const mean = history.reduce((a, b) => a + b, 0) / history.length;
  const sigma = Math.max(
    Math.sqrt(
      history.reduce((a, b) => a + (b - mean) ** 2, 0) / history.length
    ),
    1e-9
  );
  return truth
    .map((t, i) => {
      const e = Math.abs((forecast[i] ?? 0) - t) / sigma;
      return e <= 0.25 ? '●' : e <= 1 ? '◐' : '○';
    })
    .join('');
};

/** Markdown for the player's opt-in "share my result" comment. No answers in it. */
export const shareText = (result: PlayResult, chartNo: number): string => {
  const day = generateDay(result.date);
  const vsBot =
    result.score > result.botScore
      ? `beat the bot (${result.botScore})`
      : result.score === result.botScore
        ? `tied the bot (${result.botScore})`
        : `lost to the bot (${result.botScore})`;
  const streak =
    result.streak.count > 1 ? ` · ${result.streak.count}-day streak` : '';
  return [
    `**Plotline No. ${chartNo}: ${result.score}/100**, ${vsBot}${streak}`,
    '',
    `\`${accuracyMarks(result.forecast, day.truth, day.history)}\``,
  ].join('\n');
};

/** Markdown for the app's recap of `date`, posted on the next day's post. */
export const recapText = async (
  redis: RedisLike,
  date: string,
  chartNo: number
): Promise<string | null> => {
  const day = generateDay(date);
  const players = await redis.zCard(keys.plays(date));
  const botScore = scoreForecast(day.bot, day.truth, day.history);
  const lines = [`**Yesterday's chart, No. ${chartNo}: ${day.title}**`, ''];
  lines.push(
    `What happened: ${day.truth.map((v, i) => `${day.labels[HISTORY_LEN + i]} ${v}`).join(', ')} (${day.unit}).`
  );
  if (players === 0) {
    lines.push('', `Nobody forecast it. The bot scored ${botScore}.`);
    return lines.join('\n');
  }
  const { crowd } = await readCrowd(redis, date);
  const crowdScore = scoreForecast(crowd, day.truth, day.history);
  const all = await redis.zRange(keys.plays(date), 0, 100, { by: 'score' });
  const beat = all.filter((m) => m.score > botScore).length;
  const best = all.reduce((a, m) => Math.max(a, m.score), 0);
  lines.push(
    '',
    `- The crowd's average line scored **${crowdScore}**. The bot, repeating the last cycle, scored **${botScore}**.`,
    `- ${beat} of ${players} ${players === 1 ? 'forecaster' : 'forecasters'} beat the bot. The best score was ${best}.`,
    '',
    `Clue: "${day.clue}"`
  );
  return lines.join('\n');
};
