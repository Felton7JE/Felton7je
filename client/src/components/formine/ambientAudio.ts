/**
 * Motor de Áudio Híbrido para a Galeria 3D:
 * 1. Tenta reproduzir uma música personalizada em `/formine/our-song.mp3` (se existir).
 * 2. Se ainda não houver ficheiro MP3, sintetiza automaticamente uma progressão
 *    romântica suave de piano elétrico & ambient pad em Web Audio API (zero falhas!).
 */
export class GalleryAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stepInterval: number | null = null;
  private clockInterval: number | null = null;
  private isPlayingState = false;
  private usingCustomFile = false;
  private elapsedSeconds = 0;
  private chordIndex = 0;
  private onTick?: (seconds: number, playing: boolean) => void;

  // Progressão romântica quente em Dó Maior / Lá Menor com 7ª e 9ª (Cmaj9 -> Am9 -> Fmaj9 -> G6)
  private readonly chords: number[][] = [
    [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
    [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
    [196.0, 246.94, 293.66, 329.63, 440.0],  // G6(9)
  ];

  private readonly melodyNotes: number[] = [
    659.25, 587.33, 523.25, 493.88,
    523.25, 587.33, 659.25, 783.99,
    659.25, 523.25, 440.0, 523.25,
    587.33, 493.88, 392.0, 523.25,
  ];
  private melodyStep = 0;

  constructor(private customUrl?: string, onTick?: (seconds: number, playing: boolean) => void) {
    this.onTick = onTick;
  }

  public async play(): Promise<boolean> {
    if (this.isPlayingState) return true;

    // 1. Tentar MP3 personalizado se fornecido
    if (this.customUrl && !this.audioEl) {
      try {
        const res = await fetch(this.customUrl, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.startsWith('audio/')) {
          const el = new Audio(this.customUrl);
          el.loop = true;
          el.volume = 0.55;
          this.audioEl = el;
          this.usingCustomFile = true;
        }
      } catch {
        this.usingCustomFile = false;
      }
    }

    if (this.usingCustomFile && this.audioEl) {
      try {
        await this.audioEl.play();
        this.isPlayingState = true;
        this.startClock();
        this.onTick?.(Math.floor(this.audioEl.currentTime), true);
        return true;
      } catch {
        // Fallback para Web Audio se falhar
        this.usingCustomFile = false;
      }
    }

    // 2. Sintetizador romântico suave em Web Audio API
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.001;
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.001), now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.18, now + 1.4);
      }

      this.isPlayingState = true;
      this.playChordBloom();
      this.stepInterval = window.setInterval(() => {
        if (!this.isPlayingState) return;
        this.playMelodyPluck();
        if (this.melodyStep % 4 === 0) {
          this.playChordBloom();
        }
      }, 1550);

      this.startClock();
      this.onTick?.(this.elapsedSeconds, true);
      return true;
    } catch {
      return false;
    }
  }

  public pause() {
    if (!this.isPlayingState) return;
    this.isPlayingState = false;

    if (this.usingCustomFile && this.audioEl) {
      this.audioEl.pause();
    }

    if (this.stepInterval !== null) {
      clearInterval(this.stepInterval);
      this.stepInterval = null;
    }
    if (this.clockInterval !== null) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }

    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.001), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);
    }

    this.onTick?.(this.elapsedSeconds, false);
  }

  public async toggle(): Promise<boolean> {
    if (this.isPlayingState) {
      this.pause();
      return false;
    }
    return this.play();
  }

  public isPlaying(): boolean {
    return this.isPlayingState;
  }

  public destroy() {
    this.pause();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private startClock() {
    if (this.clockInterval !== null) clearInterval(this.clockInterval);
    this.clockInterval = window.setInterval(() => {
      if (!this.isPlayingState) return;
      if (this.usingCustomFile && this.audioEl) {
        this.elapsedSeconds = Math.floor(this.audioEl.currentTime);
      } else {
        this.elapsedSeconds += 1;
      }
      this.onTick?.(this.elapsedSeconds, true);
    }, 1000);
  }

  private playChordBloom() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const chord = this.chords[this.chordIndex % this.chords.length];
    this.chordIndex += 1;

    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * (idx === 0 ? 0.5 : 1), now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(780, now);

      const peak = idx === 0 ? 0.22 : 0.085;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 1.1 + idx * 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 6.6);
    });
  }

  private playMelodyPluck() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freq = this.melodyNotes[this.melodyStep % this.melodyNotes.length];
    this.melodyStep += 1;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 2.1);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 2.5);
  }
}

export function formatAudioTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
