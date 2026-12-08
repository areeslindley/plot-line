import { chartNumber, type PublicDay } from '../../shared/plotline';

const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** Wordmark, date, chart number and the weekday difficulty (Mon 1 to Sun 7). */
export const Masthead = ({ day }: { day: PublicDay }) => {
  const n = chartNumber(day.date);
  return (
    <div className="masthead">
      <span className="wordmark" aria-label="Plotline">
        <svg viewBox="0 0 28 14" className="wordmark__mark" aria-hidden="true">
          <path d="M1 11 L6 7 L10 9 L15 3 L19 6" className="mark-ink" />
          <path d="M19 6 L23 4 L27 8" className="mark-pen" />
        </svg>
        Plotline
      </span>
      <span className="masthead__meta">
        {n >= 1 ? `No. ${n} · ` : ''}
        {shortDate(day.date)}
        <span
          className="difficulty"
          aria-label={`Difficulty ${day.difficulty} of 7`}
          title={`Difficulty ${day.difficulty} of 7`}
        >
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i} className={i < day.difficulty ? 'on' : ''} />
          ))}
        </span>
      </span>
    </div>
  );
};
