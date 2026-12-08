import type { PlayResult } from '../../shared/plotline';
import { useCountdown } from '../lib/useCountdown';
import { Tally } from './Tally';

const botLine = (r: PlayResult) => {
  if (r.score > r.botScore)
    return `The bot scored ${r.botScore}. It just repeats the last cycle.`;
  if (r.score < r.botScore)
    return `The bot scored ${r.botScore} by repeating the last cycle. Did the clue change things?`;
  return `The bot also scored ${r.botScore}. It just repeats the last cycle.`;
};

const crowdLine = (r: PlayResult) => {
  if (r.percentile === null)
    return "You're the first forecaster today. The crowd line appears once others play.";
  if (r.players < 5)
    return `You're one of the first ${r.players} forecasters today.`;
  const others = r.players - 1;
  return `You beat ${r.percentile}% of the other ${others.toLocaleString('en-GB')} forecasters today.`;
};

const stamp = (r: PlayResult) =>
  r.score > r.botScore
    ? { text: 'Beat the bot', cls: 'stamp--win' }
    : r.score === r.botScore
      ? { text: 'Tied the bot', cls: 'stamp--tie' }
      : { text: 'Bot wins', cls: 'stamp--lose' };

export type ShareState = 'idle' | 'sending' | 'done';

export const ResultCard = ({
  result,
  nextChartAt,
  animate,
  share,
  onShare,
}: {
  result: PlayResult;
  nextChartAt: string;
  animate: boolean;
  share: ShareState;
  onShare: () => void;
}) => {
  const countdown = useCountdown(nextChartAt);
  const s = stamp(result);
  const streak = result.streak;
  return (
    <section
      className={`card${animate ? ' card--enter' : ''}`}
      aria-live="polite"
    >
      <div className="card__top">
        <div className="card__score">
          <span className="card__num">{result.score}</span>
          <span className="card__of">/100</span>
        </div>
        <span className={`stamp ${s.cls}${animate ? ' stamp--thud' : ''}`}>
          {s.text}
        </span>
      </div>
      <ul className="card__lines">
        <li>{botLine(result)}</li>
        <li>{crowdLine(result)}</li>
        <li className="card__streak">
          <Tally count={streak.count} />
          <span>
            {streak.count === 1
              ? 'Day 1 of your streak'
              : `${streak.count}-day streak`}
            {streak.best > streak.count ? ` · best ${streak.best}` : ''}
          </span>
        </li>
      </ul>
      <div className="card__foot">
        <p className="card__next">
          {countdown.done
            ? 'A new chart is ready. Reopen the post.'
            : `Next chart in ${countdown.text}`}
        </p>
        <button
          className="btn btn--ghost btn--small"
          disabled={share !== 'idle'}
          onClick={onShare}
        >
          {share === 'done'
            ? 'Shared in comments'
            : share === 'sending'
              ? 'Posting…'
              : 'Share score as a comment'}
        </button>
      </div>
    </section>
  );
};
