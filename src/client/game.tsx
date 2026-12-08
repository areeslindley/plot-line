import './index.css';
import './plotline.css';

import { showLoginPrompt, showToast } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PlayResult, TodayResponse } from '../shared/plotline';
import { Chart } from './components/Chart';
import { Masthead } from './components/Masthead';
import { ResultCard, type ShareState } from './components/ResultCard';
import { fetchToday, postForecast, postShare } from './lib/api';
import { HORIZON } from './lib/geometry';

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'drawing'; today: TodayResponse }
  | { kind: 'submitting'; today: TodayResponse }
  | {
      kind: 'revealed';
      today: TodayResponse;
      result: PlayResult;
      nextChartAt: string;
      animate: boolean;
    };

const empty = (): (number | null)[] => Array<number | null>(HORIZON).fill(null);

export const Game = () => {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [forecast, setForecast] = useState<(number | null)[]>(empty);

  const [attempt, setAttempt] = useState(0);
  const [share, setShare] = useState<ShareState>('idle');

  useEffect(() => {
    let cancelled = false;
    fetchToday()
      .then((today) => {
        if (cancelled) return;
        if (today.shared) setShare('done');
        if (today.result) {
          setForecast(today.result.forecast);
          setPhase({
            kind: 'revealed',
            today,
            result: today.result,
            nextChartAt: today.nextChartAt,
            animate: false,
          });
        } else {
          setPhase({ kind: 'drawing', today });
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setPhase({
          kind: 'error',
          message: e instanceof Error ? e.message : String(e),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setPhase({ kind: 'loading' });
    setAttempt((a) => a + 1);
  };

  const filled = forecast.filter((v) => v !== null).length;

  const lockIn = async () => {
    if (phase.kind !== 'drawing' || filled < HORIZON) return;
    const today = phase.today;
    if (!today.loggedIn) {
      showLoginPrompt();
      return;
    }
    setPhase({ kind: 'submitting', today });
    try {
      const res = await postForecast(forecast.map((v) => v ?? 0));
      if (res.type === 'submit') {
        setPhase({
          kind: 'revealed',
          today,
          result: res.result,
          nextChartAt: res.nextChartAt,
          animate: true,
        });
        return;
      }
      if (res.code === 'already_played' && res.result) {
        setForecast(res.result.forecast);
        setPhase({
          kind: 'revealed',
          today,
          result: res.result,
          nextChartAt: today.nextChartAt,
          animate: false,
        });
        showToast("You've already forecast today. Here's your result.");
        return;
      }
      if (res.code === 'not_logged_in') showLoginPrompt();
      else showToast(res.message);
      setPhase({ kind: 'drawing', today });
    } catch {
      showToast("Couldn't reach the server. Try again.");
      setPhase({ kind: 'drawing', today });
    }
  };

  const shareResult = async () => {
    setShare('sending');
    try {
      const res = await postShare();
      if (res.type === 'share' || res.code === 'already_shared') {
        setShare('done');
        showToast(
          res.type === 'share' ? 'Your score is in the comments' : res.message
        );
        return;
      }
      if (res.code === 'not_logged_in') showLoginPrompt();
      else showToast(res.message);
    } catch {
      showToast("Couldn't reach the server. Try again.");
    }
    setShare('idle');
  };

  if (phase.kind === 'loading') {
    return (
      <main className="page page--center">
        <p className="muted">Sharpening pencils…</p>
      </main>
    );
  }
  if (phase.kind === 'error') {
    return (
      <main className="page page--center">
        <p>{phase.message}</p>
        <button className="btn" onClick={retry}>
          Try again
        </button>
      </main>
    );
  }

  const { day } = phase.today;
  const revealed = phase.kind === 'revealed' ? phase : null;

  return (
    <main className="page">
      <header className="head">
        <Masthead day={day} />
        <h1 className="title">{day.title}</h1>
        <p className="story">{day.story}</p>
        <p className="clue">
          <span className="clue__tag">Clue</span> {day.clue}
        </p>
      </header>

      <div className="chart-wrap">
        <Chart
          day={day}
          forecast={forecast}
          onForecastChange={phase.kind === 'drawing' ? setForecast : undefined}
          reveal={
            revealed
              ? {
                  truth: revealed.result.truth,
                  bot: revealed.result.bot,
                  crowd: revealed.result.crowd,
                  showCrowd: revealed.result.players > 1,
                  animate: revealed.animate,
                }
              : null
          }
          hint={phase.kind === 'drawing' && phase.today.firstPlay}
        />
        <p className="unit">{day.unit}</p>
      </div>

      {revealed ? (
        <>
          <ResultCard
            result={revealed.result}
            nextChartAt={revealed.nextChartAt}
            animate={revealed.animate}
            share={share}
            onShare={() => void shareResult()}
          />
        </>
      ) : (
        <div className="actions">
          <p className="hint">
            {filled === 0
              ? phase.today.firstPlay
                ? '\u00a0'
                : phase.today.streak.count > 0
                  ? `Draw the next six. Keep your ${phase.today.streak.count}-day streak going.`
                  : 'Draw the next six points in the shaded area.'
              : filled < HORIZON
                ? `${HORIZON - filled} more to go.`
                : 'Happy with it? Lock it in. You get one go a day.'}
          </p>
          <div className="row">
            <button
              className="btn btn--ghost"
              disabled={filled === 0 || phase.kind === 'submitting'}
              onClick={() => setForecast(empty())}
            >
              Clear
            </button>
            <button
              className="btn"
              disabled={filled < HORIZON || phase.kind === 'submitting'}
              onClick={() => void lockIn()}
            >
              {phase.kind === 'submitting' ? 'Locking in…' : 'Lock in'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Game />
  </StrictMode>
);
