import type { CutLine, Piece, ThemeMode, Vec2 } from '../game/types.ts';
import { add, getVisibleBorderSegments, scale, sub } from './geometry.ts';

interface PaletteSlot {
  fill: string;
  splitFills: [string, string, string];
  stroke: string;
  glow: string;
  badgeBg: string;
  badgeText: string;
}

const PAPER_PALETTE: PaletteSlot[] = [
  {
    fill: '#D94F30',
    splitFills: ['#DF5B3D', '#C54225', '#EB785A'],
    stroke: '#1C1917',
    glow: 'rgba(217, 79, 48, 0.18)',
    badgeBg: 'rgba(250, 247, 240, 0.94)',
    badgeText: '#1C1917',
  },
  {
    fill: '#275DAD',
    splitFills: ['#346EC1', '#1D4B8F', '#5187D4'],
    stroke: '#1C1917',
    glow: 'rgba(39, 93, 173, 0.18)',
    badgeBg: 'rgba(250, 247, 240, 0.94)',
    badgeText: '#1C1917',
  },
  {
    fill: '#D4922A',
    splitFills: ['#DF9E38', '#BA7B1B', '#EBB55B'],
    stroke: '#1C1917',
    glow: 'rgba(212, 146, 42, 0.2)',
    badgeBg: 'rgba(250, 247, 240, 0.94)',
    badgeText: '#1C1917',
  },
  {
    fill: '#236B56',
    splitFills: ['#2D8067', '#195443', '#449A80'],
    stroke: '#1C1917',
    glow: 'rgba(35, 107, 86, 0.18)',
    badgeBg: 'rgba(250, 247, 240, 0.94)',
    badgeText: '#1C1917',
  },
  {
    fill: '#753B63',
    splitFills: ['#894975', '#5D2C4E', '#A1608C'],
    stroke: '#1C1917',
    glow: 'rgba(117, 59, 99, 0.18)',
    badgeBg: 'rgba(250, 247, 240, 0.94)',
    badgeText: '#1C1917',
  },
];

const NEON_PALETTE: PaletteSlot[] = [
  {
    fill: 'rgba(34, 211, 238, 0.26)',
    splitFills: ['rgba(34, 211, 238, 0.30)', 'rgba(56, 189, 248, 0.20)', 'rgba(103, 232, 249, 0.28)'],
    stroke: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.45)',
    badgeBg: 'rgba(9, 13, 24, 0.88)',
    badgeText: '#E0F9FF',
  },
  {
    fill: 'rgba(244, 63, 94, 0.26)',
    splitFills: ['rgba(244, 63, 94, 0.30)', 'rgba(251, 113, 133, 0.20)', 'rgba(225, 29, 72, 0.30)'],
    stroke: '#FB7185',
    glow: 'rgba(244, 63, 94, 0.45)',
    badgeBg: 'rgba(9, 13, 24, 0.88)',
    badgeText: '#FFE4E8',
  },
  {
    fill: 'rgba(251, 191, 36, 0.25)',
    splitFills: ['rgba(251, 191, 36, 0.30)', 'rgba(245, 158, 11, 0.20)', 'rgba(253, 224, 71, 0.26)'],
    stroke: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.45)',
    badgeBg: 'rgba(9, 13, 24, 0.88)',
    badgeText: '#FEF3C7',
  },
  {
    fill: 'rgba(52, 211, 153, 0.26)',
    splitFills: ['rgba(52, 211, 153, 0.30)', 'rgba(16, 185, 129, 0.20)', 'rgba(110, 231, 183, 0.28)'],
    stroke: '#34D399',
    glow: 'rgba(52, 211, 153, 0.45)',
    badgeBg: 'rgba(9, 13, 24, 0.88)',
    badgeText: '#D1FAE5',
  },
  {
    fill: 'rgba(167, 139, 250, 0.27)',
    splitFills: ['rgba(167, 139, 250, 0.32)', 'rgba(139, 92, 246, 0.21)', 'rgba(196, 181, 253, 0.28)'],
    stroke: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.48)',
    badgeBg: 'rgba(9, 13, 24, 0.88)',
    badgeText: '#EDE9FE',
  },
];

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FlashCut {
  a: Vec2;
  b: Vec2;
  alpha: number;
}

