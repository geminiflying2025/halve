import type { CutLine, GradeTier, Piece, ThemeMode, Vec2 } from '../game/types.ts';
import {
  add,
  findVisualCenter,
  getBounds,
  getLiveCutSegments,
  getVisibleBorderSegments,
  normalize,
  rotateVec,
  scale,
  sub,
} from './geometry.ts';

interface PaletteSlot {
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
    innerHighlight: 'rgba(255, 248, 236, 0.36)',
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
    innerHighlight: 'rgba(240, 247, 255, 0.36)',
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
    innerHighlight: 'rgba(255, 252, 236, 0.44)',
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
    innerHighlight: 'rgba(236, 255, 248, 0.34)',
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
    innerHighlight: 'rgba(255, 242, 250, 0.32)',
    glow: 'rgba(117, 59, 99, 0.22)',
    accent: '#7D3E69',
    badgeBg: 'rgba(252, 249, 242, 0.96)',
    badgeText: '#1B1815',
  },
];

const WASHI_PALETTE: PaletteSlot[] = [
  {
    gradLight: '#5C7E60',
    gradDark: '#3A583E',
    splitPairs: [
      ['#66896A', '#416145'],
      ['#4F7053', '#2F4A33'],
      ['#789A7C', '#4E6F52'],
    ],
    stroke: '#1D241E',
    innerHighlight: 'rgba(244, 248, 238, 0.35)',
    glow: 'rgba(74, 107, 78, 0.22)',
    accent: '#C84630',
    badgeBg: 'rgba(246, 248, 240, 0.96)',
    badgeText: '#1D241E',
  },
  {
    gradLight: '#D55B43',
    gradDark: '#A83521',
    splitPairs: [
      ['#DC654D', '#B13B26'],
      ['#C24933', '#922B19'],
      ['#E57D67', '#BC4A34'],
    ],
    stroke: '#1D241E',
    innerHighlight: 'rgba(255, 244, 238, 0.34)',
    glow: 'rgba(200, 70, 48, 0.22)',
    accent: '#C84630',
    badgeBg: 'rgba(246, 248, 240, 0.96)',
    badgeText: '#1D241E',
  },
  {
    gradLight: '#406587',
    gradDark: '#26425E',
    splitPairs: [
      ['#497094', '#2C4B69'],
      ['#365878', '#1E364F'],
      ['#5E83A5', '#395A7A'],
    ],
    stroke: '#1D241E',
    innerHighlight: 'rgba(238, 246, 255, 0.32)',
    glow: 'rgba(46, 77, 107, 0.22)',
    accent: '#2E4D6B',
    badgeBg: 'rgba(246, 248, 240, 0.96)',
    badgeText: '#1D241E',
  },
  {
    gradLight: '#D6893F',
    gradDark: '#A8611E',
    splitPairs: [
      ['#DE934A', '#B26924'],
      ['#C7792F', '#945316'],
      ['#E8A662', '#BF7833'],
    ],
    stroke: '#1D241E',
    innerHighlight: 'rgba(255, 250, 238, 0.38)',
    glow: 'rgba(199, 116, 44, 0.22)',
    accent: '#C7742C',
    badgeBg: 'rgba(246, 248, 240, 0.96)',
    badgeText: '#1D241E',
  },
  {
    gradLight: '#5C635E',
    gradDark: '#39403C',
    splitPairs: [
      ['#666E68', '#414944'],
      ['#505752', '#2E3531'],
      ['#78807A', '#4E5651'],
    ],
    stroke: '#1D241E',
    innerHighlight: 'rgba(244, 248, 245, 0.3)',
    glow: 'rgba(69, 75, 72, 0.22)',
    accent: '#C84630',
    badgeBg: 'rgba(246, 248, 240, 0.96)',
    badgeText: '#1D241E',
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

const BLUEPRINT_PALETTE: PaletteSlot[] = [
  {
    gradLight: 'rgba(224, 242, 254, 0.24)',
    gradDark: 'rgba(125, 211, 252, 0.12)',
    splitPairs: [
      ['rgba(224, 242, 254, 0.27)', 'rgba(125, 211, 252, 0.13)'],
      ['rgba(186, 230, 253, 0.20)', 'rgba(56, 189, 248, 0.10)'],
      ['rgba(240, 249, 255, 0.25)', 'rgba(125, 211, 252, 0.14)'],
    ],
    stroke: '#E0F2FE',
    innerHighlight: 'rgba(255, 255, 255, 0.5)',
    glow: 'rgba(125, 211, 252, 0.35)',
    accent: '#FDE047',
    badgeBg: 'rgba(11, 31, 58, 0.94)',
    badgeText: '#F0F9FF',
  },
  {
    gradLight: 'rgba(254, 240, 138, 0.22)',
    gradDark: 'rgba(250, 204, 21, 0.10)',
    splitPairs: [
      ['rgba(254, 240, 138, 0.25)', 'rgba(250, 204, 21, 0.11)'],
      ['rgba(224, 242, 254, 0.20)', 'rgba(125, 211, 252, 0.10)'],
      ['rgba(254, 249, 195, 0.24)', 'rgba(250, 204, 21, 0.12)'],
    ],
    stroke: '#FEF08A',
    innerHighlight: 'rgba(255, 255, 255, 0.5)',
    glow: 'rgba(253, 224, 71, 0.35)',
    accent: '#FDE047',
    badgeBg: 'rgba(11, 31, 58, 0.94)',
    badgeText: '#FEF9C3',
  },
  {
    gradLight: 'rgba(165, 243, 252, 0.24)',
    gradDark: 'rgba(34, 211, 238, 0.12)',
    splitPairs: [
      ['rgba(165, 243, 252, 0.26)', 'rgba(34, 211, 238, 0.13)'],
      ['rgba(207, 250, 254, 0.20)', 'rgba(103, 232, 249, 0.10)'],
      ['rgba(224, 242, 254, 0.25)', 'rgba(34, 211, 238, 0.14)'],
    ],
    stroke: '#A5F3FC',
    innerHighlight: 'rgba(255, 255, 255, 0.5)',
    glow: 'rgba(103, 232, 249, 0.35)',
    accent: '#FDE047',
    badgeBg: 'rgba(11, 31, 58, 0.94)',
    badgeText: '#ECFEFF',
  },
  {
    gradLight: 'rgba(167, 243, 208, 0.22)',
    gradDark: 'rgba(52, 211, 153, 0.11)',
    splitPairs: [
      ['rgba(167, 243, 208, 0.25)', 'rgba(52, 211, 153, 0.12)'],
      ['rgba(209, 250, 229, 0.18)', 'rgba(16, 185, 129, 0.09)'],
      ['rgba(167, 243, 208, 0.23)', 'rgba(52, 211, 153, 0.11)'],
    ],
    stroke: '#A7F3D0',
    innerHighlight: 'rgba(255, 255, 255, 0.5)',
    glow: 'rgba(110, 231, 183, 0.35)',
    accent: '#FDE047',
    badgeBg: 'rgba(11, 31, 58, 0.94)',
    badgeText: '#ECFDF5',
  },
  {
    gradLight: 'rgba(221, 214, 254, 0.23)',
    gradDark: 'rgba(167, 139, 250, 0.11)',
    splitPairs: [
      ['rgba(221, 214, 254, 0.26)', 'rgba(167, 139, 250, 0.12)'],
      ['rgba(237, 233, 254, 0.19)', 'rgba(139, 92, 246, 0.09)'],
      ['rgba(221, 214, 254, 0.24)', 'rgba(167, 139, 250, 0.12)'],
    ],
    stroke: '#DDD6FE',
    innerHighlight: 'rgba(255, 255, 255, 0.5)',
    glow: 'rgba(196, 181, 253, 0.35)',
    accent: '#FDE047',
    badgeBg: 'rgba(11, 31, 58, 0.94)',
    badgeText: '#F5F3FF',
  },
];

function getPalette(theme: ThemeMode, slot: number): PaletteSlot {
  const list =
    theme === 'neon'
      ? NEON_PALETTE
      : theme === 'washi'
        ? WASHI_PALETTE
        : theme === 'blueprint'
          ? BLUEPRINT_PALETTE
          : PAPER_PALETTE;
  return list[slot % list.length];
}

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

interface KineticStamp {
  text: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
  isPerfect: boolean;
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
  pin: Vec2 | null;
  shapeAngle: number;
  isSpinning: boolean;
  showPercentages: boolean;
  revealProgress: number;
  entranceProgress: number;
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
  private stamps: KineticStamp[] = [];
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

  private buildGrainPatterns() {
    const size = 128;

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
        d[i + 1] = 225;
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

  public spawnStamp(text: string, subText: string, color: string, isPerfect = false) {
    this.stamps.push({
      text,
      subText,
      color,
      life: 1,
      maxLife: isPerfect ? 1.35 : 0.95,
      isPerfect,
    });
  }

  public spawnCutEffects(
    segments: Array<{ a: Vec2; b: Vec2 }>,
    theme: ThemeMode,
    colorSlot: number,
    isPerfect = false
  ) {
    const palette = getPalette(theme, colorSlot);
    const isDark = theme === 'neon' || theme === 'blueprint';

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
        maxRadius: isPerfect ? 1.18 : 0.6,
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
            : isDark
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
      maxRadius: 1.38,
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
    this.stamps = [];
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

    for (let i = this.stamps.length - 1; i >= 0; i--) {
      const st = this.stamps[i];
      st.life -= dt / st.maxLife;
      if (st.life <= 0) this.stamps.splice(i, 1);
    }
  }

  public draw(state: RenderState) {
    const ctx = this.ctx;
    const isDark = state.theme === 'neon' || state.theme === 'blueprint';
    const isBlueprint = state.theme === 'blueprint';
    const palette = getPalette(state.theme, state.colorSlot);

    ctx.save();
    ctx.clearRect(0, 0, this.width, this.height);

    if (state.shakeAmount > 0.01) {
      const sx = (Math.random() - 0.5) * state.shakeAmount * 9;
      const sy = (Math.random() - 0.5) * state.shakeAmount * 9;
      ctx.translate(sx, sy);
    }

    this.drawDraftingStage(ctx, state.theme, palette, Boolean(state.dragLine), state.isSpinning);

    // Shockwave rings
    for (const ring of this.rings) {
      const center = this.worldToScreen({ x: ring.x, y: ring.y });
      ctx.save();
      ctx.globalAlpha = Math.max(0, ring.alpha);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth;
      if (isDark) {
        ctx.shadowColor = ring.color;
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.arc(center.x, center.y, ring.radius * this.scalePx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ideal cut ghost reference line
    if (state.idealCut && state.showPercentages) {
      const rotatedIdeal =
        Math.abs(state.shapeAngle) > 1e-6
          ? {
              a: rotateVec(state.idealCut.a, state.shapeAngle),
              b: rotateVec(state.idealCut.b, state.shapeAngle),
              targetPct: state.idealCut.targetPct,
            }
          : state.idealCut;
      this.drawIdealCutReference(ctx, rotatedIdeal, state.theme, state.revealProgress);
    }

    // Elastic entrance + optional Kinetic Spin rotation
    const ent = Math.min(1, Math.max(0, state.entranceProgress));
    const entScale = ent >= 1 ? 1 : 1 - Math.pow(1 - ent, 3) * 0.14;
    const entRot = ent >= 1 ? 0 : (1 - ent) * (1 - ent) * -0.055;
    const entAlpha = Math.min(1, ent * 1.8);

    ctx.save();
    ctx.globalAlpha = entAlpha;
    ctx.translate(this.centerX, this.centerY);
    if (ent < 1) ctx.scale(entScale, entScale);
    ctx.rotate(entRot + state.shapeAngle);
    ctx.translate(-this.centerX, -this.centerY);

    const isSplit = state.pieces.length > 1;
    for (let idx = 0; idx < state.pieces.length; idx++) {
      this.drawPiece(ctx, state.pieces[idx], palette, state.theme, isSplit, idx, state.isPerfect);
    }

    // Draw Anchor Pin if present
    if (state.pin) {
      this.drawAnchorPin(ctx, state.pin, state.theme, Boolean(state.dragLine));
    }
    ctx.restore();

    // Seam flash beams
    for (const fc of this.flashCuts) {
      const sa = this.worldToScreen(fc.a);
      const sb = this.worldToScreen(fc.b);
      ctx.save();
      ctx.strokeStyle = isDark
        ? `rgba(255, 255, 255, ${fc.alpha})`
        : `rgba(255, 250, 238, ${fc.alpha})`;
      ctx.lineWidth = isDark ? 5.5 : 4.2;
      ctx.lineCap = 'round';
      if (isDark) {
        ctx.shadowColor = palette.stroke;
        ctx.shadowBlur = 22;
      }
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      ctx.restore();
    }

    // Spinning shards
    for (const pt of this.particles) {
      const sp = this.worldToScreen({ x: pt.x, y: pt.y });
      const sz = pt.size * (0.35 + 0.65 * pt.life);
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.translate(sp.x, sp.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (isDark) {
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

    // Onboarding cue
    if (state.showGuideHint && !state.dragLine && !isSplit) {
      this.drawOnboardingHint(ctx, state.theme, palette);
    }

    // Live cutting blade + piercing diamond sparks + angle protractor readout
    if (state.dragLine) {
      const liveChords = getLiveCutSegments(state.pieces, state.dragLine, state.shapeAngle);
      this.drawDragBlade(ctx, state.dragLine, liveChords, state.theme, palette, Boolean(state.pin));
    }

    // Floating percentage pills
    if (state.showPercentages && state.pieces.length > 1 && state.totalArea > 0) {
      this.drawPercentageBadges(ctx, state, palette, isDark);
    }

    // Kinetic on-canvas grade / bonus stamps
    for (const st of this.stamps) {
      this.drawKineticStamp(ctx, st, isDark, isBlueprint);
    }

    ctx.restore();
  }

  private drawDraftingStage(
    ctx: CanvasRenderingContext2D,
    theme: ThemeMode,
    palette: PaletteSlot,
    isDragging: boolean,
    isSpinning: boolean
  ) {
    const isNeon = theme === 'neon';
    const isBlueprint = theme === 'blueprint';
    const isWashi = theme === 'washi';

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
    } else if (isBlueprint) {
      // Swiss cyanotype technical grid lines (minor + major)
      const minor = 24;
      const major = 96;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = this.centerX % minor; x < this.width; x += minor) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      for (let y = this.centerY % minor; y < this.height; y += minor) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.15)';
      ctx.beginPath();
      for (let x = this.centerX % major; x < this.width; x += major) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      for (let y = this.centerY % major; y < this.height; y += major) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      const vig = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        this.scalePx * 0.25,
        this.centerX,
        this.centerY,
        Math.max(this.width, this.height) * 0.72
      );
      if (isWashi) {
        vig.addColorStop(0, 'rgba(249, 250, 243, 0.55)');
        vig.addColorStop(1, 'rgba(195, 204, 182, 0.28)');
      } else {
        vig.addColorStop(0, 'rgba(255, 253, 248, 0.55)');
        vig.addColorStop(1, 'rgba(220, 210, 192, 0.24)');
      }
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    const grain = isNeon || isBlueprint ? this.darkGrainPattern : this.paperGrainPattern;
    if (grain) {
      ctx.save();
      ctx.globalAlpha = isNeon || isBlueprint ? 0.45 : 0.78;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    if (!isBlueprint) {
      const spacing = 28;
      ctx.fillStyle = isNeon ? 'rgba(148, 163, 184, 0.13)' : 'rgba(27, 24, 21, 0.095)';
      const startX = (this.centerX % spacing) - spacing;
      const startY = (this.centerY % spacing) - spacing;
      for (let y = startY; y < this.height + spacing; y += spacing) {
        for (let x = startX; x < this.width + spacing; x += spacing) {
          ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
        }
      }
    }

    // Architectural compass circle & cardinal ticks
    const ringR = this.scalePx * 0.94;
    ctx.save();
    ctx.strokeStyle = isBlueprint
      ? 'rgba(186, 230, 253, 0.26)'
      : isNeon
        ? 'rgba(148, 163, 184, 0.11)'
        : 'rgba(27, 24, 21, 0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle orbiting dash arc when Kinetic Spin is active
    if (isSpinning) {
      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.8;
      const a0 = this.elapsed * 0.8;
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, ringR + 5, a0, a0 + 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, ringR + 5, a0 + Math.PI, a0 + Math.PI + 0.55);
      ctx.stroke();
      ctx.restore();
    }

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

    // Swiss printmaking corner registration marks
    const m = 18;
    const arm = 10;
    ctx.strokeStyle = isBlueprint
      ? 'rgba(224, 242, 254, 0.42)'
      : isNeon
        ? 'rgba(148, 163, 184, 0.24)'
        : 'rgba(27, 24, 21, 0.18)';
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
    theme: ThemeMode,
    isSplit: boolean,
    idx: number,
    isPerfect: boolean
  ) {
    const isNeon = theme === 'neon';
    const isBlueprint = theme === 'blueprint';
    const isDark = isNeon || isBlueprint;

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

    const b = getBounds(piece.outer);
    const tl = this.worldToScreen({ x: b.minX, y: b.minY });
    const br = this.worldToScreen({ x: b.maxX, y: b.maxY });

    const [lightStop, darkStop] = isSplit
      ? palette.splitPairs[idx % palette.splitPairs.length]
      : [palette.gradLight, palette.gradDark];

    const fillGrad = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
    fillGrad.addColorStop(0, lightStop);
    fillGrad.addColorStop(1, darkStop);

    // 1. Multi-layered shadow / glow
    buildCompoundPath();
    if (isDark) {
      ctx.shadowColor = isPerfect ? 'rgba(251, 191, 36, 0.75)' : palette.glow;
      ctx.shadowBlur = isPerfect ? 34 : isBlueprint ? 18 : 24;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(27, 24, 21, 0.14)';
      ctx.shadowBlur = isSplit ? 28 : 22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = isSplit ? 14 : 10;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
      ctx.restore();

      ctx.save();
      ctx.shadowColor = 'rgba(27, 24, 21, 0.18)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2.5;
      ctx.fillStyle = fillGrad;
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 2. Clipped surface finish + 2x Heavy Core brass/gold metallic inlay!
    ctx.save();
    buildCompoundPath();
    ctx.clip('evenodd');

    if (isDark) {
      const spec = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      spec.addColorStop(0.28, 'rgba(255, 255, 255, 0.05)');
      spec.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
      spec.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = spec;
      ctx.fillRect(tl.x - 10, tl.y - 10, br.x - tl.x + 20, br.y - tl.y + 20);
    } else if (this.paperGrainPattern) {
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = this.paperGrainPattern;
      ctx.fillRect(tl.x - 10, tl.y - 10, br.x - tl.x + 20, br.y - tl.y + 20);
    }

    // Render 2x Heavy Core regions as brushed metallic gold/amber foil inlays
    if (piece.heavyCores.length > 0) {
      for (const core of piece.heavyCores) {
        ctx.save();
        ctx.beginPath();
        tracePoly(core);
        const cb = getBounds(core);
        const ctl = this.worldToScreen({ x: cb.minX, y: cb.minY });
        const cbr = this.worldToScreen({ x: cb.maxX, y: cb.maxY });
        const goldGrad = ctx.createLinearGradient(ctl.x, ctl.y, cbr.x, cbr.y);
        if (isDark) {
          goldGrad.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
          goldGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.52)');
          goldGrad.addColorStop(1, 'rgba(180, 83, 9, 0.65)');
        } else {
          goldGrad.addColorStop(0, '#FDE073');
          goldGrad.addColorStop(0.45, '#E2A42B');
          goldGrad.addColorStop(1, '#B67713');
        }
        ctx.fillStyle = goldGrad;
        ctx.fill();

        // Diagonal brushed metallic sheen stripes clipped to core
        ctx.clip();
        ctx.strokeStyle = 'rgba(255, 251, 235, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const span = cbr.y - ctl.y;
        for (let x = ctl.x - span; x < cbr.x + span; x += 9) {
          ctx.moveTo(x, ctl.y);
          ctx.lineTo(x + span, cbr.y);
        }
        ctx.stroke();
        ctx.restore();

        // Crisp core border + "2×" embossed emblem
        ctx.save();
        ctx.beginPath();
        tracePoly(core);
        ctx.strokeStyle = isDark ? '#FDE68A' : '#1B1815';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const coreCenter = this.worldToScreen(findVisualCenter(core));
        if (!isSplit) {
          ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillStyle = isDark ? '#FEFCE8' : '#1B1815';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('2×', coreCenter.x, coreCenter.y + 0.5);
        }
        ctx.restore();
      }
    }

    // Inner top-left rim bevel highlight
    ctx.globalAlpha = 1;
    ctx.translate(1.4, 1.4);
    buildCompoundPath();
    ctx.strokeStyle = palette.innerHighlight;
    ctx.lineWidth = isDark ? 1.6 : 2.1;
    ctx.stroke();
    ctx.restore();

    // 3. Architectural void hatching inside uncut cutout holes
    if (piece.holes.length > 0 && !isSplit) {
      for (const hole of piece.holes) {
        ctx.save();
        ctx.beginPath();
        tracePoly(hole);
        ctx.clip();
        const hb = getBounds(hole);
        const htl = this.worldToScreen({ x: hb.minX, y: hb.minY });
        const hbr = this.worldToScreen({ x: hb.maxX, y: hb.maxY });
        ctx.strokeStyle = isDark
          ? 'rgba(186, 230, 253, 0.24)'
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

    // 4. Crisp exact outer/hole contour stroke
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

    if (isDark) {
      traceBorder();
      ctx.strokeStyle = isPerfect ? '#FBBF24' : palette.stroke;
      ctx.lineWidth = isPerfect ? 3.2 : isBlueprint ? 2.0 : 2.4;
      ctx.shadowColor = isPerfect ? '#FBBF24' : palette.glow;
      ctx.shadowBlur = isPerfect ? 18 : 12;
      ctx.stroke();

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

  private drawAnchorPin(
    ctx: CanvasRenderingContext2D,
    pin: Vec2,
    theme: ThemeMode,
    isDragging: boolean
  ) {
    const p = this.worldToScreen(pin);
    const isDark = theme === 'neon' || theme === 'blueprint';
    const pulse = 1 + Math.sin(this.elapsed * 3.5) * 0.14;

    ctx.save();
    // Outer pulsing magnetic halo
    ctx.beginPath();
    ctx.arc(p.x, p.y, (isDragging ? 18 : 14) * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.55)' : 'rgba(27, 24, 21, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sculpted metallic brass/gold collar
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#FBBF24' : '#F59E0B';
    ctx.shadowColor = isDark ? 'rgba(251, 191, 36, 0.7)' : 'rgba(27, 24, 21, 0.25)';
    ctx.shadowBlur = isDark ? 14 : 6;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = isDark ? '#090B14' : '#FAF7F0';
    ctx.stroke();

    // Inner dark precision stud
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#090B14' : '#1B1815';
    ctx.fill();
    ctx.restore();
  }

  private drawIdealCutReference(
    ctx: CanvasRenderingContext2D,
    ideal: IdealCutOverlay,
    theme: ThemeMode,
    revealProgress: number
  ) {
    const alpha = Math.min(1, Math.max(0, (revealProgress - 0.22) / 0.78)) * 0.78;
    if (alpha <= 0.01) return;

    const isDark = theme === 'neon' || theme === 'blueprint';
    const sa = this.worldToScreen(ideal.a);
    const sb = this.worldToScreen(ideal.b);
    const color = isDark ? '#FBBF24' : '#B45309';

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
    ctx.stroke();

    const topPt = sa.y <= sb.y ? sa : sb;
    ctx.setLineDash([]);
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const label = `IDEAL ${Math.round(ideal.targetPct)}%`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = isDark ? 'rgba(9, 13, 24, 0.92)' : 'rgba(250, 247, 240, 0.95)';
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
    theme: ThemeMode,
    palette: PaletteSlot,
    isPivoted: boolean
  ) {
    const isDark = theme === 'neon' || theme === 'blueprint';
    const a = this.worldToScreen(line.a);
    const b = this.worldToScreen(line.b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distPx = Math.hypot(dx, dy);
    if (distPx < 4) return;

    const ux = dx / distPx;
    const uy = dy / distPx;
    const ext = Math.max(this.width, this.height) * 1.4;

    // Angle in degrees [0, 180)
    let deg = ((Math.atan2(dy, dx) * 180) / Math.PI) % 180;
    if (deg < 0) deg += 180;
    const isCardinal =
      Math.min(deg, Math.abs(deg - 45), Math.abs(deg - 90), Math.abs(deg - 135), 180 - deg) < 1.2;

    ctx.save();
    // Faint infinite projection
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(27, 24, 21, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x - ux * ext, a.y - uy * ext);
    ctx.lineTo(b.x + ux * ext, b.y + uy * ext);
    ctx.stroke();

    // Primary blade line
    ctx.setLineDash([]);
    ctx.strokeStyle = isPivoted
      ? '#FBBF24'
      : isDark
        ? 'rgba(255, 255, 255, 0.78)'
        : 'rgba(27, 24, 21, 0.85)';
    ctx.lineWidth = isPivoted ? 2.0 : 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Illuminated internal tension seam & piercing diamond sparks
    for (const chord of liveChords) {
      const ca = this.worldToScreen(chord.a);
      const cb = this.worldToScreen(chord.b);

      ctx.save();
      ctx.strokeStyle = isDark ? '#FFFFFF' : '#FFFDF8';
      ctx.lineWidth = isDark ? 3.2 : 2.8;
      if (isDark) {
        ctx.shadowColor = isPivoted ? '#FBBF24' : palette.stroke;
        ctx.shadowBlur = 18;
      } else {
        ctx.shadowColor = 'rgba(27, 24, 21, 0.35)';
        ctx.shadowBlur = 6;
      }
      ctx.beginPath();
      ctx.moveTo(ca.x, ca.y);
      ctx.lineTo(cb.x, cb.y);
      ctx.stroke();

      for (const edgePt of [ca, cb]) {
        ctx.save();
        ctx.translate(edgePt.x, edgePt.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isPivoted ? '#FBBF24' : isDark ? palette.stroke : '#1B1815';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeStyle = isDark ? '#FFFFFF' : '#FAF7F0';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 8);
        ctx.restore();
      }
      ctx.restore();
    }

    // Precision crosshair anchor handles
    if (!isPivoted) {
      for (const pt of [a, b]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(9, 11, 20, 0.85)' : 'rgba(250, 247, 240, 0.92)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = isDark ? palette.stroke : palette.accent;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? '#FFFFFF' : '#1B1815';
        ctx.fill();
      }
    }

    // Micro precision angle readout pill near end handle (e.g. 45.0°)
    const badgeX = Math.max(36, Math.min(this.width - 36, b.x + 24));
    const badgeY = Math.max(22, Math.min(this.height - 22, b.y - 22));
    const degText = `${deg.toFixed(1)}°`;
    ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
    const bw = ctx.measureText(degText).width + 12;
    ctx.beginPath();
    ctx.roundRect(badgeX - bw / 2, badgeY - 10, bw, 20, 999);
    ctx.fillStyle = isDark ? 'rgba(9, 13, 24, 0.9)' : 'rgba(252, 249, 242, 0.95)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isCardinal
      ? '#F59E0B'
      : isDark
        ? 'rgba(148, 163, 184, 0.3)'
        : 'rgba(27, 24, 21, 0.16)';
    ctx.stroke();

    ctx.fillStyle = isCardinal ? '#F59E0B' : isDark ? '#E2E8F0' : '#1B1815';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(degText, badgeX, badgeY + 0.5);

    ctx.restore();
  }

  private drawOnboardingHint(
    ctx: CanvasRenderingContext2D,
    theme: ThemeMode,
    palette: PaletteSlot
  ) {
    const isDark = theme === 'neon' || theme === 'blueprint';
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
    ctx.strokeStyle = isDark ? '#FFFFFF' : '#1B1815';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(curX, curY);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(curX, curY, 9, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? 'rgba(56, 232, 255, 0.22)' : 'rgba(217, 79, 48, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? palette.stroke : palette.accent;
    ctx.fill();
    ctx.restore();
  }

  private drawPercentageBadges(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    palette: PaletteSlot,
    isDark: boolean
  ) {
    const progress = Math.min(1, Math.max(0, state.revealProgress));
    const eased = 1 - Math.pow(1 - progress, 3);
    const popScale = progress < 1 ? 0.76 + 0.24 * Math.sin((progress * Math.PI) / 2) : 1;

    for (const piece of state.pieces) {
      const pct = (piece.area / state.totalArea) * 100;
      const displayPct = (pct * eased).toFixed(1) + '%';

      const worldPos = add(piece.labelPoint, piece.offset);
      const rotatedPos =
        Math.abs(state.shapeAngle) > 1e-6
          ? rotateVec(worldPos, state.shapeAngle)
          : worldPos;
      const pos = this.worldToScreen(rotatedPos);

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
      ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.7)' : 'rgba(27, 24, 21, 0.18)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.lineWidth = state.isPerfect ? 1.8 : 1.1;
      ctx.strokeStyle = state.isPerfect
        ? '#F59E0B'
        : isDark
          ? 'rgba(255, 255, 255, 0.24)'
          : 'rgba(27, 24, 21, 0.14)';
      ctx.stroke();

      ctx.fillStyle = state.isPerfect && isDark ? '#FEF08A' : palette.badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayPct, 0, 0.5);
      ctx.restore();
    }
  }

  private drawKineticStamp(
    ctx: CanvasRenderingContext2D,
    st: KineticStamp,
    isDark: boolean,
    isBlueprint: boolean
  ) {
    const progress = 1 - st.life;
    const rise = progress * 46;
    const alpha =
      progress < 0.15 ? progress / 0.15 : progress > 0.65 ? Math.max(0, (1 - progress) / 0.35) : 1;
    const sc = progress < 0.16 ? 0.75 + (progress / 0.16) * 0.32 : 1.0 + progress * 0.05;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.centerX, this.centerY - this.scalePx * 0.68 - rise);
    ctx.scale(sc, sc);

    ctx.font = st.isPerfect
      ? '400 34px "Instrument Serif", Georgia, serif'
      : '700 18px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isDark) {
      ctx.shadowColor = st.color;
      ctx.shadowBlur = st.isPerfect ? 22 : 12;
    } else {
      ctx.shadowColor = 'rgba(255, 252, 244, 0.9)';
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = isBlueprint && !st.isPerfect ? '#FDE047' : st.color;
    ctx.fillText(st.text, 0, 0);

    if (st.subText) {
      ctx.shadowBlur = 0;
      ctx.font = '700 11.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = isDark ? 'rgba(248, 250, 252, 0.85)' : 'rgba(27, 24, 21, 0.75)';
      ctx.fillText(st.subText, 0, st.isPerfect ? 24 : 18);
    }
    ctx.restore();
  }
}
