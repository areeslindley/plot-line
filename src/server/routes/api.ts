import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import {
  chartNumber,
  type ErrorResponse,
  type ShareResponse,
  type SubmitResponse,
  type TodayResponse,
} from '../../shared/plotline';
import {
  currentStreak,
  getExistingResult,
  keys,
  nextChartAt,
  publicDayFor,
  shareText,
  submitForecast,
  todayUtc,
} from '../plotline/game';

export const api = new Hono();

api.get('/today', async (c) => {
  try {
    const now = new Date();
    const date = todayUtc(now);
    const [result, players, streak, shared] = await Promise.all([
      getExistingResult(redis, date, context.userId),
      redis.zCard(keys.plays(date)),
      currentStreak(redis, context.userId, date),
      context.userId
        ? redis.get(keys.shared(date, context.userId))
        : Promise.resolve(undefined),
    ]);
    return c.json<TodayResponse>({
      type: 'today',
      day: publicDayFor(date),
      result,
      players,
      loggedIn: Boolean(context.userId),
      streak,
      firstPlay: !result && streak.best === 0,
      shared: Boolean(shared),
      nextChartAt: nextChartAt(now),
    });
  } catch (error) {
    console.error('GET /api/today failed', error);
    return c.json<ErrorResponse>(
      {
        type: 'error',
        code: 'server_error',
        message: "Couldn't load today's chart.",
      },
      500
    );
  }
});

api.post('/submit', async (c) => {
  try {
    const now = new Date();
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = undefined;
    }
    const outcome = await submitForecast(redis, {
      userId: context.userId,
      body,
      now,
      nonce: crypto.randomUUID(),
    });
    if (outcome.ok) {
      return c.json<SubmitResponse>({
        type: 'submit',
        result: outcome.result,
        nextChartAt: nextChartAt(now),
      });
    }
    if (outcome.code === 'already_played') {
      return c.json<ErrorResponse>(
        {
          type: 'error',
          code: outcome.code,
          message: outcome.message,
          result: outcome.result,
        },
        409
      );
    }
    return c.json<ErrorResponse>(
      { type: 'error', code: outcome.code, message: outcome.message },
      outcome.code === 'not_logged_in' ? 401 : 400
    );
  } catch (error) {
    console.error('POST /api/submit failed', error);
    return c.json<ErrorResponse>(
      {
        type: 'error',
        code: 'server_error',
        message: "Couldn't save your forecast. Try again.",
      },
      500
    );
  }
});

/**
 * Opt-in: post the player's result (no answers) as a comment, as the player.
 * Only ever called from a button the player taps. One share per player per day.
 */
api.post('/share', async (c) => {
  const err = (
    code: ErrorResponse['code'],
    message: string,
    status: 400 | 401 | 409 | 500
  ) => c.json<ErrorResponse>({ type: 'error', code, message }, status);
  try {
    const { userId, postId } = context;
    if (!userId)
      return err('not_logged_in', 'Log in to share your result.', 401);
    if (!postId) return err('server_error', 'Open the post to share.', 400);
    const date = todayUtc(new Date());
    const result = await getExistingResult(redis, date, userId);
    if (!result) return err('not_played', 'Lock in a forecast first.', 400);
    // Same SET NX + nonce read-back as submit: only one share per player per day.
    const nonce = crypto.randomUUID();
    await redis.set(keys.shared(date, userId), nonce, {
      nx: true,
      expiration: new Date(Date.now() + 2 * 86_400_000),
    });
    if ((await redis.get(keys.shared(date, userId))) !== nonce) {
      return err(
        'already_shared',
        "You've already shared today's result.",
        409
      );
    }
    try {
      await reddit.submitComment({
        id: postId,
        text: shareText(result, chartNumber(date)),
        runAs: 'USER',
      });
    } catch (error) {
      await redis.del(keys.shared(date, userId)); // let them try again
      throw error;
    }
    return c.json<ShareResponse>({ type: 'share', ok: true });
  } catch (error) {
    console.error('POST /api/share failed', error);
    return err('server_error', "Couldn't post your comment. Try again.", 500);
  }
});
