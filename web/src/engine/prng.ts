/**
 * Mulberry32 deterministic PRNG so every player worldwide gets the exact same
 * Daily 5 puzzles on any given UTC date.
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Launch epoch for Daily #1 (2026-11-30 UTC). */
const LAUNCH_EPOCH_UTC = Date.UTC(2026, 10, 30); // Month is 0-indexed (10 = Nov)

export function getTodayUtcKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayNumber(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  const current = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((current - LAUNCH_EPOCH_UTC) / 86400000);
  return Math.max(1, diffDays + 1);
}

export function msUntilNextUtcDay(now = new Date()): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
  return Math.max(0, next - now.getTime());
}
