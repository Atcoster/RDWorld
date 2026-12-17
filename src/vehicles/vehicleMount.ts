import type * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import {
  VEHICLE_SEAT_OFFSETS,
  VEHICLE_SPECS,
  createDrivenVehicleRig,
  type VehicleSpec,
  type VehicleType,
} from "../traffic/index.ts";
import { BASE_FOV, DRIVE_PROFILES } from "./driveProfiles.ts";
import type { ActiveVehicleState, PlayerLike, TrafficLike, VehicleToggleResult, WorldLike } from "./types.ts";
import type { VehicleAudioSynth } from "./vehicleAudio.ts";
import type { VehicleCameraState } from "./vehicleCamera.ts";
import type { MouseInputState } from "./vehicleInputBindings.ts";
import {
  applyLightingVisuals,
  attachLightingToRig,
  detachLightingFromRig,
  type VehicleLightingRig,
} from "./vehicleRender.ts";

export function computeDoorPosition(
  world: WorldLike | null | undefined,
  player: PlayerLike | null | undefined,
  cx: number,
  cz: number,
  yaw: number,
  spec: VehicleSpec
): { x: number; z: number; side: number } {
  const sideDist = spec.halfWidth + 0.78;
  const leftX = cx + Math.cos(yaw) * sideDist;
  const leftZ = cz - Math.sin(yaw) * sideDist;
  if (world && typeof world.collide === "function") {
    const r = (player && player.radius) || 0.45;
    const [lcx, lcz] = world.collide(leftX, leftZ, r);
    if (Math.hypot(lcx - leftX, lcz - leftZ) > 0.35) {
      const rightX = cx - Math.cos(yaw) * sideDist;
      const rightZ = cz + Math.sin(yaw) * sideDist;
      const [rcx, rcz] = world.collide(rightX, rightZ, r);
      return { x: rcx, z: rcz, side: -1 };
    }
    return { x: lcx, z: lcz, side: 1 };
  }
  return { x: leftX, z: leftZ, side: 1 };
}

export function unmountVehicleVisuals(
  scene: THREE.Scene,
  player: PlayerLike | null | undefined,
  active: ActiveVehicleState | null,
  lighting: VehicleLightingRig
): void {
  if (!active) return;
  if (player && player.mesh && active.rig && player.mesh.parent === active.rig.chassisPivot) {
    scene.add(player.mesh);
  }
  if (active.rig && active.rig.root) {
    detachLightingFromRig(lighting, active.rig);
    scene.remove(active.rig.root);
  }
}

export interface MountContext {
  scene: THREE.Scene;
  player: PlayerLike | null | undefined;
  lighting: VehicleLightingRig;
  cam: VehicleCameraState;
  mouse: MouseInputState;
  lastEnvNight: boolean;
}

export function mountVehicleState(
  ctx: MountContext,
  type: VehicleType,
  x: number,
  z: number,
  yaw: number,
  colorHex: number | null
): ActiveVehicleState {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  const profile = DRIVE_PROFILES[type] || DRIVE_PROFILES.sedan;
  const rig = createDrivenVehicleRig(type, colorHex);
  const seat = (VEHICLE_SEAT_OFFSETS && VEHICLE_SEAT_OFFSETS[type]) ||
    (VEHICLE_SEAT_OFFSETS && VEHICLE_SEAT_OFFSETS.sedan) || { x: 0.36, y: 0.56, z: 0.08, pose: "car" };

  const hintY = ctx.player && Number.isFinite(ctx.player.pos.y) ? ctx.player.pos.y : undefined;
  const mountY = getSurfaceY(x, z, hintY);
  rig.root.rotation.order = "YXZ";
  rig.root.position.set(x, mountY + 0.04, z);
  rig.root.rotation.set(0, yaw, 0);

  attachLightingToRig(ctx.lighting, rig, spec, type);
  ctx.scene.add(rig.root);

  const active: ActiveVehicleState = {
    type, spec, profile, rig, colorHex: rig.colorHex,
    x, y: mountY, z, yaw,
    vx: 0, vz: 0, vForward: 0, vLat: 0,
    steerAngle: 0, wheelSpin: 0, pitch: 0, roll: 0,
    gear: "N", rpm: 850, braking: false, drifting: false,
    headlightsOn: ctx.lastEnvNight,
  };

  if (ctx.player) {
    ctx.player.pos.set(x, mountY, z);
    ctx.player.facing = yaw;
    if (typeof ctx.player.setSeatedState === "function") {
      ctx.player.setSeatedState(true, seat.pose || "car");
    } else {
      ctx.player.inVehicle = true;
    }
    if (ctx.player.mesh) {
      rig.chassisPivot.add(ctx.player.mesh);
      ctx.player.mesh.position.set(seat.x, seat.y, seat.z);
      ctx.player.mesh.rotation.set(0, 0, 0);
      ctx.player.mesh.visible = true;
    }
    if (ctx.player.blob) ctx.player.blob.visible = false;
  }

  ctx.cam.orbitOffset = 0;
  ctx.cam.pitch = 0.27;
  ctx.cam.yawSmooth = yaw;
  ctx.cam.orbitIdleTime = 0;
  ctx.cam.initialized = false;
  ctx.cam.wasHoodMode = false;
  ctx.cam.boosting = false;
  ctx.mouse.mouseDriveActive = false;
  ctx.mouse.mouseOrbitActive = false;
  applyLightingVisuals(ctx.lighting, active, false);
  return active;
}

