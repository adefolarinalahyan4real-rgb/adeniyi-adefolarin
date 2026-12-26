import { GameSettings } from '../types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: GameSettings = {
    sfxVolume: 0.75,
    musicVolume: 0.55,
    muted: false,
    touchControls: 'auto',
  };

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private hasUserGesture = false;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.hasUserGesture = true;
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('touchstart', unlock, true);
      };
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
      window.addEventListener('touchstart', unlock, true);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      if (!this.hasUserGesture) return null;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended' && this.hasUserGesture) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.engineGain && this.ctx) {
      const vol = this.settings.muted ? 0 : this.settings.sfxVolume * 0.08;
      this.engineGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05);
    }
  }

  private getSfxGain(): number {
    return this.settings.muted ? 0 : this.settings.sfxVolume;
  }

  private getMusicGain(): number {
    return this.settings.muted ? 0 : this.settings.musicVolume;
  }

  public startEngine(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.engineOsc) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 68;
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.engineOsc = osc;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  public updateEngine(speedRatio: number, isNitro: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.settings.muted || this.settings.sfxVolume <= 0.01) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const baseFreq = 62 + Math.min(1.4, speedRatio) * 145 + (isNitro ? 55 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(280 + speedRatio * 750 + (isNitro ? 500 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(this.settings.sfxVolume * (0.04 + speedRatio * 0.055), now, 0.05);
  }

  public stopEngine(): void {
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public startTrackMusic(tempo: number, rootHz: number, scale: number[]): void {
    this.stopMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const stepMs = (60 / tempo / 2) * 1000;
    this.musicStep = 0;

    const tick = () => {
      if (!this.ctx) return;
      const vol = this.getMusicGain();
      if (vol <= 0.01) {
        this.musicStep++;
        return;
      }

      const now = this.ctx.currentTime;
      const step = this.musicStep;

      // Driving bassline on every 2nd step
      if (step % 2 === 0) {
        const bassDegree = scale[(Math.floor(step / 4) * 2) % scale.length];
        const bassHz = (rootHz * 0.5) * Math.pow(2, bassDegree / 12);
        this.playTone(bassHz, 0.14, 'triangle', vol * 0.12, now);
      }

      // Energetic arcade lead arpeggio
      const pattern = [0, 2, 1, 3, 2, 4, 3, 5];
      const noteIdx = pattern[step % pattern.length] % scale.length;
      const octaveBoost = step % 8 >= 6 ? 2 : 1;
      const leadHz = rootHz * octaveBoost * Math.pow(2, scale[noteIdx] / 12);
      this.playTone(leadHz, 0.1, 'square', vol * 0.055, now);

      // Snappy hi-hat pulse
      if (step % 2 === 1) {
        this.playNoise(0.035, 5500, vol * 0.04, now);
      }

      this.musicStep++;
    };

    tick();
    this.musicTimer = window.setInterval(tick, stepMs);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.001) return;
    const t0 = startTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const length = Math.floor(ctx.sampleRate * 0.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private playNoise(duration: number, filterHz: number, volume: number, startTime?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.001) return;
    const t0 = startTime ?? ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(t0);
    source.stop(t0 + Math.min(0.5, duration + 0.02));
  }

  public playUiClick(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    this.playTone(620, 0.055, 'triangle', v * 0.14);
  }

  public playCountdown(isGo: boolean): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    if (isGo) {
      this.playTone(880, 0.28, 'sawtooth', v * 0.2);
      this.playTone(1318, 0.3, 'triangle', v * 0.16);
    } else {
      this.playTone(440, 0.14, 'square', v * 0.16);
    }
  }

  public playCoin(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playTone(987.77, 0.07, 'sine', v * 0.18, t);
    this.playTone(1318.5, 0.14, 'sine', v * 0.18, t + 0.055);
  }

  public playPowerUp(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, idx) => {
      this.playTone(f, 0.09, 'triangle', v * 0.16, t + idx * 0.045);
    });
  }

  public playNitro(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    this.playNoise(0.24, 1400, v * 0.22);
    this.playTone(260, 0.22, 'sawtooth', v * 0.14);
  }

  public playScreech(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    this.playNoise(0.11, 2400, v * 0.075);
  }

  public playCollision(heavy = false): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    this.playNoise(heavy ? 0.28 : 0.14, heavy ? 220 : 480, v * (heavy ? 0.34 : 0.22));
    this.playTone(heavy ? 90 : 140, heavy ? 0.22 : 0.11, 'sawtooth', v * 0.22);
  }

  public playJump(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playTone(340, 0.1, 'sine', v * 0.15, t);
    this.playTone(540, 0.15, 'sine', v * 0.15, t + 0.06);
  }

  public playVictory(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.22, 'triangle', v * 0.2, t + i * 0.09);
    });
  }

  public playDefeat(): void {
    const v = this.getSfxGain();
    if (v <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 349, 311, 261].forEach((n, i) => {
      this.playTone(n, 0.22, 'sawtooth', v * 0.14, t + i * 0.12);
    });
  }
}

export const soundEngine = new SoundEngine();
