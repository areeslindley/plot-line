/**
 * Scoring, the seasonal-naive bot, and forecast validation.
 * Pure functions: safe to unit test and to run on the server.
 */

export const HISTORY_LEN = 12;
export const HORIZON = 6;

/**
 * Score sharpness. score = round(100 * exp(-K * MAE / sigma_history)).
 * Tuned with scripts/tune-k.ts so the bot's median score is about 50.
 */
export const SCORE_K = 1.0;

export const mean = (xs: readonly number[]): number =>
  xs.reduce((a, b) => a + b, 0) / xs.length;

/** Population standard deviation. */
export const stdDev = (xs: readonly number[]): number => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

export const meanAbsError = (
  forecast: readonly number[],
  truth: readonly number[]
): number => {
  if (forecast.length !== truth.length || truth.length === 0) {
    throw new Error('forecast and truth must be the same non-zero length');
  }
  let total = 0;
  for (let i = 0; i < truth.length; i++) {
    total += Math.abs((forecast[i] ?? 0) - (truth[i] ?? 0));
  }
  return total / truth.length;
};

/** Score in 0..100. Identical for players, the crowd and the bot. */
export const scoreForecast = (
  forecast: readonly number[],
  truth: readonly number[],
  history: readonly number[],
  k: number = SCORE_K
): number => {
  const sigma = Math.max(stdDev(history), 1e-9);
  const mae = meanAbsError(forecast, truth);
  return Math.round(100 * Math.exp((-k * mae) / sigma));
};

/**
 * Seasonal naive forecast: repeat the last full cycle of length `period`.
 * Forecast step h (0-based) copies history[n - period + (h mod period)].
 */
export const seasonalNaive = (
  history: readonly number[],
  period: number,
  horizon: number = HORIZON
): number[] => {
  const n = history.length;
  if (period < 1 || period > n) throw new Error('period out of range');
  const out: number[] = [];
  for (let h = 0; h < horizon; h++) {
    const v = history[n - period + (h % period)];
    if (v === undefined) throw new Error('unreachable');
    out.push(v);
  }
  return out;
};

export type ValidationResult =
  { ok: true; forecast: number[] } | { ok: false; error: string };

/**
 * Validate an untrusted forecast from the client.
 * Must be exactly HORIZON finite numbers inside the chart's y-domain.
 * Values are rounded to `decimals` places.
 */
export const validateForecast = (
  input: unknown,
  domain: readonly [number, number],
  decimals = 0
): ValidationResult => {
  if (!Array.isArray(input))
    return { ok: false, error: 'forecast must be an array' };
  if (input.length !== HORIZON) {
    return { ok: false, error: `forecast must have exactly ${HORIZON} values` };
  }
  const [lo, hi] = domain;
  const f = 10 ** decimals;
  const out: number[] = [];
  for (const v of input) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      return { ok: false, error: 'forecast values must be finite numbers' };
    }
    if (v < lo || v > hi) {
      return { ok: false, error: 'forecast value outside the chart' };
    }
    out.push(Math.round(v * f) / f);
  }
  return { ok: true, forecast: out };
};
