import type { DailyProgress, GradeTier, PuzzleDef, RoundResult } from './types.ts';

/**
 * Evaluates a completed cut against the puzzle's target percentages.
 * Both actuals and targets are sorted ascending for optimal alignment.
 */
export function evaluateCut(puzzle: PuzzleDef, pieceAreas: number[]): RoundResult {
  const total = pieceAreas.reduce((s, a) => s + a, 0);
  const actuals = pieceAreas
    .map((a) => (total > 0 ? (a / total) * 100 : 0))
    .sort((a, b) => a - b);
  const targets = [...puzzle.targets].sort((a, b) => a - b);

  // Mean absolute deviation across all pieces
  let sumErr = 0;
  for (let i = 0; i < targets.length; i++) {
    const act = actuals[i] ?? 0;
    sumErr += Math.abs(act - targets[i]);
  }
  const error = Number((sumErr / targets.length).toFixed(2));

  // Grade thresholds (slightly more forgiving on 3-way splits)
  const scale = puzzle.cutsRequired > 1 ? 1.25 : 1.0;
  let grade: GradeTier;
  if (error <= 0.25 * scale) {
    grade = 'PERFECT';
  } else if (error <= 1.1 * scale) {
    grade = 'RAZOR';
  } else if (error <= 2.8 * scale) {
    grade = 'GREAT';
  } else if (error <= 5.5 * scale) {
    grade = 'GOOD';
  } else {
    grade = 'MISS';
  }

  // Precision score 0..1000
  const rawScore = Math.max(0, Math.round(1000 * Math.exp(-error / (4.2 * scale))));
  const bonus = grade === 'PERFECT' ? 150 : grade === 'RAZOR' ? 50 : 0;
  const score = Math.min(1000, rawScore + bonus);

  return {
    puzzleId: puzzle.id,
    title: puzzle.title,
    kind: puzzle.kind,
    targets,
    actuals: actuals.map((v) => Number(v.toFixed(1))),
    error,
    grade,
    score,
  };
}

export function getOverallRank(avgError: number): {
  letter: string;
  label: string;
} {
  if (avgError <= 0.45) return { letter: 'S+', label: 'Laser Surgeon' };
  if (avgError <= 1.0) return { letter: 'S', label: 'Master Cutter' };
  if (avgError <= 2.0) return { letter: 'A', label: 'Sharp Eye' };
  if (avgError <= 3.5) return { letter: 'B', label: 'Steady Hand' };
  if (avgError <= 5.5) return { letter: 'C', label: 'Getting Close' };
  return { letter: 'D', label: 'Wild Blade' };
}

export function gradeEmoji(grade: GradeTier): string {
  switch (grade) {
    case 'PERFECT':
      return '💎';
    case 'RAZOR':
      return '🟩';
    case 'GREAT':
      return '🟨';
    case 'GOOD':
      return '🟧';
    case 'MISS':
      return '🟥';
  }
}

export function buildShareText(progress: DailyProgress, shareUrl: string): string {
  const rank = getOverallRank(progress.avgError);
  const lines: string[] = [
    `HALVE #${progress.dayNumber} ✂️`,
    `Avg Error: ${progress.avgError.toFixed(2)}% · Rank ${rank.letter}`,
  ];

  if (typeof progress.percentile === 'number' && progress.totalPlayers && progress.totalPlayers > 1) {
    const topPct = Math.max(1, Math.round(100 - progress.percentile));
    lines.push(`Global: Top ${topPct}% today`);
  }

  lines.push('');
  progress.results.forEach((r, idx) => {
    const splits = r.actuals.map((v) => `${v.toFixed(1)}%`).join(' | ');
    const tag = r.grade === 'PERFECT' ? ' PERFECT!' : '';
    lines.push(`${idx + 1}. ${gradeEmoji(r.grade)} ${splits}${tag}`);
  });

  lines.push('');
  lines.push(shareUrl);
  return lines.join('\n');
}
