/** Minimal in-memory Redis for unit tests. Implements RedisLike only. */
import type { RedisLike } from './game';

export const fakeRedis = (): RedisLike & {
  dump: () => Map<string, unknown>;
} => {
  const strings = new Map<string, string>();
  const zsets = new Map<string, Map<string, number>>();
  const hashes = new Map<string, Map<string, string>>();
  const zset = (k: string) => zsets.get(k) ?? zsets.set(k, new Map()).get(k)!;
  const hash = (k: string) => hashes.get(k) ?? hashes.set(k, new Map()).get(k)!;
  return {
    get: async (k) => strings.get(k),
    set: async (k, v, o) => {
      if (o?.nx && strings.has(k)) return '';
      strings.set(k, v);
      return 'OK';
    },
    zAdd: async (k, ...members) => {
      let added = 0;
      for (const { member, score } of members) {
        if (!zset(k).has(member)) added++;
        zset(k).set(member, score);
      }
      return added;
    },
    zCard: async (k) => zset(k).size,
    zRange: async (k, start, stop, o) => {
      if (o?.by !== 'score') throw new Error('fake only supports by: score');
      return [...zset(k).entries()]
        .filter(([, s]) => s >= Number(start) && s <= Number(stop))
        .sort((a, b) => a[1] - b[1])
        .map(([member, score]) => ({ member, score }));
    },
    hIncrBy: async (k, f, v) => {
      const n = Number(hash(k).get(f) ?? 0) + v;
      hash(k).set(f, String(n));
      return n;
    },
    hGetAll: async (k) => Object.fromEntries(hash(k)),
    hSet: async (k, fv) => {
      for (const [f, v] of Object.entries(fv)) hash(k).set(f, v);
      return Object.keys(fv).length;
    },
    expire: async () => {},
    dump: () => new Map<string, unknown>([...strings, ...zsets, ...hashes]),
  };
};