export interface RenderState {
  pieces: Piece[];
  totalArea: number;
  colorSlot: number;
  theme: ThemeMode;
  dragLine: CutLine | null;
  completedCuts: CutLine[];
  showPercentages: boolean;
  revealProgress: number; // 0..1 for animated counter roll-up
  isPerfect: boolean;
  showGuideHint: boolean;
  shakeAmount: number;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private scalePx = 180;
  private centerX = 200;
  private centerY = 200;
  private particles: SparkParticle[] = [];
  private flashCuts: FlashCut[] = [];
  private hintTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.resize();
  }

  public resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const minDim = Math.min(this.width, this.height);
    this.scalePx = minDim * 0.44;
    this.centerX = this.width / 2;
    this.centerY = this.height / 2;
  }

  /** Convert client pointer position to normalized game coordinates [-1, 1]. */
  public clientToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.centerX) / this.scalePx,
      y: (sy - this.centerY) / this.scalePx,
    };
  }

  private worldToScreen(pt: Vec2): Vec2 {
    return {
      x: this.centerX + pt.x * this.scalePx,
      y: this.centerY + pt.y * this.scalePx,
    };
  }

  public spawnCutEffects(
    segments: Array<{ a: Vec2; b: Vec2 }>,
    theme: ThemeMode,
    colorSlot: number,
    isPerfect = false
  ) {
    const palette = (theme === 'neon' ? NEON_PALETTE : PAPER_PALETTE)[colorSlot % 5];
    for (const seg of segments) {
      this.flashCuts.push({ a: seg.a, b: seg.b, alpha: 1 });
      const count = isPerfect ? 26 : 14;
      for (let i = 0; i < count; i++) {
        const t = Math.random();
        const pos = add(seg.a, scale(sub(seg.b, seg.a), t));
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.35 + Math.random() * 1.15) * (isPerfect ? 1.45 : 1);
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: (isPerfect ? 3.5 : 2.3) + Math.random() * 2.5,
          life: 1,
          maxLife: 0.42 + Math.random() * 0.35,
          color: isPerfect
            ? '#F59E0B'
            : theme === 'neon'
              ? palette.stroke
              : i % 2 === 0
                ? palette.fill
                : '#1C1917',
        });
      }
    }
  }

  public spawnPerfectBurst() {
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.15;
      const speed = 0.7 + Math.random() * 1.5;
      this.particles.push({
        x: 0,
        y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 3.5,
        life: 1,
        maxLife: 0.65 + Math.random() * 0.35,
        color: i % 3 === 0 ? '#FBBF24' : i % 3 === 1 ? '#F59E0B' : '#FFFBEB',
      });
    }
  }

  public clearEffects() {
    this.particles = [];
    this.flashCuts = [];
  }

  public update(dt: number, pieces: Piece[]) {
    this.hintTime += dt;
    // Smooth critically-damped spring interpolation for separated pieces
    const lerp = 1 - Math.exp(-dt * 11);
    for (const p of pieces) {
      p.offset.x += (p.targetOffset.x - p.offset.x) * lerp;
      p.offset.y += (p.targetOffset.y - p.offset.y) * lerp;
      p.rotation += (p.targetRotation - p.rotation) * lerp;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-dt * 4.5);
      pt.vy *= Math.exp(-dt * 4.5);
      pt.life -= dt / pt.maxLife;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Fade cut seam flash
    for (let i = this.flashCuts.length - 1; i >= 0; i--) {
      this.flashCuts[i].alpha -= dt * 2.6;
      if (this.flashCuts[i].alpha <= 0) {
        this.flashCuts.splice(i, 1);
      }
    }
  }

  public draw(state: RenderState) {
    const ctx = this.ctx;
    const isNeon = state.theme === 'neon';
    const palette = (isNeon ? NEON_PALETTE : PAPER_PALETTE)[state.colorSlot % 5];

    ctx.save();
    ctx.clearRect(0, 0, this.width, this.height);

    // Subtle micro-shake on impact or invalid cut
    if (state.shakeAmount > 0.01) {
      const sx = (Math.random() - 0.5) * state.shakeAmount * 10;
      const sy = (Math.random() - 0.5) * state.shakeAmount * 10;
      ctx.translate(sx, sy);
    }

    this.drawBackdropGrid(ctx, isNeon, palette);

    // Draw each piece
    const isSplit = state.pieces.length > 1;
    for (let idx = 0; idx < state.pieces.length; idx++) {
      const piece = state.pieces[idx];
      this.drawPiece(ctx, piece, palette, isNeon, isSplit, idx, state.isPerfect);
    }

    // Draw seam flash beams
    for (const fc of this.flashCuts) {
      const sa = this.worldToScreen(fc.a);
      const sb = this.worldToScreen(fc.b);
      ctx.save();
      ctx.strokeStyle = isNeon
        ? `rgba(255, 255, 255, ${fc.alpha})`
        : `rgba(255, 248, 232, ${fc.alpha})`;
      ctx.lineWidth = isNeon ? 5 : 4;
      ctx.lineCap = 'round';
      if (isNeon) {
        ctx.shadowColor = palette.stroke;
        ctx.shadowBlur = 18;
      }
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      ctx.restore();
    }

    // Draw spark particles
    for (const pt of this.particles) {
      const sp = this.worldToScreen({ x: pt.x, y: pt.y });
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      if (isNeon) {
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, pt.size * (0.4 + 0.6 * pt.life), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw animated onboarding hint if player hasn't sliced yet
    if (state.showGuideHint && !state.dragLine && !isSplit) {
      this.drawOnboardingHint(ctx, isNeon);
    }

    // Draw active cutting blade line while dragging
    if (state.dragLine) {
      this.drawDragBlade(ctx, state.dragLine, isNeon, palette);
    }

    // Draw area percentage badges on split pieces
    if (state.showPercentages && state.pieces.length > 1 && state.totalArea > 0) {
      this.drawPercentageBadges(ctx, state, palette, isNeon);
    }

    ctx.restore();
  }

  private drawBackdropGrid(
    ctx: CanvasRenderingContext2D,
    isNeon: boolean,
    palette: PaletteSlot
  ) {
    if (isNeon) {
      const grad = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        10,
        this.centerX,
        this.centerY,
        this.scalePx * 1.45
      );
      grad.addColorStop(0, palette.glow.replace(/0\.\d+\)/, '0.14)'));
      grad.addColorStop(1, 'rgba(9, 11, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Precision architectural drafting dot grid
    const spacing = 26;
    const dotColor = isNeon ? 'rgba(148, 163, 184, 0.14)' : 'rgba(28, 25, 23, 0.09)';
    ctx.fillStyle = dotColor;
    const startX = (this.centerX % spacing) - spacing;
    const startY = (this.centerY % spacing) - spacing;
    for (let y = startY; y < this.height + spacing; y += spacing) {
      for (let x = startX; x < this.width + spacing; x += spacing) {
        ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
      }
    }

    // Faint crosshair tick at center for subtle framing
    ctx.strokeStyle = isNeon ? 'rgba(148, 163, 184, 0.12)' : 'rgba(28, 25, 23, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.centerX - 8, this.centerY);
    ctx.lineTo(this.centerX + 8, this.centerY);
    ctx.moveTo(this.centerX, this.centerY - 8);
    ctx.lineTo(this.centerX, this.centerY + 8);
    ctx.stroke();
  }

  private drawPiece(
    ctx: CanvasRenderingContext2D,
    piece: Piece,
    palette: PaletteSlot,
    isNeon: boolean,
    isSplit: boolean,
    idx: number,
    isPerfect: boolean
  ) {
    ctx.save();

    // Transform around piece's visual center with spring offset + subtle rotation
    const pivot = this.worldToScreen(piece.labelPoint);
    const ox = piece.offset.x * this.scalePx;
    const oy = piece.offset.y * this.scalePx;
    ctx.translate(pivot.x + ox, pivot.y + oy);
    ctx.rotate(piece.rotation);
    ctx.translate(-pivot.x, -pivot.y);

    // Build compound path (outer + holes) for exact even-odd fill
    ctx.beginPath();
    const tracePoly = (poly: Vec2[]) => {
      if (poly.length < 3) return;
      const p0 = this.worldToScreen(poly[0]);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < poly.length; i++) {
        const pi = this.worldToScreen(poly[i]);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.closePath();
    };
    tracePoly(piece.outer);
    for (const hole of piece.holes) {
      tracePoly(hole);
    }

    // Shadow / Glow
    if (isNeon) {
      ctx.shadowColor = isPerfect ? 'rgba(251, 191, 36, 0.7)' : palette.glow;
      ctx.shadowBlur = isPerfect ? 28 : 20;
    } else {
      ctx.shadowColor = 'rgba(28, 25, 23, 0.16)';
      ctx.shadowBlur = isSplit ? 18 : 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = isSplit ? 9 : 6;
    }

    const fill = isSplit
      ? palette.splitFills[idx % palette.splitFills.length]
      : palette.fill;
    ctx.fillStyle = fill;
    ctx.fill('evenodd');

    // Reset shadow for crisp vector border
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Draw exact visible border segments (eliminates phantom strokes across cut holes)
    const borderSegs = getVisibleBorderSegments(piece);
    ctx.beginPath();
    for (const seg of borderSegs) {
      const sa = this.worldToScreen(seg.a);
      const sb = this.worldToScreen(seg.b);
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
    }
    ctx.strokeStyle = isPerfect
      ? isNeon
        ? '#FDE68A'
        : '#D97706'
      : palette.stroke;
    ctx.lineWidth = isNeon ? (isPerfect ? 2.6 : 2.1) : isPerfect ? 2.8 : 2.1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle hole hatch / inner indicator when uncut so players immediately notice cutouts
    if (piece.holes.length > 0 && !isSplit) {
      ctx.save();
      ctx.strokeStyle = isNeon ? 'rgba(255,255,255,0.22)' : 'rgba(28,25,23,0.18)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.25;
      for (const h of piece.holes) {
        const cen = this.worldToScreen(
          h.reduce(
            (acc, p) => ({ x: acc.x + p.x / h.length, y: acc.y + p.y / h.length }),
            { x: 0, y: 0 }
          )
        );
        ctx.beginPath();
        ctx.moveTo(cen.x - 5, cen.y - 5);
        ctx.lineTo(cen.x + 5, cen.y + 5);
        ctx.moveTo(cen.x + 5, cen.y - 5);
        ctx.lineTo(cen.x - 5, cen.y + 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawDragBlade(
    ctx: CanvasRenderingContext2D,
    line: CutLine,
    isNeon: boolean,
    palette: PaletteSlot
  ) {
    const a = this.worldToScreen(line.a);
    const b = this.worldToScreen(line.b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distPx = Math.hypot(dx, dy);
    if (distPx < 4) return;

    const ux = dx / distPx;
    const uy = dy / distPx;
    const ext = Math.max(this.width, this.height) * 1.4;

    ctx.save();
    // Faint infinite laser projection
    ctx.strokeStyle = isNeon ? 'rgba(255, 255, 255, 0.25)' : 'rgba(28, 25, 23, 0.22)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x - ux * ext, a.y - uy * ext);
    ctx.lineTo(b.x + ux * ext, b.y + uy * ext);
    ctx.stroke();

    // Solid primary cut blade between drag endpoints
    ctx.setLineDash([]);
    ctx.strokeStyle = isNeon ? '#FFFFFF' : '#1C1917';
    ctx.lineWidth = isNeon ? 2.6 : 2.4;
    ctx.lineCap = 'round';
    if (isNeon) {
      ctx.shadowColor = palette.stroke;
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Crisp anchor nodes at start and end
    for (const pt of [a, b]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = isNeon ? palette.stroke : '#D94F30';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isNeon ? '#090B14' : '#FAF7F0';
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawOnboardingHint(ctx: CanvasRenderingContext2D, isNeon: boolean) {
    const cycle = (this.hintTime % 2.4) / 2.4;
    // Ease in-out sweep across the shape
    const t = cycle < 0.65 ? cycle / 0.65 : 1;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const alpha = cycle < 0.12 ? cycle / 0.12 : cycle > 0.72 ? Math.max(0, 1 - (cycle - 0.72) / 0.22) : 1;

    const start = this.worldToScreen({ x: -0.95, y: -0.45 });
    const end = this.worldToScreen({ x: 0.95, y: 0.45 });
    const curX = start.x + (end.x - start.x) * eased;
    const curY = start.y + (end.y - start.y) * eased;

    ctx.save();
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeStyle = isNeon ? '#F8FAFC' : '#1C1917';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(curX, curY);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(curX, curY, 6, 0, Math.PI * 2);
    ctx.fillStyle = isNeon ? '#22D3EE' : '#1C1917';
    ctx.fill();
    ctx.restore();
  }

  private drawPercentageBadges(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    palette: PaletteSlot,
    isNeon: boolean
  ) {
    const progress = Math.min(1, Math.max(0, state.revealProgress));
    const eased = 1 - Math.pow(1 - progress, 3);

    for (const piece of state.pieces) {
      const pct = (piece.area / state.totalArea) * 100;
      const displayPct = (pct * eased).toFixed(1) + '%';

      const pos = this.worldToScreen({
        x: piece.labelPoint.x + piece.offset.x,
        y: piece.labelPoint.y + piece.offset.y,
      });

      ctx.save();
      ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
      const metrics = ctx.measureText(displayPct);
      const padX = 10;
      const boxW = metrics.width + padX * 2;
      const boxH = 28;
      const rx = pos.x - boxW / 2;
      const ry = pos.y - boxH / 2;

      // Rounded pill badge
      ctx.beginPath();
      ctx.roundRect(rx, ry, boxW, boxH, 999);
      ctx.fillStyle = palette.badgeBg;
      ctx.shadowColor = isNeon ? 'rgba(0,0,0,0.6)' : 'rgba(28,25,23,0.16)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = state.isPerfect
        ? '#F59E0B'
        : isNeon
          ? 'rgba(255,255,255,0.22)'
          : 'rgba(28,25,23,0.14)';
      ctx.stroke();

      ctx.fillStyle = palette.badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayPct, pos.x, pos.y + 0.5);
      ctx.restore();
    }
  }
}
