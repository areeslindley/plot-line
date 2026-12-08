/**
 * Types shared by client and server. Client-safe: no generator code here.
 */

export type PublicDay = {
  date: string;
  difficulty: number;
  title: string;
  story: string;
  clue: string;
  unit: string;
  period: number;
  /** 18 labels: 12 history then 6 forecast slots. */
  labels: string[];
  history: number[];
  domain: [number, number];
};

export type PlayResult = {
  date: string;
  forecast: number[];
  truth: number[];
  bot: number[];
  /** Mean forecast of everyone who has played today, including you. */
  crowd: number[];
  /** Number of players today, including you. */
  players: number;
  score: number;
  botScore: number;
  /** Share of other players today with a strictly lower score, 0..100. null when you're the only player. */
  percentile: number | null;
  streak: { count: number; best: number };
};

export type TodayResponse = {
  type: 'today';
  day: PublicDay;
  /** Present when the current user has already played today. */
  result: PlayResult | null;
  players: number;
  loggedIn: boolean;
  /** Current streak before today's play (0 if broken) and all-time best. */
  streak: { count: number; best: number };
  /** True when this user has never played: show the ghost-finger hint. */
  firstPlay: boolean;
  /** True when the user has already shared today's result as a comment. */
  shared: boolean;
  /** ISO time of the next chart (00:00 UTC). */
  nextChartAt: string;
};

export type SubmitResponse = {
  type: 'submit';
  result: PlayResult;
  nextChartAt: string;
};

export type ErrorResponse = {
  type: 'error';
  code:
    | 'not_logged_in'
    | 'invalid_forecast'
    | 'already_played'
    | 'not_played'
    | 'already_shared'
    | 'server_error';
  message: string;
  /** For already_played: the stored result, so the client can show it. */
  result?: PlayResult;
};

/** Chart No. 1 is Monday 7 Dec 2026, the first day of Plotline. */
export const chartNumber = (date: string): number =>
  Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.UTC(2026, 11, 7)) / 86_400_000
  ) + 1;

export type ShareResponse = { type: 'share'; ok: true };
