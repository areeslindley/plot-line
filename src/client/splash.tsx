import './index.css';
import './plotline.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/plotline';
import { Chart } from './components/Chart';
import { Masthead } from './components/Masthead';
import { fetchToday } from './lib/api';
import { HORIZON } from './lib/geometry';
import { useCountdown } from './lib/useCountdown';

/** The day this post was created for (postData.date), if any. */
const postDateFromContext = (): string | null => {
  try {
    const d = context.postData?.date;
    return typeof d === 'string' ? d : null;
  } catch {
    return null;
  }
};

const Countdown = ({ iso }: { iso: string }) => {
  const c = useCountdown(iso);
  return <>{c.done ? 'New chart ready' : `Next chart in ${c.text}`}</>;
};

/**
 * Inline (feed) view. A read-only preview: drawing happens in the expanded
 * view, so touch drawing never fights the feed's scrolling.
 */
export const Splash = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetchToday().then(setToday, () => setError(true));
  }, []);

  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

  if (error) {
    return (
      <main className="page page--center">
        <p>Couldn't load today's chart. Pull to refresh.</p>
      </main>
    );
  }
  if (!today) {
    return (
      <main className="page page--center">
        <p className="muted">Sharpening pencils…</p>
      </main>
    );
  }

  const { day, result, players, streak } = today;
  const postDate = postDateFromContext();
  const olderPost = postDate !== null && postDate < day.date;

  return (
    <main className="page page--inline" onClick={open}>
      <header className="head">
        <Masthead day={day} />
        {olderPost && (
          <p className="note">
            This post is from an earlier day. Here's today's chart.
          </p>
        )}
        <h1 className="title title--inline">{day.title}</h1>
        <p className="clue">
          <span className="clue__tag">Clue</span> {day.clue}
        </p>
      </header>
      <div className="chart-wrap">
        <Chart
          day={day}
          forecast={
            result ? result.forecast : Array<number | null>(HORIZON).fill(null)
          }
          compact
        />
      </div>
      <div className="row row--inline">
        <p className="muted small">
          {result ? (
            <Countdown iso={today.nextChartAt} />
          ) : streak.count > 0 ? (
            `Keep your ${streak.count}-day streak going`
          ) : players === 0 ? (
            'Be the first to forecast today'
          ) : (
            `${players.toLocaleString('en-GB')} ${players === 1 ? 'forecast' : 'forecasts'} so far`
          )}
        </p>
        <button
          className="btn"
          onClick={(e) => {
            e.stopPropagation();
            open(e);
          }}
        >
          {result
            ? `You scored ${result.score}. See how`
            : 'Draw your forecast'}
        </button>
      </div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
