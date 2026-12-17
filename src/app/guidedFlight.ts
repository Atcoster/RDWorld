import * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import { FLIGHT_DURATION_SEC, getFlightStops, type FlightStop } from "./flightStops.ts";
import { SAT_FOV } from "./satelliteController.ts";

export interface FlightPlaybackState {
  active: boolean;
  paused: boolean;
  elapsed: number;
  duration: number;
  stopIndex: number;
  totalStops: number;
  stop: FlightStop;
  alt: number;
}

function wrapAngle(a: number): number {
  let d = (a + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export class GuidedFlightController {
  active = false;
  paused = false;
  elapsed = 0;
  duration = FLIGHT_DURATION_SEC;
  curX = 1590;
  curZ = -355;
  curAlt = 320;
  curYaw = 0.35;
  curPitch = 0.72;
  private _curGroundY = 0;
  private _initialized = false;
  private _reducedMotion = false;

  constructor() {
    this._reducedMotion = Boolean(
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
  }

  start(fromTimeSec = 0): void {
    this.active = true;
    this.paused = false;
    this.elapsed = Math.max(0, Math.min(this.duration, fromTimeSec));
    this._initialized = false;
    this._sampleAt(this.elapsed, true, 0.016);
  }

  stop(): void {
    this.active = false;
    this.paused = false;
  }

  togglePause(): boolean {
    if (!this.active) return false;
    if (this.elapsed >= this.duration - 0.05 && this.paused) {
      this.elapsed = 0;
    }
    this.paused = !this.paused;
    return this.paused;
  }

  seek(timeSec: number): void {
    if (!Number.isFinite(timeSec)) return;
    this.elapsed = Math.max(0, Math.min(this.duration, timeSec));
    this._sampleAt(this.elapsed, true, 0.016);
  }

  nextStop(): FlightStop {
    const stops = getFlightStops();
    const curIdx = this.getCurrentStopIndex();
    const nextIdx = Math.min(stops.length - 1, curIdx + 1);
    const target = stops[nextIdx];
    this.seek(target.timeSec);
    return target;
  }

  prevStop(): FlightStop {
    const stops = getFlightStops();
    const curIdx = this.getCurrentStopIndex();
    const curStop = stops[curIdx];
    const prevIdx =
      this.elapsed - curStop.timeSec > 2.2 ? curIdx : Math.max(0, curIdx - 1);
    const target = stops[prevIdx];
    this.seek(target.timeSec);
    return target;
  }

  getCurrentStopIndex(): number {
    const stops = getFlightStops();
    let idx = 0;
    for (let i = 0; i < stops.length; i++) {
      if (this.elapsed >= stops[i].timeSec - 0.35) idx = i;
    }
    return idx;
  }

  getState(): FlightPlaybackState {
    const stops = getFlightStops();
    const stopIndex = this.getCurrentStopIndex();
    return {
      active: this.active,
      paused: this.paused,
      elapsed: this.elapsed,
      duration: this.duration,
      stopIndex,
      totalStops: stops.length,
      stop: stops[stopIndex],
      alt: this.curAlt,
    };
  }

  getStreamAnchor(): { x: number; z: number } {
    return { x: this.curX, z: this.curZ };
  }

  private _sampleAt(timeSec: number, snap: boolean, dt: number): void {
    const stops = getFlightStops();
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (timeSec >= stops[i].timeSec && timeSec <= stops[i + 1].timeSec) {
        a = stops[i];
        b = stops[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.timeSec - a.timeSec);
    const rawT = Math.max(0, Math.min(1, (timeSec - a.timeSec) / span));
    const u = smootherstep(rawT);

    const tx = a.x + (b.x - a.x) * u;
    const tz = a.z + (b.z - a.z) * u;
    const arcBoost = Math.sin(rawT * Math.PI) * Math.min(85, Math.hypot(b.x - a.x, b.z - a.z) * 0.045);
    const tAlt = a.alt + (b.alt - a.alt) * u + arcBoost;
    const tYaw = lerpAngle(a.yaw, b.yaw, u);
    const tPitch = a.pitch + (b.pitch - a.pitch) * u;
    const tGround = getSurfaceY(tx, tz);

    if (snap || !this._initialized || this._reducedMotion) {
      this.curX = tx;
      this.curZ = tz;
      this.curAlt = tAlt;
      this.curYaw = tYaw;
      this.curPitch = tPitch;
      this._curGroundY = tGround;
      this._initialized = true;
      return;
    }

    const blend = 1 - Math.exp(-7.5 * dt);
    this.curX += (tx - this.curX) * blend;
    this.curZ += (tz - this.curZ) * blend;
    this.curAlt += (tAlt - this.curAlt) * blend;
    this.curYaw = lerpAngle(this.curYaw, tYaw, blend);
    this.curPitch += (tPitch - this.curPitch) * blend;
    this._curGroundY += (tGround - this._curGroundY) * blend;
  }

  update(camera: THREE.PerspectiveCamera, dt: number): void {
    if (!this.active) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    if (!this.paused) {
      const pace = this._reducedMotion ? 0.55 : 1.0;
      this.elapsed += safeDt * pace;
      if (this.elapsed >= this.duration) {
        this.elapsed = this.duration;
        this.paused = true;
      }
    }
    this._sampleAt(this.elapsed, false, safeDt);

    if (Math.abs(camera.fov - SAT_FOV) > 0.05) {
      camera.fov = SAT_FOV;
      camera.updateProjectionMatrix();
    }
    const horiz = this.curAlt * Math.cos(this.curPitch);
    const camX = this.curX + Math.sin(this.curYaw) * horiz;
    const camY = Math.max(16, this._curGroundY + this.curAlt * Math.sin(this.curPitch));
    const camZ = this.curZ + Math.cos(this.curYaw) * horiz;

    camera.up.set(0, 1, 0);
    camera.position.set(camX, camY, camZ);
    camera.lookAt(this.curX, this._curGroundY + 6, this.curZ);
    camera.updateMatrixWorld();
  }
}
