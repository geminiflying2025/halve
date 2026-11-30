export interface Vec2 {
  x: number;
  y: number;
}

export type Polygon = Vec2[];

export interface CutLine {
  a: Vec2;
  b: Vec2;
}

export interface Piece {
  id: string;
  outer: Polygon;
  holes: Polygon[];
  area: number;
  labelPoint: Vec2;
  /** Offset and velocity for spring separation animation */
  offset: Vec2;
  targetOffset: Vec2;
  rotation: number;
  targetRotation: number;
  /** Optional accent color index for piece tinting after split */
  tintIndex: number;
}

export type PuzzleKind =
  | 'convex'
  | 'concave'
  | 'ratio'
  | 'cutout'
  | 'triple';

export interface PuzzleDef {
  id: string;
  title: string;
  subtitle: string;
  kind: PuzzleKind;
  /** Target percentages sorted ascending, e.g. [50, 50], [33, 67], [33.33, 33.33, 33.34] */
  targets: number[];
  /** Number of cuts required (1 for 2 pieces, 2 for 3 pieces) */
  cutsRequired: number;
  /** Normalized coordinates in [-1, 1] x [-1, 1] */
  outer: Polygon;
  holes: Polygon[];
  /** Accent palette slot (0..4) */
  colorSlot: number;
}

export type GradeTier = 'PERFECT' | 'RAZOR' | 'GREAT' | 'GOOD' | 'MISS';

export interface RoundResult {
  puzzleId: string;
  title: string;
  kind: PuzzleKind;
  targets: number[];
  /** Actual achieved percentages (sorted to match targets) */
  actuals: number[];
  /** Mean absolute error in percentage points (0.00 = perfect) */
  error: number;
  grade: GradeTier;
  score: number;
}

export type ThemeMode = 'paper' | 'neon';
export type GameMode = 'daily' | 'endless';

export interface DailyProgress {
  dayKey: string;
  dayNumber: number;
  completed: boolean;
  results: RoundResult[];
  avgError: number;
  totalScore: number;
  submitted: boolean;
  percentile?: number;
  totalPlayers?: number;
}

export interface DailyStatsResponse {
  day_key: string;
  total_players: number;
  avg_error: number | null;
  percentile: number | null;
  best_error: number | null;
  rank: number | null;
}

export interface LeaderboardEntry {
  nickname: string;
  score: number;
  streak: number;
  avg_error: number;
  created_at: string;
}
