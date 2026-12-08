/** Streak as hand-drawn tally marks (groups of five), with a number past 15. */
export const Tally = ({ count }: { count: number }) => {
  if (count <= 0) return null;
  const shown = Math.min(count, 15);
  const groups = Math.ceil(shown / 5);
  const lastMarks = Math.min(4, shown - (groups - 1) * 5);
  const width =
    shown % 5 === 0 ? groups * 26 : (groups - 1) * 26 + lastMarks * 5 + 4;
  return (
    <svg
      className="tally"
      viewBox={`0 0 ${width} 18`}
      width={width}
      height={18}
      aria-hidden="true"
    >
      {Array.from({ length: groups }, (_, g) => {
        const inGroup = Math.min(5, shown - g * 5);
        const x0 = g * 26 + 2;
        return (
          <g key={g}>
            {Array.from({ length: Math.min(4, inGroup) }, (_, i) => (
              <path
                key={i}
                d={`M${x0 + i * 5} 2.5 L${x0 + i * 5 + 0.6} 15.5`}
              />
            ))}
            {inGroup === 5 && <path d={`M${x0 - 2} 13 L${x0 + 18} 4`} />}
          </g>
        );
      })}
    </svg>
  );
};
