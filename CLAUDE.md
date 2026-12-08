# Plotline: project context for Claude sessions

Read this first. Also read AGENTS.md (from the Devvit template) and PROGRESS.md (the running log).

## What this is
A daily forecasting game for Reddit, built with **Devvit Web**, for Reddit's *Game of the Day* hackathon (Devpost).
- **Hard deadline:** Tue 8 Dec 2026, 18:00 PST (02:00 Wed 9 Dec UK). **Target:** 23:00 Tue UK.
- Judges play a public demo post from 9 to 16 Dec. They score four criteria equally: Delightful UX, Polish (near launch quality, follows the Devvit Rules, understandable from the post alone), Reddity (community-minded, its own identity) and Daily Content.
- **A small polished game beats a large unfinished one. Protect scope.**
- Owner: Alun (expert in Python, confident in TS; works in Cursor and the terminal on an M5 Mac). App name: `plot-line` (`plotline` was taken). Test sub: **r/plotlinedev**.

## The game
- One invented time series per day (UTC). The post shows 12 history points, a title, a one-line story and a clue.
- The player drags across the blank area to draw the next 6 points, which snap to 6 slots, then locks in.
- Reveal: the true values animate in, plus the **crowd line** (mean forecast of today's players) and the **bot line** (seasonal naive, labelled as a bot).
- Result card: score 0 to 100, percentile today, whether they beat the bot, streak, and a countdown to the next chart (00:00 UTC).
- One play per day. Reopening the post shows the result. **Never invent player data.** If the crowd is empty, show "You're one of the first N forecasters today".
- Look: ink on graph paper. Off-white grid, a pen-like player stroke, restrained colours, WCAG-AA contrast. Must not look like a default template or AI UI. Show an animated ghost finger on the first play instead of instructions. Must work on a phone, inline and expanded. Touch drawing must not fight feed scrolling: use `touch-action: none` on the chart only, or tap-to-expand.

## Generator and scoring (`src/server/plotline/`, server only)
- Seed: FNV-1a hash of `plotline:v1:day:YYYY-MM-DD` fed into mulberry32. Deterministic.
- `y_t = level + slope*t + seasonal[slot] + event + noise`, period s in {4 (weeks), 7 (weekdays), 12 (months)} from the template.
- Difficulty by UTC weekday: Mon = no event, low noise. Tue outlier, Wed holiday, Thu level shift, Fri ramp, Sat seasonal-pattern change. Sun = structural break hinted at with no timing, and the most noise.
- 17 story templates in `templates.ts`. No template repeats within 8 days (rotation walks forward from 2026-11-01).
- Score = `round(100 * exp(-K * MAE / sigma_history))`, K = 1.0 (bot median about 50). The bot uses the same function.
- **SECURITY:** the generator lives in `src/server`, NOT `src/shared`. Because it is deterministic from the date, shipping it to the client would leak the answers. The client only ever gets `toPublicDay(day)`. Truth, bot and event are sent only after submit.

## Server plan (M2/M3)
- `GET /api/today` returns the public day plus the player's existing result.
- `POST /api/submit {forecast: number[6]}` validates (`validateForecast`), rejects a replay, then returns score, truth, crowd, bot, percentile and streak.
- Scheduler (cron `0 0 * * *` UTC) creates the daily post. Mod menu item "New Plotline post".
- Redis: `plays:{date}` zset userId to score. `fc:{date}:{userId}` JSON (its existence blocks a replay). `crowd:{date}` hash sum0..sum5 and n. `streak:{userId}` hash last, count, best. `post:{date}` post ID.

## Rules for Claude
1. Verify Devvit Web APIs against the docs and the scaffolded template before using them. developers.reddit.com is blocked from the cloud sandbox, so use the npm package source (`@devvit/web`, `@devvit/cli`) and github.com/reddit/devvit-template-react. If the brief conflicts with the docs, follow the docs and tell Alun.
2. **NEVER run `devvit publish` or `npm run launch`.** Upload and playtest only.
3. Alun does anything needing his Reddit login (`devvit login`, subreddits, app names). Tell him the exact command and wait.
4. Keep the generator and scoring pure, with Vitest tests.
5. Update PROGRESS.md at every milestone.
6. No features beyond the current milestone. If one runs long, stop and report.

## Milestones (stop at each one and write a checkpoint report)
- M1 (Sun night): scaffold, login and dev steps, starter post in the test sub, generator and scoring with tests, 14-day contact sheet.
- M2 (Mon 23:30): drawing, both endpoints, Redis, reveal animation, result card. Done when it can be played end to end on a phone.
- M3 (Tue 18:00, FEATURE FREEZE): scheduler, menu action, streaks, first-play hint, full visual identity. Then, only if time allows: (a) post your result as a comment, (b) streak flair, (c) a recap comment on yesterday's post. Check (a) and (b) against permissions first.
- M4 (Tue 18:00 to 21:00): bug fixes only. Cold first play on phone and desktop, inline and expanded. Empty crowd, replay attempt, a day rolling over.
- M5 (Tue 21:00 to 23:00): README.md, Devpost text, a 50-second demo video shot list, a pre-submit checklist.

## Checkpoint report format
```
CHECKPOINT Mx: <name> | UK time now: <hh:mm> | Hours to 23:00 Tue target: <n>
- Works (and how it was verified):
- Not done or broken:
- Deviations from the brief and why:
- Devvit surprises or limitations found:
- Deadline risk: green / amber / red, with one line of reasoning
- Decision needed from me:
- Proposed next step:
```

## Commands
- `npm run dev`: playtest in r/plotlinedev (`dev.subreddit` in devvit.json).
- `npm test`: Vitest. `npm run test:types`, `npm run lint`.
- `npm run sheet`: writes `scripts/out/contact-sheet.png` for the next 14 days (needs Python with matplotlib).
