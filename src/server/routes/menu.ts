import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPlotlinePost } from '../core/post';

export const menu = new Hono();

/** Mod menu: "New Plotline post". Evergreen title, always shows today's chart. */
menu.post('/post-create', async (c) => {
  try {
    const post = await createPlotlinePost({ evergreen: true });
    return c.json<UiResponse>(
      {
        showToast: 'Plotline post created',
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      { showToast: "Couldn't create the Plotline post" },
      400
    );
  }
});
