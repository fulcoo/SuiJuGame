/**
 * 100% offline local audio synthesizer using Web Audio API.
 * Zero external audio file or CDN dependencies.
 */

export type BgmTrackId =
  | 'tea-house'
  | 'lounge-jazz'
  | 'starlight-box'
  | 'sunny-breeze'
  | 'rainy-zen';

export interface BgmTrackMeta {
  id: BgmTrackId;
  name: string;
  style: string;
  description: string;
  bpm: number;
}

export const DEFAULT_BGM_TRACK: BgmTrackId = 'tea-house';

export const BGM_TRACKS: readonly BgmTrackMeta[] = [
  {
    id: 'tea-house',
    name: '竹韵茶社',
    style: '国风五声',
    description: '清润拨弦五声音阶，伴随温暖古韵铺底',
    bpm: 82
  },
  {
    id: 'lounge-jazz',
    name: '微醺牌桌',
    style: '轻爵士',
    description: '慵懒大七和弦与漫步低音，营造咖啡厅牌桌氛围',
    bpm: 92
  },
  {
    id: 'starlight-box',
    name: '星夜八音盒',
    style: '圆舞曲',
    description: '清透钟琴琶音与柔和摇篮和声，轻松舒缓',
    bpm: 100
  },
  {
    id: 'sunny-breeze',
    name: '晴空微风',
    style: '轻快休闲',
    description: '明快木琴拨奏与弹性低音，聚会欢乐节拍',
    bpm: 112
  },
  {
    id: 'rainy-zen',
    name: '雨夜禅思',
    style: '氛围冥想',
    description: '舒缓空灵五度长音与微光泛音，专注沉思',
    bpm: 66
  }
] as const;

export function isValidBgmTrack(value: unknown): value is BgmTrackId {
  return typeof value === 'string' && BGM_TRACKS.some((t) => t.id === value);
}

interface TrackStep {
  melody?: number;
  chord?: number[];
  bass?: number;
  melodyDur?: number;
  chordDur?: number;
  bassDur?: number;
}

