import { getOverallRank } from './scoring.ts';
import type { DailyProgress, ThemeMode } from './types.ts';

/**
 * Generates an editorial 1080x1350 PNG Share Poster client-side for viral social sharing.
 */
export function downloadSharePoster(progress: DailyProgress, theme: ThemeMode): void {
  const w = 1080;
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette =
    theme === 'neon'
      ? {
          bg1: '#121B33',
          bg2: '#070911',
          card: 'rgba(18, 26, 48, 0.9)',
          ink: '#F8FAFC',
          soft: '#94A3B8',
          border: 'rgba(148, 163, 184, 0.22)',
          accent: '#22D3EE',
        }
      : theme === 'blueprint'
        ? {
            bg1: '#13315C',
            bg2: '#0B1E3B',
            card: 'rgba(16, 44, 84, 0.88)',
            ink: '#F0F9FF',
            soft: '#BAE6FD',
            border: 'rgba(186, 230, 253, 0.28)',
            accent: '#FDE047',
          }
        : theme === 'washi'
          ? {
              bg1: '#F4F6EC',
              bg2: '#E4E9D8',
              card: '#FAFBF5',
              ink: '#1D241E',
              soft: '#556156',
              border: 'rgba(29, 36, 30, 0.14)',
              accent: '#C84630',
            }
          : {
              bg1: '#FAF7F0',
              bg2: '#EAE2D1',
              card: '#FDFBF6',
              ink: '#1B1815',
              soft: '#5E584F',
              border: 'rgba(27, 24, 21, 0.14)',
              accent: '#D94F30',
            };

  const gradeColors: Record<string, string> = {
    PERFECT: '#F59E0B',
    RAZOR: '#10B981',
    GREAT: '#EAB308',
    GOOD: '#F97316',
    MISS: '#EF4444',
  };

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, palette.bg1);
  bg.addColorStop(1, palette.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural dot matrix
  ctx.fillStyle = palette.border;
  for (let y = 48; y < h; y += 44) {
    for (let x = 48; x < w; x += 44) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Framing border & corner marks
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, w - 112, h - 112);

  // Header brand
  ctx.fillStyle = palette.ink;
  ctx.font = '400 72px "Instrument Serif", Georgia, serif';
  ctx.fillText('HALVE', 104, 166);

  ctx.fillStyle = palette.soft;
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`DAILY № ${String(progress.dayNumber).padStart(2, '0')} · ${progress.dayKey}`, w - 104, 156);
  ctx.textAlign = 'left';

  // Hero Rank Card
  const rank = getOverallRank(progress.avgError);
  ctx.fillStyle = palette.card;
  ctx.beginPath();
  ctx.roundRect(104, 224, w - 208, 250, 32);
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.font = '400 148px "Instrument Serif", Georgia, serif';
  ctx.fillText(rank.letter, 152, 392);

  ctx.fillStyle = palette.ink;
  ctx.font = '400 56px "Instrument Serif", Georgia, serif';
  ctx.fillText(rank.label, 355, 325);

  ctx.fillStyle = palette.soft;
  ctx.font = '600 28px "JetBrains Mono", monospace';
  const pctStr =
    typeof progress.percentile === 'number' && progress.totalPlayers && progress.totalPlayers > 1
      ? `  ·  Top ${Math.max(1, Math.round(100 - progress.percentile))}% Global`
      : '';
  ctx.fillText(`Avg Error ±${progress.avgError.toFixed(2)}%${pctStr}`, 355, 392);

  // 5-Round precision breakdown bars
  let y = 532;
  progress.results.forEach((r, idx) => {
    ctx.fillStyle = palette.card;
    ctx.beginPath();
    ctx.roundRect(104, y, w - 208, 112, 22);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const gColor = gradeColors[r.grade] || palette.accent;
    ctx.fillStyle = gColor;
    ctx.beginPath();
    ctx.arc(146, y + 42, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.ink;
    ctx.font = '600 28px "Space Grotesk", sans-serif';
    ctx.fillText(`0${idx + 1} · ${r.title}`, 172, y + 51);

    ctx.textAlign = 'right';
    ctx.fillStyle = palette.soft;
    ctx.font = '600 24px "JetBrains Mono", monospace';
    const splits = r.actuals.map((v) => `${v.toFixed(1)}%`).join(' / ');
    ctx.fillText(`${splits}  (±${r.error.toFixed(1)}%)`, w - 138, y + 51);
    ctx.textAlign = 'left';

    // Accuracy fill bar
    const barX = 140;
    const barY = y + 78;
    const barW = w - 280;
    ctx.fillStyle = palette.border;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 10, 999);
    ctx.fill();

    const pct = Math.max(0.08, Math.min(1, 1 - r.error / 12.5));
    ctx.fillStyle = gColor;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * pct, 10, 999);
    ctx.fill();

    y += 130;
  });

  // Footer CTA
  ctx.fillStyle = palette.soft;
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CAN YOU SLICE IT EXACTLY IN HALF?', w / 2, h - 126);
  ctx.fillStyle = palette.accent;
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText('halve.chenchen.city', w / 2, h - 84);

  const link = document.createElement('a');
  link.download = `halve-daily-${progress.dayNumber}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
