import type * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import type { VehicleType } from "../traffic/index.ts";
import { abortCarjackFlow, updateCarjackFlow, type CarjackHost } from "./carjackStateMachine.ts";
import { DRIVE_CAM_MODES, DRIVE_PROFILES, isTypingElement } from "./driveProfiles.ts";
import type { ActiveVehicleState, ActiveVehicleSummary, CamModeConfig, CarjackState, EnvStateLike, IncidentEvent, PedestriansLike, PlayerLike, TrafficLike, VehicleInteractable, VehicleSpawnResult, VehicleToggleResult, WorldLike } from "./types.ts";
import { VehicleAudioSynth } from "./vehicleAudio.ts";
import { createVehicleCameraState, cycleVehicleCameraMode, recenterVehicleCamera, setVehicleCameraMode, updateVehicleCameraPlacement, type VehicleCameraState } from "./vehicleCamera.ts";
import { setVehicleExteriorVisible, VehicleCockpit } from "./vehicleCockpit.ts";
import { collidePedestrians, collideTrafficVehicles, integrateSubsteppedWorldCollisions, type CollisionHooks } from "./vehicleCollisions.ts";
import { attachVehicleInputBindings, type MouseInputState } from "./vehicleInputBindings.ts";
import { enterNearestVehicleFlow, findNearestInteractable, spawnVehicleNearFlow } from "./vehicleInteract.ts";
import { exitCurrentVehicleFlow, mountVehicleState, unmountVehicleVisuals } from "./vehicleMount.ts";
import { computeGearAndRpm, readDriveInputs, stepVehicleDynamics, syncFastTravelVehicle } from "./vehiclePhysics.ts";
import { applyLightingVisuals, applyVehicleSuspensionAndWheels, createVehicleLightingRig, type VehicleLightingRig } from "./vehicleRender.ts";

export class VehicleController {
  scene: THREE.Scene;
  world: WorldLike | null | undefined;
  traffic: TrafficLike | null | undefined;
  player: PlayerLike | null | undefined;
  pedestrians: PedestriansLike | null;
  active: ActiveVehicleState | null = null;
  _carjack: CarjackState | null = null;
  keys: Record<string, boolean> = {};
  _audio: VehicleAudioSynth;
  _horn: VehicleAudioSynth;
  private _summonIndex = { value: 0 };
  private _lastToggleTime = -1000;
  private _lastWorldHornMs = -10000;
  private _incidentCallback: ((ev: IncidentEvent) => void) | null = null;
  private _lastIncidentTimes: Record<string, number> = { carjack: -10000, crash: -10000, ped_hit: -10000 };
  private _manualHeadlights: boolean | null = null;
  private _lastEnvNight = false;
  private _cam: VehicleCameraState;
  private _mouse: MouseInputState = { mouseDriveActive: false, mouseOrbitActive: false, mouseNormX: 0, mouseNormY: 0.5, orbitLastX: 0, orbitLastY: 0 };
  private _lighting: VehicleLightingRig;
  private _cockpit: VehicleCockpit;
  private _renderer: THREE.WebGLRenderer | null = null;
  private _isRaining = false;

