import type { VehicleType } from "../traffic/index.ts";

export class VehicleAudioSynth {
  ctx: AudioContext | null = null;
  private _lastHonk = 0;
  private _voicesReady = false;
  private _master: GainNode | null = null;
  private _engineOsc: OscillatorNode | null = null;
  private _engineFilter: BiquadFilterNode | null = null;
  private _engineGain: GainNode | null = null;
  private _screechSrc: AudioBufferSourceNode | null = null;
  private _screechFilter: BiquadFilterNode | null = null;
  private _screechGain: GainNode | null = null;

  _ensureCtx(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AC =
      typeof window !== "undefined" &&
      (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AC) return null;
    try {
      this.ctx = new AC();
      return this.ctx;
    } catch {
      return null;
    }
  }

  _ensureDriveVoices(): boolean {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (this._voicesReady) return true;
    this._voicesReady = true;

    const now = ctx.currentTime;
    this._master = ctx.createGain();
    this._master.gain.setValueAtTime(1.0, now);
    this._master.connect(ctx.destination);

    this._engineFilter = ctx.createBiquadFilter();
    this._engineFilter.type = "lowpass";
    this._engineFilter.frequency.setValueAtTime(240, now);
    this._engineFilter.Q.setValueAtTime(1.4, now);

    this._engineGain = ctx.createGain();
    this._engineGain.gain.setValueAtTime(0.0001, now);

    this._engineOsc = ctx.createOscillator();
    this._engineOsc.type = "sawtooth";
    this._engineOsc.frequency.setValueAtTime(48, now);
    this._engineOsc.connect(this._engineFilter);
    this._engineFilter.connect(this._engineGain);
    this._engineGain.connect(this._master);
    this._engineOsc.start(now);

    const sampleRate = ctx.sampleRate || 44100;
    const len = sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, len, sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = white * 0.65 + last * 0.35;
    }

    this._screechFilter = ctx.createBiquadFilter();
    this._screechFilter.type = "bandpass";
    this._screechFilter.frequency.setValueAtTime(1450, now);
    this._screechFilter.Q.setValueAtTime(3.4, now);

    this._screechGain = ctx.createGain();
    this._screechGain.gain.setValueAtTime(0.0001, now);

    this._screechSrc = ctx.createBufferSource();
    this._screechSrc.buffer = noiseBuf;
    this._screechSrc.loop = true;
    this._screechSrc.connect(this._screechFilter);
    this._screechFilter.connect(this._screechGain);
    this._screechGain.connect(this._master);
    this._screechSrc.start(now);

    return true;
  }

  updateDrive(
    active: boolean,
    rpm: number,
    throttle: number,
    drifting: boolean,
    slipSpeed: number,
    vehicleType: VehicleType | string
  ): void {
    if (!active) {
      this.muteNow(false);
      return;
    }
    if (!this._ensureDriveVoices()) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, ((rpm || 850) - 800) / 4800));
    const baseHz = vehicleType === "motoconcho" ? 64 : (vehicleType === "bus" || vehicleType === "truck" ? 36 : 44);
    const maxHz = vehicleType === "motoconcho" ? 195 : (vehicleType === "bus" || vehicleType === "truck" ? 112 : 148);
    const engFreq = baseHz + (maxHz - baseHz) * rpmNorm;
    const engCut = 180 + rpmNorm * 380 + (throttle > 0 ? 90 : 0);
    const engVol = 0.018 + rpmNorm * 0.026 + (throttle > 0 ? 0.010 : 0);

    this._engineOsc!.frequency.setTargetAtTime(engFreq, now, 0.045);
    this._engineFilter!.frequency.setTargetAtTime(engCut, now, 0.05);
    this._engineGain!.gain.setTargetAtTime(engVol, now, 0.06);

    const screechActive = drifting || slipSpeed > 2.6;
    const screechAmt = screechActive ? Math.min(1, Math.max(0.25, (slipSpeed - 1.5) / 8.0)) : 0;
    const screechVol = screechActive ? 0.015 + screechAmt * 0.045 : 0.0001;
    this._screechFilter!.frequency.setTargetAtTime(1250 + screechAmt * 550, now, 0.05);
    this._screechGain!.gain.setTargetAtTime(screechVol, now, 0.04);
  }

  muteNow(immediate = false): void {
    if (!this.ctx || !this._voicesReady) return;
    const now = this.ctx.currentTime;
    const tc = immediate ? 0.015 : 0.05;
    if (this._engineGain) this._engineGain.gain.setTargetAtTime(0.0001, now, tc);
    if (this._screechGain) this._screechGain.gain.setTargetAtTime(0.0001, now, tc);
  }

  playCarjackCue(): void {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.005;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.13);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.17);
  }

  playBeepBeep(freqs: [number, number] | number[] = [415, 523], gainScale = 1.0, skipCooldown = false): void {
    const nowMs = performance.now();
    if (!skipCooldown) {
      if (nowMs - this._lastHonk < 260) return;
      this._lastHonk = nowMs;
    }
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const peak = Math.max(0.002, 0.14 * Math.max(0.02, Math.min(1, gainScale)));
    const sustain = peak * 0.92;
    const t0 = ctx.currentTime + 0.005;
    const pulses = [
      { start: t0, dur: 0.11 },
      { start: t0 + 0.17, dur: 0.16 },
    ];

    for (const p of pulses) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1750, p.start);
      filter.Q.setValueAtTime(1.8, p.start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, p.start);
      gain.gain.linearRampToValueAtTime(peak, p.start + 0.015);
      gain.gain.setValueAtTime(sustain, p.start + p.dur - 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, p.start + p.dur);

      filter.connect(gain);
      gain.connect(ctx.destination);

      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? "sawtooth" : "triangle";
        osc.frequency.setValueAtTime(freqs[i], p.start);
        osc.connect(filter);
        osc.start(p.start);
        osc.stop(p.start + p.dur + 0.02);
      }
    }
  }
}
