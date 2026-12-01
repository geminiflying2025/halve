import { sound } from '../engine/audio.ts';
import {
  add,
  dist,
  findParallelIdealCut,
  findPivotedIdealCut,
  makePiece,
  normalize,
  rotateVec,
  scale,
  segmentCrossesPolygon,
  splitPiece,
  sub,
} from '../engine/geometry.ts';
import { getDayNumber, getTodayUtcKey, msUntilNextUtcDay } from '../engine/prng.ts';
import {
  generateBlitzPuzzle,
  generateDailyPuzzles,
  generateEndlessPuzzle,
} from '../engine/puzzles.ts';
import { GameRenderer, type IdealCutOverlay } from '../engine/renderer.ts';
import {
  fetchDailyStats,
  fetchEndlessLeaderboard,
  submitDailyRun,
  submitEndlessScore,
} from '../game/api.ts';
import { downloadSharePoster } from '../game/poster.ts';
import { buildShareText, evaluateCut, getOverallRank } from '../game/scoring.ts';
import {
  getNickname,
  getPlayerId,
  hasOnboarded,
  loadBestBlitz,
  loadBestEndless,
  loadDailyProgress,
  loadDailyStreak,
  loadSoundEnabled,
  loadTheme,
  markOnboarded,
  saveBestBlitz,
  saveBestEndless,
  saveDailyProgress,
  saveNickname,
  saveSoundEnabled,
  saveTheme,
  updateDailyStreak,
} from '../game/storage.ts';
import type {
  CutLine,
  DailyProgress,
  GameMode,
  GradeTier,
  LeaderboardEntry,
  Piece,
  PuzzleDef,
  RoundResult,
  ThemeMode,
  Vec2,
} from '../game/types.ts';
import { ICONS } from './icons.ts';

const THEME_META: Array<{ id: ThemeMode; label: string; bgHex: string }> = [
  { id: 'paper', label: 'Warm Paper', bgHex: '#F3EEE3' },
  { id: 'neon', label: 'Neon Glass', bgHex: '#070911' },
  { id: 'washi', label: 'Kyoto Washi', bgHex: '#EBEFE2' },
  { id: 'blueprint', label: 'Blueprint', bgHex: '#0B1E3B' },
];

export class HalveApp {
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private renderer!: GameRenderer;

  private theme: ThemeMode = loadTheme();
  private themePopoverOpen = false;
  private soundOn: boolean = loadSoundEnabled();
  private mode: GameMode = 'daily';

  // Daily state
  private dayKey = getTodayUtcKey();
  private dayNumber = getDayNumber(this.dayKey);
  private dailyPuzzles: PuzzleDef[] = [];
  private dailyIndex = 0;
  private dailyProgress: DailyProgress;

  // Endless state
  private endlessSeed = Math.floor(Date.now() / 1000);
  private endlessLevel = 1;
  private endlessHearts = 3;
  private endlessScore = 0;
  private endlessStreak = 0;
  private endlessBestRunStreak = 0;
  private endlessErrors: number[] = [];
  private endlessGameOver = false;
  private endlessSubmitted = false;

  // Blitz 60s state
  private blitzSeed = Math.floor(Date.now() / 1000);
  private blitzRound = 1;
  private blitzTimeLeft = 60.0;
  private blitzStarted = false;
  private blitzOver = false;
  private blitzScore = 0;
  private blitzStreak = 0;
  private blitzMaxStreak = 0;
  private blitzCuts = 0;
  private blitzErrors: number[] = [];
  private blitzLastWholeSec = 60;
  private blitzAutoTimer: number | null = null;

  // Active round state
  private currentPuzzle!: PuzzleDef;
  private pieces: Piece[] = [];
  private totalArea = 1;
  private cutsMade = 0;
  private completedCuts: CutLine[] = [];
  private idealCut: IdealCutOverlay | null = null;
  private shapeAngle = 0;
  private roundDone = false;
  private lastResult: RoundResult | null = null;
  private showPercentages = false;
  private revealProgress = 0;
  private entranceProgress = 0;
  private shakeAmount = 0;
  private freezeUntil = 0;
  private showGuideHint = !hasOnboarded();

  // Pointer drag state
  private dragging = false;
  private activePointerId: number | null = null;
  private dragStart: Vec2 | null = null;
  private dragEnd: Vec2 | null = null;
  private lastCardinalBucket: number | null = null;

  // Modal state
  private activeModal: 'none' | 'dailySummary' | 'endlessOver' | 'blitzOver' | 'leaderboard' =
    'none';
  private leaderboardEntries: LeaderboardEntry[] = [];
  private todayGlobalPlayers = 0;
  private todayGlobalAvg: number | null = null;

  private toastTimer: number | null = null;
  private rafId = 0;
  private lastFrameTime = performance.now();
  private countdownTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.applyTheme(this.theme);
    sound.setEnabled(this.soundOn);
    sound.setTheme(this.theme);

    this.dailyPuzzles = generateDailyPuzzles(this.dayKey);
    const saved = loadDailyProgress(this.dayKey);
    if (saved) {
      this.dailyProgress = saved;
      this.dailyIndex = Math.min(saved.results.length, this.dailyPuzzles.length - 1);
    } else {
      this.dailyProgress = {
        dayKey: this.dayKey,
        dayNumber: this.dayNumber,
        completed: false,
        results: [],
        avgError: 0,
        totalScore: 0,
        submitted: false,
      };
    }

    this.renderShell();
    this.bindEvents();

    if (this.dailyProgress.completed) {
      this.loadPuzzle(this.dailyPuzzles[this.dailyPuzzles.length - 1]);
      this.openDailySummary(false);
    } else {
      this.loadPuzzle(this.dailyPuzzles[this.dailyIndex]);
    }