export interface ExitHost {
  scene: THREE.Scene;
  world: WorldLike | null | undefined;
  traffic: TrafficLike | null | undefined;
  player: PlayerLike | null | undefined;
  audio: VehicleAudioSynth;
  lighting: VehicleLightingRig;
  cam: VehicleCameraState;
  mouse: MouseInputState;
  active: ActiveVehicleState | null;
  clearActive: () => void;
}

export function exitCurrentVehicleFlow(host: ExitHost): VehicleToggleResult {
  const a = host.active;
  if (!a) return { entered: false, exited: false, vehicleType: null, message: "" };

  if (host.traffic && typeof host.traffic.releaseVehicle === "function") {
    host.traffic.releaseVehicle({ type: a.type, x: a.x, z: a.z, yaw: a.yaw, colorHex: a.colorHex });
  }

  const sideDist = a.spec.halfWidth + 1.15;
  const leftX = a.x + Math.cos(a.yaw) * sideDist;
  const leftZ = a.z - Math.sin(a.yaw) * sideDist;
  let ex = leftX;
  let ez = leftZ;
  if (host.world && typeof host.world.collide === "function") {
    const r = (host.player && host.player.radius) || 0.45;
    const [cx, cz] = host.world.collide(leftX, leftZ, r);
    if (Math.hypot(cx - leftX, cz - leftZ) > 0.35) {
      const rightX = a.x - Math.cos(a.yaw) * sideDist;
      const rightZ = a.z + Math.sin(a.yaw) * sideDist;
      const [rx, rz] = host.world.collide(rightX, rightZ, r);
      ex = rx;
      ez = rz;
    } else {
      ex = cx;
      ez = cz;
    }
  }

  const prevType = a.type;
  const prevLabel = a.spec.label;

  unmountVehicleVisuals(host.scene, host.player, a, host.lighting);
  host.clearActive();
  host.mouse.mouseDriveActive = false;
  host.mouse.mouseOrbitActive = false;
  host.audio.muteNow(false);

  if (host.traffic && typeof host.traffic.setPlayerVehicle === "function") {
    host.traffic.setPlayerVehicle(null);
  }

  if (host.player) {
    host.player.pos.set(ex, 0, ez);
    host.player.facing = a.yaw;
    host.player.meshYaw = a.yaw;
    if (typeof host.player.syncCameraFromVehicle === "function") {
      const useCam = !host.cam.wasHoodMode && host.cam.initialized;
      host.player.syncCameraFromVehicle(
        useCam ? host.cam.pos : null,
        useCam ? host.cam.look : null,
        a.yaw + Math.PI
      );
    } else {
      host.player.yaw = a.yaw + Math.PI;
    }
    if (typeof host.player.setSeatedState === "function") {
      host.player.setSeatedState(false, null);
    } else {
      host.player.inVehicle = false;
      if (host.player.mesh) host.player.mesh.visible = true;
      if (host.player.blob) host.player.blob.visible = true;
    }
  }
  host.cam.boosting = false;

  if (host.cam.lastCamera && Math.abs(host.cam.lastCamera.fov - BASE_FOV) > 0.05) {
    host.cam.lastCamera.fov = BASE_FOV;
    host.cam.lastCamera.updateProjectionMatrix();
    host.cam.currentFov = BASE_FOV;
  }

  return { entered: false, exited: true, vehicleType: prevType, message: `Saliste de ${prevLabel}` };
}
