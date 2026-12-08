import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { ensureDailyPost } from '../core/post';

export const scheduler = new Hono();

/** Cron "0 0 * * *" (UTC): create the day's post once per subreddit. */
scheduler.post('/daily-post', async (c) => {
  const task = await c.req.json<TaskRequest>().catch(() => null);
  try {
    const out = await ensureDailyPost();
    console.log(`daily-post (${task?.name ?? 'manual'}):`, out);
    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error('daily-post failed', error);
    return c.json<TaskResponse>({}, 500);
  }
});
