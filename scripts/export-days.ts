/**
 * Dump N days of generated charts (including the hidden truth) to JSON
 * for the contact sheet. Dev tool only: never ship this output.
 *
 *   npx tsx scripts/export-days.ts [startDate=today UTC] [days=14] [out=scripts/out/days.json]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  addDays,
  generateDay,
  scoreForecast,
  utcDateString,
} from '../src/server/plotline/index';

const start = process.argv[2] ?? utcDateString(new Date());
const n = Number(process.argv[3] ?? 14);
const out = process.argv[4] ?? 'scripts/out/days.json';

const days = Array.from({ length: n }, (_, i) => {
  const day = generateDay(addDays(start, i));
  return {
    date: day.date,
    weekday: new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en-GB', {
      weekday: 'long',
      timeZone: 'UTC',
    }),
    difficulty: day.difficulty,
    templateId: day.templateId,
    title: day.title,
    story: day.story,
    clue: day.clue,
    unit: day.unit,
    period: day.period,
    labels: day.labels,
    history: day.history,
    truth: day.truth,
    bot: day.bot,
    domain: day.domain,
    event: day.event,
    botScore: scoreForecast(day.bot, day.truth, day.history),
  };
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ start, days }, null, 2));
console.log(`wrote ${days.length} days from ${start} to ${out}`);
