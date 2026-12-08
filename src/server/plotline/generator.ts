/**
 * Daily chart generator. SERVER ONLY: the output includes the hidden truth.
 * Never import this module from src/client or src/shared.
 *
 * y_t = level + slope*t + seasonal[slot(t)] + event_t + noise_t
 * t = 0..11 is the visible history, t = 12..17 the hidden truth.
 */

import { gaussian, randInt, rngFor, uniform, type Rng } from './prng';
import { HISTORY_LEN, HORIZON, seasonalNaive, stdDev } from './scoring';
import { TEMPLATES, type LabelKind, type StoryTemplate } from './templates';

export const GENERATOR_VERSION = 'v1';

export type EventKind =
  | 'none'
  | 'outlier'
  | 'holiday'
  | 'levelShift'
  | 'ramp'
  | 'seasonChange'
  | 'hint';

/** Difficulty 1 (Monday) to 7 (Sunday). */
export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const KIND_BY_DIFFICULTY: Record<Difficulty, EventKind> = {
  1: 'none',
  2: 'outlier',
  3: 'holiday',
  4: 'levelShift',
  5: 'ramp',
  6: 'seasonChange',
  7: 'hint',
};

/** Noise standard deviation as a fraction of level, by difficulty. */
export const NOISE_BY_DIFFICULTY: Record<Difficulty, number> = {
  1: 0.02,
  2: 0.03,
  3: 0.035,
  4: 0.04,
  5: 0.045,
  6: 0.05,
  7: 0.06,
};

/** First date the template rotation is computed from. */
export const ROTATION_ANCHOR = '2026-11-01';
/** A template is not reused within this many days. */
export const NO_REPEAT_DAYS = 8;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/** Everything about a day, including the hidden truth. Server only. */
export type DayChart = {
  date: string;
  version: string;
  difficulty: Difficulty;
  templateId: string;
  title: string;
  story: string;
  clue: string;
  unit: string;
  period: number;
  /** Axis labels for all 18 points: 12 history then 6 forecast slots. */
  labels: string[];
  history: number[];
  /** HIDDEN until the player submits. */
  truth: number[];
  /** Seasonal naive forecast from history (repeats the last cycle). */
  bot: number[];
  /** y-axis range for the chart, derived from history only. */
  domain: [number, number];
  /** Debug only: which event was applied and where (forecast index 0..5). */
  event: { kind: EventKind; at: number | null };
  /** Debug/tuning only: noise-free signal and event effect for the 6 hidden slots. */
  debug: { signal: number[]; eventEffect: number[]; noiseSd: number };
};

/** The part of a day that is safe to send before the player submits. */
export type PublicDay = Omit<
  DayChart,
  'truth' | 'bot' | 'event' | 'debug' | 'templateId' | 'version'
>;