  constructor(scene: THREE.Scene, world: WorldLike | null | undefined, traffic: TrafficLike | null | undefined, player: PlayerLike | null | undefined, pedestrians: PedestriansLike | null = null) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.player = player; this.pedestrians = pedestrians;
    this._audio = new VehicleAudioSynth(); this._horn = this._audio;
    this._cam = createVehicleCameraState(); this._lighting = createVehicleLightingRig(); this._cockpit = new VehicleCockpit(scene);
    attachVehicleInputBindings({
      keys: this.keys, mouse: this._mouse, audio: this._audio, isDriving: () => this.isDriving(),
      onClearKeys: () => { this.keys = {}; }, onHonk: () => this.honk(), onToggleHeadlights: () => { this.toggleHeadlights(); },
      onOrbitStart: () => { this._cam.orbitIdleTime = 0; },
      onOrbitDrag: (dx, dy) => { this._cam.orbitOffset -= dx * 0.0055; this._cam.pitch = Math.min(1.05, Math.max(0.14, this._cam.pitch + dy * 0.004)); this._cam.orbitIdleTime = 0; },
    });
  }

  private _carjackHost(): CarjackHost {
    return {
      world: this.world, traffic: this.traffic, player: this.player, pedestrians: this.pedestrians, audio: this._audio,
      getCarjack: () => this._carjack, setCarjack: (cj) => { this._carjack = cj; },
      mountVehicle: (type, x, z, yaw, colorHex) => this._mountVehicle(type, x, z, yaw, colorHex),
      emitIncident: (type, x, z, sev) => this._emitIncident(type, x, z, sev),
    };
  }

  setRenderer(r: THREE.WebGLRenderer | null): void { this._renderer = r || null; }
  setPedestrians(p: PedestriansLike | null): void { this.pedestrians = p || null; }
  setIncidentCallback(fn: ((ev: IncidentEvent) => void) | null): void { this._incidentCallback = typeof fn === "function" ? fn : null; }

  _emitIncident(type: string, x: number, z: number, severity = 1.0): void {
    if (!this._incidentCallback) return;
    const nowMs = performance.now();
    const last = this._lastIncidentTimes[type] ?? -10000;
    if (nowMs - last < (type === "carjack" ? 500 : 1500)) return;
    this._lastIncidentTimes[type] = nowMs;
    this._incidentCallback({ type, x: Number.isFinite(x) ? x : 0, z: Number.isFinite(z) ? z : 0, severity: Number.isFinite(severity) ? severity : 1.0 });
  }

  playWorldHorn(x: number, z: number, intensity = 0.85): boolean {
    const horn = this._horn;
    if (!horn || !horn.ctx || horn.ctx.state !== "running") return false;
    const nowMs = performance.now();
    if (nowMs - this._lastWorldHornMs < 3000) return false;
    const px = this.player ? this.player.pos.x : 0;
    const pz = this.player ? this.player.pos.z : 0;
    const dist = Math.hypot((x || 0) - px, (z || 0) - pz);
    if (dist > 75) return false;
    const atten = Math.max(0, 1 - dist / 75);
    const scale = Math.max(0.02, Math.min(1, (Number.isFinite(intensity) ? intensity : 0.85) * atten * atten));
    this._lastWorldHornMs = nowMs;
    horn.playBeepBeep([415, 523], scale, true);
    return true;
  }

  isDriving(): boolean { return this.active !== null; }
  isCarjacking(): boolean { return Boolean(this._carjack && this._carjack.active); }
  getJackingState(): { active: boolean; phase: CarjackState["phase"]; targetId: number } | null {
    if (!this._carjack || !this._carjack.active) return null;
    return { active: true, phase: this._carjack.phase, targetId: this._carjack.targetId };
  }
  abortCarjack(): boolean { return abortCarjackFlow(this._carjackHost()); }
  getNearestInteractable(): VehicleInteractable | null { return findNearestInteractable(this.traffic, this.player, this.active, this.isCarjacking()); }
  honk(): void { if (this.active) this._horn.playBeepBeep((DRIVE_PROFILES[this.active.type] || DRIVE_PROFILES.sedan).hornFreqs); }

  toggleHeadlights(): boolean {
    if (!this.active) return false;
    this._manualHeadlights = !this.active.headlightsOn;
    this.active.headlightsOn = this._manualHeadlights;
    applyLightingVisuals(this._lighting, this.active, this.active.braking);
    return this.active.headlightsOn;
  }

  getActiveVehicle(): ActiveVehicleSummary | null {
    if (!this.active) return null;
    const a = this.active;
    const camCfg = DRIVE_CAM_MODES[this._cam.modeIndex] || DRIVE_CAM_MODES[0];
    return {
      type: a.type, label: a.spec.label, speedKmh: Math.round(Math.abs(a.vForward) * 3.6),
      x: a.x, y: Number.isFinite(a.y) ? a.y : getSurfaceY(a.x, a.z), z: a.z, yaw: a.yaw,
      gear: a.gear, headlightsOn: a.headlightsOn, rpm: a.rpm, steering: a.steerAngle,
      drifting: a.drifting, boosting: this._cam.boosting, cameraMode: camCfg.mode,
    };
  }

  private _syncCockpitState(mode?: string): void {
    if (mode !== "cockpit") {
      this._cockpit.hide();
      setVehicleExteriorVisible(this.active, this._lighting, this.player, true);
      if (this._cam.lastCamera && Math.abs(this._cam.lastCamera.near - 0.5) > 0.01) {
        this._cam.lastCamera.near = 0.5;
        this._cam.lastCamera.updateProjectionMatrix();
      }
    }
  }
  cycleCameraMode(): CamModeConfig { const cfg = cycleVehicleCameraMode(this._cam); this._syncCockpitState(cfg.mode); return cfg; }
  setCameraMode(mode: string): CamModeConfig { const cfg = setVehicleCameraMode(this._cam, mode); this._syncCockpitState(cfg.mode); return cfg; }
  recenterCamera(): void { recenterVehicleCamera(this._cam); }

  tryToggleEnterExit(): VehicleToggleResult {
    const now = performance.now();
    if (now - this._lastToggleTime < 220) return { entered: false, exited: false, vehicleType: this.active ? this.active.type : null, message: "" };
    this._lastToggleTime = now;
    if (this.isCarjacking()) return { entered: false, exited: false, vehicleType: this._carjack!.type, message: "" };
    if (this.active) {
      this._syncCockpitState();
      return exitCurrentVehicleFlow({
        scene: this.scene, world: this.world, traffic: this.traffic, player: this.player,
        audio: this._audio, lighting: this._lighting, cam: this._cam, mouse: this._mouse,
        active: this.active, clearActive: () => { this.active = null; this._manualHeadlights = null; },
      });
    }
    return enterNearestVehicleFlow(this._carjackHost(), this.getNearestInteractable());
  }

  spawnVehicleNear(x?: number, z?: number, type?: VehicleType): VehicleSpawnResult {
    this._syncCockpitState();
    return spawnVehicleNearFlow(
      this.world, this.traffic, this.player, this.active, this._summonIndex,
      () => { if (this.isCarjacking()) this.abortCarjack(); },
      () => unmountVehicleVisuals(this.scene, this.player, this.active, this._lighting),
      (t, vx, vz, vyaw, cHex) => this._mountVehicle(t, vx, vz, vyaw, cHex), x, z, type
    );
  }

  _mountVehicle(type: VehicleType, x: number, z: number, yaw: number, colorHex: number | null): void {
    this.active = mountVehicleState({ scene: this.scene, player: this.player, lighting: this._lighting, cam: this._cam, mouse: this._mouse, lastEnvNight: this._lastEnvNight }, type, x, z, yaw, colorHex);
  }

  update(dt: number, envState?: EnvStateLike | null): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    this._isRaining = Boolean(envState && (envState.weather === "rain" || envState.weather === "storm"));
    const envNeedsLights = Boolean(envState && (envState.isNight || this._isRaining));
    if (envNeedsLights !== this._lastEnvNight) { this._lastEnvNight = envNeedsLights; this._manualHeadlights = null; }
    if (!this.active) { if (this.isCarjacking()) updateCarjackFlow(this._carjackHost(), safeDt); this._audio.muteNow(false); return; }

    const a = this.active;
    syncFastTravelVehicle(a, this.player, this.traffic, () => { this._cam.initialized = false; });

    const typing = typeof document !== "undefined" && isTypingElement(document.activeElement);
    const inputs = readDriveInputs(typing, this.keys, this.player, this._mouse);
    this._cam.boosting = inputs.boostIn;
    const dyn = stepVehicleDynamics(a, inputs, envState, safeDt);
    const cHooks: CollisionHooks = {
      world: this.world, traffic: this.traffic, pedestrians: this.pedestrians,
      addShake: (d, cap) => { this._cam.shake = Math.min(cap, this._cam.shake + d); },
      emitIncident: (t, ix, iz, sev) => this._emitIncident(t, ix, iz, sev),
    };
    integrateSubsteppedWorldCollisions(cHooks, a, dyn.fx, dyn.fz, safeDt);
    collideTrafficVehicles(cHooks, a, dyn.fx, dyn.fz);
    collidePedestrians(cHooks, a, dyn.fx, dyn.fz);

    a.vForward = a.vx * dyn.fx + a.vz * dyn.fz;
    a.vLat = a.vx * dyn.rx + a.vz * dyn.rz;
    computeGearAndRpm(a, inputs.throttleIn);
    applyVehicleSuspensionAndWheels(a, dyn.prevVFwd, dyn.absFwd, safeDt);
    a.headlightsOn = this._manualHeadlights !== null ? this._manualHeadlights : envNeedsLights;
    applyLightingVisuals(this._lighting, a, a.braking || a.gear === "R");
    this._audio.updateDrive(true, a.rpm, inputs.throttleIn, dyn.drifting, Math.abs(a.vLat), a.type);

    if (this.player) { this.player.pos.set(a.x, a.y || getSurfaceY(a.x, a.z), a.z); this.player.facing = a.yaw; this.player.inVehicle = true; }
    if (!this._mouse.mouseOrbitActive) {
      this._cam.orbitIdleTime += safeDt;
      if (this._cam.orbitIdleTime > 1.3 && dyn.absFwd > 1.5) {
        this._cam.orbitOffset *= Math.exp(-3.4 * safeDt);
        if (Math.abs(this._cam.orbitOffset) < 0.004) this._cam.orbitOffset = 0;
      }
    }
    this.traffic?.setPlayerVehicle?.({ x: a.x, z: a.z, yaw: a.yaw, speed: a.vForward, radius: a.spec.radius });
    this._cam.shake = this._cam.shake > 0.001 ? this._cam.shake * Math.exp(-9.0 * safeDt) : 0;
  }

  cameraPlacement(camera: THREE.PerspectiveCamera, dt = 0.016): void {
    updateVehicleCameraPlacement(this._cam, this.active, this.world, this.player, camera, dt, this._cockpit, this._lighting, this.scene, this._renderer, this._isRaining);
  }
}
