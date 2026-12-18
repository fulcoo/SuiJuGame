/**
 * 100% offline local audio synthesizer using Web Audio API.
 * Zero external audio file or CDN dependencies.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;
  private vibrateEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  configure(opts: { sfxEnabled?: boolean; bgmEnabled?: boolean; vibrateEnabled?: boolean }) {
    if (opts.sfxEnabled !== undefined) this.sfxEnabled = opts.sfxEnabled;
    if (opts.vibrateEnabled !== undefined) this.vibrateEnabled = opts.vibrateEnabled;
    if (opts.bgmEnabled !== undefined) {
      this.bgmEnabled = opts.bgmEnabled;
      if (this.bgmEnabled) {
        this.startBgm();
      } else {
        this.stopBgm();
      }
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.12,
    delay = 0
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  vibrate(pattern: number | number[]) {
    if (!this.vibrateEnabled || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported vibrate
    }
  }

  playSelect() {
    this.playTone(620, 0.055, 'triangle', 0.07);
  }

  playCardSnap() {
    this.playTone(260, 0.08, 'triangle', 0.14);
    this.playTone(520, 0.07, 'sine', 0.08, 0.025);
  }

  playPass() {
    this.playTone(240, 0.12, 'sine', 0.08);
    this.playTone(190, 0.14, 'sine', 0.06, 0.06);
  }

  playDeal() {
    this.playTone(440, 0.04, 'triangle', 0.05);
  }

  playBomb() {
    this.playTone(120, 0.25, 'sawtooth', 0.16);
    this.playTone(85, 0.35, 'triangle', 0.18, 0.05);
    this.playTone(420, 0.18, 'square', 0.08, 0.08);
    this.vibrate([40, 30, 80]);
  }

  playStraightFlush() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => this.playTone(f, 0.18, 'triangle', 0.1, idx * 0.065));
    this.vibrate([30, 20, 50]);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => this.playTone(f, 0.24, 'sine', 0.11, idx * 0.09));
  }

  playError() {
    this.playTone(180, 0.15, 'sawtooth', 0.09);
  }

  playStonePlace(isBlack = true) {
    // Crisp wooden board tap + stone click resonance
    this.playTone(isBlack ? 185 : 225, 0.065, 'triangle', 0.16);
    this.playTone(isBlack ? 960 : 1220, 0.038, 'sine', 0.085, 0.004);
    this.vibrate(12);
  }

  playUndo() {
    this.playTone(440, 0.075, 'sine', 0.07);
    this.playTone(330, 0.095, 'sine', 0.06, 0.055);
  }

  playMarbleHop(hopIndex = 0) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = scale[Math.min(hopIndex, scale.length - 1)];
    this.playTone(freq, 0.08, 'sine', 0.1);
    this.playTone(freq * 1.5, 0.04, 'triangle', 0.04, 0.008);
    this.vibrate(10);
  }

  playUnoCall() {
    this.playTone(659.25, 0.11, 'triangle', 0.13, 0);
    this.playTone(880.0, 0.12, 'triangle', 0.14, 0.075);
    this.playTone(1174.66, 0.18, 'sine', 0.13, 0.15);
    this.vibrate([25, 25, 45]);
  }

  playColorChange() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => this.playTone(f, 0.12, 'sine', 0.09, idx * 0.045));
  }

  playReverse() {
    this.playTone(580, 0.09, 'triangle', 0.1, 0);
    this.playTone(390, 0.09, 'triangle', 0.1, 0.055);
    this.playTone(660, 0.12, 'sine', 0.09, 0.11);
  }

  playPenalty() {
    this.playTone(170, 0.18, 'sawtooth', 0.12, 0);
    this.playTone(130, 0.24, 'triangle', 0.15, 0.06);
    this.vibrate([35, 25, 65]);
  }

  playTileClick() {
    this.playTone(760, 0.045, 'triangle', 0.08);
  }

  playTileDiscard() {
    this.playTone(210, 0.06, 'triangle', 0.15);
    this.playTone(680, 0.04, 'sine', 0.08, 0.008);
    this.vibrate(10);
  }

  playPengGang() {
    this.playTone(330, 0.09, 'triangle', 0.14, 0);
    this.playTone(523.25, 0.12, 'triangle', 0.14, 0.06);
    this.vibrate([20, 20, 35]);
  }

  playMahjongHu() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, idx) => this.playTone(f, 0.22, 'triangle', 0.12, idx * 0.07));
    this.vibrate([40, 30, 80]);
  }

  private startBgm() {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66];
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled) return;
      const ctx = this.getContext();
      if (!ctx) return;
      const freq = pentatonic[this.bgmStep % pentatonic.length];
      this.bgmStep++;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.025, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    }, 1100);
  }

  stopBgm() {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
