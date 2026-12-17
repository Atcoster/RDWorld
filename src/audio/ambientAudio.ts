import { getCoastlineZAtX, getNeighborhoodAt, isPointInZonaColonial } from "../geo/index.ts";

export interface AmbientMixWeights { ocean: number; birds: number; breeze: number; urban: number; rain: number; }

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }

function buildPinkNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.075;
  }
  return buf;
}

export class AmbientAudioManager {
  private _enabled = false;
  private _ctx: AudioContext | null = null;
  private _master: GainNode | null = null;
  private _oceanGain: GainNode | null = null;
  private _breezeGain: GainNode | null = null;
  private _urbanGain: GainNode | null = null;
  private _rainGain: GainNode | null = null;
  private _birdBus: GainNode | null = null;
  private _birdTimer = 1.2;
  private _weights: AmbientMixWeights = { ocean: 0, birds: 0, breeze: 0, urban: 0, rain: 0 };

  isEnabled(): boolean {
    return this._enabled;
  }

  getMixWeights(): AmbientMixWeights {
    return { ...this._weights };
  }

  setEnabled(on: boolean): boolean {
    const next = Boolean(on);
    if (next === this._enabled) return this._enabled;
    this._enabled = next;
    if (next) {
      this._ensureGraph();
      if (this._ctx && this._master) {
        if (this._ctx.state === "suspended") this._ctx.resume().catch(() => {});
        const now = this._ctx.currentTime;
        this._master.gain.cancelScheduledValues(now);
        this._master.gain.setTargetAtTime(0.42, now, 0.28);
      }
    } else if (this._ctx && this._master) {
      const now = this._ctx.currentTime;
      this._master.gain.cancelScheduledValues(now);
      this._master.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    return this._enabled;
  }

  toggle(): boolean {
    return this.setEnabled(!this._enabled);
  }

  private _ensureGraph(): void {
    if (this._ctx) return;
    const AC =
      typeof window !== "undefined" &&
      (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AC) return;
    try {
      const ctx = new AC();
      this._ctx = ctx;
      const now = ctx.currentTime;
      const noiseBuf = buildPinkNoiseBuffer(ctx, 4);

      this._master = ctx.createGain();
      this._master.gain.setValueAtTime(0.0001, now);
      this._master.connect(ctx.destination);

      const spawnLoop = (filterType: BiquadFilterType, freq: number, q: number): { filter: BiquadFilterNode; gain: GainNode } => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(freq, now);
        filter.Q.setValueAtTime(q, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        src.connect(filter); filter.connect(gain); gain.connect(this._master!);
        src.start(now, Math.random() * 2);
        return { filter, gain };
      };

      const ocean = spawnLoop("lowpass", 420, 0.7);
      this._oceanGain = ocean.gain;
      const waveLfo = ctx.createOscillator();
      waveLfo.frequency.setValueAtTime(0.11, now);
      const waveFreqMod = ctx.createGain();
      waveFreqMod.gain.setValueAtTime(240, now);
      waveLfo.connect(waveFreqMod); waveFreqMod.connect(ocean.filter.frequency);
      waveLfo.start(now);

      this._breezeGain = spawnLoop("bandpass", 480, 0.9).gain;
      this._urbanGain = spawnLoop("lowpass", 175, 0.6).gain;
      this._rainGain = spawnLoop("bandpass", 1550, 0.65).gain;
      this._birdBus = ctx.createGain();
      this._birdBus.gain.setValueAtTime(0.32, now);
      this._birdBus.connect(this._master);
    } catch {
      this._ctx = null;
    }
  }

  private _computeWeights(px: number, pz: number, envState: any, world?: any): AmbientMixWeights {
    const coastZ = getCoastlineZAtX(px);
    const distCoast = Math.max(0, coastZ - pz);
    const maleconW = clamp((pz - 260) / 260, 0, 1);
    const coastW = clamp(1 - distCoast / 300, 0, 1);
    const ocean = Math.max(maleconW, coastW);

    const inColonial = isPointInZonaColonial(px, pz);
    const nb = getNeighborhoodAt(px, pz);
    const nbName = nb?.name || "";
    const hasParkPoi = Boolean(
      world?.getNearbyPOIs?.(px, pz, 55, 8)?.some((p: any) =>
        /park|plaza|garden|square/i.test(String(p.category || p.type || ""))
      )
    );
    const isPark =
      inColonial ||
      nb?.style === "colonial" ||
      /parque|plaza|mirador|bot[aá]nic|jard[ií]n/i.test(nbName) ||
      hasParkPoi ||
      Boolean(world?.getSeatingSpotsNear?.(px, pz, 28)?.length);

    const weather = envState?.weather || "clear";
    const isNight = Boolean(envState?.isNight);
    const windMul = clamp((envState?.windSpeed ?? 1.0) / 1.4, 0.4, 1.8);
    const rain = weather === "storm" ? 0.85 : weather === "rain" ? 0.55 : 0;

    const birds = clamp((isPark ? 0.85 : 0.28) * (rain > 0 ? 0.2 : 1) * (isNight ? 0.42 : 1), 0, 1);
    const breeze = clamp((isPark ? 0.68 : 0.35) * windMul + ocean * 0.22, 0, 1);
    const urban = clamp(1 - (inColonial ? 0.5 : 0) - ocean * 0.42 - (isPark ? 0.28 : 0), 0.14, 0.9);
    return { ocean, birds, breeze, urban, rain };
  }

  private _triggerChirp(isNight: boolean, weight: number): void {
    const ctx = this._ctx;
    if (!ctx || !this._birdBus || weight < 0.08) return;
    const now = ctx.currentTime;
    const notes = isNight ? 2 : 2 + Math.floor(Math.random() * 2);
    const baseFreq = isNight ? 2450 + Math.random() * 350 : 1950 + Math.random() * 1450;
    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (isNight ? 0.14 : 0.11 + Math.random() * 0.05);
      const dur = isNight ? 0.065 : 0.08 + Math.random() * 0.05;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isNight ? "sine" : "triangle";
      const fStart = baseFreq * (1 + i * 0.12);
      const fEnd = isNight ? fStart * 1.18 : fStart * (0.86 + Math.random() * 0.34);
      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(400, fEnd), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.048 * weight, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this._birdBus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
  }

  update(dt: number, px: number, pz: number, envState: any, world?: any): void {
    const w = this._computeWeights(px, pz, envState, world);
    this._weights = w;
    if (!this._enabled || !this._ctx) return;

    const now = this._ctx.currentTime;
    const tau = 0.35;
    this._oceanGain?.gain.setTargetAtTime(0.001 + w.ocean * 0.36, now, tau);
    this._breezeGain?.gain.setTargetAtTime(0.001 + w.breeze * 0.12, now, tau);
    this._urbanGain?.gain.setTargetAtTime(0.001 + w.urban * 0.14, now, tau);
    this._rainGain?.gain.setTargetAtTime(0.0001 + w.rain * 0.18, now, tau);

    this._birdTimer -= Math.min(0.05, Math.max(0, dt || 0));
    if (this._birdTimer <= 0) {
      this._triggerChirp(Boolean(envState?.isNight), w.birds);
      this._birdTimer = 1.6 + Math.random() * 2.8;
    }
  }

  dispose(): void {
    if (this._ctx) {
      this._ctx.close().catch(() => {});
      this._ctx = null;
    }
  }
}
