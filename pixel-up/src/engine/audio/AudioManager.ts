export type SurfaceAudioKind =
  | 'floor'
  | 'concrete'
  | 'metal'
  | 'hazard'
  | 'forest'
  | 'asphalt'
  | 'ice'
  | 'snow';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterVolume = 0.28;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
  }

  private ready(): boolean {
    if (this.muted || this.masterVolume <= 0) return false;
    this.unlock();
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public playTone(options: {
    frequency: number;
    endFrequency?: number;
    duration: number;
    type?: OscillatorType;
    gain?: number;
  }): void {
    if (!this.ready() || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = options.type ?? 'triangle';
    osc.frequency.setValueAtTime(options.frequency, now);
    if (options.endFrequency !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.endFrequency),
        now + options.duration,
      );
    }

    const peak = Math.max(0.001, (options.gain ?? 0.3) * this.masterVolume);
    amp.gain.setValueAtTime(peak, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + options.duration);
  }

  private playFilteredNoise(opts: {
    duration: number;
    filterType: BiquadFilterType;
    frequency: number;
    endFrequency?: number;
    q?: number;
    gain: number;
    delay?: number;
  }): void {
    if (!this.ready() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.frequency, now);
    if (opts.endFrequency !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.endFrequency),
        now + opts.duration,
      );
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, now);
    }

    const amp = this.ctx.createGain();
    const peak = Math.max(0.001, opts.gain * this.masterVolume);
    amp.gain.setValueAtTime(peak, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.ctx.destination);

    src.start(now, Math.random() * 0.4, opts.duration);
  }

  /**
   * Multi-layered gunshot synthesis: transient crack + sub thump + acoustic tail.
   */
  public playGunshot(opts: {
    weaponId: string;
    isSuppressed: boolean;
    isIndoor: boolean;
  }): void {
    if (!this.ready()) return;
    const id = opts.weaponId;
    const pitchJitter = 0.95 + Math.random() * 0.1;

    if (opts.isSuppressed) {
      // Suppressed: mechanical bolt clack + tight high-cut air puff
      this.playTone({
        frequency: 260 * pitchJitter,
        endFrequency: 95,
        duration: 0.045,
        type: 'triangle',
        gain: 0.14,
      });
      this.playFilteredNoise({
        duration: 0.065,
        filterType: 'bandpass',
        frequency: 1950 * pitchJitter,
        endFrequency: 720,
        q: 1.8,
        gain: 0.22,
      });
      return;
    }

    // Layer 1: Punchy low-end body thump
    const bodyFreq =
      id === 'sniper' ? 135 : id === 'shotgun' ? 165 : id === 'carbine' ? 210 : 250;
    const bodyGain = id === 'sniper' ? 0.55 : id === 'shotgun' ? 0.5 : 0.36;
    this.playTone({
      frequency: bodyFreq * pitchJitter,
      endFrequency: 34,
      duration: id === 'sniper' ? 0.18 : 0.11,
      type: 'triangle',
      gain: bodyGain,
    });

    // Layer 2: Supersonic transient crack
    const crackFreq =
      id === 'sniper' ? 2800 : id === 'shotgun' ? 1850 : id === 'carbine' ? 2400 : 2900;
    this.playFilteredNoise({
      duration: id === 'sniper' ? 0.16 : id === 'shotgun' ? 0.14 : 0.085,
      filterType: 'bandpass',
      frequency: crackFreq * pitchJitter,
      endFrequency: 650,
      q: 0.9,
      gain: id === 'sniper' ? 0.52 : id === 'shotgun' ? 0.48 : 0.35,
    });

    // Layer 3: Acoustic tail (tight metallic room slap indoors vs wide outdoor decay)
    this.playFilteredNoise({
      duration: opts.isIndoor ? 0.19 : 0.34,
      filterType: opts.isIndoor ? 'bandpass' : 'lowpass',
      frequency: opts.isIndoor ? 1150 : 780,
      endFrequency: 180,
      q: opts.isIndoor ? 2.1 : 0.7,
      gain: opts.isIndoor ? 0.18 : 0.14,
      delay: 0.035,
    });
  }

  /**
   * Surface-dependent footstep synthesis for forest, concrete, asphalt, metal, and ice.
   */
  public playFootstep(surface: SurfaceAudioKind, sprinting: boolean): void {
    if (!this.ready()) return;
    const vol = sprinting ? 0.17 : 0.1;
    const jitter = 0.88 + Math.random() * 0.24;

    if (surface === 'metal') {
      this.playTone({
        frequency: 290 * jitter,
        endFrequency: 140,
        duration: 0.06,
        type: 'triangle',
        gain: vol * 0.9,
      });
      this.playFilteredNoise({
        duration: 0.055,
        filterType: 'bandpass',
        frequency: 1450 * jitter,
        q: 2.8,
        gain: vol * 0.8,
      });
    } else if (surface === 'ice') {
      this.playFilteredNoise({
        duration: 0.075,
        filterType: 'highpass',
        frequency: 2600 * jitter,
        endFrequency: 4200,
        q: 1.4,
        gain: vol * 1.15,
      });
    } else if (surface === 'snow') {
      this.playFilteredNoise({
        duration: 0.095,
        filterType: 'bandpass',
        frequency: 1750 * jitter,
        endFrequency: 900,
        q: 0.95,
        gain: vol * 1.15,
      });
    } else if (surface === 'forest') {
      this.playFilteredNoise({
        duration: 0.085,
        filterType: 'bandpass',
        frequency: 1100 * jitter,
        endFrequency: 450,
        q: 1.1,
        gain: vol * 1.2,
      });
    } else if (surface === 'concrete' || surface === 'hazard') {
      this.playTone({
        frequency: 135 * jitter,
        endFrequency: 65,
        duration: 0.04,
        type: 'sine',
        gain: vol * 0.85,
      });
      this.playFilteredNoise({
        duration: 0.04,
        filterType: 'bandpass',
        frequency: 1650 * jitter,
        q: 1.5,
        gain: vol * 0.65,
      });
    } else {
      // Asphalt / floor
      this.playFilteredNoise({
        duration: 0.048,
        filterType: 'lowpass',
        frequency: 1150 * jitter,
        q: 1.0,
        gain: vol * 0.9,
      });
    }
  }

  public playThunder(): void {
    if (!this.ready()) return;
    this.playFilteredNoise({
      duration: 1.35,
      filterType: 'lowpass',
      frequency: 280,
      endFrequency: 55,
      q: 0.8,
      gain: 0.42,
      delay: 0.12,
    });
  }

  public playDoor(opening: boolean): void {
    this.playTone({
      frequency: opening ? 160 : 210,
      endFrequency: opening ? 240 : 120,
      duration: 0.14,
      type: 'triangle',
      gain: 0.18,
    });
    this.playFilteredNoise({
      duration: 0.12,
      filterType: 'bandpass',
      frequency: 800,
      q: 2.2,
      gain: 0.12,
    });
  }

  public playSwitch(): void {
    this.playTone({
      frequency: 640,
      endFrequency: 860,
      duration: 0.045,
      type: 'square',
      gain: 0.12,
    });
  }

  public playJamClick(): void {
    this.playTone({
      frequency: 150,
      endFrequency: 85,
      duration: 0.06,
      type: 'sawtooth',
      gain: 0.16,
    });
  }

  public playExplosion(): void {
    if (!this.ready()) return;
    this.playTone({
      frequency: 115,
      endFrequency: 26,
      duration: 0.36,
      type: 'sawtooth',
      gain: 0.38,
    });
    this.playFilteredNoise({
      duration: 0.52,
      filterType: 'lowpass',
      frequency: 640,
      endFrequency: 95,
      q: 0.9,
      gain: 0.42,
    });
  }

  public playCrateBreak(): void {
    if (!this.ready()) return;
    this.playTone({
      frequency: 210,
      endFrequency: 78,
      duration: 0.12,
      type: 'triangle',
      gain: 0.2,
    });
    this.playFilteredNoise({
      duration: 0.14,
      filterType: 'bandpass',
      frequency: 1200,
      endFrequency: 420,
      q: 1.3,
      gain: 0.24,
    });
  }

  public playAlarmBeep(): void {
    if (!this.ready()) return;
    this.playTone({
      frequency: 880,
      endFrequency: 1180,
      duration: 0.16,
      type: 'square',
      gain: 0.16,
    });
  }

  public playTunnelUse(): void {
    if (!this.ready()) return;
    this.playTone({
      frequency: 180,
      endFrequency: 110,
      duration: 0.18,
      type: 'triangle',
      gain: 0.18,
    });
    this.playFilteredNoise({
      duration: 0.18,
      filterType: 'bandpass',
      frequency: 520,
      endFrequency: 260,
      q: 2.0,
      gain: 0.16,
    });
  }

  public playImpact(impactSpeed: number): void {
    const norm = Math.max(0.15, Math.min(1, impactSpeed / 360));
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone({
      frequency: 140 * jitter,
      endFrequency: 48,
      duration: 0.08 + norm * 0.06,
      type: 'triangle',
      gain: 0.25 * norm,
    });
  }

  public playTriggerEnter(): void {
    this.playTone({
      frequency: 520,
      endFrequency: 780,
      duration: 0.14,
      type: 'sine',
      gain: 0.22,
    });
  }

  public playSpawn(): void {
    this.playTone({
      frequency: 240,
      endFrequency: 420,
      duration: 0.1,
      type: 'square',
      gain: 0.14,
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.noiseBuffer = null;
    }
  }
}
