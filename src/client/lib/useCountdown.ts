import { useEffect, useState } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

/** Ticking hh:mm:ss countdown to an ISO time. */
export const useCountdown = (iso: string) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const ms = Math.max(0, new Date(iso).getTime() - now);
  const s = Math.floor(ms / 1000);
  return {
    done: ms === 0,
    text: `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`,
  };
};
