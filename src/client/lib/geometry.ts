/** Chart geometry shared by the splash preview and the game. */

export const HISTORY = 12;
export const HORIZON = 6;
export const SLOTS = HISTORY + HORIZON;

export type Frame = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  domain: [number, number];
};

export const makeFrame = (
  domain: [number, number],
  width = 360,
  height = 230,
  right = 12
): Frame => ({
  width,
  height,
  left: 40,
  right,
  top: 12,
  bottom: 28,
  domain,
});

const plotW = (f: Frame) => f.width - f.left - f.right;
const plotH = (f: Frame) => f.height - f.top - f.bottom;
export const step = (f: Frame) => plotW(f) / SLOTS;

export const xOf = (f: Frame, i: number) => f.left + (i + 0.5) * step(f);
export const yOf = (f: Frame, v: number) =>
  f.top + plotH(f) * (1 - (v - f.domain[0]) / (f.domain[1] - f.domain[0]));
export const valueAt = (f: Frame, y: number) => {
  const v =
    f.domain[0] + (1 - (y - f.top) / plotH(f)) * (f.domain[1] - f.domain[0]);
  return Math.min(f.domain[1], Math.max(f.domain[0], v));
};
export const slotAt = (f: Frame, x: number) =>
  Math.round((x - f.left) / step(f) - 0.5);

/** Smooth path through points (Catmull-Rom converted to cubic Béziers). */
export const smoothPath = (pts: readonly [number, number][]): string => {
  if (pts.length === 0) return '';
  const first = pts[0]!;
  if (pts.length === 1) return `M${first[0]},${first[1]}`;
  let d = `M${first[0].toFixed(1)},${first[1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const t = 0.18;
    const c1x = p1[0] + (p2[0] - p0[0]) * t;
    const c1y = p1[1] + (p2[1] - p0[1]) * t;
    const c2x = p2[0] - (p3[0] - p1[0]) * t;
    const c2y = p2[1] - (p3[1] - p1[1]) * t;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
};

export const linePath = (pts: readonly [number, number][]): string =>
  pts
    .map(
      (p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`
    )
    .join(' ');

/** About five round-number ticks across the domain. */
export const niceTicks = (domain: [number, number]): number[] => {
  const span = domain[1] - domain[0];
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const unit =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.ceil(domain[0] / unit) * unit; v <= domain[1]; v += unit)
    ticks.push(v);
  return ticks;
};

export const shortLabel = (label: string) =>
  label.startsWith('Week ') ? `W${label.slice(5)}` : label.slice(0, 3);

export const formatValue = (v: number) =>
  Math.abs(v) >= 10000
    ? `${Math.round(v / 1000)}k`
    : Math.round(v).toLocaleString('en-GB');