// MIDI note number to Hz helper
function m(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const TRACK_PATTERNS: Record<
  BgmTrackId,
  {
    stepMs: number;
    melodyType: OscillatorType;
    chordType: OscillatorType;
    bassType: OscillatorType;
    melodyGain: number;
    chordGain: number;
    bassGain: number;
    steps: TrackStep[];
  }
> = {
  // 竹韵茶社: C major pentatonic (C D E G A), 82 BPM eighth-note ~365ms
  'tea-house': {
    stepMs: 365,
    melodyType: 'triangle',
    chordType: 'sine',
    bassType: 'sine',
    melodyGain: 0.036,
    chordGain: 0.016,
    bassGain: 0.028,
    steps: [
      { melody: m(64), chord: [m(48), m(55), m(60)], bass: m(36), chordDur: 1.4, bassDur: 1.3 },
      { melody: m(67) },
      { melody: m(69), melodyDur: 0.6 },
      {},
      { melody: m(72), chord: [m(53), m(57), m(60)], bass: m(41), chordDur: 1.4, bassDur: 1.3 },
      { melody: m(69) },
      { melody: m(67), melodyDur: 0.65 },
      { melody: m(64) },
      { melody: m(62), chord: [m(50), m(57), m(62)], bass: m(38), chordDur: 1.4, bassDur: 1.3 },
      { melody: m(64) },
      { melody: m(67), melodyDur: 0.6 },
      {},
      { melody: m(64), chord: [m(55), m(59), m(62)], bass: m(43), chordDur: 1.4, bassDur: 1.3 },
      { melody: m(62) },
      { melody: m(60), melodyDur: 0.75 },
      {}
    ]
  },

  // 微醺牌桌: Chill Maj7 / Min7 jazz progression, 92 BPM ~326ms
  'lounge-jazz': {
    stepMs: 326,
    melodyType: 'sine',
    chordType: 'triangle',
    bassType: 'sine',
    melodyGain: 0.03,
    chordGain: 0.014,
    bassGain: 0.03,
    steps: [
      { chord: [m(53), m(57), m(60), m(64)], bass: m(41), chordDur: 1.15, bassDur: 0.6 }, // Fmaj7
      {},
      { melody: m(72), melodyDur: 0.5 },
      { bass: m(40), bassDur: 0.45 },
      { melody: m(69), chord: [m(52), m(55), m(59), m(62)], bass: m(40), chordDur: 1.1, bassDur: 0.6 }, // Em7
      {},
      { melody: m(67), melodyDur: 0.45 },
      { melody: m(71), bass: m(45), bassDur: 0.45 },
      { chord: [m(50), m(53), m(57), m(60)], bass: m(38), chordDur: 1.15, bassDur: 0.6 }, // Dm7
      { melody: m(69), melodyDur: 0.45 },
      { melody: m(65), melodyDur: 0.5 },
      { bass: m(43), bassDur: 0.45 },
      { chord: [m(55), m(59), m(62), m(65)], bass: m(43), chordDur: 1.2, bassDur: 0.6 }, // G7
      { melody: m(67), melodyDur: 0.5 },
      { melody: m(64), melodyDur: 0.6 },
      {}
    ]
  },

  // 星夜八音盒: 3/4 waltz celesta arpeggios, 100 BPM ~300ms
  'starlight-box': {
    stepMs: 300,
    melodyType: 'sine',
    chordType: 'sine',
    bassType: 'triangle',
    melodyGain: 0.034,
    chordGain: 0.014,
    bassGain: 0.02,
    steps: [
      { melody: m(72), chord: [m(60), m(64), m(67)], bass: m(48), chordDur: 1.5, bassDur: 1.1 },
      { melody: m(76) },
      { melody: m(79) },
      { melody: m(76) },
      { melody: m(74) },
      { melody: m(72) },
      { melody: m(71), chord: [m(55), m(59), m(62)], bass: m(43), chordDur: 1.5, bassDur: 1.1 },
      { melody: m(74) },
      { melody: m(79) },
      { melody: m(77) },
      { melody: m(74) },
      { melody: m(71) },
      { melody: m(69), chord: [m(57), m(60), m(64)], bass: m(45), chordDur: 1.5, bassDur: 1.1 },
      { melody: m(72) },
      { melody: m(76) },
      { melody: m(74), chord: [m(53), m(57), m(60)], bass: m(41), chordDur: 1.5, bassDur: 1.1 },
      { melody: m(72) },
      { melody: m(67) }
    ]
  },

  // 晴空微风: Bright bouncy marimba-style groove, 112 BPM ~268ms
  'sunny-breeze': {
    stepMs: 268,
    melodyType: 'triangle',
    chordType: 'sine',
    bassType: 'triangle',
    melodyGain: 0.035,
    chordGain: 0.012,
    bassGain: 0.026,
    steps: [
      { melody: m(67), chord: [m(60), m(64), m(67)], bass: m(48), melodyDur: 0.25, chordDur: 0.75, bassDur: 0.35 },
      { melody: m(72), melodyDur: 0.25 },
      { melody: m(76), melodyDur: 0.3, bass: m(55), bassDur: 0.25 },
      { melody: m(74), melodyDur: 0.25 },
      { melody: m(72), chord: [m(55), m(59), m(62)], bass: m(43), melodyDur: 0.35, chordDur: 0.75, bassDur: 0.35 },
      {},
      { melody: m(71), melodyDur: 0.25, bass: m(50), bassDur: 0.25 },
      { melody: m(74), melodyDur: 0.25 },
      { melody: m(72), chord: [m(57), m(60), m(64)], bass: m(45), melodyDur: 0.3, chordDur: 0.75, bassDur: 0.35 },
      { melody: m(69), melodyDur: 0.25 },
      { melody: m(72), melodyDur: 0.25, bass: m(52), bassDur: 0.25 },
      { melody: m(76), melodyDur: 0.3 },
      { melody: m(74), chord: [m(53), m(57), m(60)], bass: m(41), melodyDur: 0.35, chordDur: 0.8, bassDur: 0.35 },
      {},
      { melody: m(72), melodyDur: 0.25, bass: m(48), bassDur: 0.25 },
      { melody: m(69), melodyDur: 0.3 }
    ]
  },

  // 雨夜禅思: Minimal slow fifths & airy harmonics, 66 BPM ~455ms
  'rainy-zen': {
    stepMs: 455,
    melodyType: 'sine',
    chordType: 'sine',
    bassType: 'sine',
    melodyGain: 0.028,
    chordGain: 0.015,
    bassGain: 0.024,
    steps: [
      { chord: [m(50), m(57), m(62)], bass: m(38), chordDur: 2.2, bassDur: 2.1 }, // D5
      {},
      { melody: m(69), melodyDur: 1.5 },
      {},
      { melody: m(74), melodyDur: 1.4 },
      {},
      { chord: [m(45), m(52), m(57)], bass: m(33), chordDur: 2.2, bassDur: 2.1 }, // A5
      {},
      { melody: m(72), melodyDur: 1.5 },
      {},
      { melody: m(67), melodyDur: 1.5 },
      {}
    ]
  }
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;
  private bgmTrack: BgmTrackId = DEFAULT_BGM_TRACK;
  private vibrateEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private listenersBound = false;
  private isHidden = false;

  constructor() {
    this.bindBrowserLifecycle();
  }

  private bindBrowserLifecycle() {
    if (
      this.listenersBound ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function' ||
      typeof document === 'undefined' ||
      typeof document.addEventListener !== 'function'
    ) {
      return;
    }
    this.listenersBound = true;

    const unlock = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.bgmEnabled && !this.isHidden) {
        this.getContext();
        this.startBgm();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.pauseBgmOutput();
      } else if (this.bgmEnabled) {
        this.startBgm();
      }
    });
  }

  getBgmTrack(): BgmTrackId {
    return this.bgmTrack;
  }

  getNextBgmTrack(current: BgmTrackId = this.bgmTrack): BgmTrackId {
    const idx = BGM_TRACKS.findIndex((t) => t.id === current);
    return BGM_TRACKS[(idx + 1) % BGM_TRACKS.length].id;
  }

  configure(opts: {
    sfxEnabled?: boolean;
    bgmEnabled?: boolean;
    bgmTrack?: BgmTrackId;
    vibrateEnabled?: boolean;
  }) {
    if (opts.sfxEnabled !== undefined) this.sfxEnabled = opts.sfxEnabled;
    if (opts.vibrateEnabled !== undefined) this.vibrateEnabled = opts.vibrateEnabled;

    let trackChanged = false;
    if (opts.bgmTrack !== undefined && isValidBgmTrack(opts.bgmTrack) && opts.bgmTrack !== this.bgmTrack) {
      this.bgmTrack = opts.bgmTrack;
      this.bgmStep = 0;
      trackChanged = true;
    }

    if (opts.bgmEnabled !== undefined) {
      this.bgmEnabled = opts.bgmEnabled;
      if (this.bgmEnabled) {
        if (trackChanged) {
          this.stopBgm();
        }
        if (!this.isHidden) {
          this.startBgm();
        }
      } else {
        this.stopBgm();
      }
    } else if (trackChanged && this.bgmEnabled && !this.isHidden) {
      this.stopBgm();
      this.startBgm();
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getBgmBus(ctx: AudioContext): GainNode {
    if (this.bgmBus) return this.bgmBus;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);

    masterGain.connect(filter);
    filter.connect(ctx.destination);
    this.bgmBus = masterGain;
    return masterGain;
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

  private playBgmVoice(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    attack = 0.03
  ) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const safeAtk = Math.min(attack, duration * 0.35);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + safeAtk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.04);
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

  playYourTurn() {
    this.playTone(659.25, 0.13, 'triangle', 0.11, 0);
    this.playTone(880.0, 0.18, 'sine', 0.12, 0.09);
    this.vibrate(25);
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

  playChatPop() {
    this.playTone(587.33, 0.06, 'sine', 0.06, 0);
    this.playTone(880.0, 0.08, 'sine', 0.06, 0.055);
  }

  private playBgmStep() {
    if (!this.bgmEnabled || this.isHidden) return;
    const ctx = this.getContext();
    if (!ctx || ctx.state === 'suspended') return;
    const bus = this.getBgmBus(ctx);
    bus.gain.setTargetAtTime(0.85, ctx.currentTime, 0.08);

    const pattern = TRACK_PATTERNS[this.bgmTrack] ?? TRACK_PATTERNS[DEFAULT_BGM_TRACK];
    const step = pattern.steps[this.bgmStep % pattern.steps.length];
    this.bgmStep++;

    if (step.melody) {
      this.playBgmVoice(
        ctx,
        bus,
        step.melody,
        step.melodyDur ?? 0.45,
        pattern.melodyType,
        pattern.melodyGain,
        0.025
      );
    }
    if (step.chord && step.chord.length > 0) {
      const perVoiceGain = pattern.chordGain / Math.max(1, Math.sqrt(step.chord.length));
      for (const freq of step.chord) {
        this.playBgmVoice(
          ctx,
          bus,
          freq,
          step.chordDur ?? 1.2,
          pattern.chordType,
          perVoiceGain,
          0.09
        );
      }
    }
    if (step.bass) {
      this.playBgmVoice(
        ctx,
        bus,
        step.bass,
        step.bassDur ?? 0.9,
        pattern.bassType,
        pattern.bassGain,
        0.04
      );
    }
  }

  private startBgm() {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const setIntervalFn =
      typeof window.setInterval === 'function'
        ? window.setInterval.bind(window)
        : typeof globalThis.setInterval === 'function'
          ? globalThis.setInterval.bind(globalThis)
          : null;
    if (!setIntervalFn) return;
    const pattern = TRACK_PATTERNS[this.bgmTrack] ?? TRACK_PATTERNS[DEFAULT_BGM_TRACK];
    // Play first step right away when context is already unlocked
    this.playBgmStep();
    this.bgmTimer = setIntervalFn(() => {
      this.playBgmStep();
    }, pattern.stepMs) as unknown as number;
  }

  private pauseBgmOutput() {
    if (this.bgmTimer !== null) {
      const clearIntervalFn =
        typeof window !== 'undefined' && typeof window.clearInterval === 'function'
          ? window.clearInterval.bind(window)
          : typeof globalThis.clearInterval === 'function'
            ? globalThis.clearInterval.bind(globalThis)
            : null;
      clearIntervalFn?.(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx && this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  stopBgm() {
    this.pauseBgmOutput();
  }
}

export const soundEngine = new SoundEngine();
