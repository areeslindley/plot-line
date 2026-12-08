import { useRef, type PointerEvent } from 'react';
import type { PublicDay } from '../../shared/plotline';
import {
  formatValue,
  HISTORY,
  HORIZON,
  linePath,
  makeFrame,
  niceTicks,
  shortLabel,
  slotAt,
  smoothPath,
  valueAt,
  xOf,
  yOf,
} from '../lib/geometry';

export type Reveal = {
  truth: number[];
  bot: number[];
  crowd: number[];
  showCrowd: boolean;
  /** Animate the lines drawing in; false when reopening a finished day. */
  animate: boolean;
};

type Props = {
  day: PublicDay;
  forecast: (number | null)[];
  onForecastChange?: ((next: (number | null)[]) => void) | undefined;
  reveal?: Reveal | null | undefined;
  compact?: boolean;
  /** Show the animated ghost finger (first play, nothing drawn yet). */
  hint?: boolean;
};

export const Chart = ({
  day,
  forecast,
  onForecastChange,
  reveal,
  compact = false,
  hint = false,
}: Props) => {
  const f = makeFrame(day.domain, 360, compact ? 180 : 240, compact ? 12 : 40);
  const svgRef = useRef<SVGSVGElement>(null);
  const lastSlot = useRef<number | null>(null);
  const lastValue = useRef<number | null>(null);
  const interactive = Boolean(onForecastChange) && !reveal;

  const toSvg = (e: PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  };

  const paint = (e: PointerEvent<SVGSVGElement>) => {
    if (!onForecastChange) return;
    const pt = toSvg(e);
    if (!pt) return;
    const raw = slotAt(f, pt[0]);
    if (raw < HISTORY - 0.5) {
      lastSlot.current = null;
      return;
    }
    const slot =
      Math.min(HISTORY + HORIZON - 1, Math.max(HISTORY, raw)) - HISTORY;
    const value = Math.round(valueAt(f, pt[1]));
    const next = [...forecast];
    const from = lastSlot.current;
    const fromValue = lastValue.current;
    if (from !== null && fromValue !== null && from !== slot) {
      // Fill slots skipped by a fast stroke.
      const dir = slot > from ? 1 : -1;
      for (let s = from + dir; s !== slot; s += dir) {
        const t = (s - from) / (slot - from);
        next[s] = Math.round(fromValue + (value - fromValue) * t);
      }
    } else if (
      from === null &&
      slot > 0 &&
      next.slice(0, slot).every((v) => v === null)
    ) {
      // A first stroke that starts mid-zone: bridge from the last known point.
      const start = day.history[HISTORY - 1] ?? value;
      for (let s = 0; s < slot; s++) {
        next[s] = Math.round(start + ((value - start) * (s + 1)) / (slot + 1));
      }
    }
    next[slot] = value;
    lastSlot.current = slot;
    lastValue.current = value;
    onForecastChange(next);
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastSlot.current = null;
    lastValue.current = null;
    paint(e);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    paint(e);
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    lastSlot.current = null;
    lastValue.current = null;
  };

  const histPts = day.history.map(
    (v, i) => [xOf(f, i), yOf(f, v)] as [number, number]
  );
  const lastHist = histPts[histPts.length - 1]!;
  const futurePts = (vals: readonly number[]) => [
    lastHist,
    ...vals.map((v, i) => [xOf(f, HISTORY + i), yOf(f, v)] as [number, number]),
  ];

  // Player's pen line: from the last history point through contiguous set slots.
  const penPts: [number, number][] = [lastHist];
  for (let i = 0; i < HORIZON; i++) {
    const v = forecast[i];
    if (v === null || v === undefined) break;
    penPts.push([xOf(f, HISTORY + i), yOf(f, v)]);
  }

  const ticks = niceTicks(day.domain);
  const zoneX = xOf(f, HISTORY) - (xOf(f, 1) - xOf(f, 0)) / 2;
  const labelEvery = compact ? 3 : 2;
  const anim = reveal?.animate ? ' draw' : '';

  return (
    <svg
      ref={svgRef}
      className={`chart${interactive ? ' chart--live' : ''}`}
      viewBox={`0 0 ${f.width} ${f.height}`}
      role="img"
      aria-label={`${day.title}. Twelve values from ${formatValue(day.history[0] ?? 0)} to ${formatValue(day.history[HISTORY - 1] ?? 0)} ${day.unit}. Draw the next six.`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <defs>
        {/* A touch of wobble so the player's line reads as biro, not vector. */}
        <filter id="biro" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="7"
          />
          <feDisplacementMap in="SourceGraphic" scale="1.1" />
        </filter>
      </defs>
      <rect
        x={zoneX}
        y={f.top}
        width={f.width - f.right - zoneX}
        height={f.height - f.top - f.bottom}
        className="zone"
      />
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={f.left}
            x2={f.width - f.right}
            y1={yOf(f, t)}
            y2={yOf(f, t)}
            className="grid-major"
          />
          <text
            x={f.left - 5}
            y={yOf(f, t) + 3}
            className="tick"
            textAnchor="end"
          >
            {formatValue(t)}
          </text>
        </g>
      ))}
      {day.labels.map((lab, i) =>
        i % labelEvery === 0 || i === HISTORY ? (
          <text
            key={i}
            x={xOf(f, i)}
            y={f.height - f.bottom + 14}
            className="tick"
            textAnchor="middle"
          >
            {shortLabel(lab)}
          </text>
        ) : null
      )}

      {!reveal &&
        Array.from({ length: HORIZON }, (_, i) => (
          <line
            key={i}
            x1={xOf(f, HISTORY + i)}
            x2={xOf(f, HISTORY + i)}
            y1={f.top + 4}
            y2={f.height - f.bottom - 4}
            className={`slot${forecast[i] === null || forecast[i] === undefined ? '' : ' slot--set'}`}
          />
        ))}

      <path d={linePath(histPts)} className="ink ink--history" />
      {histPts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.2} className="dot dot--history" />
      ))}

      {reveal && (
        <g>
          {reveal.showCrowd && (
            <path
              d={linePath(futurePts(reveal.crowd))}
              pathLength={1}
              className={`ink ink--crowd${anim} d2`}
            />
          )}
          <path
            d={linePath(futurePts(reveal.bot))}
            pathLength={1}
            className={`ink ink--bot${anim} d3`}
          />
          <path
            d={linePath(futurePts(reveal.truth))}
            pathLength={1}
            className={`ink ink--truth${anim} d1`}
          />
          {reveal.truth.map((v, i) => (
            <circle
              key={i}
              cx={xOf(f, HISTORY + i)}
              cy={yOf(f, v)}
              r={2.6}
              className={`dot dot--truth${reveal.animate ? ' pop' : ''}`}
              style={{ animationDelay: `${0.15 + i * 0.12}s` }}
            />
          ))}
        </g>
      )}

      {reveal && (
        <g className={`end-labels${reveal.animate ? ' fade-late' : ''}`}>
          {endLabels(f, reveal, forecast).map((l) => (
            <text
              key={l.text}
              x={f.width - f.right + 6}
              y={l.y + 9}
              className={`end-label end-label--${l.kind}`}
            >
              {l.text}
            </text>
          ))}
        </g>
      )}

      {hint && penPts.length === 1 && (
        <GhostFinger d={ghostPath(f, lastHist)} />
      )}

      {penPts.length > 1 && (
        <path
          d={smoothPath(penPts)}
          className="ink ink--pen"
          filter="url(#biro)"
        />
      )}
      {forecast.map((v, i) =>
        v === null || v === undefined ? null : (
          <circle
            key={i}
            cx={xOf(f, HISTORY + i)}
            cy={yOf(f, v)}
            r={3}
            className="dot dot--pen"
          />
        )
      )}
    </svg>
  );
};

