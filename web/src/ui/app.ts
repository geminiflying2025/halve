import { sound } from '../engine/audio.ts';
import {
  add,
  dist,
  findParallelIdealCut,
  makePiece,
  normalize,
  scale,
  segmentCrossesPolygon,
  splitPiece,
  sub,
} from '../engine/geometry.ts';
import { getDayNumber, getTodayUtcKey, msUntilNextUtcDay } from '../engine/prng.ts';
import { generateDailyPuzzles, generateEndlessPuzzle } from '../engine/puzzles.ts';
import { GameRenderer, type IdealCutOverlay } from '../engine/renderer.ts';
import {
  fetchDailyStats,
  fetchEndlessLeaderboard,
  submitDailyRun,
  submitEndlessScore,
} from '../game/api.ts';
import { buildShareText, evaluateCut, getOverallRank } from '../game/scoring.ts';
import {
  getNickname,
  getPlayerId,
  hasOnboarded,
  loadBestEndless,
  loadDailyProgress,
  loadDailyStreak,
  loadSoundEnabled,
  loadTheme,
  markOnboarded,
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

export class HalveApp {
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private renderer!: GameRenderer;

  private theme: ThemeMode = loadTheme();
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

  // Active round state
  private currentPuzzle!: PuzzleDef;
  private pieces: Piece[] = [];
  private totalArea = 1;
  private cutsMade = 0;
  private completedCuts: CutLine[] = [];
  private idealCut: IdealCutOverlay | null = null;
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

  // Modal state
  private activeModal: 'none' | 'dailySummary' | 'endlessOver' | 'leaderboard' = 'none';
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
    if (meta) {
      meta.setAttribute('content', theme === 'neon' ? '#070911' : '#F3EEE3');
    }
    sound.setTheme(theme);
    saveTheme(theme);
  }

  private renderShell() {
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
        </nav>

        <div class="controls">
          <button class="icon-btn" id="btn-leaderboard" title="Global Leaderboard" aria-label="Leaderboard">${ICONS.trophy}</button>
          <button class="icon-btn" id="btn-theme" title="Switch Theme" aria-label="Switch Theme"></button>
          <button class="icon-btn" id="btn-sound" title="Toggle Sound" aria-label="Toggle Sound"></button>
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
    const themeBtn = this.root.querySelector('#btn-theme') as HTMLButtonElement;
    const soundBtn = this.root.querySelector('#btn-sound') as HTMLButtonElement;
    const tag = this.root.querySelector('#brand-tag') as HTMLElement;

    themeBtn.innerHTML = this.theme === 'paper' ? ICONS.moon : ICONS.sun;
    themeBtn.title = this.theme === 'paper' ? 'Switch to Neon Glass' : 'Switch to Warm Paper';
    soundBtn.innerHTML = this.soundOn ? ICONS.soundOn : ICONS.soundOff;
    tag.textContent =
      this.mode === 'daily' ? `№ ${String(this.dayNumber).padStart(2, '0')}` : 'ARCADE';

    this.root.querySelectorAll('.mode-btn').forEach((btn) => {
      const m = btn.getAttribute('data-mode');
      btn.classList.toggle('active', m === this.mode);
    });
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

    this.root.querySelector('#btn-theme')?.addEventListener('click', () => {
      this.applyTheme(this.theme === 'paper' ? 'neon' : 'paper');
      this.syncTopControls();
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
      if (e.key === 'Escape' && this.activeModal !== 'none') {
        this.closeModal();
        return;
      }
      if (
        (e.key === ' ' || e.key === 'Enter') &&
        this.activeModal === 'none' &&
        this.roundDone
      ) {
        e.preventDefault();
        this.advanceRound();
      }
    });
  }

  private switchMode(nextMode: GameMode) {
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
    } else {
      this.startEndlessRun();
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

  private loadPuzzle(puzzle: PuzzleDef) {
    this.currentPuzzle = puzzle;
    const piece = makePiece(puzzle.outer, puzzle.holes, 0);
    this.pieces = [piece];
    this.totalArea = piece.area;
    this.cutsMade = 0;
    this.completedCuts = [];
    this.idealCut = null;
    this.roundDone = false;
    this.lastResult = null;
    this.showPercentages = false;
    this.revealProgress = 0;
    this.entranceProgress = 0;
    this.dragging = false;
    this.dragStart = null;
    this.dragEnd = null;
    this.renderer.clearEffects();

    this.renderHud();
    this.renderFooter();
  }

  private renderRatioRuler(targets: number[]): string {
    const slices = targets
      .map(
        (t) =>
          `<span class="ratio-slice" style="flex:${t}">${Math.round(t)}%</span>`
      )
      .join('');
    return `<div class="ratio-ruler" aria-label="Target ratio">${slices}</div>`;
  }

  private renderHud() {
    const hud = this.root.querySelector('#hud') as HTMLElement;
    const p = this.currentPuzzle;
    const cutPill =
      p.cutsRequired > 1
        ? `<span class="cut-badge">CUT ${Math.min(this.cutsMade + 1, p.cutsRequired)}/${p.cutsRequired}</span>`
        : '';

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
          ${cutPill}
        </div>
      `;
    } else {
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
          ${cutPill}
        </div>
      `;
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
        <button class="btn btn-secondary" id="btn-try-endless">Endless Mode ${ICONS.arrowRight}</button>
      `;
      dock.querySelector('#btn-open-summary')?.addEventListener('click', () => {
        this.openDailySummary(false);
      });
      dock.querySelector('#btn-try-endless')?.addEventListener('click', () => {
        this.switchMode('endless');
      });
      return;
    }

    if (!this.roundDone || !this.lastResult) {
      const msg =
        this.currentPuzzle.cutsRequired > 1 && this.cutsMade === 1
          ? 'First cut locked — slice one more line to form 3 equal pieces'
          : this.currentPuzzle.kind === 'cutout'
            ? 'Drag straight across — the hatched cutout has zero area'
            : 'Drag straight across the shape to slice';
      dock.innerHTML = `
        <div class="hint-pill">
          <span class="hint-dot"></span>
          <span>${msg}</span>
        </div>
      `;
      return;
    }

    const r = this.lastResult;
    const isLastDaily =
      this.mode === 'daily' && this.dailyProgress.results.length >= this.dailyPuzzles.length;
    const ctaLabel =
      this.mode === 'endless' && this.endlessGameOver
        ? 'See Score'
        : isLastDaily
          ? 'View Results'
          : 'Next Shape';

    const splitStr = r.actuals.map((v) => `${v.toFixed(1)}%`).join(' / ');
    const meterPct = Math.max(8, Math.min(100, Math.round(100 - r.error * 8)));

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

  private onPointerDown(e: PointerEvent) {
    if (this.roundDone) return;
    if (this.mode === 'daily' && this.dailyProgress.completed) return;
    if (this.activeModal !== 'none') return;

    this.dragging = true;
    this.activePointerId = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    const pt = this.renderer.clientToWorld(e.clientX, e.clientY);
    this.dragStart = pt;
    this.dragEnd = pt;
    sound.playDragStart();
  }

  private onPointerMove(e: PointerEvent) {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragEnd = this.renderer.clientToWorld(e.clientX, e.clientY);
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

    if (!start || dist(start, end) < 0.16) return;
    this.executeCut({ a: start, b: end });
  }

  private executeCut(line: CutLine) {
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
        cutSeamSegments.push({
          a: add(seg.a, piece.offset),
          b: add(seg.b, piece.offset),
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

    // Commit valid cut
    if (this.showGuideHint) {
      this.showGuideHint = false;
      markOnboarded();
    }

    this.pieces = nextPieces;
    this.cutsMade++;
    this.completedCuts.push(line);
    this.freezeUntil = performance.now() + 42;
    sound.playSlice();

    if (this.cutsMade < this.currentPuzzle.cutsRequired) {
      this.renderer.spawnCutEffects(cutSeamSegments, this.theme, this.currentPuzzle.colorSlot, false);
      this.renderHud();
      this.renderFooter();
      return;
    }

    // Compute exact parallel ideal cut reference for 1-cut rounds so player sees how close they were!
    if (this.currentPuzzle.cutsRequired === 1) {
      this.idealCut = findParallelIdealCut(
        this.currentPuzzle.outer,
        this.currentPuzzle.holes,
        line,
        this.currentPuzzle.targets
      );
    }

    const result = evaluateCut(
      this.currentPuzzle,
      this.pieces.map((p) => p.area)
    );
    if (result.error <= 0.25) {
      // On virtually perfect cuts, hide ideal ghost line so the clean split shines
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

    if (this.mode === 'daily') {
      sound.playResult(result.grade, this.dailyIndex + 1);
      this.recordDailyRound(result);
    } else {
      this.recordEndlessRound(result);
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

    if (this.endlessGameOver) {
      this.openEndlessOver();
    } else {
      this.endlessLevel++;
      this.loadPuzzle(generateEndlessPuzzle(this.endlessLevel, this.endlessSeed));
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
        if (this.activeModal === 'dailySummary') {
          this.renderDailySummaryModal();
        }
      }
    } else {
      const stats = await fetchDailyStats(this.dayKey, this.dailyProgress.avgError);
      if (stats) {
        this.dailyProgress.percentile = stats.percentile ?? undefined;
        this.dailyProgress.totalPlayers = stats.total_players;
        saveDailyProgress(this.dailyProgress);
        if (this.activeModal === 'dailySummary') {
          this.renderDailySummaryModal();
        }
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
        <button class="btn btn-primary" id="btn-share-card">${ICONS.copy}<span>Copy Share Card</span></button>
        <button class="btn btn-secondary" id="btn-go-endless"><span>Play Endless Mode</span>${ICONS.arrowRight}</button>
      </div>
      <div class="countdown-line" id="daily-countdown"></div>
    `;

    card.querySelector('#btn-close-modal')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#btn-go-endless')?.addEventListener('click', () => this.switchMode('endless'));
    card.querySelector('#btn-share-card')?.addEventListener('click', async () => {
      const shareUrl = window.location.origin;
      const text = buildShareText(this.dailyProgress, shareUrl);
      const btn = card.querySelector('#btn-share-card') as HTMLButtonElement;
      try {
        await navigator.clipboard.writeText(text);
        btn.innerHTML = `${ICONS.check}<span>Copied! Ready to paste</span>`;
        setTimeout(() => {
          btn.innerHTML = `${ICONS.copy}<span>Copy Share Card</span>`;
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

      if (now >= this.freezeUntil) {
        this.renderer.update(dt, this.pieces);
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

      this.renderer.draw({
        pieces: this.pieces,
        totalArea: this.totalArea,
        colorSlot: this.currentPuzzle.colorSlot,
        theme: this.theme,
        dragLine:
          this.dragging && this.dragStart && this.dragEnd
            ? { a: this.dragStart, b: this.dragEnd }
            : null,
        completedCuts: this.completedCuts,
        idealCut: this.idealCut,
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