export const toPublicDay = (day: DayChart): PublicDay => ({
  date: day.date,
  difficulty: day.difficulty,
  title: day.title,
  story: day.story,
  clue: day.clue,
  unit: day.unit,
  period: day.period,
  labels: day.labels,
  history: day.history,
  domain: day.domain,
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const parseUtcDate = (date: string): Date => {
  if (!DATE_RE.test(date))
    throw new Error(`invalid date "${date}", expected YYYY-MM-DD`);
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) {
    throw new Error(`invalid date "${date}"`);
  }
  return d;
};

export const utcDateString = (d: Date): string => d.toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => {
  const d = parseUtcDate(date);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDateString(d);
};

/** Indexed by Date.getUTCDay(): Sunday = 0 maps to difficulty 7. */
const DIFFICULTY_BY_UTC_DAY: readonly Difficulty[] = [7, 1, 2, 3, 4, 5, 6];

export const difficultyFor = (date: string): Difficulty =>
  DIFFICULTY_BY_UTC_DAY[parseUtcDate(date).getUTCDay()] ?? 1;

const DAY_MS = 86_400_000;

/**
 * Template index for a date. Walks forward from ROTATION_ANCHOR, each day
 * picking uniformly among templates not used in the previous NO_REPEAT_DAYS.
 * Deterministic and cheap (one PRNG draw per day since the anchor).
 */
export const templateIndexFor = (date: string): number => {
  const target = parseUtcDate(date).getTime();
  const anchor = parseUtcDate(ROTATION_ANCHOR).getTime();
  const n = TEMPLATES.length;
  if (target < anchor) {
    return Math.floor(
      rngFor(`plotline:${GENERATOR_VERSION}:tpl:${date}`)() * n
    );
  }
  const days = Math.round((target - anchor) / DAY_MS);
  const recent: number[] = [];
  let idx = 0;
  for (let i = 0; i <= days; i++) {
    const day = utcDateString(new Date(anchor + i * DAY_MS));
    const rng = rngFor(`plotline:${GENERATOR_VERSION}:tpl:${day}`);
    const choices: number[] = [];
    for (let j = 0; j < n; j++) if (!recent.includes(j)) choices.push(j);
    idx = choices[Math.floor(rng() * choices.length)] ?? 0;
    recent.push(idx);
    if (recent.length > NO_REPEAT_DAYS) recent.shift();
  }
  return idx;
};

const normaliseShape = (shape: readonly number[]): number[] => {
  const m = shape.reduce((a, b) => a + b, 0) / shape.length;
  const centred = shape.map((v) => v - m);
  const maxAbs = Math.max(...centred.map((v) => Math.abs(v)), 1e-9);
  return centred.map((v) => v / maxAbs);
};

const slotLabel = (kind: LabelKind, slot: number, t: number): string => {
  switch (kind) {
    case 'week':
      return `Week ${t + 1}`;
    case 'weekday':
      return WEEKDAYS[slot % 7] ?? '';
    case 'month':
      return MONTHS[slot % 12] ?? '';
  }
};

/** How the clue names a slot: "week 15", "Saturday", "March". */
const clueLabel = (kind: LabelKind, label: string): string =>
  kind === 'week' ? label.toLowerCase() : label;

const roundTo = (v: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

type EventPlan = {
  kind: EventKind;
  at: number | null;
  effect: (t: number, seasonal: number) => number;
};

const planEvent = (
  rng: Rng,
  kind: EventKind,
  template: StoryTemplate,
  level: number
): EventPlan => {
  const c = template.clues;
  // Event slot inside the forecast window, so the clue matters.
  const at = HISTORY_LEN + randInt(rng, 0, kind === 'hint' ? 2 : 3);
  switch (kind) {
    case 'none':
      return { kind, at: null, effect: () => 0 };
    case 'outlier': {
      const size = c.outlier.dir * uniform(rng, 0.35, 0.55) * level;
      return { kind, at, effect: (t) => (t === at ? size : 0) };
    }
    case 'holiday': {
      const size = c.holiday.dir * uniform(rng, 0.25, 0.45) * level;
      return { kind, at, effect: (t) => (t === at ? size : 0) };
    }
    case 'levelShift': {
      const size = c.levelShift.dir * uniform(rng, 0.2, 0.35) * level;
      return { kind, at, effect: (t) => (t >= at ? size : 0) };
    }
    case 'ramp': {
      const step = c.ramp.dir * uniform(rng, 0.06, 0.1) * level;
      return { kind, at, effect: (t) => (t >= at ? step * (t - at + 1) : 0) };
    }
    case 'seasonChange': {
      const factor = c.seasonChange.factor;
      return {
        kind,
        at,
        effect: (t, seasonal) => (t >= at ? (factor - 1) * seasonal : 0),
      };
    }
    case 'hint': {
      // A structural break: either a level shift or a slope change.
      const dir = c.hint.dir;
      if (rng() < 0.5) {
        const size = dir * uniform(rng, 0.15, 0.3) * level;
        return { kind, at, effect: (t) => (t >= at ? size : 0) };
      }
      const step = dir * uniform(rng, 0.05, 0.08) * level;
      return { kind, at, effect: (t) => (t >= at ? step * (t - at + 1) : 0) };
    }
  }
};

const clueText = (
  kind: EventKind,
  template: StoryTemplate,
  atLabel: string
): string => {
  const c = template.clues;
  const raw =
    kind === 'none'
      ? c.none
      : kind === 'seasonChange'
        ? c.seasonChange.text
        : c[kind].text;
  return raw.replace('{at}', atLabel);
};

/** y-axis range from history only, so it leaks nothing about the truth. */
export const domainFor = (
  history: readonly number[],
  nonNegative = true
): [number, number] => {
  const lo = Math.min(...history);
  const hi = Math.max(...history);
  const mean = history.reduce((a, b) => a + b, 0) / history.length;
  const pad = Math.max(0.8 * (hi - lo), 0.5 * mean, 1);
  const dLo = nonNegative ? Math.max(0, lo - pad) : lo - pad;
  return [Math.floor(dLo), Math.ceil(hi + pad)];
};

/**
 * Generate the chart for a UTC date. Fully deterministic.
 * About 1% of raw draws put a hidden value outside the drawable y-range;
 * those are redrawn with a new salt so the player can always reach the truth.
 */
export const generateDay = (date: string): DayChart => {
  const template = TEMPLATES[templateIndexFor(date)];
  if (!template) throw new Error('no template');
  let day = generateAttempt(date, template, 0);
  for (let attempt = 1; attempt < 20 && !truthInDomain(day); attempt++) {
    day = generateAttempt(date, template, attempt);
  }
  return day;
};

const truthInDomain = (day: DayChart): boolean =>
  day.truth.every((v) => v >= day.domain[0] && v <= day.domain[1]);

const generateAttempt = (
  date: string,
  template: StoryTemplate,
  attempt: number
): DayChart => {
  const difficulty = difficultyFor(date);
  const kind = KIND_BY_DIFFICULTY[difficulty];
  const salt = attempt === 0 ? '' : `:${attempt}`;
  const rng = rngFor(`plotline:${GENERATOR_VERSION}:day:${date}${salt}`);

  const p = template.period;
  const level = uniform(rng, template.level[0], template.level[1]);
  const slope = uniform(rng, template.slope[0], template.slope[1]) * level;
  const amp =
    uniform(rng, template.seasonAmp[0], template.seasonAmp[1]) * level;
  const noiseSd = NOISE_BY_DIFFICULTY[difficulty] * level;
  const startSlot = randInt(rng, 0, p - 1);
  const shape = normaliseShape(template.shape);
  const event = planEvent(rng, kind, template, level);

  const total = HISTORY_LEN + HORIZON;
  const labels: string[] = [];
  const ys: number[] = [];
  const signal: number[] = [];
  const eventEffect: number[] = [];
  for (let t = 0; t < total; t++) {
    const slot = (startSlot + t) % p;
    const seasonal = amp * (shape[slot] ?? 0);
    const base = level + slope * t + seasonal;
    const fx = event.effect(t, seasonal);
    const y = base + fx + noiseSd * gaussian(rng);
    if (t >= HISTORY_LEN) {
      signal.push(base);
      eventEffect.push(fx);
    }
    ys.push(Math.max(0, roundTo(y, 0)));
    labels.push(slotLabel(template.labelKind, slot, t));
  }

  const history = ys.slice(0, HISTORY_LEN);
  const truth = ys.slice(HISTORY_LEN);
  const atLabel =
    event.at === null
      ? ''
      : clueLabel(template.labelKind, labels[event.at] ?? '');

  return {
    date,
    version: GENERATOR_VERSION,
    difficulty,
    templateId: template.id,
    title: template.title,
    story: template.story,
    clue: clueText(kind, template, atLabel),
    unit: template.unit,
    period: p,
    labels,
    history,
    truth,
    bot: seasonalNaive(history, p),
    domain: domainFor(history),
    event: { kind, at: event.at === null ? null : event.at - HISTORY_LEN },
    debug: { signal, eventEffect, noiseSd },
  };
};

/** Handy for scripts: sigma of the history, the score's yardstick. */
export const historySigma = (day: DayChart): number => stdDev(day.history);
