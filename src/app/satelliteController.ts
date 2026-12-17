import * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import {
  bindExploreMouseControls,
  computeKeyboardPanDelta,
  lerpOrbitAngle,
  ORBIT_PITCH_MAX,
  ORBIT_PITCH_MIN,
} from "./exploreInput.ts";

export const SAT_ALT_MIN = 38;
export const SAT_ALT_MAX = 780;
export const SAT_FOV = 50;
export const BASE_FOV = 62;
export const DEFAULT_ORBIT_ALT = 190;
export const DEFAULT_ORBIT_PITCH = 0.88;

export interface SatelliteDeps {
  camera: THREE.PerspectiveCamera;
  getPlayer: () => any;
  getHud: () => any;
  onRightClickContext?: (x: number, z: number, clientX: number, clientY: number) => void;
}

export interface ExploreFlyOptions {
  alt?: number;
  yaw?: number;
  pitch?: number;
}

export class SatelliteController {
  satelliteMode = false;
  satAlt = DEFAULT_ORBIT_ALT;
  satTargetAlt = DEFAULT_ORBIT_ALT;
  satPanX = 0;
  satPanZ = 0;
  satCamX = 0;
  satCamZ = 0;
  satCamInitialized = false;
  orbitYaw = 0;
  targetOrbitYaw = 0;
  orbitPitch = DEFAULT_ORBIT_PITCH;
  targetOrbitPitch = DEFAULT_ORBIT_PITCH;
  private _targetX = 0;
  private _targetZ = 0;
  private _curGroundY = 0;
  private _deps: SatelliteDeps;

  constructor(deps: SatelliteDeps) {
    this._deps = deps;
  }

  resetPan(): void {
    const p = this._deps.getPlayer();
    this._targetX = p ? p.pos.x : 0;
    this._targetZ = p ? p.pos.z : 0;
    this.satPanX = 0;
    this.satPanZ = 0;
    this.satCamInitialized = false;
  }

  setAltitude(alt: number): number {
    if (Number.isFinite(alt)) {
      this.satTargetAlt = Math.max(SAT_ALT_MIN, Math.min(SAT_ALT_MAX, alt));
    }
    return this.satTargetAlt;
  }

  zoomBy(factor: number): number {
    if (Number.isFinite(factor) && factor > 0) {
      this.satTargetAlt = Math.max(SAT_ALT_MIN, Math.min(SAT_ALT_MAX, this.satTargetAlt * factor));
    }
    return this.satTargetAlt;
  }

  orientNorth(): void {
    this.targetOrbitYaw = 0;
  }

  resetView(): void {
    const p = this._deps.getPlayer();
    this._targetX = p ? p.pos.x : 0;
    this._targetZ = p ? p.pos.z : 0;
    this.satPanX = 0;
    this.satPanZ = 0;
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = DEFAULT_ORBIT_PITCH;
    this.satTargetAlt = DEFAULT_ORBIT_ALT;
  }

  flyTo(x: number, z: number, opts: ExploreFlyOptions = {}): void {
    if (Number.isFinite(x) && Number.isFinite(z)) {
      this._targetX = Math.max(-16000, Math.min(16000, x));
      this._targetZ = Math.max(-16000, Math.min(16000, z));
      const p = this._deps.getPlayer();
      if (p) {
        this.satPanX = this._targetX - p.pos.x;
        this.satPanZ = this._targetZ - p.pos.z;
      }
    }
    if (typeof opts.alt === "number") this.setAltitude(opts.alt);
    if (typeof opts.yaw === "number" && Number.isFinite(opts.yaw)) this.targetOrbitYaw = opts.yaw;
    if (typeof opts.pitch === "number" && Number.isFinite(opts.pitch)) {
      this.targetOrbitPitch = Math.max(ORBIT_PITCH_MIN, Math.min(ORBIT_PITCH_MAX, opts.pitch));
    }
  }

  panByScreenDelta(dx: number, dy: number): void {
    const viewH = Math.max(240, window.innerHeight || 720);
    const worldPerPx = (2 * this.satAlt * Math.tan((SAT_FOV * Math.PI) / 360)) / viewH;
    const sinY = Math.sin(this.orbitYaw);
    const cosY = Math.cos(this.orbitYaw);
    const moveRight = -dx * worldPerPx;
    const moveFwd = dy * worldPerPx;
    this._targetX = Math.max(-16000, Math.min(16000, this._targetX + moveRight * cosY - moveFwd * sinY));
    this._targetZ = Math.max(-16000, Math.min(16000, this._targetZ - moveRight * sinY - moveFwd * cosY));
  }

