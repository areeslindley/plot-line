# Plotline progress log

Times are UK.

## M1: set-up and generator (Sun 6 Dec)
- 23:07 Started. Checked the Devvit CLI 0.15.6 source and the official React template.
- 23:25 Alun scaffolded with `npm create devvit@latest` (React template) and claimed the app name `plot-line`.
- 23:30 Starter post playtested in r/plotlinedev (desktop, mobile preview).
- 23:40 Generator, scoring and the bot are in `src/server/plotline/`, with 17 templates. 37 Vitest tests pass. `tsc --build` and eslint are clean.
- 23:45 Contact sheet script (`npm run sheet`) renders 14 days.
- Notes:
  - The generator is in `src/server`, not `src/shared`, so it is never bundled for the client (see CLAUDE.md).
  - K = 1.0: over 730 simulated days, the bot's median score is 52. A simulated careful player who reads the clue beats the bot 93% of the time. That player is generous: it knows the underlying signal.
  - About 1% of raw draws put the truth outside the drawable range. Those are redrawn with a new salt, deterministically.
- Mon 7 Dec 17:07 Folder access granted. Files copied into ~/Projects/plot-line. `dev.subreddit` set to `plotlinedev`. `vitest` and `tsx` added to devDependencies, and `test` and `sheet` scripts added. Tests, `tsc --build` and eslint all pass on byte-identical files in the cloud sandbox. They have not yet been run on the Mac, because Claude's device shell cannot reach the npm registry. Run `npm install && npm test` there.
- M1 done. M2 is next (target Mon 23:30).

## M2: core loop (Mon 7 Dec)
- 17:19 Started.
- 17:50 Server: `GET /api/today` and `POST /api/submit` in `src/server/routes/api.ts`. The logic is in `src/server/plotline/game.ts`, which takes a minimal Redis interface so it can be unit tested with `fakeRedis.ts`. The Redis keys follow the brief. The replay guard is `SET fc:{date}:{userId} NX` followed by a read-back nonce check. The percentile is live: the share of other players today with a strictly lower score.
- 18:10 Client: the inline splash (`splash.tsx`) is a read-only preview with a "Draw your forecast" button that opens the expanded view. That's the brief's tap-to-expand pattern, so drawing never fights feed scrolling. The expanded view (`game.tsx`) has drawing with 6 snap slots (pointer events, `touch-action: none` on the chart only, and fill-in for fast strokes), Lock in, the reveal animation (truth, then crowd, then bot) and the result card with a countdown.
- 18:20 Tests: 51 passing (14 new for submit, replay, crowd, percentile, streak and login). tsc, eslint and vite build are clean. The client bundle contains no generator code (checked with grep). A drag, lock-in and reveal run with headless Chrome against a local harness also worked.
- Scope note: streak storage went in now because the submit contract returns a streak. The streak *display* is a plain text line. Polish waits for M3.
- 17:28 Alun ran 51 tests on the Mac and playtested v0.0.1.8 in r/plotlinedev, and said "looks good". M2 done. Next is M3 (feature freeze Tue 18:00).

## M3: daily and polish (Mon 7 Dec)
- 17:33 Started.
- 18:00 Scheduler: the `daily-post` task (cron `0 0 * * *`) is idempotent through `post:{date}`, and the app-install trigger uses it too. Posts carry `postData.date`, a dated title and an old-Reddit text fallback. The mod menu item "New Plotline post" makes a post with an evergreen title, for the judges' demo post. The template's Example form was removed from devvit.json.
- 18:15 Client: masthead (wordmark, chart No., date, difficulty pips Mon 1 to Sun 7), the whole post as graph paper, a highlighter "Clue" tag, a slight biro wobble on the player's line, end-of-line labels instead of a legend, an index-card result with a BEAT THE BOT / BOT WINS stamp, tally-mark streak and countdown. The ghost finger shows on the first play only (never played = streak.best 0). The splash shows streak, countdown and a note on older posts. Starting a stroke mid-zone bridges the earlier slots from the last point.
- Tests: 52. tsc, eslint and build are clean. The client bundle contains no generator. Headless drag, reveal and splash checked at 390 px.
- 18:45 Optional items. (a) A "Share score as a comment" button posts a spoiler-free comment (score, vs bot, streak, accuracy marks ●◐○) as the player via `submitComment runAs USER`, only when they tap it, once a day (`shared:{date}:{userId}`). (c) When the scheduler creates a day's post, the app adds yesterday's recap (truth, crowd score, bot score, how many beat the bot) as a stickied comment. (b) Streak flair is on hold for Alun's decision: setUserFlair would overwrite players' existing flair without consent. 55 tests.
- 17:53 Alun playtested M3 in r/plotlinedev and said it "looks really good" (screenshot: result card, BOT WINS, first-forecaster line). Not yet verified: the Share comment and the recap. M3 is done apart from the (b) decision.
