import * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import { VEHICLE_SEAT_OFFSETS } from "../traffic/index.ts";
import { BASE_FOV, DRIVE_CAM_MODES, lerpAngle } from "./driveProfiles.ts";
import type { ActiveVehicleState, CamModeConfig, PlayerLike, WorldLike } from "./types.ts";
import { setVehicleExteriorVisible, type VehicleCockpit } from "./vehicleCockpit.ts";
import type { VehicleLightingRig } from "./vehicleRender.ts";

export interface VehicleCameraState {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  initialized: boolean;
  orbitOffset: number;
  pitch: number;
  yawSmooth: number;
  modeIndex: number;
  wasHoodMode: boolean;
  orbitIdleTime: number;
  currentFov: number;
  boosting: boolean;
  shake: number;
  lastCamera: THREE.PerspectiveCamera | null;
}

export function createVehicleCameraState(): VehicleCameraState {
  return {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    initialized: false,
    orbitOffset: 0,
    pitch: 0.27,
    yawSmooth: 0,
    modeIndex: 0,
    wasHoodMode: false,
    orbitIdleTime: 0,
    currentFov: BASE_FOV,
    boosting: false,
    shake: 0,
    lastCamera: null,
  };
}

export function cycleVehicleCameraMode(cam: VehicleCameraState): CamModeConfig {
  cam.modeIndex = (cam.modeIndex + 1) % DRIVE_CAM_MODES.length;
  const cfg = DRIVE_CAM_MODES[cam.modeIndex];
  if (cfg.mode !== "hood" && cfg.mode !== "cockpit") cam.initialized = false;
  return cfg;
}

export function setVehicleCameraMode(cam: VehicleCameraState, mode: string): CamModeConfig {
  const idx = DRIVE_CAM_MODES.findIndex((m) => m.mode === mode);
  if (idx >= 0) cam.modeIndex = idx;
  const cfg = DRIVE_CAM_MODES[cam.modeIndex] || DRIVE_CAM_MODES[0];
  if (cfg.mode !== "hood" && cfg.mode !== "cockpit") cam.initialized = false;
  return cfg;
}

function applyDriveProjection(
  cam: VehicleCameraState, camera: THREE.PerspectiveCamera, targetFov: number, targetNear: number, safeDt: number
): void {
  cam.currentFov += (targetFov - cam.currentFov) * (1 - Math.exp(-7.0 * safeDt));
  const fovDiff = Math.abs(camera.fov - cam.currentFov) > 0.03;
  const nearDiff = Math.abs(camera.near - targetNear) > 0.01;
  if (fovDiff || nearDiff) {
    camera.fov = cam.currentFov;
    camera.near = targetNear;
    camera.updateProjectionMatrix();
  }
}

export function recenterVehicleCamera(cam: VehicleCameraState): void {
  cam.orbitOffset = 0;
  cam.pitch = 0.27;
  cam.orbitIdleTime = 2.5;
}