  setView(enabled: boolean, silent = false): boolean {
    const next = Boolean(enabled);
    if (next === this.satelliteMode) return this.satelliteMode;
    this.satelliteMode = next;
    const camera = this._deps.camera;
    const player = this._deps.getPlayer();
    const hud = this._deps.getHud();
    this.resetPan();

    if (this.satelliteMode) {
      player?.setTopDownMode?.(true);
      if (Math.abs(camera.fov - SAT_FOV) > 0.05) {
        camera.fov = SAT_FOV;
        camera.updateProjectionMatrix();
      }
      hud?.syncSatelliteState?.(true);
      if (!silent && hud) hud.showToast("Modo Explorar 3D activado");
    } else {
      camera.up.set(0, 1, 0);
      if (Math.abs(camera.fov - BASE_FOV) > 0.05) {
        camera.fov = BASE_FOV;
        camera.updateProjectionMatrix();
      }
      player?.setTopDownMode?.(false);
      hud?.syncSatelliteState?.(false);
      if (!silent && hud) hud.showToast("Vista en tercera persona");
    }
    return this.satelliteMode;
  }

  toggle(): boolean {
    return this.setView(!this.satelliteMode, false);
  }

  getStreamAnchor(px: number, pz: number): { x: number; z: number } {
    return this.satelliteMode && this.satCamInitialized
      ? { x: this.satCamX, z: this.satCamZ }
      : { x: px, z: pz };
  }

  bindMouseControls(canvas: HTMLCanvasElement): void {
    bindExploreMouseControls(canvas, {
      isExploreActive: () => this.satelliteMode,
      getTargetAlt: () => this.satTargetAlt,
      getTargetPitch: () => this.targetOrbitPitch,
      setTargetPitch: (p) => { this.targetOrbitPitch = p; },
      addTargetYaw: (dy) => { this.targetOrbitYaw += dy; },
      panByScreenDelta: (dx, dy) => this.panByScreenDelta(dx, dy),
      zoomBy: (f) => this.zoomBy(f),
      flyTo: (x, z, opts) => this.flyTo(x, z, opts),
      getCamera: () => this._deps.camera,
      onRightClickContext: this._deps.onRightClickContext,
    });
  }

  updateCamera(camera: THREE.PerspectiveCamera, player: any, _vehicles: any, dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const delta = computeKeyboardPanDelta(player?.keys || {}, this.orbitYaw, this.satAlt, safeDt);
    if (delta.dx !== 0 || delta.dz !== 0) {
      this._targetX = Math.max(-16000, Math.min(16000, this._targetX + delta.dx));
      this._targetZ = Math.max(-16000, Math.min(16000, this._targetZ + delta.dz));
    }
    if (player) {
      this.satPanX = this._targetX - player.pos.x;
      this.satPanZ = this._targetZ - player.pos.z;
    }

    const groundTarget = getSurfaceY(this._targetX, this._targetZ);
    if (!this.satCamInitialized) {
      this.satCamX = this._targetX;
      this.satCamZ = this._targetZ;
      this._curGroundY = groundTarget;
      this.satAlt = this.satTargetAlt;
      this.orbitYaw = this.targetOrbitYaw;
      this.orbitPitch = this.targetOrbitPitch;
      this.satCamInitialized = true;
    } else {
      const blend = 1 - Math.exp(-9.5 * safeDt);
      this.satCamX += (this._targetX - this.satCamX) * blend;
      this.satCamZ += (this._targetZ - this.satCamZ) * blend;
      this._curGroundY += (groundTarget - this._curGroundY) * blend;
      this.satAlt += (this.satTargetAlt - this.satAlt) * blend;
      this.orbitYaw = lerpOrbitAngle(this.orbitYaw, this.targetOrbitYaw, blend);
      this.orbitPitch += (this.targetOrbitPitch - this.orbitPitch) * blend;
    }

    if (Math.abs(camera.fov - SAT_FOV) > 0.05) {
      camera.fov = SAT_FOV;
      camera.updateProjectionMatrix();
    }
    const horiz = this.satAlt * Math.cos(this.orbitPitch);
    camera.up.set(0, 1, 0);
    camera.position.set(
      this.satCamX + Math.sin(this.orbitYaw) * horiz,
      Math.max(12, this._curGroundY + this.satAlt * Math.sin(this.orbitPitch)),
      this.satCamZ + Math.cos(this.orbitYaw) * horiz
    );
    camera.lookAt(this.satCamX, this._curGroundY + 4, this.satCamZ);
    camera.updateMatrixWorld();
  }
}