    this.startLoop();
  }

  private applyTheme(theme: ThemeMode) {
    this.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    const info = THEME_META.find((t) => t.id === theme);
    if (meta && info) {
      meta.setAttribute('content', info.bgHex);
    }
    sound.setTheme(theme);
    saveTheme(theme);
  }

  private renderShell() {
    const themeOptionsHtml = THEME_META.map(
      (t) => `
      <button class="theme-option ${t.id === this.theme ? 'active' : ''}" data-theme-id="${t.id}">
        <span class="theme-option-left">
          <span class="swatch swatch-${t.id}"></span>
          <span>${t.label}</span>
        </span>
        <span class="theme-check">${t.id === this.theme ? ICONS.check : ''}</span>
      </button>`
    ).join('');

    this.root.innerHTML = `
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark">${ICONS.logo}</span>
          <div class="brand-word">
            <h1 class="brand-title">HALVE</h1>
            <span class="brand-tag" id="brand-tag">№ ${String(this.dayNumber).padStart(2, '0')}</span>
          </div>
        </div>

        <nav class="mode-switch" aria-label="Game Mode">
          <button class="mode-btn active" data-mode="daily">Daily</button>
          <button class="mode-btn" data-mode="endless">Endless</button>
          <button class="mode-btn" data-mode="blitz">Blitz</button>
        </nav>

        <div class="controls">
          <button class="icon-btn" id="btn-leaderboard" title="Global Leaderboard" aria-label="Leaderboard">${ICONS.trophy}</button>
          <button class="icon-btn" id="btn-theme" title="Studio Themes" aria-label="Studio Themes">${ICONS.palette}</button>
          <button class="icon-btn" id="btn-sound" title="Toggle Sound" aria-label="Toggle Sound"></button>
          <div class="theme-popover" id="theme-popover">${themeOptionsHtml}</div>
        </div>
      </header>

      <section class="hud" id="hud"></section>

      <main class="stage-wrap">
        <canvas id="game-canvas"></canvas>
        <div class="stage-toast" id="stage-toast"></div>
      </main>

      <footer class="footer-dock" id="footer-dock"></footer>

      <div class="modal-overlay" id="modal-overlay">
        <div class="modal-card" id="modal-card"></div>
      </div>
    `;

    this.canvas = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    this.renderer = new GameRenderer(this.canvas);
    this.syncTopControls();
  }

  private syncTopControls() {
    const soundBtn = this.root.querySelector('#btn-sound') as HTMLButtonElement;
    const tag = this.root.querySelector('#brand-tag') as HTMLElement;

    soundBtn.innerHTML = this.soundOn ? ICONS.soundOn : ICONS.soundOff;
    tag.textContent =
      this.mode === 'daily'
        ? `№ ${String(this.dayNumber).padStart(2, '0')}`
        : this.mode === 'blitz'
          ? '60S'
          : 'ARCADE';

    this.root.querySelectorAll('.mode-btn').forEach((btn) => {
      const m = btn.getAttribute('data-mode');
      btn.classList.toggle('active', m === this.mode);
    });

    this.root.querySelectorAll('.theme-option').forEach((btn) => {
      const id = btn.getAttribute('data-theme-id');
      const isAct = id === this.theme;
      btn.classList.toggle('active', isAct);
      const checkSlot = btn.querySelector('.theme-check');
      if (checkSlot) checkSlot.innerHTML = isAct ? ICONS.check : '';
    });
  }

  private setThemePopover(open: boolean) {
    this.themePopoverOpen = open;
    this.root.querySelector('#theme-popover')?.classList.toggle('open', open);
  }

  private bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    this.root.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-mode') as GameMode;
        if (nextMode === this.mode) return;
        this.switchMode(nextMode);
      });
    });

    this.root.querySelector('#btn-theme')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setThemePopover(!this.themePopoverOpen);
    });

    this.root.querySelectorAll('.theme-option').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-theme-id') as ThemeMode;
        this.applyTheme(id);
        this.syncTopControls();
        this.setThemePopover(false);
        sound.playAngleTick();
      });
    });

    document.addEventListener('click', () => {
      if (this.themePopoverOpen) this.setThemePopover(false);
    });

    this.root.querySelector('#btn-sound')?.addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      sound.setEnabled(this.soundOn);
      saveSoundEnabled(this.soundOn);
      this.syncTopControls();
    });

    this.root.querySelector('#btn-leaderboard')?.addEventListener('click', () => {
      this.openLeaderboard();
    });

    const overlay = this.root.querySelector('#modal-overlay') as HTMLElement;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.closeModal();
    });

    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.onPointerCancel(e));

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.themePopoverOpen) this.setThemePopover(false);
        else if (this.activeModal !== 'none') this.closeModal();
        return;
      }
      if (
        (e.key === ' ' || e.key === 'Enter') &&
        this.activeModal === 'none' &&
        this.roundDone &&
        this.mode !== 'blitz'
      ) {
        e.preventDefault();
        this.advanceRound();
      }
    });
  }

  private clearBlitzAutoTimer() {
    if (this.blitzAutoTimer) {
      window.clearTimeout(this.blitzAutoTimer);
      this.blitzAutoTimer = null;
    }
  }

  private switchMode(nextMode: GameMode) {
    this.clearBlitzAutoTimer();
    this.closeModal();
    this.mode = nextMode;
    this.syncTopControls();

    if (nextMode === 'daily') {
      if (this.dailyProgress.completed) {
        this.loadPuzzle(this.dailyPuzzles[this.dailyPuzzles.length - 1]);
        this.openDailySummary(false);
      } else {
        this.dailyIndex = this.dailyProgress.results.length;
        this.loadPuzzle(this.dailyPuzzles[this.dailyIndex]);
      }
    } else if (nextMode === 'endless') {
      this.startEndlessRun();
    } else {
      this.startBlitzRun();
    }
  }

  private startEndlessRun() {
    this.endlessSeed = Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 9999);
    this.endlessLevel = 1;
    this.endlessHearts = 3;
    this.endlessScore = 0;
    this.endlessStreak = 0;
    this.endlessBestRunStreak = 0;
    this.endlessErrors = [];
    this.endlessGameOver = false;
    this.endlessSubmitted = false;
    this.loadPuzzle(generateEndlessPuzzle(this.endlessLevel, this.endlessSeed));
  }

  private startBlitzRun() {
    this.clearBlitzAutoTimer();
    this.blitzSeed = Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 9999);
    this.blitzRound = 1;
    this.blitzTimeLeft = 60.0;
    this.blitzStarted = false;
    this.blitzOver = false;
    this.blitzScore = 0;
    this.blitzStreak = 0;
    this.blitzMaxStreak = 0;
    this.blitzCuts = 0;
    this.blitzErrors = [];
    this.blitzLastWholeSec = 60;
    this.loadPuzzle(generateBlitzPuzzle(this.blitzRound, this.blitzSeed));
  }

  private loadPuzzle(puzzle: PuzzleDef) {
    this.currentPuzzle = puzzle;
    const piece = makePiece(puzzle.outer, puzzle.holes, 0, puzzle.heavyCores ?? []);
    this.pieces = [piece];
    this.totalArea = piece.area;
    this.cutsMade = 0;
    this.completedCuts = [];
    this.idealCut = null;
    this.shapeAngle = 0;
    this.roundDone = false;
    this.lastResult = null;
    this.showPercentages = false;
    this.revealProgress = 0;
    this.entranceProgress = 0;
    this.dragging = false;
    this.dragStart = null;
    this.dragEnd = null;
    this.lastCardinalBucket = null;
    this.renderer.clearEffects();

    this.renderHud();
    this.renderFooter();
  }

  private renderRatioRuler(targets: number[]): string {
    const slices = targets
      .map((t) => `<span class="ratio-slice" style="flex:${t}">${Math.round(t)}%</span>`)
      .join('');
    return `<div class="ratio-ruler" aria-label="Target ratio">${slices}</div>`;
  }

  private renderMechanicTag(p: PuzzleDef): string {
    if (p.cutsRequired > 1) {
      return `<span class="mechanic-tag">CUT ${Math.min(this.cutsMade + 1, p.cutsRequired)}/${p.cutsRequired}</span>`;
    }
    if (p.pin) return `<span class="mechanic-tag">${ICONS.pin} PIVOT</span>`;
    if (p.heavyCores && p.heavyCores.length > 0) {
      return `<span class="mechanic-tag">2× MASS</span>`;
    }
    if (p.holes.length > 0) return `<span class="mechanic-tag">VOID</span>`;
    if (p.rotationSpeed) return `<span class="mechanic-tag">SPIN</span>`;
    return '';
  }

  private renderHud() {
    const hud = this.root.querySelector('#hud') as HTMLElement;
    const p = this.currentPuzzle;
    const tag = this.renderMechanicTag(p);

    if (this.mode === 'daily') {
      const segs = this.dailyPuzzles
        .map((_, idx) => {
          const res = this.dailyProgress.results[idx];
          if (res) {
            return `<span class="round-seg grade-${res.grade}" title="Round ${idx + 1}: ${res.grade}"></span>`;
          }
          const isCur = idx === this.dailyIndex && !this.dailyProgress.completed;
          return `<span class="round-seg ${isCur ? 'current' : ''}"></span>`;
        })
        .join('');

      hud.innerHTML = `
        <div class="hud-top-row">
          <div class="round-track">${segs}</div>
        </div>
        <div class="puzzle-meta">
          <span class="puzzle-kicker">0${this.dailyIndex + 1}/05</span>
          <span class="puzzle-title">${p.title}</span>
          ${this.renderRatioRuler(p.targets)}
          ${tag}
        </div>
      `;
    } else if (this.mode === 'endless') {
      const heartsHtml = [0, 1, 2]
        .map(
          (i) =>
            `<span class="heart ${i >= this.endlessHearts ? 'lost' : ''}">${ICONS.heart}</span>`
        )
        .join('');
      const best = loadBestEndless();
      const hotClass = this.endlessStreak >= 3 ? 'streak-hot' : '';
      hud.innerHTML = `
        <div class="hud-top-row endless-bar">
          <div class="hearts" aria-label="Lives">${heartsHtml}</div>
          <span class="stat-chip">SCORE <strong>${this.endlessScore}</strong></span>
          <span class="stat-chip ${hotClass}">${ICONS.flame} <strong>${this.endlessStreak}</strong></span>
          <span class="stat-chip">BEST <strong>${Math.max(best.score, this.endlessScore)}</strong></span>
        </div>
        <div class="puzzle-meta">
          <span class="puzzle-kicker">LV.${String(this.endlessLevel).padStart(2, '0')}</span>
          <span class="puzzle-title">${p.title}</span>
          ${this.renderRatioRuler(p.targets)}
          ${tag}
        </div>
      `;
    } else {
      // Blitz 60s HUD
      const urgent = this.blitzTimeLeft <= 10;
      const pct = Math.max(0, Math.min(100, (this.blitzTimeLeft / 60) * 100));
      const mult = 1 + Math.min(3, Math.floor(this.blitzStreak / 2));
      const hotClass = this.blitzStreak >= 2 ? 'streak-hot' : '';
      hud.innerHTML = `
        <div class="hud-top-row endless-bar">
          <span class="stat-chip ${urgent ? 'timer-urgent' : ''}" id="blitz-clock">${ICONS.timer} <strong>${this.blitzTimeLeft.toFixed(1)}s</strong></span>
          <span class="stat-chip">SCORE <strong>${this.blitzScore}</strong></span>
          <span class="stat-chip ${hotClass}">${ICONS.flame} <strong>${mult}×</strong></span>
          <span class="stat-chip">CUTS <strong>${this.blitzCuts}</strong></span>
        </div>
        <div class="blitz-timer-wrap">
          <div class="blitz-timer-fill ${urgent ? 'urgent' : ''}" id="blitz-bar" style="width:${pct}%"></div>
        </div>
        <div class="puzzle-meta">
          <span class="puzzle-title">${p.title}</span>
          ${this.renderRatioRuler(p.targets)}
          ${tag}
        </div>
      `;
    }
  }

  private updateBlitzClockDom() {
    const clock = this.root.querySelector('#blitz-clock');
    const bar = this.root.querySelector('#blitz-bar') as HTMLElement | null;
    const urgent = this.blitzTimeLeft <= 10;
    if (clock) {
      clock.classList.toggle('timer-urgent', urgent);
      const strong = clock.querySelector('strong');
      if (strong) strong.textContent = `${Math.max(0, this.blitzTimeLeft).toFixed(1)}s`;
    }
    if (bar) {
      bar.classList.toggle('urgent', urgent);
      bar.style.width = `${Math.max(0, Math.min(100, (this.blitzTimeLeft / 60) * 100))}%`;
    }
  }

  private gradeIcon(grade: GradeTier): string {
    if (grade === 'PERFECT') return ICONS.diamond;
    if (grade === 'RAZOR') return ICONS.spark;
    return `<span class="grade-dot ${grade}"></span>`;
  }

  private renderFooter() {
    const dock = this.root.querySelector('#footer-dock') as HTMLElement;

    if (this.mode === 'daily' && this.dailyProgress.completed && !this.roundDone) {
      dock.innerHTML = `
        <button class="btn btn-primary" id="btn-open-summary">View Today's Results</button>
        <button class="btn btn-secondary" id="btn-try-blitz">Blitz 60s ${ICONS.arrowRight}</button>
      `;
      dock.querySelector('#btn-open-summary')?.addEventListener('click', () => {
        this.openDailySummary(false);
      });
      dock.querySelector('#btn-try-blitz')?.addEventListener('click', () => {
        this.switchMode('blitz');
      });
      return;
    }

    if (!this.roundDone || !this.lastResult) {
      let msg = 'Drag straight across the shape to slice';
      if (this.mode === 'blitz' && !this.blitzStarted) {
        msg = 'First slice starts the 60s clock — RAZOR +1.5s · PERFECT +3.5s';
      } else if (this.currentPuzzle.cutsRequired > 1 && this.cutsMade === 1) {
        msg = 'First cut locked — slice one more line for 3 equal pieces';
      } else if (this.currentPuzzle.pin) {
        msg = 'Drag anywhere to rotate the laser blade around the brass pin';
      } else if (this.currentPuzzle.heavyCores && this.currentPuzzle.heavyCores.length > 0) {
        msg = 'Gold core weighs 2× — balance the total weight 50 / 50';
      } else if (this.currentPuzzle.holes.length > 0) {
        msg = 'Drag straight across — the hatched cutout has zero area';
      } else if (this.currentPuzzle.rotationSpeed) {
        msg = 'Time your cut as the sculpture spins smoothly';
      }
      dock.innerHTML = `
        <div class="hint-pill">
          <span class="hint-dot"></span>
          <span>${msg}</span>
        </div>
      `;
      return;
    }

    const r = this.lastResult;
    const splitStr = r.actuals.map((v) => `${v.toFixed(1)}%`).join(' / ');
    const meterPct = Math.max(8, Math.min(100, Math.round(100 - r.error * 8)));

    if (this.mode === 'blitz') {
      dock.innerHTML = `
        <div class="result-bar">
          <div class="grade-block">
            <div class="grade-top">
              <span class="grade-pill ${r.grade}">${this.gradeIcon(r.grade)} ${r.grade}</span>
              <span class="grade-splits">${splitStr} · ±${r.error.toFixed(2)}%</span>
            </div>
            <div class="precision-meter">
              <div class="precision-fill ${r.grade}" style="width:${meterPct}%"></div>
            </div>
          </div>
          <span class="mechanic-tag">NEXT…</span>
        </div>
      `;
      return;
    }

    const isLastDaily =
      this.mode === 'daily' && this.dailyProgress.results.length >= this.dailyPuzzles.length;
    const ctaLabel =
      this.mode === 'endless' && this.endlessGameOver
        ? 'See Score'
        : isLastDaily
          ? 'View Results'
          : 'Next Shape';

    dock.innerHTML = `
      <div class="result-bar">
        <div class="grade-block">
          <div class="grade-top">
            <span class="grade-pill ${r.grade}">${this.gradeIcon(r.grade)} ${r.grade}</span>
            <span class="grade-splits">${splitStr} · ±${r.error.toFixed(2)}%</span>
          </div>
          <div class="precision-meter">
            <div class="precision-fill ${r.grade}" style="width:${meterPct}%"></div>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-next-round">
          <span>${ctaLabel}</span>
          ${ICONS.arrowRight}
          <span class="kbd-hint">↵</span>
        </button>
      </div>
    `;
    dock.querySelector('#btn-next-round')?.addEventListener('click', () => this.advanceRound());
  }

  private showToast(msg: string) {
    const el = this.root.querySelector('#stage-toast') as HTMLElement;
    el.textContent = msg;
    el.classList.add('visible');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('visible');
    }, 2200);
  }

  /** Builds the active cut line (free drag, or magnetically pivoted through Anchor Pin). */
  private computeActiveCutLine(start: Vec2, end: Vec2): CutLine {
    if (this.currentPuzzle.pin) {
      const worldPin =
        Math.abs(this.shapeAngle) > 1e-6
          ? rotateVec(this.currentPuzzle.pin, this.shapeAngle)
          : this.currentPuzzle.pin;
      const d = sub(end, worldPin);
      const dir = normalize(dist(end, worldPin) > 0.02 ? d : { x: 1, y: 0 });
      return {
        a: add(worldPin, scale(dir, -1.25)),
        b: add(worldPin, scale(dir, 1.25)),
      };
    }
    return { a: start, b: end };
  }

  private checkCardinalTick(line: CutLine) {
    const dx = line.b.x - line.a.x;
    const dy = line.b.y - line.a.y;
    if (Math.hypot(dx, dy) < 0.08) return;
    let deg = ((Math.atan2(dy, dx) * 180) / Math.PI) % 180;
    if (deg < 0) deg += 180;
    const cardinals = [0, 45, 90, 135, 180];
    let hitBucket: number | null = null;
    for (const c of cardinals) {
      if (Math.abs(deg - c) < 1.2) {
        hitBucket = c === 180 ? 0 : c;
        break;
      }
    }
    if (hitBucket !== null && hitBucket !== this.lastCardinalBucket) {
      sound.playAngleTick();
      this.lastCardinalBucket = hitBucket;
    } else if (hitBucket === null) {
      this.lastCardinalBucket = null;
    }
  }

  private onPointerDown(e: PointerEvent) {
    if (this.roundDone) return;
    if (this.mode === 'daily' && this.dailyProgress.completed) return;
    if (this.mode === 'blitz' && this.blitzOver) return;
    if (this.activeModal !== 'none') return;
    if (this.themePopoverOpen) this.setThemePopover(false);

    this.dragging = true;
    this.activePointerId = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    const pt = this.renderer.clientToWorld(e.clientX, e.clientY);
    this.dragStart = pt;
    this.dragEnd = pt;
    this.lastCardinalBucket = null;
    sound.playDragStart();
  }

  private onPointerMove(e: PointerEvent) {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragEnd = this.renderer.clientToWorld(e.clientX, e.clientY);
    if (this.dragStart && this.dragEnd) {
      const line = this.computeActiveCutLine(this.dragStart, this.dragEnd);
      this.checkCardinalTick(line);
    }
  }

  private onPointerCancel(e: PointerEvent) {
    if (e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    this.dragStart = null;
    this.dragEnd = null;
  }

  private onPointerUp(e: PointerEvent) {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    const start = this.dragStart;
    const end = this.renderer.clientToWorld(e.clientX, e.clientY);
    this.dragStart = null;
    this.dragEnd = null;

    if (!start) return;
    if (!this.currentPuzzle.pin && dist(start, end) < 0.16) return;
    if (this.currentPuzzle.pin && dist(end, this.currentPuzzle.pin) < 0.05) return;

    const worldLine = this.computeActiveCutLine(start, end);
    this.executeCut(worldLine);
  }

  private executeCut(worldLine: CutLine) {
    // Transform world cut line into shape's local coordinate space (for spinning sculptures)
    const line: CutLine =
      Math.abs(this.shapeAngle) > 1e-6
        ? {
            a: rotateVec(worldLine.a, -this.shapeAngle),
            b: rotateVec(worldLine.b, -this.shapeAngle),
          }
        : worldLine;

    const expectedPiecesAfterCut =
      this.currentPuzzle.cutsRequired === 1
        ? 2
        : this.cutsMade === 0
          ? 2
          : 3;

    const dir = normalize(sub(line.b, line.a));
    const normal: Vec2 = { x: -dir.y, y: dir.x };

    const nextPieces: Piece[] = [];
    const cutSeamSegments: Array<{ a: Vec2; b: Vec2 }> = [];
    let anySplit = false;

    for (const piece of this.pieces) {
      const localLine: CutLine = {
        a: sub(line.a, piece.offset),
        b: sub(line.b, piece.offset),
      };

      if (!segmentCrossesPolygon(localLine, piece.outer)) {
        nextPieces.push(piece);
        continue;
      }

      const split = splitPiece(piece, localLine);
      if (!split.didSplit) {
        nextPieces.push(piece);
        continue;
      }

      anySplit = true;
      const sepDist = this.currentPuzzle.cutsRequired > 1 && this.cutsMade === 0 ? 0.042 : 0.072;

      for (const p of split.posPieces) {
        p.offset = { ...piece.offset };
        p.targetOffset = add(piece.targetOffset, scale(normal, sepDist));
        p.targetRotation = 0.024;
        nextPieces.push(p);
      }
      for (const p of split.negPieces) {
        p.offset = { ...piece.offset };
        p.targetOffset = add(piece.targetOffset, scale(normal, -sepDist));
        p.targetRotation = -0.024;
        nextPieces.push(p);
      }
      for (const seg of split.cutSegments) {
        const wa = add(seg.a, piece.offset);
        const wb = add(seg.b, piece.offset);
        cutSeamSegments.push({
          a: Math.abs(this.shapeAngle) > 1e-6 ? rotateVec(wa, this.shapeAngle) : wa,
          b: Math.abs(this.shapeAngle) > 1e-6 ? rotateVec(wb, this.shapeAngle) : wb,
        });
      }
    }

    if (!anySplit) {
      sound.playInvalid();
      this.shakeAmount = 0.55;
      this.showToast('Slice straight through the shape');
      return;
    }

    const minFraction = Math.min(...nextPieces.map((p) => p.area / this.totalArea));
    if (minFraction < 0.012) {
      sound.playInvalid();
      this.shakeAmount = 0.5;
      this.showToast('Cut grazed the edge — slice deeper');
      return;
    }

    if (nextPieces.length !== expectedPiecesAfterCut) {
      sound.playInvalid();
      this.shakeAmount = 0.6;
      if (this.currentPuzzle.cutsRequired === 2 && nextPieces.length > 3) {
        this.showToast(`Made ${nextPieces.length} pieces — avoid crossing the first cut inside`);
      } else {
        this.showToast(`Split into ${nextPieces.length} pieces — aim for ${expectedPiecesAfterCut}`);
      }
      return;
    }

    // Valid cut committed!
    if (this.mode === 'blitz' && !this.blitzStarted) {
      this.blitzStarted = true;
    }
    if (this.showGuideHint) {
      this.showGuideHint = false;
      markOnboarded();
    }

    this.pieces = nextPieces;
    this.cutsMade++;
    this.completedCuts.push(line);
    this.freezeUntil = performance.now() + 40;
    sound.playSlice();

    if (this.cutsMade < this.currentPuzzle.cutsRequired) {
      this.renderer.spawnCutEffects(cutSeamSegments, this.theme, this.currentPuzzle.colorSlot, false);
      this.renderHud();
      this.renderFooter();
      return;
    }

    // Compute ideal cut guide (pivoted around pin OR parallel to player cut)
    if (this.currentPuzzle.cutsRequired === 1) {
      if (this.currentPuzzle.pin) {
        this.idealCut = findPivotedIdealCut(
          this.currentPuzzle.outer,
          this.currentPuzzle.holes,
          this.currentPuzzle.pin,
          this.currentPuzzle.targets,
          this.currentPuzzle.heavyCores ?? []
        );
      } else {
        this.idealCut = findParallelIdealCut(
          this.currentPuzzle.outer,
          this.currentPuzzle.holes,
          line,
          this.currentPuzzle.targets,
          this.currentPuzzle.heavyCores ?? []
        );
      }
    }

    const result = evaluateCut(
      this.currentPuzzle,
      this.pieces.map((p) => p.area)
    );
    if (result.error <= 0.25) {
      this.idealCut = null;
    }

    this.lastResult = result;
    this.roundDone = true;
    this.showPercentages = true;
    this.revealProgress = 0;

    const isPerfect = result.grade === 'PERFECT';
    this.renderer.spawnCutEffects(
      cutSeamSegments,
      this.theme,
      this.currentPuzzle.colorSlot,
      isPerfect
    );
    if (isPerfect) {
      this.renderer.spawnPerfectBurst();
      this.shakeAmount = 0.45;
    } else if (result.grade === 'MISS') {
      this.shakeAmount = 0.65;
    }

    const stampColors: Record<GradeTier, string> = {
      PERFECT: '#F59E0B',
      RAZOR: '#10B981',
      GREAT: '#EAB308',
      GOOD: '#EA580C',
      MISS: '#EF4444',
    };

    if (this.mode === 'daily') {
      sound.playResult(result.grade, this.dailyIndex + 1);
      this.renderer.spawnStamp(
        result.grade,
        `±${result.error.toFixed(2)}%`,
        stampColors[result.grade],
        isPerfect
      );
      this.recordDailyRound(result);
    } else if (this.mode === 'endless') {
      this.recordEndlessRound(result);
      this.renderer.spawnStamp(
        result.grade,
        result.grade === 'MISS' ? '-1 HEART' : `+${result.score} · ±${result.error.toFixed(2)}%`,
        stampColors[result.grade],
        isPerfect
      );
    } else {
      const bonusSec = this.recordBlitzRound(result);
      const subTxt = bonusSec > 0 ? `+${bonusSec.toFixed(1)}s BONUS!` : `±${result.error.toFixed(2)}%`;
      this.renderer.spawnStamp(
        result.grade,
        subTxt,
        stampColors[result.grade],
        isPerfect
      );
      // Snappy auto-advance in Blitz mode
      this.clearBlitzAutoTimer();
      this.blitzAutoTimer = window.setTimeout(() => {
        if (this.mode === 'blitz' && !this.blitzOver) {
          this.blitzRound++;
          this.loadPuzzle(generateBlitzPuzzle(this.blitzRound, this.blitzSeed));
        }
      }, isPerfect ? 780 : 620);
    }

    this.renderHud();
    this.renderFooter();
  }

  private recordDailyRound(result: RoundResult) {
    this.dailyProgress.results.push(result);
    const n = this.dailyProgress.results.length;
    const sumErr = this.dailyProgress.results.reduce((s, r) => s + r.error, 0);
    const sumScore = this.dailyProgress.results.reduce((s, r) => s + r.score, 0);
    this.dailyProgress.avgError = Number((sumErr / n).toFixed(2));
    this.dailyProgress.totalScore = sumScore;

    if (n >= this.dailyPuzzles.length) {
      this.dailyProgress.completed = true;
      updateDailyStreak(this.dayKey);
    }
    saveDailyProgress(this.dailyProgress);
  }

  private recordEndlessRound(result: RoundResult) {
    this.endlessErrors.push(result.error);
    if (result.grade === 'MISS') {
      this.endlessHearts = Math.max(0, this.endlessHearts - 1);
      this.endlessStreak = 0;
      sound.playResult('MISS', 1);
      if (this.endlessHearts <= 0) {
        this.endlessGameOver = true;
        saveBestEndless(this.endlessScore, this.endlessBestRunStreak);
      }
    } else {
      this.endlessStreak++;
      this.endlessBestRunStreak = Math.max(this.endlessBestRunStreak, this.endlessStreak);
      const streakMult = 1 + Math.min(1.5, (this.endlessStreak - 1) * 0.15);
      this.endlessScore += Math.round(result.score * streakMult);
      if (result.grade === 'PERFECT' && this.endlessHearts < 3) {
        this.endlessHearts++;
        this.showToast('PERFECT slice — +1 life restored');
      }
      sound.playResult(result.grade, this.endlessStreak);
      saveBestEndless(this.endlessScore, this.endlessBestRunStreak);
    }
  }

  private recordBlitzRound(result: RoundResult): number {
    this.blitzCuts++;
    this.blitzErrors.push(result.error);
    let bonusSec = 0;

    if (result.grade === 'PERFECT') {
      bonusSec = 3.5;
      this.blitzStreak++;
    } else if (result.grade === 'RAZOR') {
      bonusSec = 1.5;
      this.blitzStreak++;
    } else if (result.grade === 'GREAT') {
      this.blitzStreak++;
    } else {
      this.blitzStreak = 0;
    }

    this.blitzMaxStreak = Math.max(this.blitzMaxStreak, this.blitzStreak);
    this.blitzTimeLeft = Math.min(60, this.blitzTimeLeft + bonusSec);

    const mult = 1 + Math.min(3, Math.floor(this.blitzStreak / 2));
    if (result.grade !== 'MISS') {
      this.blitzScore += Math.round(result.score * mult);
    }
    sound.playResult(result.grade, Math.max(1, this.blitzStreak));
    saveBestBlitz(this.blitzScore, this.blitzCuts);
    return bonusSec;
  }

  private advanceRound() {
    if (this.mode === 'daily') {
      if (this.dailyProgress.completed) {
        this.openDailySummary(true);
      } else {
        this.dailyIndex = this.dailyProgress.results.length;
        this.loadPuzzle(this.dailyPuzzles[this.dailyIndex]);
      }
      return;
    }

    if (this.mode === 'endless') {
      if (this.endlessGameOver) {
        this.openEndlessOver();
      } else {
        this.endlessLevel++;
        this.loadPuzzle(generateEndlessPuzzle(this.endlessLevel, this.endlessSeed));
      }
    }
  }

  private async openDailySummary(shouldSubmit: boolean) {
    this.activeModal = 'dailySummary';
    this.renderDailySummaryModal();
    this.openModalElement();

    if (shouldSubmit && !this.dailyProgress.submitted) {
      const stats = await submitDailyRun({
        day_key: this.dayKey,
        player_id: getPlayerId(),
        avg_error: this.dailyProgress.avgError,
        total_score: this.dailyProgress.totalScore,
        round_errors: this.dailyProgress.results.map((r) => r.error),
      });
      if (stats) {
        this.dailyProgress.submitted = true;
        this.dailyProgress.percentile = stats.percentile ?? undefined;
        this.dailyProgress.totalPlayers = stats.total_players;
        saveDailyProgress(this.dailyProgress);
        if (this.activeModal === 'dailySummary') this.renderDailySummaryModal();
      }
    } else {
      const stats = await fetchDailyStats(this.dayKey, this.dailyProgress.avgError);
      if (stats) {
        this.dailyProgress.percentile = stats.percentile ?? undefined;
        this.dailyProgress.totalPlayers = stats.total_players;
        saveDailyProgress(this.dailyProgress);
        if (this.activeModal === 'dailySummary') this.renderDailySummaryModal();
      }
    }
  }

  private renderDailySummaryModal() {
    const card = this.root.querySelector('#modal-card') as HTMLElement;
    const p = this.dailyProgress;
    const rank = getOverallRank(p.avgError);
    const streak = loadDailyStreak();

    const pctHtml =
      typeof p.percentile === 'number' && p.totalPlayers
        ? p.totalPlayers <= 1
          ? `<span class="percentile-left">${ICONS.globe}<span>First global entry today — you set the bar</span></span><strong>#1</strong>`
          : `<span class="percentile-left">${ICONS.globe}<span>Beat <strong>${Math.round(p.percentile)}%</strong> of ${p.totalPlayers} players</span></span><strong>Top ${Math.max(1, Math.round(100 - p.percentile))}%</strong>`
        : `<span class="percentile-left">${ICONS.globe}<span>Syncing global daily percentile…</span></span><span>···</span>`;

    const rows = p.results
      .map((r, i) => {
        const barW = Math.max(8, Math.min(100, Math.round(100 - r.error * 8)));
        return `
        <div class="round-row">
          <div class="round-row-top">
            <div class="round-row-left">
              <span class="grade-dot ${r.grade}"></span>
              <strong>0${i + 1} · ${r.title}</strong>
            </div>
            <span class="round-row-splits">${r.actuals.map((v) => `${v.toFixed(1)}%`).join(' / ')} · ±${r.error.toFixed(1)}%</span>
          </div>
          <div class="round-bar-bg">
            <div class="round-bar-fill ${r.grade}" style="width:${barW}%"></div>
          </div>
        </div>`;
      })
      .join('');

    card.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-kicker">DAILY № ${String(p.dayNumber).padStart(2, '0')} · ${p.dayKey}</div>
          <h2 class="modal-title">${rank.label}</h2>
        </div>
        <button class="icon-btn" id="btn-close-modal" aria-label="Close">${ICONS.close}</button>
      </div>

      <div class="rank-hero">
        <div class="rank-letter">${rank.letter}</div>
        <div class="rank-metrics">
          <div>
            <div class="metric-val">${p.avgError.toFixed(2)}%</div>
            <div class="metric-lbl">Avg Error</div>
          </div>
          <div>
            <div class="metric-val">${ICONS.flame}${streak}</div>
            <div class="metric-lbl">Streak</div>
          </div>
        </div>
      </div>

      <div class="percentile-banner">${pctHtml}</div>

      <div class="round-breakdown">${rows}</div>

      <div class="modal-actions">
        <div class="share-row">
          <button class="btn btn-primary" id="btn-share-card">${ICONS.copy}<span>Copy Text</span></button>
          <button class="btn btn-secondary" id="btn-save-poster">${ICONS.download}<span>Save PNG</span></button>
        </div>
        <button class="btn btn-secondary" id="btn-go-blitz"><span>Try Blitz 60s Mode</span>${ICONS.arrowRight}</button>
      </div>
      <div class="countdown-line" id="daily-countdown"></div>
    `;

    card.querySelector('#btn-close-modal')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#btn-go-blitz')?.addEventListener('click', () => this.switchMode('blitz'));
    card.querySelector('#btn-save-poster')?.addEventListener('click', () => {
      downloadSharePoster(this.dailyProgress, this.theme);
      this.showToast('Saved high-res PNG share poster');
    });
    card.querySelector('#btn-share-card')?.addEventListener('click', async () => {
      const text = buildShareText(this.dailyProgress, window.location.origin);
      const btn = card.querySelector('#btn-share-card') as HTMLButtonElement;
      try {
        await navigator.clipboard.writeText(text);
        btn.innerHTML = `${ICONS.check}<span>Copied!</span>`;
        setTimeout(() => {
          btn.innerHTML = `${ICONS.copy}<span>Copy Text</span>`;
        }, 2200);
      } catch {
        window.prompt('Copy your HALVE result:', text);
      }
    });

    this.startCountdownTicker();
  }

  private startCountdownTicker() {
    if (this.countdownTimer) window.clearInterval(this.countdownTimer);
    const update = () => {
      const el = this.root.querySelector('#daily-countdown');
      if (!el) return;
      const ms = msUntilNextUtcDay();
      const hrs = Math.floor(ms / 3600000);
      const mins = Math.floor((ms % 3600000) / 60000);
      const secs = Math.floor((ms % 60000) / 1000);
      el.textContent = `NEXT DAILY SHAPES IN ${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} UTC`;
    };
    update();
    this.countdownTimer = window.setInterval(update, 1000);
  }

  private openBlitzOver() {
    this.activeModal = 'blitzOver';
    const avgErr =
      this.blitzErrors.length > 0
        ? this.blitzErrors.reduce((s, e) => s + e, 0) / this.blitzErrors.length
        : 0;
    const best = loadBestBlitz();
    const card = this.root.querySelector('#modal-card') as HTMLElement;

    card.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-kicker">BLITZ 60S COMPLETE</div>
          <h2 class="modal-title">${this.blitzScore.toLocaleString()} pts</h2>
        </div>
        <button class="icon-btn" id="btn-close-modal" aria-label="Close">${ICONS.close}</button>
      </div>

      <div class="rank-hero">
        <div class="rank-letter">${this.blitzCuts}</div>
        <div class="rank-metrics">
          <div>
            <div class="metric-val">${ICONS.flame}${this.blitzMaxStreak}</div>
            <div class="metric-lbl">Best Combo</div>
          </div>
          <div>
            <div class="metric-val">${avgErr.toFixed(2)}%</div>
            <div class="metric-lbl">Avg Error</div>
          </div>
        </div>
      </div>

      <div class="percentile-banner">
        <span class="percentile-left">${ICONS.trophy}<span>Personal Best</span></span>
        <strong>${Math.max(best.score, this.blitzScore).toLocaleString()} pts · ${Math.max(best.cuts, this.blitzCuts)} cuts</strong>
      </div>

      <div class="modal-actions">
        <button class="btn btn-primary" id="btn-blitz-again">Play Blitz Again</button>
        <button class="btn btn-secondary" id="btn-blitz-endless"><span>Switch to Endless</span>${ICONS.arrowRight}</button>
      </div>
    `;

    card.querySelector('#btn-close-modal')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#btn-blitz-again')?.addEventListener('click', () => {
      this.closeModal();
      this.startBlitzRun();
    });
    card.querySelector('#btn-blitz-endless')?.addEventListener('click', () => {
      this.switchMode('endless');
    });

    this.openModalElement();
  }

  private openEndlessOver() {
    this.activeModal = 'endlessOver';
    const avgErr =
      this.endlessErrors.length > 0
        ? this.endlessErrors.reduce((s, e) => s + e, 0) / this.endlessErrors.length
        : 0;
    const savedNick = getNickname();
    const card = this.root.querySelector('#modal-card') as HTMLElement;

    card.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-kicker">ENDLESS RUN COMPLETE</div>
          <h2 class="modal-title">${this.endlessScore.toLocaleString()} pts</h2>
        </div>
        <button class="icon-btn" id="btn-close-modal" aria-label="Close">${ICONS.close}</button>
      </div>

      <div class="rank-hero">
        <div class="rank-letter">Lv.${this.endlessLevel}</div>
        <div class="rank-metrics">
          <div>
            <div class="metric-val">${ICONS.flame}${this.endlessBestRunStreak}</div>
            <div class="metric-lbl">Max Streak</div>
          </div>
          <div>
            <div class="metric-val">${avgErr.toFixed(2)}%</div>
            <div class="metric-lbl">Avg Error</div>
          </div>
        </div>
      </div>

      <form class="nick-form" id="endless-submit-form">
        <input
          class="nick-input"
          id="nick-input"
          type="text"
          maxlength="18"
          placeholder="Your nickname for leaderboard"
          value="${savedNick.replace(/"/g, '&quot;')}"
        />
        <button class="btn btn-primary" type="submit" id="btn-submit-lb">
          ${this.endlessSubmitted ? `${ICONS.check}<span>Saved</span>` : 'Post'}
        </button>
      </form>

      <div class="modal-actions">
        <button class="btn btn-primary" id="btn-play-again">Play Again</button>
        <button class="btn btn-secondary" id="btn-view-lb">${ICONS.trophy}<span>Global Leaderboard</span></button>
      </div>
    `;

    card.querySelector('#btn-close-modal')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#btn-play-again')?.addEventListener('click', () => {
      this.closeModal();
      this.startEndlessRun();
    });
    card.querySelector('#btn-view-lb')?.addEventListener('click', () => this.openLeaderboard());

    const form = card.querySelector('#endless-submit-form') as HTMLFormElement;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.endlessSubmitted) return;
      const input = card.querySelector('#nick-input') as HTMLInputElement;
      const nick = input.value.trim() || 'Anonymous';
      saveNickname(nick);
      const btn = card.querySelector('#btn-submit-lb') as HTMLButtonElement;
      btn.textContent = '…';
      const ok = await submitEndlessScore({
        player_id: getPlayerId(),
        nickname: nick,
        score: this.endlessScore,
        streak: this.endlessBestRunStreak,
        avg_error: Number(avgErr.toFixed(2)),
      });
      if (ok) {
        this.endlessSubmitted = true;
        btn.innerHTML = `${ICONS.check}<span>Saved</span>`;
        this.showToast('Score posted to global leaderboard');
      } else {
        btn.textContent = 'Retry';
      }
    });

    this.openModalElement();
  }

  private async openLeaderboard() {
    this.activeModal = 'leaderboard';
    this.renderLeaderboardModal(true);
    this.openModalElement();

    const [entries, daily] = await Promise.all([
      fetchEndlessLeaderboard(),
      fetchDailyStats(this.dayKey),
    ]);
    this.leaderboardEntries = entries;
    if (daily) {
      this.todayGlobalPlayers = daily.total_players;
      this.todayGlobalAvg = daily.avg_error;
    }
    if (this.activeModal === 'leaderboard') {
      this.renderLeaderboardModal(false);
    }
  }

  private renderLeaderboardModal(loading: boolean) {
    const card = this.root.querySelector('#modal-card') as HTMLElement;
    const dailyBanner =
      this.todayGlobalPlayers > 0 && this.todayGlobalAvg !== null
        ? `<span class="percentile-left">${ICONS.globe}<span>Daily № ${String(this.dayNumber).padStart(2, '0')} · <strong>${this.todayGlobalPlayers}</strong> players</span></span><strong>±${this.todayGlobalAvg.toFixed(2)}% avg</strong>`
        : `<span class="percentile-left">${ICONS.globe}<span>Daily № ${String(this.dayNumber).padStart(2, '0')} live worldwide</span></span><strong>5 shapes</strong>`;

    const listHtml = loading
      ? `<p class="countdown-line" style="padding: 18px 0;">Loading global scores…</p>`
      : this.leaderboardEntries.length === 0
        ? `<p class="countdown-line" style="padding: 18px 0;">No Endless scores yet — claim the #1 spot.</p>`
        : this.leaderboardEntries
            .map(
              (entry, idx) => `
          <div class="lb-item">
            <span class="lb-rank">#${idx + 1}</span>
            <span class="lb-name">${escapeHtml(entry.nickname)}</span>
            <span class="lb-meta">${ICONS.flame}${entry.streak} · ±${entry.avg_error.toFixed(1)}%</span>
            <span class="lb-score">${entry.score.toLocaleString()}</span>
          </div>`
            )
            .join('');

    card.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-kicker">WORLDWIDE PRECISION</div>
          <h2 class="modal-title">Leaderboard</h2>
        </div>
        <button class="icon-btn" id="btn-close-modal" aria-label="Close">${ICONS.close}</button>
      </div>

      <div class="percentile-banner">${dailyBanner}</div>

      <div class="lb-list">${listHtml}</div>

      <div class="modal-actions">
        <button class="btn btn-secondary" id="btn-lb-done">Back to Game</button>
      </div>
    `;

    card.querySelector('#btn-close-modal')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#btn-lb-done')?.addEventListener('click', () => this.closeModal());
  }

  private openModalElement() {
    this.root.querySelector('#modal-overlay')?.classList.add('open');
  }

  private closeModal() {
    this.activeModal = 'none';
    this.root.querySelector('#modal-overlay')?.classList.remove('open');
    if (this.countdownTimer) {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private startLoop() {
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      // Blitz countdown ticker
      if (
        this.mode === 'blitz' &&
        this.blitzStarted &&
        !this.blitzOver &&
        this.activeModal === 'none'
      ) {
        this.blitzTimeLeft -= dt;
        const whole = Math.ceil(this.blitzTimeLeft);
        if (whole <= 5 && whole > 0 && whole !== this.blitzLastWholeSec) {
          this.blitzLastWholeSec = whole;
          sound.playBlitzTick(whole <= 3);
        }
        if (this.blitzTimeLeft <= 0) {
          this.blitzTimeLeft = 0;
          this.blitzOver = true;
          this.clearBlitzAutoTimer();
          this.updateBlitzClockDom();
          this.openBlitzOver();
        } else {
          this.updateBlitzClockDom();
        }
      }

      if (now >= this.freezeUntil) {
        this.renderer.update(dt, this.pieces);
        if (this.currentPuzzle.rotationSpeed && !this.roundDone) {
          this.shapeAngle += this.currentPuzzle.rotationSpeed * dt;
        }
        if (this.entranceProgress < 1) {
          this.entranceProgress = Math.min(1, this.entranceProgress + dt * 3.1);
        }
        if (this.showPercentages && this.revealProgress < 1) {
          this.revealProgress = Math.min(1, this.revealProgress + dt * 2.8);
        }
        if (this.shakeAmount > 0) {
          this.shakeAmount = Math.max(0, this.shakeAmount - dt * 3.5);
        }
      }

      const activeDragLine =
        this.dragging && this.dragStart && this.dragEnd
          ? this.computeActiveCutLine(this.dragStart, this.dragEnd)
          : null;

      this.renderer.draw({
        pieces: this.pieces,
        totalArea: this.totalArea,
        colorSlot: this.currentPuzzle.colorSlot,
        theme: this.theme,
        dragLine: activeDragLine,
        completedCuts: this.completedCuts,
        idealCut: this.idealCut,
        pin: this.currentPuzzle.pin ?? null,
        shapeAngle: this.shapeAngle,
        isSpinning: Boolean(this.currentPuzzle.rotationSpeed && !this.roundDone),
        showPercentages: this.showPercentages,
        revealProgress: this.revealProgress,
        entranceProgress: this.entranceProgress,
        isPerfect: this.lastResult?.grade === 'PERFECT',
        grade: this.lastResult?.grade ?? null,
        showGuideHint: this.showGuideHint,
        shakeAmount: this.shakeAmount,
      });

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy() {
    this.clearBlitzAutoTimer();
    window.cancelAnimationFrame(this.rafId);
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