export function updateVehicleCameraPlacement(
  cam: VehicleCameraState,
  active: ActiveVehicleState | null,
  world: WorldLike | null | undefined,
  player: PlayerLike | null | undefined,
  camera: THREE.PerspectiveCamera | null | undefined,
  dt = 0.016,
  cockpit?: VehicleCockpit | null,
  lighting?: VehicleLightingRig | null,
  scene?: THREE.Scene | null,
  renderer?: THREE.WebGLRenderer | null,
  isRaining = false
): void {
  if (!active || !camera) return;
  cam.lastCamera = camera;
  const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));

  const a = active;
  const spec = a.spec;
  const kmh = Math.abs(a.vForward) * 3.6;
  const speedT = Math.min(1, kmh / 120);
  const camCfg = DRIVE_CAM_MODES[cam.modeIndex] || DRIVE_CAM_MODES[0];
  const mode = camCfg.mode;
  const carBaseY = Number.isFinite(a.y) ? a.y : getSurfaceY(a.x, a.z);

  if (mode === "cockpit") {
    cam.wasHoodMode = true;
    const isMoto = a.type === "motoconcho";
    const seat = VEHICLE_SEAT_OFFSETS[a.type] || VEHICLE_SEAT_OFFSETS.sedan;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), lx = Math.cos(a.yaw), lz = -Math.sin(a.yaw);
    const eyeH = isMoto ? spec.height * 1.15 : spec.height * 0.78;
    const eyeX = a.x + fx * seat.z + lx * seat.x;
    const eyeY = carBaseY + eyeH;
    const eyeZ = a.z + fz * seat.z + lz * seat.x;

    if (!isMoto && cockpit && lighting && scene) {
      setVehicleExteriorVisible(a, lighting, player, false);
      cockpit.updateAndRenderMirror(a, scene, renderer, safeDt, isRaining);
    } else {
      if (lighting) setVehicleExteriorVisible(a, lighting, player, true);
      cockpit?.hide();
    }

    const headLookY = eyeY - 1.9 + (a.pitch || 0) * 3.2;
    camera.position.set(eyeX, eyeY, eyeZ);
    camera.lookAt(eyeX + fx * 28, headLookY, eyeZ + fz * 28);
    applyDriveProjection(cam, camera, BASE_FOV + 14.0 + speedT * 8.0 + (cam.boosting ? 3.5 : 0), isMoto ? 0.5 : 0.08, safeDt);
    return;
  }

  if (lighting) setVehicleExteriorVisible(a, lighting, player, true);
  cockpit?.hide();

  if (mode === "hood") {
    cam.wasHoodMode = true;
    const fx = Math.sin(a.yaw);
    const fz = Math.cos(a.yaw);
    const hoodZ = spec.length * 0.22;
    const hoodY = carBaseY + Math.max(1.05, spec.height * 0.86);
    const shX = cam.shake > 0.002 ? (Math.random() - 0.5) * cam.shake * 0.5 : 0;
    const shY = cam.shake > 0.002 ? (Math.random() - 0.5) * cam.shake * 0.3 : 0;

    camera.position.set(a.x + fx * hoodZ + shX, hoodY + shY, a.z + fz * hoodZ);
    camera.lookAt(a.x + fx * 28, Math.max(carBaseY + 0.9, hoodY - 0.35 + a.pitch * 4.0), a.z + fz * 28);
    applyDriveProjection(cam, camera, BASE_FOV + 4.0 + speedT * 12.0 + (cam.boosting ? 4.0 : 0), 0.5, safeDt);
    return;
  }

  if (cam.wasHoodMode) {
    cam.wasHoodMode = false;
    cam.initialized = false;
  }

  const userDist = player && player.dist !== undefined ? player.dist : 7.4;
  const farMul = mode === "far" ? 1.34 : 1.0;
  const revBonus = a.vForward < -0.5 ? 0.85 : 0;
  const baseDist = Math.max(5.0, Math.min(20, (spec.length * 1.12 + 3.0) * (userDist / 7.4) * farMul));
  const camDist = baseDist + speedT * 1.6 + revBonus;
  const userPitch = cam.pitch + (mode === "far" ? 0.08 : 0);

  let desiredHeading = a.yaw;
  const spdMag = Math.hypot(a.vx, a.vz);
  if (a.vForward > 4.0 && spdMag > 4.0) {
    const velYaw = Math.atan2(a.vx, a.vz);
    desiredHeading = lerpAngle(a.yaw, velYaw, a.drifting ? 0.42 : 0.20);
  }

  cam.yawSmooth = !cam.initialized
    ? desiredHeading
    : lerpAngle(cam.yawSmooth, desiredHeading, 1 - Math.exp(-8.5 * safeDt));

  const targetCamYaw = cam.yawSmooth + Math.PI + cam.orbitOffset;
  const lookH = Math.max(1.1, spec.height * 0.72);
  const desiredX = a.x + Math.sin(targetCamYaw) * Math.cos(userPitch) * camDist;
  const desiredZ = a.z + Math.cos(targetCamYaw) * Math.cos(userPitch) * camDist;
  const desiredY = carBaseY + Math.max(1.3, lookH + Math.sin(userPitch) * camDist);

  const lead = Math.max(-2.2, Math.min(5.2, a.vForward * 0.16));
  const targetLookX = a.x + Math.sin(a.yaw) * lead;
  const targetLookY = carBaseY + lookH;
  const targetLookZ = a.z + Math.cos(a.yaw) * lead;

  let safeX = desiredX;
  let safeZ = desiredZ;
  if (world && typeof world.collide === "function") {
    const raySteps = 6;
    for (let i = 1; i <= raySteps; i++) {
      const t = i / raySteps;
      const sx = a.x + (desiredX - a.x) * t;
      const sz = a.z + (desiredZ - a.z) * t;
      const [cx, cz] = world.collide(sx, sz, 0.45);
      if (Math.hypot(cx - sx, cz - sz) > 0.12) {
        const pull = Math.max(0.32, (i - 0.65) / raySteps);
        safeX = a.x + (desiredX - a.x) * pull;
        safeZ = a.z + (desiredZ - a.z) * pull;
        break;
      }
    }
  }

  if (!cam.initialized) {
    cam.pos.set(safeX, desiredY, safeZ);
    cam.look.set(targetLookX, targetLookY, targetLookZ);
    cam.initialized = true;
  } else {
    const posAlpha = 1 - Math.exp(-11.5 * safeDt);
    const posYAlpha = 1 - Math.exp(-9.0 * safeDt);
    const lookAlpha = 1 - Math.exp(-17.0 * safeDt);
    cam.pos.x += (safeX - cam.pos.x) * posAlpha;
    cam.pos.y += (desiredY - cam.pos.y) * posYAlpha;
    cam.pos.z += (safeZ - cam.pos.z) * posAlpha;
    cam.look.x += (targetLookX - cam.look.x) * lookAlpha;
    cam.look.y += (targetLookY - cam.look.y) * lookAlpha;
    cam.look.z += (targetLookZ - cam.look.z) * lookAlpha;
  }

  const shX = cam.shake > 0.002 ? (Math.random() - 0.5) * cam.shake : 0;
  const shY = cam.shake > 0.002 ? (Math.random() - 0.5) * cam.shake * 0.6 : 0;

  camera.position.set(cam.pos.x + shX, Math.max(carBaseY + 0.85, cam.pos.y + shY), cam.pos.z);
  camera.lookAt(cam.look);
  applyDriveProjection(cam, camera, BASE_FOV + speedT * 13.0 + (cam.boosting ? 4.0 : 0), 0.5, safeDt);
}
