import type { GradeTier, ThemeMode } from '../game/types.ts';

/**
 * Tactile Web Audio API synthesizer + optional mobile haptics.
 * Pure procedural synthesis — zero external files, crisp watchmaker precision.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private theme: ThemeMode = 'paper';

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setTheme(theme: ThemeMode) {
    this.theme = theme;
  }

  public haptic(ms = 10) {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore on unsupported browsers
    }
  }

  private isDarkTheme(): boolean {
    return this.theme === 'neon' || this.theme === 'blueprint';
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playDragStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const dark = this.isDarkTheme();
    osc.frequency.setValueAtTime(dark ? 540 : 350, now);
    osc.frequency.exponentialRampToValueAtTime(dark ? 780 : 490, now + 0.042);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.048);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  /** Crisp Swiss watchmaker micro-detent when crossing cardinal angles (0°/45°/90°). */
  public playAngleTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.isDarkTheme() ? 1480 : 1120, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.02);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  public playSlice() {
    this.haptic(12);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dark = this.isDarkTheme();

    const duration = 0.115;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(dark ? 2900 : 1950, now);
    filter.frequency.exponentialRampToValueAtTime(dark ? 6400 : 3800, now + duration);
    filter.Q.value = dark ? 2.4 : 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = dark ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(dark ? 1020 : 640, now);
    osc.frequency.exponentialRampToValueAtTime(dark ? 310 : 210, now + 0.08);
    oscGain.gain.setValueAtTime(0.11, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playResult(grade: GradeTier, combo = 1) {
    if (grade === 'PERFECT') this.haptic(22);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.085;

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const baseIdx = Math.min(scale.length - 1, Math.max(0, combo - 1));

    if (grade === 'PERFECT') {
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
      chord.forEach((freq, idx) => {
        this.playTone(ctx, freq, now + idx * 0.042, 0.56, 0.085, 'sine');
      });
      return;
    }

    if (grade === 'RAZOR') {
      const f1 = scale[baseIdx];
      const f2 = scale[Math.min(scale.length - 1, baseIdx + 2)];
      this.playTone(ctx, f1, now, 0.32, 0.09, 'sine');
      this.playTone(ctx, f2, now + 0.055, 0.42, 0.09, 'triangle');
      return;
    }

    if (grade === 'GREAT') {
      this.playTone(ctx, scale[baseIdx], now, 0.28, 0.085, 'sine');
      return;
    }

    if (grade === 'GOOD') {
      this.playTone(ctx, 392.0, now, 0.22, 0.075, 'sine');
      return;
    }

    this.playTone(ctx, 185, now, 0.16, 0.09, 'triangle');
    this.playTone(ctx, 145, now + 0.09, 0.22, 0.08, 'triangle');
  }

  public playBlitzTick(urgent = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, urgent ? 920 : 680, now, 0.045, urgent ? 0.07 : 0.04, 'sine');
  }

  public playInvalid() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, 240, now, 0.1, 0.06, 'sine');
    this.playTone(ctx, 200, now + 0.06, 0.12, 0.05, 'sine');
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const sound = new SoundEngine();
