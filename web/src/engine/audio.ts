import type { GradeTier, ThemeMode } from '../game/types.ts';

/**
 * Pure Web Audio API tactile ASMR synthesizer.
 * Zero external audio files — crisp, instant, responsive across desktop & mobile.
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

  /** Subtle click when beginning a drag slice. */
  public playDragStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.theme === 'neon' ? 520 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(this.theme === 'neon' ? 760 : 480, now + 0.045);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Crisp tactile slice sound (filtered noise burst + harmonic blade snap). */
  public playSlice() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Short filtered white noise for paper/blade tear
    const duration = 0.11;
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
    filter.frequency.setValueAtTime(this.theme === 'neon' ? 2800 : 1900, now);
    filter.frequency.exponentialRampToValueAtTime(this.theme === 'neon' ? 6200 : 3600, now + duration);
    filter.Q.value = this.theme === 'neon' ? 2.4 : 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    // 2. Crisp harmonic transient
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = this.theme === 'neon' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(this.theme === 'neon' ? 980 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(this.theme === 'neon' ? 320 : 210, now + 0.08);
    oscGain.gain.setValueAtTime(0.11, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Musical pentatonic reward chime scaled by grade and combo. */
  public playResult(grade: GradeTier, combo = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.09; // Slightly after slice impact

    // C major pentatonic scale frequencies
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const baseIdx = Math.min(scale.length - 1, Math.max(0, combo - 1));

    if (grade === 'PERFECT') {
      // Shimmering major-9th arpeggio
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
      chord.forEach((freq, idx) => {
        this.playTone(ctx, freq, now + idx * 0.045, 0.55, 0.085, 'sine');
      });
      return;
    }

    if (grade === 'RAZOR') {
      const f1 = scale[baseIdx];
      const f2 = scale[Math.min(scale.length - 1, baseIdx + 2)];
      this.playTone(ctx, f1, now, 0.32, 0.09, 'sine');
      this.playTone(ctx, f2, now + 0.06, 0.42, 0.09, 'triangle');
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

    // MISS — soft muted low double-thud
    this.playTone(ctx, 185, now, 0.16, 0.09, 'triangle');
    this.playTone(ctx, 145, now + 0.09, 0.22, 0.08, 'triangle');
  }

  /** Soft bounce sound when a cut misses the shape or makes wrong piece count. */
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