/** Ghost-finger route: a gentle wave across the forecast zone from the last point. */
const ghostPath = (
  f: ReturnType<typeof makeFrame>,
  start: [number, number]
) => {
  const amp = Math.min(22, (f.height - f.top - f.bottom) * 0.12);
  const pts: [number, number][] = [start];
  for (let i = 0; i < HORIZON; i++) {
    pts.push([
      xOf(f, HISTORY + i),
      start[1] + (i % 2 === 0 ? -amp : amp * 0.6) * (0.6 + i * 0.1),
    ]);
  }
  return smoothPath(pts);
};

const GhostFinger = ({ d }: { d: string }) => (
  <g className="ghost" aria-hidden="true">
    <path d={d} pathLength={1} className="ghost__trail" />
    <g>
      <circle r={12} className="ghost__pad" />
      <circle r={4} className="ghost__tip" />
      <animateMotion
        dur="2.6s"
        repeatCount="indefinite"
        path={d}
        keyPoints="0;1;1"
        keyTimes="0;0.7;1"
        calcMode="linear"
      />
    </g>
  </g>
);

/** Small labels at the right edge naming each revealed line, nudged apart. */
const endLabels = (
  f: ReturnType<typeof makeFrame>,
  reveal: Reveal,
  forecast: (number | null)[]
) => {
  const last = (vals: readonly (number | null)[]) => vals[vals.length - 1] ?? 0;
  const items = [
    { kind: 'truth', text: 'actual', v: last(reveal.truth) },
    { kind: 'pen', text: 'you', v: last(forecast) },
    { kind: 'bot', text: 'bot', v: last(reveal.bot) },
    ...(reveal.showCrowd
      ? [{ kind: 'crowd', text: 'crowd', v: last(reveal.crowd) }]
      : []),
  ].map((l) => ({ ...l, y: yOf(f, l.v) - 6 }));
  items.sort((a, b) => a.y - b.y);
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1]!;
    const cur = items[i]!;
    if (cur.y - prev.y < 10) cur.y = prev.y + 10;
  }
  const maxY = f.height - f.bottom - 2;
  for (let i = items.length - 1; i >= 0; i--) {
    const cur = items[i]!;
    const below = items[i + 1];
    cur.y = Math.min(cur.y, below ? below.y - 10 : maxY);
  }
  return items;
};
