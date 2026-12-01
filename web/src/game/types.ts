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
  /** Optional 2x density heavy cores inside this piece (each adds +1x area to effective weight) */
  heavyCores: Polygon[];
  /** Effective mass/weight (outerArea - holesArea + heavyCoresArea) */
  area: number;
  labelPoint: Vec2;
  /** Offset and rotation for spring separation animation */
  offset: Vec2;
  targetOffset: Vec2;
  rotation: number;
  targetRotation: number;
  tintIndex: number;
}

export type PuzzleKind =
  | 'convex'
  | 'concave'
  | 'ratio'
  | 'cutout'
  | 'triple'
  | 'pin'
  | 'heavy'
  | 'spin';

export interface PuzzleDef {
  id: string;
  title: string;
  subtitle: string;
  kind: PuzzleKind;
  /** Target percentages sorted ascending, e.g. [50, 50], [33.3, 66.7], [33.33, 33.33, 33.34] */
  targets: number[];
  /** Number of cuts required (1 for 2 pieces, 2 for 3 pieces) */
  cutsRequired: number;
  /** Normalized coordinates in [-1, 1] x [-1, 1] */
  outer: Polygon;
  holes: Polygon[];
  /** Optional 2x density core polygons strictly inside outer */
  heavyCores?: Polygon[];
  /** Optional fixed pivot pin that the cut line must pass through */
  pin?: Vec2;
  /** Optional continuous rotation speed in rad/s (for Kinetic Spin levels) */
  rotationSpeed?: number;
  /** Accent palette slot (0..4) */
  colorSlot: number;
}

export type GradeTier = 'PERFECT' | 'RAZOR' | 'GREAT' | 'GOOD' | 'MISS';

export interface RoundResult {
  puzzleId: string;
  title: string;
  kind: PuzzleKind;
  targets: number[];
  actuals: number[];
  error: number;
  grade: GradeTier;
  score: number;
}

export type ThemeMode = 'paper' | 'neon' | 'washi' | 'blueprint';
export type GameMode = 'daily' | 'endless' | 'blitz';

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
