import type { DailyProgress, ThemeMode } from './types.ts';

const KEYS = {
  theme: 'halve_theme_v1',
  sound: 'halve_sound_v1',
  playerId: 'halve_pid_v1',
  nickname: 'halve_nick_v1',
  dailyPrefix: 'halve_daily_v2_',
  streak: 'halve_streak_v1',
  lastDayPlayed: 'halve_last_day_v1',
  bestEndlessScore: 'halve_endless_best_score_v1',
  bestEndlessStreak: 'halve_endless_best_streak_v1',
  bestBlitzScore: 'halve_blitz_best_score_v1',
  bestBlitzCuts: 'halve_blitz_best_cuts_v1',
  hasPlayedBefore: 'halve_onboarded_v1',
};

const VALID_THEMES: ThemeMode[] = ['paper', 'neon', 'washi', 'blueprint'];

export function getPlayerId(): string {
  let id = localStorage.getItem(KEYS.playerId);
  if (!id) {
    id = 'p_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(KEYS.playerId, id);
  }
  return id;
}

export function getNickname(): string {
  return localStorage.getItem(KEYS.nickname) || '';
}

export function saveNickname(name: string) {
  localStorage.setItem(KEYS.nickname, name.trim().slice(0, 18));
}

export function loadTheme(): ThemeMode {
  const saved = localStorage.getItem(KEYS.theme) as ThemeMode | null;
  return saved && VALID_THEMES.includes(saved) ? saved : 'paper';
}

export function saveTheme(theme: ThemeMode) {
  localStorage.setItem(KEYS.theme, theme);
}

export function loadSoundEnabled(): boolean {
  return localStorage.getItem(KEYS.sound) !== 'off';
}

export function saveSoundEnabled(enabled: boolean) {
  localStorage.setItem(KEYS.sound, enabled ? 'on' : 'off');
}

export function hasOnboarded(): boolean {
  return localStorage.getItem(KEYS.hasPlayedBefore) === '1';
}

export function markOnboarded() {
  localStorage.setItem(KEYS.hasPlayedBefore, '1');
}

export function loadDailyProgress(dayKey: string): DailyProgress | null {
  try {
    const raw = localStorage.getItem(KEYS.dailyPrefix + dayKey);
    if (!raw) return null;
    return JSON.parse(raw) as DailyProgress;
  } catch {
    return null;
  }
}

export function saveDailyProgress(progress: DailyProgress) {
  localStorage.setItem(KEYS.dailyPrefix + progress.dayKey, JSON.stringify(progress));
}

export function updateDailyStreak(dayKey: string): number {
  const last = localStorage.getItem(KEYS.lastDayPlayed);
  let streak = Number(localStorage.getItem(KEYS.streak) || '0');
  if (last === dayKey) return Math.max(1, streak);

  if (last) {
    const [ly, lm, ld] = last.split('-').map(Number);
    const [cy, cm, cd] = dayKey.split('-').map(Number);
    const diffDays = Math.round(
      (Date.UTC(cy, cm - 1, cd) - Date.UTC(ly, lm - 1, ld)) / 86400000
    );
    streak = diffDays === 1 ? streak + 1 : 1;
  } else {
    streak = 1;
  }
  localStorage.setItem(KEYS.lastDayPlayed, dayKey);
  localStorage.setItem(KEYS.streak, String(streak));
  return streak;
}

export function loadDailyStreak(): number {
  return Number(localStorage.getItem(KEYS.streak) || '0');
}

export function loadBestEndless(): { score: number; streak: number } {
  return {
    score: Number(localStorage.getItem(KEYS.bestEndlessScore) || '0'),
    streak: Number(localStorage.getItem(KEYS.bestEndlessStreak) || '0'),
  };
}

export function saveBestEndless(score: number, streak: number) {
  const prev = loadBestEndless();
  if (score > prev.score) localStorage.setItem(KEYS.bestEndlessScore, String(score));
  if (streak > prev.streak) localStorage.setItem(KEYS.bestEndlessStreak, String(streak));
}

export function loadBestBlitz(): { score: number; cuts: number } {
  return {
    score: Number(localStorage.getItem(KEYS.bestBlitzScore) || '0'),
    cuts: Number(localStorage.getItem(KEYS.bestBlitzCuts) || '0'),
  };
}

export function saveBestBlitz(score: number, cuts: number) {
  const prev = loadBestBlitz();
  if (score > prev.score) localStorage.setItem(KEYS.bestBlitzScore, String(score));
  if (cuts > prev.cuts) localStorage.setItem(KEYS.bestBlitzCuts, String(cuts));
}
