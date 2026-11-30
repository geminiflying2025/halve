import type { DailyStatsResponse, LeaderboardEntry } from './types.ts';

const API_BASE = '/api';

export async function submitDailyRun(payload: {
  day_key: string;
  player_id: string;
  avg_error: number;
  total_score: number;
  round_errors: number[];
}): Promise<DailyStatsResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/daily/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as DailyStatsResponse;
  } catch {
    return null;
  }
}

export async function fetchDailyStats(
  dayKey: string,
  avgError?: number
): Promise<DailyStatsResponse | null> {
  try {
    const q = new URLSearchParams({ day_key: dayKey });
    if (typeof avgError === 'number') {
      q.set('avg_error', avgError.toFixed(4));
    }
    const res = await fetch(`${API_BASE}/daily/stats?${q.toString()}`);
    if (!res.ok) return null;
    return (await res.json()) as DailyStatsResponse;
  } catch {
    return null;
  }
}

export async function submitEndlessScore(payload: {
  player_id: string;
  nickname: string;
  score: number;
  streak: number;
  avg_error: number;
}): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/endless/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchEndlessLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch(`${API_BASE}/endless/leaderboard?limit=15`);
    if (!res.ok) return [];
    const data = (await res.json()) as { entries: LeaderboardEntry[] };
    return data.entries || [];
  } catch {
    return [];
  }
}
