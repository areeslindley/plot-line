import { context, reddit, redis } from '@devvit/web/server';
import { generateDay, utcDateString } from '../plotline/generator';
import { keys, recapText } from '../plotline/game';
import { addDays } from '../plotline/generator';
import { chartNumber } from '../../shared/plotline';

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

/** Dated title for the scheduler's daily post. */
export const dailyTitle = (date: string) =>
  `Plotline for ${longDate(date)}: ${generateDay(date).title}`;

/** Evergreen title for posts made from the mod menu (e.g. a demo post). */
export const EVERGREEN_TITLE =
  'Plotline: a new chart to forecast every day. Can you beat the bot?';

/**
 * Create a Plotline post for `date` (default: today UTC) and remember it as
 * that day's post. The post always shows the current day's chart; postData
 * records the day it was made for.
 */
export const createPlotlinePost = async (
  opts: { date?: string; evergreen?: boolean } = {}
) => {
  const date = opts.date ?? utcDateString(new Date());
  const day = generateDay(date);
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: opts.evergreen ? EVERGREEN_TITLE : dailyTitle(date),
    postData: { date },
    textFallback: {
      text: `Plotline is a daily forecasting game. The chart for ${longDate(date)}: ${day.title}. ${day.story} Clue: ${day.clue} Open this post in the Reddit app or on new Reddit to draw your forecast.`,
    },
  });
  if (!opts.evergreen) {
    await redis.set(keys.post(date), post.id, {
      expiration: new Date(Date.now() + 40 * 86_400_000),
    });
  }
  return post;
};

/** Scheduler entry: create today's post unless one already exists. */
export const ensureDailyPost = async (date = utcDateString(new Date())) => {
  const existing = await redis.get(keys.post(date));
  if (existing) return { created: false as const, postId: existing };
  const post = await createPlotlinePost({ date });
  await postRecap(post.id, addDays(date, -1));
  return { created: true as const, postId: post.id };
};

/** (c) The app comments yesterday's recap (crowd vs truth vs bot) on the new post. */
const postRecap = async (postId: `t3_${string}`, yesterday: string) => {
  try {
    if (chartNumber(yesterday) < 1) return;
    const text = await recapText(redis, yesterday, chartNumber(yesterday));
    if (!text) return;
    const comment = await reddit.submitComment({
      id: postId,
      text,
      runAs: 'APP',
    });
    await comment
      .distinguish(true)
      .catch((e: unknown) => console.warn('recap: could not sticky', e));
  } catch (error) {
    console.error('recap comment failed', error);
  }
};
