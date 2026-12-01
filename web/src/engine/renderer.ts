import type { CutLine, GradeTier, Piece, ThemeMode, Vec2 } from '../game/types.ts';
import {
  add,
  getBounds,
  getLiveCutSegments,
  getVisibleBorderSegments,
  normalize,
  scale,
  sub,
} from './geometry.ts';

interface PaletteSlot {
  /** Top-left lit stop -> bottom-right shade stop */
  gradLight: string;
  gradDark: string;
  splitPairs: Array<[string, string]>;
  stroke: string;
  innerHighlight: string;
  glow: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
}

const PAPER_PALETTE: PaletteSlot[] = [
  {
    gradLight: '#E86846',
    gradDark: '#C43D21',
    splitPairs: [
      ['#EA7151', '#C84326'],
      ['#D95232', '#AD3219'],
      ['#F18868', '#D15536'],
    ],
    stroke: '#1B1815',
    innerHighlight: 'rgba(255, 248, 236, 0.34)',
    glow: 'rgba(217, 79, 48, 0.22)',
    accent: '#D94F30',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
  {
    gradLight: '#3D78CA',
    gradDark: '#1E4C91',
    splitPairs: [
      ['#4682D4', '#23559E'],
      ['#2E65B5', '#173E7A'],
      ['#6397DF', '#336AB9'],
    ],
    stroke: '#1B1815',
    innerHighlight: 'rgba(240, 247, 255, 0.34)',
    glow: 'rgba(39, 93, 173, 0.22)',
    accent: '#275DAD',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
  {
    gradLight: '#E8AC3F',
    gradDark: '#BC7E1A',
    splitPairs: [
      ['#ECB44C', '#C4861F'],
      ['#D99728', '#A66B12'],
      ['#F2C56A', '#D1932C'],
    ],
    stroke: '#1B1815',
    innerHighlight: 'rgba(255, 252, 236, 0.42)',
    glow: 'rgba(212, 146, 42, 0.24)',
    accent: '#C9891E',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
  {
    gradLight: '#32896F',
    gradDark: '#195443',
    splitPairs: [
      ['#3A9479', '#1E614E'],
      ['#26725B', '#134436'],
      ['#52AB90', '#2B7D65'],
    ],
    stroke: '#1B1815',
    innerHighlight: 'rgba(236, 255, 248, 0.32)',
    glow: 'rgba(35, 107, 86, 0.22)',
    accent: '#236B56',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
  {
    gradLight: '#96507F',
    gradDark: '#5B294B',
    splitPairs: [
      ['#A05989', '#663055'],
      ['#823F6D', '#4B203D'],
      ['#B46F9E', '#7A3D66'],
    ],
    stroke: '#1B1815',
    innerHighlight: 'rgba(255, 242, 250, 0.30)',
    glow: 'rgba(117, 59, 99, 0.22)',
    accent: '#7D3E69',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
];

const NEON_PALETTE: PaletteSlot[] = [
  {
    gradLight: 'rgba(56, 232, 255, 0.38)',
    gradDark: 'rgba(14, 116, 144, 0.22)',
    splitPairs: [
      ['rgba(56, 232, 255, 0.42)', 'rgba(14, 116, 144, 0.22)'],
      ['rgba(56, 189, 248, 0.34)', 'rgba(12, 74, 110, 0.20)'],
      ['rgba(103, 232, 249, 0.40)', 'rgba(21, 94, 117, 0.24)'],
    ],
    stroke: '#38E8FF',
    innerHighlight: 'rgba(224, 251, 255, 0.65)',
    glow: 'rgba(34, 211, 238, 0.55)',
    accent: '#22D3EE',
    badgeBg: 'rgba(8, 12, 24, 0.90)',
    badgeText: '#ECFEFF',
  },
  {
    gradLight: 'rgba(251, 113, 133, 0.40)',
    gradDark: 'rgba(159, 18, 57, 0.22)',
    splitPairs: [
      ['rgba(251, 113, 133, 0.44)', 'rgba(159, 18, 57, 0.22)'],
      ['rgba(244, 63, 94, 0.34)', 'rgba(136, 19, 55, 0.20)'],
      ['rgba(253, 164, 175, 0.38)', 'rgba(190, 18, 60, 0.24)'],
    ],
    stroke: '#FB7185',
    innerHighlight: 'rgba(255, 228, 234, 0.65)',
    glow: 'rgba(244, 63, 94, 0.55)',
    accent: '#FB7185',
    badgeBg: 'rgba(8, 12, 24, 0.90)',
    badgeText: '#FFF1F2',
  },
  {
    gradLight: 'rgba(253, 224, 71, 0.36)',
    gradDark: 'rgba(180, 83, 9, 0.22)',
    splitPairs: [
      ['rgba(253, 224, 71, 0.40)', 'rgba(180, 83, 9, 0.22)'],
      ['rgba(251, 191, 36, 0.32)', 'rgba(146, 64, 14, 0.20)'],
      ['rgba(254, 240, 138, 0.38)', 'rgba(180, 83, 9, 0.22)'],
    ],
    stroke: '#FCD34D',
    innerHighlight: 'rgba(254, 249, 195, 0.65)',
    glow: 'rgba(251, 191, 36, 0.52)',
    accent: '#FBBF24',
    badgeBg: 'rgba(8, 12, 24, 0.90)',
    badgeText: '#FEFCE8',
  },
  {
    gradLight: 'rgba(52, 211, 153, 0.38)',
    gradDark: 'rgba(6, 95, 70, 0.22)',
    splitPairs: [
      ['rgba(52, 211, 153, 0.42)', 'rgba(6, 95, 70, 0.22)'],
      ['rgba(16, 185, 129, 0.32)', 'rgba(6, 78, 59, 0.20)'],
      ['rgba(110, 231, 183, 0.38)', 'rgba(4, 120, 87, 0.24)'],
    ],
    stroke: '#34D399',
    innerHighlight: 'rgba(209, 250, 229, 0.65)',
    glow: 'rgba(52, 211, 153, 0.55)',
    accent: '#34D399',
    badgeBg: 'rgba(8, 12, 24, 0.90)',
    badgeText: '#ECFDF5',
  },
  {
    gradLight: 'rgba(196, 181, 253, 0.40)',
    gradDark: 'rgba(91, 33, 182, 0.24)',
    splitPairs: [
      ['rgba(196, 181, 253, 0.44)', 'rgba(91, 33, 182, 0.24)'],
      ['rgba(167, 139, 250, 0.34)', 'rgba(76, 29, 149, 0.22)'],
      ['rgba(221, 214, 254, 0.38)', 'rgba(109, 40, 217, 0.24)'],
    ],
    stroke: '#C4B5FD',
    innerHighlight: 'rgba(245, 243, 255, 0.68)',
    glow: 'rgba(167, 139, 250, 0.56)',
    accent: '#A78BFA',
    badgeBg: 'rgba(8, 12, 24, 0.90)',
    badgeText: '#F5F3FF',
  },
];

interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  shape: 'tri' | 'diamond' | 'dot';
  life: number;
  maxLife: number;
  color: string;
}

interface FlashCut {
  a: Vec2;
  b: Vec2;
  alpha: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

export interface IdealCutOverlay {
  a: Vec2;
  b: Vec2;
  targetPct: number;
}

export interface RenderState {
  pieces: Piece[];
  totalArea: number;
  colorSlot: number;
  theme: ThemeMode;
  dragLine: CutLine | null;
  completedCuts: CutLine[];
  idealCut: IdealCutOverlay | null;
  showPercentages: boolean;
  revealProgress: number;
  entranceProgress: number; // 0..1 elastic entrance for fresh shape
  isPerfect: boolean;
  grade: GradeTier | null;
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
  private particles: ShardParticle[] = [];
  private flashCuts: FlashCut[] = [];
  private rings: ShockRing[] = [];
  private elapsed = 0;

  private paperGrainPattern: CanvasPattern | null = null;
  private darkGrainPattern: CanvasPattern | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.buildGrainPatterns();
    this.resize();
  }

  /** Procedurally builds fine organic archival paper & subtle glass micro-grain tiles. */
  private buildGrainPatterns() {
    const size = 128;

    // Warm paper tactile fiber/stipple grain
    const pCanvas = document.createElement('canvas');
    pCanvas.width = size;
    pCanvas.height = size;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      const img = pCtx.createImageData(size, size);
      const d = img.data;
      let seed = 4219;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < d.length; i += 4) {
        const v = rand();
        if (v > 0.52) {
          d[i] = 28;
          d[i + 1] = 24;
          d[i + 2] = 19;
          d[i + 3] = Math.floor((v - 0.52) * 26);
        } else {
          d[i] = 255;
          d[i + 1] = 252;
          d[i + 2] = 244;
          d[i + 3] = Math.floor((0.52 - v) * 20);
        }
      }
      pCtx.putImageData(img, 0, 0);
      this.paperGrainPattern = this.ctx.createPattern(pCanvas, 'repeat');
    }

    // Subtle dark micro-grain for obsidian glass depth
    const dCanvas = document.createElement('canvas');
    dCanvas.width = size;
    dCanvas.height = size;
    const dCtx = dCanvas.getContext('2d');
    if (dCtx) {
      const img = dCtx.createImageData(size, size);
      const d = img.data;
      let seed = 9187;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < d.length; i += 4) {
        const v = rand();
        d[i] = 200;
        d[i + 1] = 220;
        d[i + 2] = 255;
        d[i + 3] = v > 0.78 ? Math.floor((v - 0.78) * 38) : 0;
      }
      dCtx.putImageData(img, 0, 0);
      this.darkGrainPattern = this.ctx.createPattern(dCanvas, 'repeat');
    }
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
    this.scalePx = minDim * 0.43;
    this.centerX = this.width / 2;
    this.centerY = this.height / 2;
  }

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

    if (segments.length > 0) {
      const midSeg = segments[Math.floor(segments.length / 2)];
      const mid = {
        x: (midSeg.a.x + midSeg.b.x) * 0.5,
        y: (midSeg.a.y + midSeg.b.y) * 0.5,
      };
      this.rings.push({
        x: mid.x,
        y: mid.y,
        radius: 0.04,
        maxRadius: isPerfect ? 1.15 : 0.58,
        alpha: isPerfect ? 0.95 : 0.55,
        color: isPerfect ? '#F59E0B' : palette.accent,
        lineWidth: isPerfect ? 3.2 : 1.8,
      });
    }

    for (const seg of segments) {
      this.flashCuts.push({ a: seg.a, b: seg.b, alpha: 1 });
      const segDir = normalize(sub(seg.b, seg.a));
      const segNorm = { x: -segDir.y, y: segDir.x };
      const count = isPerfect ? 28 : 16;
      for (let i = 0; i < count; i++) {
        const t = Math.random();
        const pos = add(seg.a, scale(sub(seg.b, seg.a), t));
        const side = i % 2 === 0 ? 1 : -1;
        const spread = (Math.random() - 0.5) * 0.9;
        const speed = (0.35 + Math.random() * 1.15) * (isPerfect ? 1.45 : 1);
        const vx = (segNorm.x * side * 0.75 + segDir.x * spread) * speed;
        const vy = (segNorm.y * side * 0.75 + segDir.y * spread) * speed;
        const shapes: Array<'tri' | 'diamond' | 'dot'> = ['tri', 'diamond', 'dot'];
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx,
          vy,
          size: (isPerfect ? 4.4 : 3.2) + Math.random() * 3.4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          shape: shapes[i % shapes.length],
          life: 1,
          maxLife: 0.48 + Math.random() * 0.4,
          color: isPerfect
            ? i % 2 === 0
              ? '#FBBF24'
              : '#FEF3C7'
            : theme === 'neon'
              ? i % 3 === 0
                ? '#FFFFFF'
                : palette.stroke
              : i % 3 === 0
                ? '#FAF7F0'
                : i % 2 === 0
                  ? palette.gradLight
                  : '#1B1815',
        });
      }
    }
  }

  public spawnPerfectBurst() {
    this.rings.push({
      x: 0,
      y: 0,
      radius: 0.1,
      maxRadius: 1.35,
      alpha: 0.85,
      color: '#FBBF24',
      lineWidth: 2.2,
    });
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2 + Math.random() * 0.15;
      const speed = 0.75 + Math.random() * 1.55;
      this.particles.push({
        x: 0,
        y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3.5 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        shape: i % 2 === 0 ? 'diamond' : 'tri',
        life: 1,
        maxLife: 0.7 + Math.random() * 0.45,
        color: i % 3 === 0 ? '#FBBF24' : i % 3 === 1 ? '#F59E0B' : '#FFFBEB',
      });
    }
  }

  public clearEffects() {
    this.particles = [];
    this.flashCuts = [];
    this.rings = [];
  }

  public update(dt: number, pieces: Piece[]) {
    this.elapsed += dt;
    const lerp = 1 - Math.exp(-dt * 11.5);
    for (const p of pieces) {
      p.offset.x += (p.targetOffset.x - p.offset.x) * lerp;
      p.offset.y += (p.targetOffset.y - p.offset.y) * lerp;
      p.rotation += (p.targetRotation - p.rotation) * lerp;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-dt * 3.8);
      pt.vy *= Math.exp(-dt * 3.8);
      pt.rot += pt.vrot * dt;
      pt.life -= dt / pt.maxLife;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.flashCuts.length - 1; i >= 0; i--) {
      this.flashCuts[i].alpha -= dt * 2.4;
      if (this.flashCuts[i].alpha <= 0) this.flashCuts.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.radius += (r.maxRadius - r.radius) * (1 - Math.exp(-dt * 6.5));
      r.alpha -= dt * 1.45;
      if (r.alpha <= 0) this.rings.splice(i, 1);
    }
  }

  public draw(state: RenderState) {
    const ctx = this.ctx;
    const isNeon = state.theme === 'neon';
    const palette = (isNeon ? NEON_PALETTE : PAPER_PALETTE)[state.colorSlot % 5];

    ctx.save();
    ctx.clearRect(0, 0, this.width, this.height);

    if (state.shakeAmount > 0.01) {
      const sx = (Math.random() - 0.5) * state.shakeAmount * 9;
      const sy = (Math.random() - 0.5) * state.shakeAmount * 9;
      ctx.translate(sx, sy);
    }

    this.drawDraftingStage(ctx, isNeon, palette, Boolean(state.dragLine));

    // Shockwave rings behind separated pieces
    for (const ring of this.rings) {
      const center = this.worldToScreen({ x: ring.x, y: ring.y });
      ctx.save();
      ctx.globalAlpha = Math.max(0, ring.alpha);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth;
      if (isNeon) {
        ctx.shadowColor = ring.color;
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.arc(center.x, center.y, ring.radius * this.scalePx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ideal cut ghost reference line (drawn softly beneath pieces after a 1-cut round)
    if (state.idealCut && state.showPercentages) {
      this.drawIdealCutReference(ctx, state.idealCut, isNeon, state.revealProgress);
    }

    // Apply elastic entrance transform for fresh shapes
    const ent = Math.min(1, Math.max(0, state.entranceProgress));
    const entScale = ent >= 1 ? 1 : 1 - Math.pow(1 - ent, 3) * 0.14;
    const entRot = ent >= 1 ? 0 : (1 - ent) * (1 - ent) * -0.055;
    const entAlpha = Math.min(1, ent * 1.8);

    ctx.save();
    ctx.globalAlpha = entAlpha;
    if (ent < 1) {
      ctx.translate(this.centerX, this.centerY);
      ctx.scale(entScale, entScale);
      ctx.rotate(entRot);
      ctx.translate(-this.centerX, -this.centerY);
    }

    const isSplit = state.pieces.length > 1;
    for (let idx = 0; idx < state.pieces.length; idx++) {
      this.drawPiece(ctx, state.pieces[idx], palette, isNeon, isSplit, idx, state.isPerfect);
    }
    ctx.restore();

    // Seam flash beams
    for (const fc of this.flashCuts) {
      const sa = this.worldToScreen(fc.a);
      const sb = this.worldToScreen(fc.b);
      ctx.save();
      ctx.strokeStyle = isNeon
        ? `rgba(255, 255, 255, ${fc.alpha})`
        : `rgba(255, 250, 238, ${fc.alpha})`;
      ctx.lineWidth = isNeon ? 5.5 : 4.2;
      ctx.lineCap = 'round';
      if (isNeon) {
        ctx.shadowColor = palette.stroke;
        ctx.shadowBlur = 22;
      }
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      ctx.restore();
    }

    // Spinning physical shard particles
    for (const pt of this.particles) {
      const sp = this.worldToScreen({ x: pt.x, y: pt.y });
      const sz = pt.size * (0.35 + 0.65 * pt.life);
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.translate(sp.x, sp.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (isNeon) {
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      if (pt.shape === 'tri') {
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.85, sz * 0.7);
        ctx.lineTo(-sz * 0.85, sz * 0.7);
        ctx.closePath();
      } else if (pt.shape === 'diamond') {
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.65, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.65, 0);
        ctx.closePath();
      } else {
        ctx.arc(0, 0, sz * 0.55, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }

    // Animated onboarding cue
    if (state.showGuideHint && !state.dragLine && !isSplit) {
      this.drawOnboardingHint(ctx, isNeon, palette);
    }

    // Live cutting blade + exact boundary piercing sparks
    if (state.dragLine) {
      const liveChords = getLiveCutSegments(state.pieces, state.dragLine);
      this.drawDragBlade(ctx, state.dragLine, liveChords, isNeon, palette);
    }

    // Animated floating percentage badges
    if (state.showPercentages && state.pieces.length > 1 && state.totalArea > 0) {
      this.drawPercentageBadges(ctx, state, palette, isNeon);
    }

    ctx.restore();
  }

  private drawDraftingStage(
    ctx: CanvasRenderingContext2D,
    isNeon: boolean,
    palette: PaletteSlot,
    isDragging: boolean
  ) {
    // 1. Subtle ambient glow
    if (isNeon) {
      const pulse = 0.14 + Math.sin(this.elapsed * 1.6) * 0.03 + (isDragging ? 0.05 : 0);
      const grad = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        12,
        this.centerX,
        this.centerY,
        this.scalePx * 1.55
      );
      grad.addColorStop(0, palette.glow.replace(/0\.\d+\)/, `${pulse.toFixed(2)})`));
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
      grad.addColorStop(1, 'rgba(6, 9, 18, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    } else {
      // Soft gallery paper vignette (bright warm center, subtly deeper edges)
      const vig = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        this.scalePx * 0.25,
        this.centerX,
        this.centerY,
        Math.max(this.width, this.height) * 0.72
      );
      vig.addColorStop(0, 'rgba(255, 253, 248, 0.55)');
      vig.addColorStop(1, 'rgba(220, 210, 192, 0.24)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 2. Tactile grain overlay on the drafting surface
    const grain = isNeon ? this.darkGrainPattern : this.paperGrainPattern;
    if (grain) {
      ctx.save();
      ctx.globalAlpha = isNeon ? 0.5 : 0.75;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 3. Precision dot matrix
    const spacing = 28;
    ctx.fillStyle = isNeon ? 'rgba(148, 163, 184, 0.13)' : 'rgba(27, 24, 21, 0.095)';
    const startX = (this.centerX % spacing) - spacing;
    const startY = (this.centerY % spacing) - spacing;
    for (let y = startY; y < this.height + spacing; y += spacing) {
      for (let x = startX; x < this.width + spacing; x += spacing) {
        ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
      }
    }

    // 4. Delicate architectural compass circle & cardinal ticks framing the shape
    const ringR = this.scalePx * 0.94;
    ctx.save();
    ctx.strokeStyle = isNeon ? 'rgba(148, 163, 184, 0.11)' : 'rgba(27, 24, 21, 0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 12 delicate radial degree ticks around the compass ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const major = i % 3 === 0;
      const r0 = ringR - (major ? 5 : 2.5);
      const r1 = ringR + (major ? 5 : 2.5);
      ctx.beginPath();
      ctx.moveTo(this.centerX + Math.cos(a) * r0, this.centerY + Math.sin(a) * r0);
      ctx.lineTo(this.centerX + Math.cos(a) * r1, this.centerY + Math.sin(a) * r1);
      ctx.stroke();
    }

    // 5. Four Swiss printmaking corner registration marks
    const m = 18;
    const arm = 10;
    ctx.strokeStyle = isNeon ? 'rgba(148, 163, 184, 0.24)' : 'rgba(27, 24, 21, 0.18)';
    ctx.lineWidth = 1;
    const corners: Array<[number, number, number, number]> = [
      [m, m, 1, 1],
      [this.width - m, m, -1, 1],
      [m, this.height - m, 1, -1],
      [this.width - m, this.height - m, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
    }
    ctx.stroke();
    ctx.restore();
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

    const pivot = this.worldToScreen(piece.labelPoint);
    const ox = piece.offset.x * this.scalePx;
    const oy = piece.offset.y * this.scalePx;
    ctx.translate(pivot.x + ox, pivot.y + oy);
    ctx.rotate(piece.rotation);
    ctx.translate(-pivot.x, -pivot.y);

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

    const buildCompoundPath = () => {
      ctx.beginPath();
      tracePoly(piece.outer);
      for (const hole of piece.holes) tracePoly(hole);
    };

    // Bounds in screen space for studio directional gradient
    const b = getBounds(piece.outer);
    const tl = this.worldToScreen({ x: b.minX, y: b.minY });
    const br = this.worldToScreen({ x: b.maxX, y: b.maxY });

    const [lightStop, darkStop] = isSplit
      ? palette.splitPairs[idx % palette.splitPairs.length]
      : [palette.gradLight, palette.gradDark];

    const fillGrad = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
    fillGrad.addColorStop(0, lightStop);
    fillGrad.addColorStop(1, darkStop);

    // 1. Multi-layered physical shadow (ambient + contact)
    buildCompoundPath();
    if (isNeon) {
      ctx.shadowColor = isPerfect ? 'rgba(251, 191, 36, 0.75)' : palette.glow;
      ctx.shadowBlur = isPerfect ? 34 : 24;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
    } else {
      // Ambient gallery shadow
      ctx.save();
      ctx.shadowColor = 'rgba(27, 24, 21, 0.14)';
      ctx.shadowBlur = isSplit ? 28 : 22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = isSplit ? 14 : 10;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
      ctx.restore();

      // Tight contact shadow for 350gsm card thickness
      ctx.save();
      ctx.shadowColor = 'rgba(27, 24, 21, 0.18)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2.5;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 2. Clipped interior surface finish (cotton paper fiber OR frosted neon glass specular sweep)
    ctx.save();
    buildCompoundPath();
    ctx.clip('evenodd');

    if (isNeon) {
      // Diagonal glass specular reflection band across top-left face
      const spec = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      spec.addColorStop(0.28, 'rgba(255, 255, 255, 0.05)');
      spec.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
      spec.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = spec;
      ctx.fillRect(tl.x - 10, tl.y - 10, br.x - tl.x + 20, br.y - tl.y + 20);
    } else if (this.paperGrainPattern) {
      // Overlay cotton paper grain on colored card stock
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = this.paperGrainPattern;
      ctx.fillRect(tl.x - 10, tl.y - 10, br.x - tl.x + 20, br.y - tl.y + 20);
    }

    // Subtle inner top-left rim bevel highlight
    ctx.globalAlpha = 1;
    ctx.translate(1.4, 1.4);
    buildCompoundPath();
    ctx.strokeStyle = palette.innerHighlight;
    ctx.lineWidth = isNeon ? 1.8 : 2.2;
    ctx.stroke();
    ctx.restore();

    // 3. Subtle architectural void hatching inside uncut cutout holes
    if (piece.holes.length > 0 && !isSplit) {
      for (const hole of piece.holes) {
        ctx.save();
        ctx.beginPath();
        tracePoly(hole);
        ctx.clip();
        const hb = getBounds(hole);
        const htl = this.worldToScreen({ x: hb.minX, y: hb.minY });
        const hbr = this.worldToScreen({ x: hb.maxX, y: hb.maxY });
        ctx.strokeStyle = isNeon
          ? 'rgba(148, 163, 184, 0.22)'
          : 'rgba(27, 24, 21, 0.14)';
        ctx.lineWidth = 1;
        const step = 8;
        ctx.beginPath();
        for (let d = htl.x - (hbr.y - htl.y); d < hbr.x + (hbr.y - htl.y); d += step) {
          ctx.moveTo(d, htl.y);
          ctx.lineTo(d + (hbr.y - htl.y), hbr.y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Crisp exact outer/hole contour stroke (zero phantom strokes across cut holes)
    const borderSegs = getVisibleBorderSegments(piece);
    const traceBorder = () => {
      ctx.beginPath();
      for (const seg of borderSegs) {
        const sa = this.worldToScreen(seg.a);
        const sb = this.worldToScreen(seg.b);
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
      }
    };

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (isNeon) {
      // Soft outer neon bloom pass
      traceBorder();
      ctx.strokeStyle = isPerfect ? '#FBBF24' : palette.stroke;
      ctx.lineWidth = isPerfect ? 3.2 : 2.4;
      ctx.shadowColor = isPerfect ? '#FBBF24' : palette.glow;
      ctx.shadowBlur = isPerfect ? 18 : 12;
      ctx.stroke();

      // Razor-sharp white-tinted core hairline
      ctx.shadowBlur = 0;
      traceBorder();
      ctx.strokeStyle = isPerfect
        ? 'rgba(255, 251, 235, 0.92)'
        : 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    } else {
      traceBorder();
      ctx.strokeStyle = isPerfect ? '#C9891E' : palette.stroke;
      ctx.lineWidth = isPerfect ? 2.6 : 1.9;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawIdealCutReference(
    ctx: CanvasRenderingContext2D,
    ideal: IdealCutOverlay,
    isNeon: boolean,
    revealProgress: number
  ) {
    const alpha = Math.min(1, Math.max(0, (revealProgress - 0.25) / 0.75)) * 0.72;
    if (alpha <= 0.01) return;

    const sa = this.worldToScreen(ideal.a);
    const sb = this.worldToScreen(ideal.b);
    const color = isNeon ? '#FBBF24' : '#B45309';

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
    ctx.stroke();

    // Small crisp "IDEAL 50%" micro-tag at the top-most endpoint
    const topPt = sa.y <= sb.y ? sa : sb;
    ctx.setLineDash([]);
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const label = `IDEAL ${Math.round(ideal.targetPct)}%`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = isNeon ? 'rgba(9, 13, 24, 0.9)' : 'rgba(250, 247, 240, 0.94)';
    ctx.beginPath();
    ctx.roundRect(topPt.x - w / 2, topPt.y - 18, w, 18, 999);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, topPt.x, topPt.y - 8.5);
    ctx.restore();
  }

  private drawDragBlade(
    ctx: CanvasRenderingContext2D,
    line: CutLine,
    liveChords: Array<{ a: Vec2; b: Vec2 }>,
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
    // 1. Faint infinite drafting guide
    ctx.strokeStyle = isNeon ? 'rgba(255, 255, 255, 0.20)' : 'rgba(27, 24, 21, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x - ux * ext, a.y - uy * ext);
    ctx.lineTo(b.x + ux * ext, b.y + uy * ext);
    ctx.stroke();

    // 2. Primary blade cord between user's anchor endpoints
    ctx.setLineDash([]);
    ctx.strokeStyle = isNeon ? 'rgba(255, 255, 255, 0.75)' : 'rgba(27, 24, 21, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // 3. Illuminated internal tension seam & diamond piercing markers where blade crosses the shape!
    for (const chord of liveChords) {
      const ca = this.worldToScreen(chord.a);
      const cb = this.worldToScreen(chord.b);

      ctx.save();
      ctx.strokeStyle = isNeon ? '#FFFFFF' : '#FFFDF8';
      ctx.lineWidth = isNeon ? 3.2 : 2.8;
      if (isNeon) {
        ctx.shadowColor = palette.stroke;
        ctx.shadowBlur = 18;
      } else {
        ctx.shadowColor = 'rgba(27, 24, 21, 0.35)';
        ctx.shadowBlur = 6;
      }
      ctx.beginPath();
      ctx.moveTo(ca.x, ca.y);
      ctx.lineTo(cb.x, cb.y);
      ctx.stroke();

      // Piercing diamond nodes at entry & exit
      for (const edgePt of [ca, cb]) {
        ctx.save();
        ctx.translate(edgePt.x, edgePt.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isNeon ? palette.stroke : '#1B1815';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeStyle = isNeon ? '#FFFFFF' : '#FAF7F0';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 8);
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Sculpted precision crosshair handles at drag start & end
    for (const pt of [a, b]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = isNeon ? 'rgba(9, 11, 20, 0.85)' : 'rgba(250, 247, 240, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = isNeon ? palette.stroke : palette.accent;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = isNeon ? '#FFFFFF' : '#1B1815';
      ctx.fill();
    }

    ctx.restore();
  }

  private drawOnboardingHint(
    ctx: CanvasRenderingContext2D,
    isNeon: boolean,
    palette: PaletteSlot
  ) {
    const cycle = (this.elapsed % 2.6) / 2.6;
    const t = cycle < 0.65 ? cycle / 0.65 : 1;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const alpha =
      cycle < 0.12
        ? cycle / 0.12
        : cycle > 0.72
          ? Math.max(0, 1 - (cycle - 0.72) / 0.22)
          : 1;

    const start = this.worldToScreen({ x: -0.92, y: -0.42 });
    const end = this.worldToScreen({ x: 0.92, y: 0.42 });
    const curX = start.x + (end.x - start.x) * eased;
    const curY = start.y + (end.y - start.y) * eased;

    ctx.save();
    ctx.globalAlpha = alpha * 0.82;
    ctx.strokeStyle = isNeon ? '#FFFFFF' : '#1B1815';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(curX, curY);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(curX, curY, 9, 0, Math.PI * 2);
    ctx.fillStyle = isNeon ? 'rgba(56, 232, 255, 0.2)' : 'rgba(217, 79, 48, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = isNeon ? palette.stroke : palette.accent;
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
    // Elastic pop-in scale for badges
    const popScale = progress < 1 ? 0.76 + 0.24 * Math.sin((progress * Math.PI) / 2) : 1;

    for (const piece of state.pieces) {
      const pct = (piece.area / state.totalArea) * 100;
      const displayPct = (pct * eased).toFixed(1) + '%';

      const pos = this.worldToScreen({
        x: piece.labelPoint.x + piece.offset.x,
        y: piece.labelPoint.y + piece.offset.y,
      });

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.scale(popScale, popScale);

      ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
      const metrics = ctx.measureText(displayPct);
      const padX = 12;
      const boxW = metrics.width + padX * 2;
      const boxH = 30;

      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 999);
      ctx.fillStyle = palette.badgeBg;
      ctx.shadowColor = isNeon ? 'rgba(0, 0, 0, 0.7)' : 'rgba(27, 24, 21, 0.18)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.lineWidth = state.isPerfect ? 1.8 : 1.1;
      ctx.strokeStyle = state.isPerfect
        ? '#F59E0B'
        : isNeon
          ? 'rgba(255, 255, 255, 0.24)'
          : 'rgba(27, 24, 21, 0.14)';
      ctx.stroke();

      ctx.fillStyle = state.isPerfect && isNeon ? '#FEF08A' : palette.badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayPct, 0, 0.5);
      ctx.restore();
    }
  }
}
