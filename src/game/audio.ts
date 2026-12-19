import { RadioStationId, VehicleKind, WeatherType } from './types';
import { SurfaceType } from './worldData';

export class SolarisAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  private rainGain: GainNode | null = null;
  private surfGain: GainNode | null = null;

  private radioGain: GainNode | null = null;
  private radioStation: RadioStationId = 'solis';
  private radioTimer = 0;
  private radioStep = 0;

  private volume = 0.7;
  private muted = false;
  private ready = false;
  private footstepTimer = 0;

  public unlock(): void {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine synth
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.value = 60;
      osc2.frequency.value = 120;
      osc1.connect(engFilter);
      osc2.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      osc1.start();
      osc2.start();
      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Police siren
      const sOsc = ctx.createOscillator();
      const sGain = ctx.createGain();
      sOsc.type = 'triangle';
      sOsc.frequency.value = 640;
      sGain.gain.value = 0;
      sOsc.connect(sGain);
      sGain.connect(master);
      sOsc.start();
      this.sirenOsc = sOsc;
      this.sirenGain = sGain;

      // Noise buffer for ocean surf + rain
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1900;
      rainFilter.Q.value = 0.7;
      const rainG = ctx.createGain();
      rainG.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainG);
      rainG.connect(master);
      rainSrc.start();
      this.rainGain = rainG;

      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = noiseBuf;
      surfSrc.loop = true;
      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 340;
      const surfG = ctx.createGain();
      surfG.gain.value = 0.03;
      surfSrc.connect(surfFilter);
      surfFilter.connect(surfG);
      surfG.connect(master);
      surfSrc.start();
      this.surfGain = surfG;

      // Radio bus
      const rGain = ctx.createGain();
      rGain.gain.value = 0.14;
      rGain.connect(master);
      this.radioGain = rGain;

      this.ready = true;
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
  }

  public update(
    dt: number,
    inVehicle: boolean,
    vehicleKind: VehicleKind | null,
    speedNorm: number,
    sirenProximity: number, // 0..1
    weather: WeatherType,
    beachProximity: number, // 0..1
    isMovingOnFoot: boolean,
    isSprinting: boolean,
    isSwimming: boolean,
    isPlaying: boolean,
    surface: SurfaceType = 'asphalt',
    isInterior = false,
  ): void {
    if (!this.ready || !this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) {
      return;
    }
    const t = this.ctx.currentTime;

    if (!isPlaying) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain?.gain.setTargetAtTime(0, t, 0.12);
      this.surfGain?.gain.setTargetAtTime(0.018, t, 0.15);
      return;
    }

    // Engine audio scaled by vehicle type
    if (inVehicle && vehicleKind) {
      let baseFreq = 58;
      let mult = 2.0;
      let filterBase = 260;
      let gainTarget = 0.09 + speedNorm * 0.07;

      if (vehicleKind === 'sports') {
        baseFreq = 72;
        mult = 2.5;
        filterBase = 480;
        this.engineOsc1.type = 'sawtooth';
      } else if (vehicleKind === 'motorcycle') {
        baseFreq = 115;
        mult = 2.0;
        filterBase = 720;
        this.engineOsc1.type = 'sawtooth';
        gainTarget = 0.065 + speedNorm * 0.06;
      } else if (vehicleKind === 'helicopter') {
        baseFreq = 26;
        mult = 3.0;
        filterBase = 190;
        this.engineOsc1.type = 'square';
        gainTarget = 0.11;
      } else if (vehicleKind === 'boat') {
        baseFreq = 48;
        mult = 1.5;
        filterBase = 240;
        this.engineOsc1.type = 'triangle';
      } else {
        this.engineOsc1.type = 'sawtooth';
      }

      const pitch = baseFreq * (1 + speedNorm * 1.9);
      this.engineOsc1.frequency.setTargetAtTime(pitch, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(pitch * mult, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(filterBase + speedNorm * 950, t, 0.05);
      this.engineGain.gain.setTargetAtTime(gainTarget, t, 0.06);
    } else {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
    }

    // Police siren
    if (this.sirenOsc && this.sirenGain) {
      if (sirenProximity > 0.04) {
        this.sirenPhase += dt * (sirenProximity > 0.55 ? 2.4 : 1.15);
        const freq = 660 + Math.sin(this.sirenPhase * Math.PI * 2) * 260;
        this.sirenOsc.frequency.setTargetAtTime(freq, t, 0.03);
        this.sirenGain.gain.setTargetAtTime(sirenProximity * 0.055, t, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.1);
      }
    }

    // Weather ambience (softly muffled indoors)
    const extMult = isInterior ? 0.25 : 1.0;
    if (this.rainGain) {
      const target = (weather === 'storm' ? 0.12 : weather === 'rain' ? 0.075 : 0) * extMult;
      this.rainGain.gain.setTargetAtTime(target, t, 0.3);
    }
    if (this.surfGain) {
      const target = (0.015 + beachProximity * 0.06) * extMult;
      this.surfGain.gain.setTargetAtTime(target, t, 0.25);
    }

    // Surface-specific footsteps / swimming splash
    if (!inVehicle && isMovingOnFoot) {
      const interval = isSwimming ? 0.62 : isSprinting ? (surface === 'mud' ? 0.34 : 0.27) : surface === 'sand' ? 0.46 : 0.42;
      this.footstepTimer += dt;
      if (this.footstepTimer >= interval) {
        this.footstepTimer = 0;
        this.playFootstep(isSwimming ? 'water' : surface);
      }
    } else {
      this.footstepTimer = 0.2;
    }

    // Procedural Radio Station sequencer
    if (this.radioStation !== 'off' && inVehicle) {
      const bpm = this.radioStation === 'solis' ? 114 : this.radioStation === 'bayou' ? 92 : 84;
      const stepDur = 60 / bpm / 2; // eighth notes
      this.radioTimer += dt;
      if (this.radioTimer >= stepDur) {
        this.radioTimer -= stepDur;
        this.playRadioStep(this.radioStation, this.radioStep % 16);
        this.radioStep = (this.radioStep + 1) % 64;
      }
    }
  }

  private playRadioStep(station: RadioStationId, step: number): void {
    if (!this.ctx || !this.radioGain) return;
    const now = this.ctx.currentTime;

    if (station === 'solis') {
      // Sunset synthwave arpeggio + soft kick
      const bass = [110, 110, 87.3, 87.3, 98, 98, 82.4, 82.4];
      const arp = [220, 261.6, 329.6, 392, 329.6, 261.6, 246.9, 293.7];
      if (step % 4 === 0) {
        this.synthKick(now, 0.28);
      }
      if (step % 2 === 0) {
        this.synthTone(bass[Math.floor(step / 2) % bass.length], 'sawtooth', now, 0.19, 0.16, 420);
      }
      this.synthTone(arp[step % arp.length] * (step >= 8 ? 1.122 : 1), 'triangle', now, 0.12, 0.08, 1200);
    } else if (station === 'bayou') {
      // Low-slung coastal beat
      if (step === 0 || step === 6 || step === 10) {
        this.synthKick(now, 0.34);
      }
      if (step === 4 || step === 12) {
        this.synthTone(190, 'square', now, 0.06, 0.1, 1400);
      }
      const notes = [65.4, 65.4, 73.4, 82.4];
      if (step === 0 || step === 3 || step === 8 || step === 11) {
        this.synthTone(notes[Math.floor(step / 4) % notes.length], 'triangle', now, 0.28, 0.22, 340);
      }
    } else if (station === 'pier') {
      // Breezy chill chords
      if (step % 8 === 0) {
        const chords = [
          [261.6, 329.6, 392.0],
          [220.0, 261.6, 329.6],
          [174.6, 220.0, 261.6],
          [196.0, 246.9, 293.7],
        ];
        const ch = chords[Math.floor(this.radioStep / 8) % chords.length];
        ch.forEach((f) => this.synthTone(f, 'sine', now, 1.0, 0.065, 900));
      }
    }
  }

  private synthKick(startTime: number, gainPeak: number): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.12);
    g.gain.setValueAtTime(gainPeak, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);
    osc.connect(g);
    g.connect(this.radioGain);
    osc.start(startTime);
    osc.stop(startTime + 0.19);
  }

  private synthTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    dur: number,
    gainPeak: number,
    cutoff: number,
  ): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, startTime);
    g.gain.setValueAtTime(gainPeak, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(f);
    f.connect(g);
    g.connect(this.radioGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playFootstep(surface: SurfaceType): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const isWater = surface === 'water';
    const isSoft = surface === 'sand' || surface === 'mud' || surface === 'grass';
    const isInterior = surface === 'interior';

    osc.type = isWater ? 'triangle' : isInterior ? 'sine' : isSoft ? 'triangle' : 'sine';
    const startFreq = isWater
      ? 220 + Math.random() * 40
      : surface === 'mud'
        ? 85 + Math.random() * 18
        : surface === 'sand'
          ? 155 + Math.random() * 35
          : surface === 'grass'
            ? 140 + Math.random() * 25
            : isInterior
              ? 185 + Math.random() * 20
              : 125 + Math.random() * 28;
    const dur = isWater ? 0.13 : surface === 'mud' ? 0.095 : surface === 'sand' ? 0.075 : 0.055;
    const peak = isWater ? 0.068 : surface === 'interior' ? 0.05 : surface === 'sand' ? 0.035 : 0.045;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isWater ? 85 : surface === 'mud' ? 36 : 48, now + dur);
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.01);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // Subtle crunch noise for sand, grass, mud, and water splashes
    if (isWater || isSoft) {
      const nLen = Math.floor(this.ctx.sampleRate * (isWater ? 0.09 : 0.05));
      const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const d = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        d[i] = (Math.random() * 2 - 1) * (1 - i / nLen);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = nBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = isWater ? 1400 : surface === 'mud' ? 420 : surface === 'sand' ? 2400 : 1700;
      flt.Q.value = surface === 'sand' ? 1.1 : 0.9;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(isWater ? 0.05 : surface === 'sand' ? 0.035 : 0.025, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (isWater ? 0.09 : 0.05));
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
    }
  }

  public playImpact(strength: number): void {
    if (!this.ctx || !this.masterGain) return;
    const s = Math.max(0.15, Math.min(1, strength));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115 * (0.7 + s * 0.5), now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    g.gain.setValueAtTime(0.24 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [340, 425].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const flt = this.ctx!.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1100;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  public playThunder(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 1.4);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 160;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.7);
  }

  public playChime(kind: 'ui' | 'cash' | 'mission' | 'wanted'): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (kind === 'ui') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (kind === 'cash') {
      [880, 1175].forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.06);
        g.gain.setValueAtTime(0.11, now + idx * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.24);
      });
    } else if (kind === 'mission') {
      [440, 554.4, 659.3, 880].forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.09);
        g.gain.setValueAtTime(0.12, now + idx * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.45);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.48);
      });
    } else if (kind === 'wanted') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(160, now + 0.25);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  public playGunshot(kind: 'unarmed' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'rpg'): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'unarmed') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    // Filtered noise burst for gunshot crack
    const dur = kind === 'shotgun' ? 0.28 : kind === 'sniper' ? 0.34 : kind === 'rpg' ? 0.55 : kind === 'rifle' ? 0.16 : 0.11;
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * (kind === 'rpg' ? 0.65 : 0.22)));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'rpg' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      kind === 'sniper' ? 2800 : kind === 'shotgun' ? 1400 : kind === 'rpg' ? 680 : kind === 'rifle' ? 2200 : 1900,
      now,
    );
    filter.frequency.exponentialRampToValueAtTime(kind === 'rpg' ? 180 : 280, now + dur);

    const g = this.ctx.createGain();
    const peak = kind === 'sniper' ? 0.42 : kind === 'shotgun' ? 0.38 : kind === 'rpg' ? 0.34 : kind === 'rifle' ? 0.28 : 0.22;
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);

    // Low-end punch oscillator
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'sniper' ? 180 : kind === 'shotgun' ? 140 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    og.gain.setValueAtTime(kind === 'sniper' ? 0.3 : 0.18, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.18].forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 520 : 780, now + offset);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 280 : 480, now + offset + 0.04);
      g.gain.setValueAtTime(0.055, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  public playExplosion(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = 1.25;
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.3));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(920, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    noise.start(now);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(20, now + 0.7);
    sg.gain.setValueAtTime(0.42, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.78);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.ready = false;
  }
}
